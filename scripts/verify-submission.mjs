#!/usr/bin/env node
// verify-submission.mjs: deterministic multiplayer referee for community & AI-agent submissions.
// Validates JSON files in data/submissions/ (or a specific --file=<path>) against Texel's
// "Proven, not curated" invariants: schema, privacy gate, attribution/license, optional live
// network authority checks (--network), and optional headless Playwright WebGL2 render proof (--prove).
//
// Usage:
//   node scripts/verify-submission.mjs [--file=path] [--prove] [--network] [--json] [--write]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { p, readJSON, writeJSON, listJSON, privacyViolations, normUrl, normRepo, today } from './lib/util.mjs';

const FILE = process.argv.find((a) => a.startsWith('--file='))?.slice(7);
const PROVE = process.argv.includes('--prove');
const NETWORK = process.argv.includes('--network');
const AS_JSON = process.argv.includes('--json');
const WRITE = process.argv.includes('--write');

const KINDS = new Set(['cross-proof', 'preset', 'benchmark', 'engine-support', 'field-mark']);
const ENGINES = new Set(['threejs', 'babylonjs', 'godot', 'unity', 'unreal', 'blender', 'webgpu', 'metal']);
const LEVELS = new Set(['builtin', 'official', 'plugin', 'none', 'n/a']);
const CROSS_STATUSES = new Set(['claimed', 'reproduced', 'pareto-leader', 'refuted']);
const RUNTIMES = new Set(['glsl-fragment', 'three-material', 'three-tonemap', 'webgpu-wgsl', 'json-params']);

const techniques = new Map(listJSON(p('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
const ideas = new Map(listJSON(p('data/ideas')).map((f) => { const i = readJSON(f); return [i.id, i]; }));

const sha1Short = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 12);

async function checkUrlReachable(url, matchStr) {
  const u = normUrl(url);
  if (!u) return { ok: false, reason: 'invalid URL' };
  const gh = u.match(/^https:\/\/github\.com\/([^/]+\/[^/#?]+)\/blob\/([^/]+)\/(.+)$/i);
  const fetchUrl = gh ? `https://raw.githubusercontent.com/${gh[1]}/${gh[2]}/${gh[3]}` : u;
  try {
    const res = await fetch(fetchUrl, { headers: { 'user-agent': 'texel-referee/1.0' }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    const text = await res.text();
    if (matchStr && !text.toLowerCase().includes(matchStr.toLowerCase())) {
      return { ok: false, reason: `match string "${matchStr}" not found at ${u}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

async function checkGitHubRepo(repoStr) {
  const repo = normRepo(repoStr);
  if (!repo || !repo.includes('/')) return { ok: false, reason: `invalid repo "${repoStr}"` };
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: { 'user-agent': 'texel-referee/1.0', accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return { ok: false, reason: `GitHub API HTTP ${res.status} for ${repo}` };
    const j = await res.json();
    return { ok: true, repo: j.full_name, license: j.license?.spdx_id || null, stars: j.stargazers_count, pushed_at: j.pushed_at };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

function provePresetInline(techniqueId, preset) {
  const tmpFile = p(`data/_build/tmp-sub-${sha1Short(preset.id || Date.now())}.json`);
  try {
    writeJSON(tmpFile, { [techniqueId]: [preset] });
    const out = execFileSync(process.execPath, [p('scripts/prove-presets.mjs'), `--file=${tmpFile}`, '--dry'], {
      cwd: p(),
      encoding: 'utf8',
      timeout: 60000,
    });
    const ok = /\b1 rendered,\s+0 failed\b/.test(out);
    return { ok, output: out.trim().slice(-400) };
  } catch (e) {
    return { ok: false, output: (e.stdout || e.stderr || e.message || '').toString().trim().slice(-400) };
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

async function validateOne(filePath) {
  const rel = path.relative(p(), filePath);
  const errors = [];
  const warnings = [];
  const checks = [];

  let raw = '';
  let sub = null;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
    sub = JSON.parse(raw);
  } catch (e) {
    return { file: rel, ok: false, errors: [`Invalid JSON: ${e.message}`], warnings, checks };
  }

  // 1. Privacy gate (unbreakable invariant)
  const leaks = privacyViolations(raw);
  if (leaks.length) errors.push(`Privacy gate violation: ${leaks.join('; ')}`);
  else checks.push('privacy:pass');

  // 2. Envelope fields
  if (!sub.id || !/^[a-z0-9][a-z0-9-]{2,80}$/.test(sub.id)) errors.push('id must match /^[a-z0-9][a-z0-9-]{2,80}$/');
  if (!KINDS.has(sub.kind)) errors.push(`kind must be one of: ${[...KINDS].join(', ')}`);
  if (!sub.contributor || typeof sub.contributor !== 'object' || !sub.contributor.handle) {
    errors.push('contributor.handle is required (human handle or agent identifier)');
  } else if (!['human', 'agent', 'hybrid'].includes(sub.contributor.type || 'human')) {
    errors.push('contributor.type must be human | agent | hybrid');
  }
  if (!sub.submitted_at || !/^\d{4}-\d{2}-\d{2}/.test(sub.submitted_at)) errors.push('submitted_at ISO date required');

  // 3. Kind-specific verification
  if (sub.kind === 'cross-proof') {
    if (!sub.idea_id) errors.push('idea_id required');
    else if (!ideas.has(sub.idea_id)) errors.push(`unknown idea_id "${sub.idea_id}"`);
    if (!CROSS_STATUSES.has(sub.status)) errors.push(`status must be one of: ${[...CROSS_STATUSES].join(', ')}`);
    if (!sub.summary || sub.summary.length < 20) errors.push('summary (>= 20 chars) describing the verified proof is required');
    const hasRepo = Boolean(sub.repo);
    const hasLive = Boolean(sub.demo_url && normUrl(sub.demo_url));
    const hasPreset = Boolean(sub.preset && sub.preset.code);
    if (!hasRepo && !hasLive && !hasPreset) errors.push('must supply at least one verifiable artifact: repo, demo_url, or runnable preset');
    if (sub.metrics) {
      if (sub.metrics.ms_frame !== undefined && (typeof sub.metrics.ms_frame !== 'number' || sub.metrics.ms_frame < 0 || sub.metrics.ms_frame > 60000)) {
        errors.push('metrics.ms_frame must be a realistic number in [0, 60000]');
      }
      if (!sub.metrics.hardware && sub.metrics.ms_frame !== undefined) warnings.push('metrics.hardware recommended when reporting ms_frame');
    } else if (sub.status === 'reproduced' || sub.status === 'pareto-leader') {
      errors.push('reproduced/pareto-leader cross-proof requires quantitative metrics object (e.g. hardware, resolution, ms_frame or quality_metric)');
    }
    if (!sub.license) errors.push('license SPDX identifier required (e.g. MIT, Apache-2.0, CC-BY-4.0)');
    if (NETWORK && hasRepo) {
      const gh = await checkGitHubRepo(sub.repo);
      if (!gh.ok) errors.push(`GitHub verification failed: ${gh.reason}`);
      else checks.push(`github:${gh.repo} (${gh.license || 'no-spdx'})`);
    }
    if (PROVE && hasPreset && ['glsl-fragment', 'three-material', 'three-tonemap'].includes(sub.preset.runtime)) {
      const idea = ideas.get(sub.idea_id);
      const tid = idea?.techniques?.[0] || 'lens-flare';
      const pr = provePresetInline(tid, { id: sub.preset.id || sub.id, ...sub.preset });
      if (!pr.ok) errors.push(`Headless render proof failed: ${pr.output}`);
      else checks.push('render-proof:pass');
    }
  } else if (sub.kind === 'preset') {
    if (!sub.technique_id || !techniques.has(sub.technique_id)) errors.push(`unknown technique_id "${sub.technique_id}"`);
    const pr = sub.preset;
    if (!pr || typeof pr !== 'object') errors.push('preset object required');
    else {
      if (!pr.id || !/^[a-z0-9-]+$/.test(pr.id)) errors.push('preset.id slug required');
      if (!pr.title || pr.title.length < 8) errors.push('preset.title (>= 8 chars) required');
      if (!RUNTIMES.has(pr.runtime)) errors.push(`preset.runtime must be one of: ${[...RUNTIMES].join(', ')}`);
      if (pr.runtime === 'glsl-fragment' && (!pr.code || !/void\s+mainImage\s*\(/.test(pr.code))) {
        errors.push('glsl-fragment preset must define void mainImage(out vec4 fragColor, in vec2 fragCoord)');
      }
      if (!pr.license_note) errors.push('preset.license_note attribution required');
      if (PROVE && ['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime)) {
        const res = provePresetInline(sub.technique_id, pr);
        if (!res.ok) errors.push(`Headless render proof failed: ${res.output}`);
        else checks.push('render-proof:pass');
      }
    }
  } else if (sub.kind === 'benchmark') {
    if (!sub.technique_id || !techniques.has(sub.technique_id)) errors.push(`unknown technique_id "${sub.technique_id}"`);
    if (!sub.preset_id) errors.push('preset_id required');
    else {
      const t = techniques.get(sub.technique_id);
      if (t && !(t.presets || []).some((pr) => pr.id === sub.preset_id)) errors.push(`preset_id "${sub.preset_id}" not found on ${sub.technique_id}`);
    }
    const hw = sub.hardware || {};
    if (!hw.gpu || hw.gpu.length < 3) errors.push('hardware.gpu adapter string required');
    if (!hw.resolution || !/^\d+x\d+$/.test(hw.resolution)) errors.push('hardware.resolution (e.g. "512x512" or "1920x1080") required');
    const m = sub.measurement || {};
    if (typeof m.p50_ms !== 'number' || m.p50_ms <= 0 || m.p50_ms > 5000) errors.push('measurement.p50_ms must be a positive number <= 5000');
    if (typeof m.p95_ms !== 'number' || m.p95_ms < m.p50_ms || m.p95_ms > 10000) errors.push('measurement.p95_ms must be >= p50_ms and <= 10000');
    if (!['webgl2-timer-query', 'webgpu-timestamp', 'webgl2-finish-calibrated', 'opengl-timer-query', 'native-gpu-profiler'].includes(m.method)) {
      errors.push('measurement.method must be webgl2-timer-query | webgpu-timestamp | webgl2-finish-calibrated | opengl-timer-query | native-gpu-profiler');
    }
    if (!m.frames || m.frames < 10) errors.push('measurement.frames must be >= 10');
    if (m.weight_x !== undefined && (typeof m.weight_x !== 'number' || m.weight_x <= 0 || m.weight_x > 10000)) {
      errors.push('measurement.weight_x must be a positive number <= 10000');
    }
    if (m.baseline_p50_ms !== undefined && (typeof m.baseline_p50_ms !== 'number' || m.baseline_p50_ms <= 0 || m.baseline_p50_ms > 5000)) {
      errors.push('measurement.baseline_p50_ms must be a positive number <= 5000');
    }
    checks.push(`benchmark:${m.p50_ms}ms@${hw.resolution}`);
  } else if (sub.kind === 'engine-support') {
    if (!sub.technique_id || !techniques.has(sub.technique_id)) errors.push(`unknown technique_id "${sub.technique_id}"`);
    if (!ENGINES.has(sub.engine)) errors.push(`engine must be one of: ${[...ENGINES].join(', ')}`);
    if (!LEVELS.has(sub.level)) errors.push(`level must be one of: ${[...LEVELS].join(', ')}`);
    if (['builtin', 'official', 'plugin'].includes(sub.level)) {
      if (!sub.evidence?.url || !normUrl(sub.evidence.url)) errors.push('evidence.url required for builtin/official/plugin');
      if (!sub.evidence?.match || sub.evidence.match.length < 3) errors.push('evidence.match symbol/string required');
      if (NETWORK && sub.evidence?.url) {
        const net = await checkUrlReachable(sub.evidence.url, sub.evidence.match);
        if (!net.ok) errors.push(`Docs evidence verification failed: ${net.reason}`);
        else checks.push('docs-evidence:verified');
      }
    }
  } else if (sub.kind === 'field-mark') {
    if (!sub.technique_id || !techniques.has(sub.technique_id)) errors.push(`unknown technique_id "${sub.technique_id}"`);
    if (!sub.observation || sub.observation.length < 20) errors.push('observation (>= 20 chars) required');
    if (!sub.evidence_url && !sub.repro_params) errors.push('must include evidence_url or repro_params');
    if (NETWORK && sub.evidence_url) {
      const net = await checkUrlReachable(sub.evidence_url);
      if (!net.ok) errors.push(`evidence_url check failed: ${net.reason}`);
      else checks.push('evidence-url:verified');
    }
  }

  return {
    file: rel,
    id: sub.id,
    kind: sub.kind,
    ok: errors.length === 0,
    errors,
    warnings,
    checks,
    data: errors.length === 0 ? sub : null,
  };
}

function aggregateBenchmarks(validSubs) {
  const byTech = {};
  for (const r of validSubs) {
    if (r.kind !== 'benchmark' || !r.data) continue;
    const s = r.data;
    const arr = (byTech[s.technique_id] ||= []);
    arr.push({
      id: s.id,
      preset_id: s.preset_id,
      gpu: s.hardware.gpu,
      resolution: s.hardware.resolution,
      p50_ms: Number(s.measurement.p50_ms.toFixed(3)),
      p95_ms: Number(s.measurement.p95_ms.toFixed(3)),
      ...(typeof s.measurement.weight_x === 'number' ? { weight_x: Number(s.measurement.weight_x.toFixed(2)) } : {}),
      ...(typeof s.measurement.baseline_p50_ms === 'number' ? { baseline_p50_ms: Number(s.measurement.baseline_p50_ms.toFixed(4)) } : {}),
      method: s.measurement.method,
      frames: s.measurement.frames,
      contributor: s.contributor.handle,
      contributor_type: s.contributor.type || 'human',
      submitted_at: s.submitted_at,
    });
  }
  return byTech;
}

async function main() {
  const files = FILE ? [path.resolve(FILE)] : listJSON(p('data/submissions'));
  const results = [];
  for (const f of files) results.push(await validateOne(f));

  const passed = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);

  if (WRITE && !FILE) {
    const provenance = {
      verified_at: new Date().toISOString(),
      checked_with_prove: PROVE,
      checked_with_network: NETWORK,
      total: results.length,
      passed: passed.length,
      failed: failed.length,
      items: passed.map((r) => ({ ...r.data, _checks: r.checks, _verified_at: today() })),
    };
    writeJSON(p('data/_provenance/submissions.json'), provenance);
    writeJSON(p('data/_provenance/benchmarks.json'), {
      generated_at: new Date().toISOString(),
      count: passed.filter((r) => r.kind === 'benchmark').length,
      by_technique: aggregateBenchmarks(passed),
    });
  }

  const summary = {
    ok: failed.length === 0,
    total: results.length,
    passed: passed.length,
    failed: failed.length,
    results: results.map(({ data, ...rest }) => rest),
  };

  if (AS_JSON) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`Texel Referee: ${passed.length}/${results.length} submissions passed (${failed.length} failed)`);
    for (const r of results) {
      console.log(`  ${r.ok ? 'PASS' : 'FAIL'} [${r.kind || '?'}] ${r.file}${r.checks.length ? ` (${r.checks.join(', ')})` : ''}`);
      for (const e of r.errors) console.log(`       ✕ ${e}`);
      for (const w of r.warnings) console.log(`       ! ${w}`);
    }
  }
  if (failed.length > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
