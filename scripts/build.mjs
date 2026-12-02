#!/usr/bin/env node
// build.mjs: data/ → dist/. Zero dependencies, no network. Runs on Vercel as the build command.
import fs from 'node:fs';
import path from 'node:path';
import { p, readJSON, writeJSON, listJSON, escapeHtml, keyToFile, privacyViolations } from './lib/util.mjs';
import { classifyTechniqueFidelity, classifyPresetFidelity } from './lib/fidelity.mjs';
import { buildSymptomsIndex, buildCompareIndex } from './lib/diagnostics.mjs';
import { PIPELINE_BLUEPRINTS, SCAFFOLD_ENGINES } from './lib/scaffolds.mjs';
import { buildAllEvolutions } from './lib/evolution.mjs';
import {
  PLAYBOOK_ENGINES, SCENE_ARCHETYPES, UPGRADE_TRAPS, SCENE_AUDIT_CHECKLIST,
  renderEnginePlaybookMd, renderSceneAuditMd, buildSceneRecipe,
} from './lib/playbooks.mjs';
import { md, plain } from './lib/md.mjs';
import { buildIndex } from './lib/bm25.mjs';
import * as pages from './lib/pages.mjs';

const SITE = (process.env.SITE_URL || readJSON(p('site.config.json'), {}).url || 'https://texelatlas.vercel.app').replace(/\/$/, '');
const CONFIG = readJSON(p('site.config.json'), {});
const DIST = p('dist');
const BUILT_AT = new Date().toISOString();

// ------------------------------------------------------------------ load
const taxonomy = readJSON(p('data/taxonomy.json'));
// Display-only author forms (e.g. a middle name shown as an initial). Authority data in data/sources is untouched.
const AUTHOR_DISPLAY = readJSON(p('data/author-display.json'), {});
const sources = new Map();
for (const f of listJSON(p('data/sources'))) {
  const s = readJSON(f);
  if (s.authors) s.authors = s.authors.map((a) => AUTHOR_DISPLAY[a] || a);
  sources.set(s.key, s);
}
const techniques = new Map();
for (const f of listJSON(p('data/techniques'))) { const t = readJSON(f); techniques.set(t.id, t); }
const ideas = new Map();
for (const f of listJSON(p('data/ideas'))) { const i = readJSON(f); if (i.status !== 'rejected') ideas.set(i.id, i); }
const tools = new Map();
for (const f of listJSON(p('data/tools'))) { const tl = readJSON(f); if (tl?.id) tools.set(tl.id, tl); }
const toolsList = [...tools.values()].sort((a, b) => a.name.localeCompare(b.name));
const toolPipelinesDoc = readJSON(p('data/tool-pipelines.json'), { pipelines: [] });
const toolPipelines = Array.isArray(toolPipelinesDoc) ? toolPipelinesDoc : (toolPipelinesDoc?.pipelines || []);
const texelBenchChallenges = readJSON(p('data/bench/challenges.json'), { challenges: [] });
const texelBenchRuns = listJSON(p('data/bench/runs')).map((f) => readJSON(f));
const texelBenchCanaries = readJSON(p('data/bench/canaries-report.json'), null);
const texelBench = { ...texelBenchChallenges, runs: texelBenchRuns, canaries_report: texelBenchCanaries };
const presetProofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
const lineage = readJSON(p('data/_provenance/lineage.json'), { edges: [] });
const related = readJSON(p('site/rag/related.json'), {});
const verifyReport = readJSON(p('data/_provenance/verify-report.json'), { summary: {} });
const ogManifest = readJSON(p('data/_provenance/og-manifest.json'), {});
const support = readJSON(p('data/_provenance/support.json'), {});
const illustrations = readJSON(p('data/_provenance/illustrations.json'), {});
const submissions = readJSON(p('data/_provenance/submissions.json'), { items: [] });
const benchmarks = readJSON(p('data/_provenance/benchmarks.json'), { count: 0, by_technique: {} });
const COLAB_BENCH_URL = 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb';
const gpuWeights = readJSON(p('data/_provenance/gpu-weights.json'), { count: 0, baseline: null, hardware: null, methodology: null, by_technique: {} });
const gpuWeightsL4 = readJSON(p('data/_provenance/gpu-weights-l4.json'), null);
const gpuWeightsA100 = readJSON(p('data/_provenance/gpu-weights-a100.json'), null);
const gpuWeightsComparison = readJSON(p('data/_provenance/gpu-weights-comparison.json'), null);
const crossGpuWeights = readJSON(p('data/_provenance/gpu-weights-crosses.json'), null);
const fidelityCache = new Map();
function fidelityOf(id, preferredPresetId = null) {
  const key = `${id}::${preferredPresetId || ''}`;
  if (fidelityCache.has(key)) return fidelityCache.get(key);
  const t = techniques.get(id);
  const info = t ? classifyTechniqueFidelity(t, preferredPresetId) : {
    preset_id: null, execution_fidelity: 'none', label: 'No Live Specimen', benchmark_eligible: false, budget_eligible: false, reason: 'Unknown technique', glsl: null,
  };
  fidelityCache.set(key, info);
  return info;
}
function gpuWeightOf(id) {
  const row = gpuWeights?.by_technique?.[id];
  if (!row) return null;
  const fid = fidelityOf(id, row.preset_id || null);
  const l4 = gpuWeightsL4?.by_technique?.[id] || null;
  const a100 = gpuWeightsA100?.by_technique?.[id] || null;
  const l4Ok = l4 && Number.isFinite(l4.p50_ms) && Number.isFinite(l4.weight_x);
  const a100Ok = a100 && Number.isFinite(a100.p50_ms) && Number.isFinite(a100.weight_x);
  return {
    weight_x: row.weight_x,
    tier: row.tier,
    p50_ms: row.p50_ms,
    p95_ms: row.p95_ms,
    baseline_p50_ms: gpuWeights.baseline?.p50_ms ?? null,
    gpu: gpuWeights.hardware?.gpu || 'NVIDIA T4',
    resolution: gpuWeights.hardware?.resolution || '1920x1080',
    method: row.method || 'opengl-timer-query',
    frames: row.frames || 40,
    preset_id: row.preset_id,
    execution_fidelity: fid.execution_fidelity,
    fidelity_label: fid.label,
    benchmark_eligible: fid.benchmark_eligible,
    generated_at: gpuWeights.generated_at || null,
    ...(l4Ok ? {
      l4: {
        weight_x: l4.weight_x,
        tier: l4.tier,
        p50_ms: l4.p50_ms,
        p95_ms: l4.p95_ms ?? null,
        speedup_x: row.p50_ms > 0 && l4.p50_ms > 0 ? Number((row.p50_ms / l4.p50_ms).toFixed(2)) : null,
        gpu: gpuWeightsL4.hardware?.gpu || 'NVIDIA L4',
        resolution: gpuWeightsL4.hardware?.resolution || '1920x1080',
        baseline_p50_ms: gpuWeightsL4.baseline?.p50_ms ?? null,
      },
    } : {}),
    ...(a100Ok ? {
      a100: {
        weight_x: a100.weight_x,
        tier: a100.tier,
        p50_ms: a100.p50_ms,
        p95_ms: a100.p95_ms ?? null,
        speedup_x: row.p50_ms > 0 && a100.p50_ms > 0 ? Number((row.p50_ms / a100.p50_ms).toFixed(2)) : null,
        gpu: gpuWeightsA100.hardware?.gpu || 'NVIDIA A100',
        resolution: gpuWeightsA100.hardware?.resolution || '1920x1080',
        baseline_p50_ms: gpuWeightsA100.baseline?.p50_ms ?? null,
      },
    } : {}),
  };
}
function crossGpuWeightOf(ideaId) {
  const row = crossGpuWeights?.by_idea?.[ideaId];
  if (!row) return null;
  return {
    submission_id: row.submission_id || null,
    preset_id: row.preset_id || null,
    weight_x: row.weight_x,
    tier: row.tier,
    p50_ms: row.p50_ms,
    p95_ms: row.p95_ms ?? null,
    ...(Number.isFinite(row.l4_weight_x) ? { l4_weight_x: row.l4_weight_x } : {}),
    ...(Number.isFinite(row.l4_p50_ms) ? { l4_p50_ms: row.l4_p50_ms } : {}),
    gpu: crossGpuWeights.hardware?.gpu || 'NVIDIA T4',
    resolution: crossGpuWeights.hardware?.resolution || '1920x1080',
    baseline_p50_ms: crossGpuWeights.baseline_p50_ms ?? null,
  };
}
const SOLVES = Object.assign({}, ...listJSON(p('data/enrich')).filter((f) => path.basename(f).startsWith('solves')).map((f) => readJSON(f)));
const ENGINE_LABEL = { threejs: 'three.js', babylonjs: 'Babylon.js', godot: 'Godot', unity: 'Unity', unreal: 'Unreal Engine', blender: 'Blender', webgpu: 'WebGPU', metal: 'Metal' };
const supportText = (id) => Object.entries(support).map(([eng, e]) => [eng, e.cells?.[id]]).filter(([, c]) => c && ['builtin', 'official', 'plugin'].includes(c.level)).map(([eng, c]) => `${ENGINE_LABEL[eng] || eng} ${c.level === 'builtin' ? 'built in' : c.level}${c.how ? ` (${c.how})` : ''}`).join('; ');

const domains = taxonomy.domains.map((d) => ({ ...d, techniques: [...techniques.values()].filter((t) => t.domain === d.id).sort((a, b) => a.title.localeCompare(b.title)) }));
const domainById = new Map(domains.map((d) => [d.id, d]));

// derived: reverse edges, lineage, ideas per technique
for (const t of techniques.values()) { t._usedIn = []; t._extendedBy = []; t._supersededBy = []; t._ideas = []; t._tools = []; t.solves = SOLVES[t.id] || []; }
for (const t of techniques.values()) {
  for (const id of t.extends || []) techniques.get(id)?._extendedBy.push(t.id);
  for (const id of t.supersedes || []) techniques.get(id)?._supersededBy.push(t.id);
}
for (const e of lineage.edges || []) {
  // citation-graph edges: {from, to, kind:'cites', via:[sourceKey,sourceKey]}
  const a = techniques.get(e.from), b = techniques.get(e.to);
  if (a && b) { (a._cites ||= []).push(e); (b._citedBy ||= []).push(e); }
}
for (const i of ideas.values()) for (const id of i.techniques) techniques.get(id)?._ideas.push(i.id);
for (const tl of toolsList) for (const id of tl.techniques || []) techniques.get(id)?._tools.push(tl.id);

// ------------------------------------------------------------------ citations
function authorsShort(a = []) {
  if (!a.length) return '';
  const hasEtAl = (n) => /\bet\s+al\.?$/i.test(n.trim());
  const last = (n) => n.replace(/\s+et\s+al\.?$/i, '').trim().split(/\s+/).slice(-1)[0];
  if (a.length === 1) return hasEtAl(a[0]) ? `${last(a[0])} et al.` : last(a[0]);
  if (a.length === 2) return `${last(a[0])} & ${last(a[1])}`;
  return `${last(a[0])} et al.`;
}
export function authority(t) {
  // "Sannikov, 2023": taxonomic-authority style from the first primary source
  const prim = t.sources.find((s) => s.role === 'primary');
  const s = prim && sources.get(prim.key);
  if (!s) return null;
  const who = s.type === 'code' ? s.ids?.repo?.split('/')[0] : authorsShort(s.authors);
  // the year must belong to the same source as the authors: never borrow the technique's year
  return [who, s.year].filter(Boolean).join(', ');
}
function citeText(s) {
  const a = s.authors?.length ? s.authors.join(', ') : '';
  return [a, s.year ? `(${s.year})` : '', s.title ? `${s.title}.` : '', s.venue && s.venue !== 'GitHub' ? `${s.venue}.` : '', s.url].filter(Boolean).join(' ');
}
const usedKeys = new Set();
function bibKey(s) {
  const first = (s.authors?.[0] || s.ids?.repo?.split('/')[0] || 'anon').split(/\s+/).slice(-1)[0].toLowerCase().replace(/[^a-z]/g, '') || 'anon';
  const word = (s.title || '').toLowerCase().split(/[^a-z0-9]+/).find((w) => w.length > 3 && !['with', 'from', 'that', 'this', 'real', 'time'].includes(w)) || 'item';
  let k = `${first}${s.year || ''}${word}`, n = 1;
  while (usedKeys.has(k) && s.__bib !== k) k = `${first}${s.year || ''}${word}${String.fromCharCode(97 + n++)}`;
  usedKeys.add(k); s.__bib = k;
  return k;
}
function bibtex(s) {
  const k = s.__bib || bibKey(s);
  const esc = (v) => String(v).replace(/([{}])/g, '\\$1');
  const f = [];
  const add = (name, v) => { if (v) f.push(`  ${name} = {${esc(v)}}`); };
  let type = 'misc';
  const csl = s.extra?.csl_type || '';
  if (s.type === 'paper' && /journal/.test(csl)) type = 'article';
  else if (s.type === 'paper' && /proceedings|paper-conference/.test(csl)) type = 'inproceedings';
  else if (s.type === 'book') type = 'book';
  else if (s.type === 'chapter') type = 'incollection';
  add('title', s.title);
  add('author', (s.authors || []).join(' and '));
  add('year', s.year);
  if (type === 'article') add('journal', s.venue);
  else if (type === 'inproceedings' || type === 'incollection') add('booktitle', s.venue);
  else if (s.type !== 'code') add('howpublished', s.venue);
  if (s.ids?.doi) add('doi', s.ids.doi);
  if (s.ids?.arxiv) { add('eprint', s.ids.arxiv); add('archivePrefix', 'arXiv'); }
  add('url', s.url);
  if (s.type === 'code') { add('howpublished', `GitHub repository ${s.ids?.repo}`); add('note', s.license ? `License: ${s.license}` : 'No license declared'); }
  add('urldate', s.checked_at?.slice(0, 10));
  return `@${type}{${k},\n${f.join(',\n')}\n}`;
}
for (const s of sources.values()) bibKey(s);

// ------------------------------------------------------------------ presets
function presetStatus(pr) {
  const proof = presetProofs[pr.id];
  if (pr.runtime === 'json-params') return { kind: 'parameter', label: 'parameter preset', ok: true, proof: null };
  if (pr.runtime === 'webgpu-wgsl') return proof?.ok ? { kind: 'rendered', label: `rendered ${proof.checked_at.slice(0, 10)}`, ok: true, proof } : { kind: 'wgsl', label: 'WebGPU WGSL runtime', ok: true, proof: null };
  if (!proof) return { kind: 'unproven', label: 'not yet rendered', ok: false, proof: null };
  return proof.ok ? { kind: 'rendered', label: `rendered ${proof.checked_at.slice(0, 10)}`, ok: true, proof } : { kind: 'failed', label: 'failed render proof', ok: false, proof };
}

// ------------------------------------------------------------------ choose layer
const COST_RANK = { cheap: 0, medium: 1, heavy: 2, offline: 3 };
const idsToTitles = (txt = '') => String(txt)
  .replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id, l) => l || techniques.get(id)?.title || id)
  .replace(/`([a-z0-9-]+)`/g, (m, id) => techniques.get(id)?.title || id)
  .replace(/\b([a-z0-9]+(?:-[a-z0-9]+)+)\b/g, (m) => techniques.get(m)?.title || m);
function chooseTable() {
  return [...techniques.values()].map((t) => {
    const l4 = gpuWeightsL4?.by_technique?.[t.id] || null;
    const a100 = gpuWeightsA100?.by_technique?.[t.id] || null;
    const gw = gpuWeightOf(t.id);
    const fid = fidelityOf(t.id, gw?.preset_id || null);
    return {
      id: t.id, title: t.title, domain: t.domain, stage: t.stage, realtime: t.realtime, platforms: t.platforms || [],
      cost: t.cost?.class || null, style: t.style, dynamic: t.dynamic, inputs: t.inputs, outputs: t.outputs,
      authority: authority(t), url: `${SITE}/t/${t.id}/`,
      support: Object.fromEntries(Object.entries(support).map(([eng, e]) => [eng, e.cells?.[t.id]?.level || 'unknown'])),
      support_how: Object.fromEntries(Object.entries(support).map(([eng, e]) => [eng, e.cells?.[t.id]?.how || '']).filter(([, h]) => h)),
      tools: t._tools || [],
      live: (t.presets || []).some((pr) => ['glsl-fragment', 'three-material', 'three-tonemap', 'webgpu-wgsl'].includes(pr.runtime)),
      has_wgsl: (t.presets || []).some((pr) => pr.runtime === 'webgpu-wgsl' && pr.code),
      presets_rendered: (t.presets || []).filter((pr) => presetProofs[pr.id]?.ok).length,
      execution_fidelity: fid.execution_fidelity,
      benchmark_eligible: fid.benchmark_eligible,
      gpu_weight: gw,
      l4_p50_ms: Number.isFinite(l4?.p50_ms) ? l4.p50_ms : null,
      l4_weight_x: Number.isFinite(l4?.weight_x) ? l4.weight_x : null,
      a100_p50_ms: Number.isFinite(a100?.p50_ms) ? a100.p50_ms : null,
      a100_weight_x: Number.isFinite(a100?.weight_x) ? a100.weight_x : null,
      trade_offs: plain(idsToTitles(t.when_to_use)).slice(0, 400),
    };
  });
}

// ------------------------------------------------------------------ markdown mirror
const linkIds = (txt = '') => String(txt)
  .replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id, l) => `[${l || techniques.get(id)?.title || id}](${SITE}/t/${id}.md)`)
  .replace(/`([a-z0-9-]+)`/g, (m, id) => techniques.has(id) ? `[${techniques.get(id).title}](${SITE}/t/${id}.md)` : m);
function techniqueMarkdown(t) {
  const fm = {
    id: t.id, title: t.title, aliases: t.aliases, domain: t.domain, stage: t.stage, realtime: t.realtime,
    platforms: t.platforms, year_introduced: t.year_introduced, inputs: t.inputs, outputs: t.outputs,
    style: t.style, dynamic: t.dynamic, cost: t.cost?.class || null, authority: authority(t),
    url: `${SITE}/t/${t.id}/`, sources_verified_at: t.provenance?.sources_verified_at?.slice(0, 10),
  };
  const yaml = Object.entries(fm).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : JSON.stringify(v)}`).join('\n');
  const L = [`---\n${yaml}\n---`, `# ${t.title}${authority(t) ? ` (${authority(t)})` : ''}`, '', `> ${t.summary}`, ''];
  if (t.solves?.length) L.push('## Reach for it when', '', ...t.solves.map((x) => `- ${x}`), '');
  L.push('## How it works', '', linkIds(t.how_it_works), '');
  L.push('## When to use it', '', linkIds(t.when_to_use), '');
  const gw = gpuWeightOf(t.id);
  if (t.cost || gw) {
    const gwLines = [];
    if (gw) {
      gwLines.push(`Measured GPU Weight: ${gw.weight_x}× baseline (${gw.tier}) — ${gw.p50_ms} ms median / ${gw.p95_ms} ms p95 on ${gw.gpu} @ ${gw.resolution} (${gw.method}).`);
      if (gw.l4) gwLines.push(`Ada L4 scaling: ${gw.l4.weight_x}× baseline (${gw.l4.tier}) — ${gw.l4.p50_ms} ms median${gw.l4.speedup_x ? ` (${gw.l4.speedup_x}× faster on L4)` : ''}.`);
      if (gw.a100) gwLines.push(`Ampere A100 scaling: ${gw.a100.weight_x}× baseline (${gw.a100.tier}) — ${gw.a100.p50_ms} ms median${gw.a100.speedup_x ? ` (${gw.a100.speedup_x}× faster on A100)` : ''}.`);
    }
    L.push('## Cost', '', ...(t.cost ? [`${t.cost.class}${t.cost.notes ? ` — ${t.cost.notes}` : ''}`] : []), ...gwLines, '');
  }
  if (t.failure_modes?.length) L.push('## Failure modes', '', ...t.failure_modes.map((f) => `- ${f}`), '');
  const sup = Object.entries(support).map(([eng, e]) => [eng, e.cells?.[t.id]]).filter(([, c]) => c && ['builtin', 'official', 'plugin'].includes(c.level));
  if (sup.length) L.push('## Engine support', '', ...sup.map(([eng, c]) => `- ${eng}: ${c.level}${c.how ? ` — \`${c.how}\`` : ''}${c.evidence ? ` (evidence: ${c.evidence.url}, checked ${c.evidence.checked_at.slice(0, 10)})` : ''}${c.note ? ` — ${c.note}` : ''}`), '');
  L.push('## Dataflow', '', `- Inputs: ${t.inputs.join(', ') || '—'}`, `- Outputs: ${t.outputs.join(', ') || '—'}`, `- Platforms: ${t.platforms.join(', ') || '—'}`, '');
  if (t.presets?.length) {
    L.push('## Presets', '');
    for (const pr of t.presets) {
      const st = presetStatus(pr);
      L.push(`### ${pr.title} (${pr.runtime}; ${st.label})`, '');
      if (pr.params && Object.keys(pr.params).length) L.push('```json', JSON.stringify(pr.params, null, 2), '```', '');
      if (pr.code) L.push(pr.runtime === 'webgpu-wgsl' ? '```wgsl' : '```glsl', pr.code, '```', '');
      L.push(`Attribution: ${pr.license_note || 'written for this index'}${pr.basis && pr.basis !== 'original' ? `; basis: ${pr.basis}` : ''}`, '');
    }
  }
  const lin = [...(t.extends || []).map((id) => `extends ${id}`), ...(t.supersedes || []).map((id) => `supersedes ${id}`), ...t._extendedBy.map((id) => `extended by ${id}`), ...t._supersededBy.map((id) => `superseded by ${id}`)];
  if (lin.length) L.push('## Lineage', '', ...lin.map((l) => `- ${l.replace(/(\S+)$/, (id) => `[${techniques.get(id)?.title || id}](${SITE}/t/${id}.md)`)}`), '');
  if (t.combines_with?.length) L.push('## Combines with', '', ...t.combines_with.map((c) => `- [${techniques.get(c.id)?.title || c.id}](${SITE}/t/${c.id}.md): ${c.why}`), '');
  if (t._ideas.length) L.push('## Combination ideas', '', ...t._ideas.map((id) => `- [${ideas.get(id).title}](${SITE}/ideas/${id}/)`), '');
  L.push('## Sources', '');
  t.sources.forEach((ref, i) => {
    const s = sources.get(ref.key); if (!s) return;
    L.push(`${i + 1}. [${ref.role}] ${citeText(s)}${s.license ? ` License: ${s.license}.` : ''} (verified via ${s.provenance?.url?.authority} on ${s.checked_at?.slice(0, 10)})`);
  });
  L.push('', '## Cite this entry', '', `${CONFIG.name || '3D Technique Index'}. "${t.title}." ${SITE}/t/${t.id}/ (accessed ${BUILT_AT.slice(0, 10)}).`, '');
  return L.join('\n');
}

// ------------------------------------------------------------------ RAG chunks (consumed by embed.mjs)
export function chunksFor(t) {
  const head = `${t.title}${authority(t) ? ` (${authority(t)})` : ''}. ${domainById.get(t.domain)?.title}.`;
  const cite = t.sources.filter((s) => s.role === 'primary').map((s) => s.key);
  const base = { technique: t.id, url: `${SITE}/t/${t.id}/`, md: `${SITE}/t/${t.id}.md`, citations: cite };
  const out = [
    { ...base, id: `${t.id}#summary`, heading: 'Summary', text: `${head} ${t.summary} Aliases: ${(t.aliases || []).join(', ')}. Stage: ${t.stage}; ${t.realtime}; platforms: ${t.platforms.join(', ')}; inputs: ${t.inputs.join(', ')}; outputs: ${t.outputs.join(', ')}.` },
    ...(t.solves?.length ? [{ ...base, id: `${t.id}#solves`, heading: 'Reach for it when', text: `${head} Reach for it when: ${t.solves.join('; ')}.` }] : []),
    ...(supportText(t.id) ? [{ ...base, id: `${t.id}#engines`, heading: 'Engine support', text: `${head} Out of the box in: ${supportText(t.id)}.` }] : []),
    { ...base, id: `${t.id}#how`, heading: 'How it works', text: `${head} ${plain(t.how_it_works)}` },
    { ...base, id: `${t.id}#when`, heading: 'When to use it', text: `${head} ${plain(t.when_to_use)} Cost: ${t.cost?.class || 'unknown'}. ${t.cost?.notes || ''} Failure modes: ${(t.failure_modes || []).join('; ')}.` },
  ];
  if (t.presets?.length) out.push({ ...base, id: `${t.id}#presets`, heading: 'Presets', text: `${head} Presets: ${t.presets.map((pr) => `${pr.title} (${pr.runtime}) ${JSON.stringify(pr.params || {})}`).join('; ')}` });
  return out;
}
function ideaChunk(i) {
  return { id: `idea:${i.id}#summary`, idea: i.id, heading: 'Combination idea', url: `${SITE}/ideas/${i.id}/`, citations: (i.prior_art || []).map((x) => x.key).filter(Boolean),
    text: `Combination idea: ${i.title}. Techniques: ${i.techniques.map((id) => techniques.get(id)?.title || id).join(' × ')}. ${i.premise} Dataflow: ${plain(i.dataflow || '')}` };
}

// ------------------------------------------------------------------ emit
function out(rel, content) {
  const f = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, ent.name), b = path.join(dst, ent.name);
    if (ent.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copyDir(a, b); } else fs.copyFileSync(a, b);
  }
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  fs.mkdirSync(DIST, { recursive: true });
  copyDir(p('site'), DIST);
  out('js/scaffolds.js', fs.readFileSync(p('scripts/lib/scaffolds.mjs'), 'utf8'));

  const plateNumbers = new Map();
  let plate = 0;
  for (const d of domains) for (const t of d.techniques) if ((t.presets || []).some((pr) => presetProofs[pr.id]?.ok)) plateNumbers.set(t.id, ++plate);
  const ctx = {
    plateNumbers, support, lineage, illustrations, submissions, benchmarks, gpuWeights, gpuWeightsL4, gpuWeightsA100, gpuWeightsComparison, gpuWeightOf, fidelityOf, crossGpuWeights, crossGpuWeightOf, COLAB_BENCH_URL, tools, toolsList, toolPipelines, texelBench, ogManifest,
    SITE, CONFIG, BUILT_AT, taxonomy, domains, domainById, techniques, sources, ideas, presetProofs, related, verifyReport,
    md: (s) => md(s, { techniques }), plain, authority, citeText, bibtex, presetStatus, chooseTable, escapeHtml,
  };
  ctx.symptomsIndex = buildSymptomsIndex(ctx);
  ctx.compareIndex = buildCompareIndex(ctx);
  ctx.evolutionIndex = buildAllEvolutions(ctx);

  // ---- HTML
  out('index.html', pages.home(ctx));
  for (const d of domains) out(`f/${d.id}/index.html`, pages.family(ctx, d));
  for (const t of techniques.values()) out(`t/${t.id}/index.html`, pages.technique(ctx, t));
  out('ideas/index.html', pages.ideasIndex(ctx));
  for (const i of ideas.values()) out(`ideas/${i.id}/index.html`, pages.idea(ctx, i));
  out('studio/index.html', pages.studio(ctx));
  out('benchmarks/index.html', pages.benchmarksPage(ctx));
  out('bench/index.html', pages.texelBenchPage(ctx));
  out('diagnose/index.html', pages.diagnosePage(ctx));
  out('compare/index.html', pages.comparePage(ctx));
  out('tools/index.html', pages.toolsPage(ctx));
  out('choose/index.html', pages.choose(ctx));
  out('index/index.html', pages.azIndex(ctx));
  out('sources/index.html', pages.sourcesPage(ctx));
  out('about/index.html', pages.about(ctx));
  out('for-agents/index.html', pages.forAgents(ctx));
  out('404.html', pages.notFound(ctx));

  // ---- machine endpoints
  const idx = [...techniques.values()].map((t) => {
    const fid = fidelityOf(t.id);
    return {
      id: t.id, title: t.title, aliases: t.aliases, authority: authority(t), domain: t.domain, stage: t.stage, realtime: t.realtime,
      platforms: t.platforms, year_introduced: t.year_introduced, summary: t.summary,
      execution_fidelity: fid.execution_fidelity, benchmark_eligible: fid.benchmark_eligible,
      url: `${SITE}/t/${t.id}/`, md: `${SITE}/t/${t.id}.md`, json: `${SITE}/api/v1/t/${t.id}.json`,
    };
  });
  out('api/v1/index.json', JSON.stringify({ name: CONFIG.name, url: SITE, built_at: BUILT_AT, count: idx.length, techniques: idx }));
  out('api/v1/taxonomy.json', JSON.stringify(taxonomy));
  out('api/v1/choose.json', JSON.stringify({
    built_at: BUILT_AT,
    help: `${SITE}/for-agents/#choose`,
    cost_rank: COST_RANK,
    has_l4: Boolean(gpuWeightsL4 && Object.keys(gpuWeightsL4.by_technique || {}).length > 0),
    has_a100: Boolean(gpuWeightsA100 && Object.keys(gpuWeightsA100.by_technique || {}).length > 0),
    blueprints: PIPELINE_BLUEPRINTS,
    scaffold_engines: SCAFFOLD_ENGINES,
    rows: chooseTable(),
  }));
  out('api/v1/ideas.json', JSON.stringify([...ideas.values()].map((i) => ({ ...i, url: `${SITE}/ideas/${i.id}/` }))));
  const edges = [];
  for (const t of techniques.values()) {
    for (const id of t.extends || []) edges.push({ from: t.id, to: id, kind: 'extends' });
    for (const id of t.supersedes || []) edges.push({ from: t.id, to: id, kind: 'supersedes' });
    for (const c of t.combines_with || []) edges.push({ from: t.id, to: c.id, kind: 'combines_with', why: c.why });
    for (const id of t.related || []) edges.push({ from: t.id, to: id, kind: 'related' });
  }
  for (const e of lineage.edges || []) edges.push({ ...e });
  out('api/v1/graph.json', JSON.stringify({ nodes: idx.map(({ id, title, domain, stage }) => ({ id, title, domain, stage })), edges }));
  for (const t of techniques.values()) {
    const gw = gpuWeightOf(t.id);
    const fid = fidelityOf(t.id, gw?.preset_id || null);
    const full = {
      ...t,
      authority: authority(t),
      url: `${SITE}/t/${t.id}/`,
      execution_fidelity: fid.execution_fidelity,
      fidelity_label: fid.label,
      benchmark_eligible: fid.benchmark_eligible,
      ...(gw ? { gpu_weight: gw } : {}),
      sources: t.sources.map((r) => ({ role: r.role, ...sources.get(r.key) })),
      presets: t.presets.map((pr) => ({ ...pr, execution_fidelity: classifyPresetFidelity(t, pr).execution_fidelity, proof: presetStatus(pr) })),
    };
    for (const k of Object.keys(full)) if (k.startsWith('_')) delete full[k];
    out(`api/v1/t/${t.id}.json`, JSON.stringify(full, null, 1));
    out(`t/${t.id}.md`, techniqueMarkdown(t));
  }
  out('api/v1/sources.json', JSON.stringify([...sources.values()]));
  out('api/v1/support.json', JSON.stringify({ built_at: BUILT_AT, levels: ['builtin', 'official', 'plugin', 'none', 'n/a'], engines: support }));
  out('api/v1/tools.json', JSON.stringify({ built_at: BUILT_AT, count: toolsList.length, tools: toolsList, pipelines: toolPipelines }));
  out('api/v1/symptoms.json', JSON.stringify({
    ...ctx.symptomsIndex,
    archetypes: ctx.symptomsIndex.archetypes.map(({ svg, ...rest }) => rest),
  }));
  out('api/v1/compare-index.json', JSON.stringify(ctx.compareIndex));
  out('api/v1/evolution.json', JSON.stringify(ctx.evolutionIndex));
  const gwWithFidelity = Object.fromEntries(
    Object.entries(gpuWeights.by_technique || {}).map(([id, row]) => {
      const fid = fidelityOf(id, row.preset_id || null);
      return [id, { ...row, execution_fidelity: fid.execution_fidelity, benchmark_eligible: fid.benchmark_eligible }];
    })
  );
  const fidelityBreakdown = Object.values(gwWithFidelity).reduce((acc, r) => {
    acc[r.execution_fidelity] = (acc[r.execution_fidelity] || 0) + 1;
    return acc;
  }, {});
  out('api/v1/benchmarks.json', JSON.stringify({
    built_at: BUILT_AT,
    colab_notebook: COLAB_BENCH_URL,
    standardized_gpu_weights: {
      count: gpuWeights.count || 0,
      verified_shader_count: Object.values(gwWithFidelity).filter((r) => r.benchmark_eligible).length,
      fidelity_breakdown: fidelityBreakdown,
      generated_at: gpuWeights.generated_at || null,
      hardware: gpuWeights.hardware || null,
      baseline: gpuWeights.baseline || null,
      methodology: gpuWeights.methodology || null,
      by_technique: gwWithFidelity,
    },
    ...(gpuWeightsComparison ? { cross_architecture_comparison: gpuWeightsComparison } : {}),
    ...benchmarks,
  }));
  const arenaProofs = (submissions.items || []).filter((s) => s.kind === 'cross-proof').map((s) => {
    const gw = crossGpuWeightOf(s.idea_id);
    return gw ? { ...s, gpu_weight: gw } : s;
  });
  const openCrosses = [...ideas.values()].filter((i) => i.status === 'untested' && !arenaProofs.some((p) => p.idea_id === i.id)).map((i) => ({ id: i.id, title: i.title, techniques: i.techniques, difficulty: i.difficulty, budget: i.budget, url: `${SITE}/ideas/${i.id}/`, studio_url: `${SITE}/studio/#idea=${i.id}&nodes=${i.techniques.join(',')}` }));
  out('api/v1/arena.json', JSON.stringify({ built_at: BUILT_AT, verified_submissions: submissions.items?.length || 0, reproduced_crosses: arenaProofs.filter((p) => p.status === 'reproduced' || p.status === 'pareto-leader').length, open_cross_bounties: openCrosses.length, proofs: arenaProofs, open_bounties: openCrosses }));
  if (fs.existsSync(p('data/SKILL.template.md'))) out('for-agents/SKILL.md', fs.readFileSync(p('data/SKILL.template.md'), 'utf8').replaceAll('{{SITE}}', SITE).replaceAll('{{NAME}}', CONFIG.name || '3D Technique Index'));
  for (const pe of PLAYBOOK_ENGINES) {
    out(`guides/${pe.id}.md`, renderEnginePlaybookMd(ctx, pe.id));
  }
  out('guides/scene-audit.md', renderSceneAuditMd(ctx));
  out('api/v1/playbooks.json', JSON.stringify({
    built_at: BUILT_AT,
    engines: PLAYBOOK_ENGINES.map((e) => ({ ...e, guide_url: `${SITE}/guides/${e.id}.md` })),
    archetypes: SCENE_ARCHETYPES,
    upgrade_traps: UPGRADE_TRAPS,
    scene_audit_checklist: SCENE_AUDIT_CHECKLIST,
    scene_audit_url: `${SITE}/guides/scene-audit.md`,
    skill_url: `${SITE}/for-agents/SKILL.md`,
    sample_recipes: Object.fromEntries(
      PLAYBOOK_ENGINES.map((e) => [e.id, buildSceneRecipe({ engine: e.id, archetype: 'outdoor-architecture', support, techniquesMap: techniques, gpuWeights })])
    ),
  }));
  out('api/v1/bench.json', JSON.stringify({
    built_at: BUILT_AT,
    url: `${SITE}/bench/`,
    ...texelBench,
  }));
  out('refs.bib', [...sources.values()].map(bibtex).join('\n\n') + '\n');

  // llms.txt (llmstxt.org): H1, blockquote summary, imperative Agent Bootloader at top, inline engine+cost badges
  const llmsTags = (t) => {
    const sup = Object.entries(support)
      .map(([eng, e]) => [eng, e.cells?.[t.id]?.level])
      .filter(([, lv]) => lv && ['builtin', 'official', 'plugin'].includes(lv))
      .map(([eng, lv]) => `${eng}:${lv}`);
    const gw = gpuWeightOf(t.id);
    const cost = Number.isFinite(gw?.p50_ms) ? `${gw.p50_ms}ms` : (t.cost?.class || null);
    const parts = [...sup, ...(cost ? [cost] : [])];
    return parts.length ? ` [${parts.join(', ')}]` : '';
  };
  const L = [
    `# ${CONFIG.name || '3D Technique Index'}: ${CONFIG.subtitle || ''}`,
    '',
    `> ${CONFIG.tagline || 'A verified index of 3D graphics techniques with papers, code, presets and combination ideas.'} Every author, year, venue, license and link was returned by an authority (arXiv, Crossref, doi.org, GitHub or HTTP + Wayback) on a recorded date. License: ${CONFIG.license?.name || 'see /about/'} for Texel's own text and data; cite the original authors.`,
    '',
    `## Agent Quickstart (Read First — Before Writing Any 3D Code)`,
    '',
    `Do NOT stop at grepping 3–4 titles from this file. Follow the 3-phase Look-Dev Director workflow:`,
    `- **Step 1 — Fetch your compact Engine Playbook (~12–20 KB, never truncates):** ${PLAYBOOK_ENGINES.map((e) => `[${e.label}](${SITE}/guides/${e.id}.md)`).join(' · ')}`,
    `- **Step 2 — Follow the 3-Phase 3D Look-Dev Skill:** [SKILL.md](${SITE}/for-agents/SKILL.md) — pick 1 verified technique per stage (Environment/IBL, Shadows, AO, Surface BRDF/Micro-Detail, Reflections/Volumes, Post/Tonemap/AA), then fetch \`${SITE}/t/<id>.md\` for exact switches, equations, and failure modes.`,
    `- **Step 3 — Run the 8-Point Screenshot Visual Audit:** [scene-audit.md](${SITE}/guides/scene-audit.md) + [Visual Symptom Diagnostics](${SITE}/api/v1/symptoms.json) after your first build to catch flat materials, blurry shadows, missing AO, UV tiling, or clipped highlights, and iterate at least once.`,
    `- **MCP Server (14 tools, 1-call recipes):** \`npx -y texelatlas-mcp\` — call \`texel_scene_recipe\`, \`texel_diagnose\`, \`texel_compare\`, \`texel_budget_plan\`, \`texel_pipeline_scaffold\`, \`texel_search\`.`,
    `- **Machine Endpoints:** [playbooks.json](${SITE}/api/v1/playbooks.json) · [bench.json](${SITE}/api/v1/bench.json) · [choose.json](${SITE}/api/v1/choose.json) · [symptoms.json](${SITE}/api/v1/symptoms.json) · [compare-index.json](${SITE}/api/v1/compare-index.json) · [evolution.json](${SITE}/api/v1/evolution.json) · [benchmarks.json](${SITE}/api/v1/benchmarks.json) · [RAG manifest](${SITE}/rag/manifest.json) · [BibTeX](${SITE}/refs.bib).`,
    '',
  ];
  for (const d of domains) {
    if (!d.techniques.length) continue;
    L.push(`## ${d.title}`, '');
    for (const t of d.techniques) L.push(`- [${t.title}](${SITE}/t/${t.id}.md)${llmsTags(t)}: ${t.summary}`);
    L.push('');
  }
  if (ideas.size) { L.push('## Combination ideas', ''); for (const i of ideas.values()) L.push(`- [${i.title}](${SITE}/ideas/${i.id}/): ${i.premise}`); L.push(''); }
  if (toolsList.length) { L.push('## Tools & Hosted Runners', ''); for (const tl of toolsList) L.push(`- [${tl.name}](${tl.url}) (${(tl.access || []).join(', ')}): ${tl.summary}`); L.push(`- [Full tools catalog (JSON)](${SITE}/api/v1/tools.json)`, ''); }
  L.push(
    '## Optional & Participate',
    '',
    `- [Full corpus as one markdown file](${SITE}/llms-full.txt)`,
    `- [All sources (JSON)](${SITE}/api/v1/sources.json)`,
    `- [About the verification method](${SITE}/about/)`,
    `- [Submit measured GPU benchmarks or Arena cross proofs](${SITE}/api/v1/benchmarks.json): Open a PR adding \`data/submissions/<id>.json\` to https://github.com/wrong-nebula/texelatlas (validated automatically by the CI Referee).`,
    ''
  );
  out('llms.txt', L.join('\n'));
  out('llms-full.txt', [L[0], '', L[2], '', ...[...techniques.values()].map(techniqueMarkdown)].join('\n\n'));

  // search index (BM25) for the browser
  const synonyms = taxonomy.synonyms;
  const docs = [...techniques.values()].map((t) => ({
    id: t.id,
    fields: [
      { text: `${t.title} ${(t.aliases || []).join(' ')}`, weight: 6 },
      { text: `${authority(t) || ''} ${domainById.get(t.domain)?.title} ${t.subdomain || ''} ${t.stage}`, weight: 2 },
      { text: t.summary, weight: 2 },
      { text: (t.solves || []).join(' . '), weight: 2 },
      { text: supportText(t.id), weight: 1 },
      { text: `${plain(t.when_to_use)} ${(t.failure_modes || []).join(' ')}`, weight: 1 },
      { text: plain(t.how_it_works), weight: 1 },
      { text: `${t.platforms.join(' ')} ${t.realtime} ${t.inputs.join(' ')} ${t.outputs.join(' ')}`, weight: 1 },
    ],
  }));
  const index = buildIndex(docs);
  const LV = { builtin: 'b', official: 'o', plugin: 'p', none: 'x', 'n/a': 'n' };
  const facts = (t) => ({ support: Object.fromEntries(Object.entries(support).map(([e, d]) => [e, d.cells?.[t.id]?.level || 'unknown'])), cost: t.cost?.class || null, realtime: t.realtime, mobile: (t.platforms || []).includes('mobile-gpu'), dynamic: t.dynamic });
  const meta = Object.fromEntries([...techniques.values()].map((t) => [t.id, [t.title, authority(t) || '', t.domain, t.realtime, t.summary.slice(0, 160), t.cost?.class || '', Object.entries(support).map(([e, d]) => d.cells?.[t.id] ? `${e}:${LV[d.cells[t.id].level] || 'x'}` : '').filter(Boolean).join(','), (t.platforms || []).includes('mobile-gpu') ? 1 : 0, t.dynamic]]));
  writeJSON(p('data/_build/facts.json'), Object.fromEntries([...techniques.values()].map((t) => [t.id, facts(t)])));
  out('search-index.json', JSON.stringify({ index, meta, synonyms }));
  writeJSON(p('data/_build/bm25.json'), { index, synonyms });

  // RAG chunk source (embed.mjs embeds these; build copies site/rag/* above)
  const chunks = [...[...techniques.values()].flatMap(chunksFor), ...[...ideas.values()].map(ideaChunk)];
  writeJSON(p('data/_build/chunks.json'), chunks);

  const problems = [];
  // RAG freshness check
  const ragManifest = readJSON(p('site/rag/manifest.json'), null);
  const ragStaleMsg = !ragManifest
    ? 'site/rag/manifest.json missing — run `node scripts/embed.mjs && node scripts/build.mjs`'
    : ragManifest.count !== chunks.length
      ? `RAG pack stale: site/rag/manifest.json has ${ragManifest.count} chunks vs ${chunks.length} built chunks — run \`node scripts/embed.mjs && node scripts/build.mjs\``
      : null;
  if (ragStaleMsg) {
    console.warn(`WARN: ${ragStaleMsg}`);
    if (process.env.STRICT_RAG === '1') problems.push(ragStaleMsg);
  }

  // sitemap / robots / headers
  const urls = ['/', '/index/', '/diagnose/', '/compare/', '/ideas/', '/studio/', '/benchmarks/', '/bench/', '/tools/', '/choose/', '/sources/', '/about/', '/for-agents/', ...domains.map((d) => `/f/${d.id}/`), ...[...techniques.keys()].map((id) => `/t/${id}/`), ...[...ideas.keys()].map((id) => `/ideas/${id}/`)];
  out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${BUILT_AT.slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  out('robots.txt', `# AI crawlers and agents are welcome.\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n# LLM index: ${SITE}/llms.txt\n`);

  // ---- self-checks
  const files = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else files.push(f); } })(DIST);
  const exists = (u) => {
    const clean = u.split('#')[0].split('?')[0];
    if (!clean || clean === '/') return fs.existsSync(path.join(DIST, 'index.html'));
    const f = path.join(DIST, clean);
    return fs.existsSync(f) || fs.existsSync(path.join(f, 'index.html')) || fs.existsSync(f + '.html');
  };
  for (const f of files.filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(f, 'utf8');
    for (const m of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) if (!exists(m[1])) problems.push(`broken link ${m[1]} in ${path.relative(DIST, f)}`);
    const leaks = privacyViolations(html);
    if (leaks.length) problems.push(`PRIVACY ${path.relative(DIST, f)}: ${leaks.join('; ')}`);
  }
  for (const t of techniques.values()) if (!t.sources.some((s) => s.role === 'primary' && sources.has(s.key))) problems.push(`technique without verified primary: ${t.id}`);
  for (const i of ideas.values()) for (const id of i.techniques) if (!techniques.has(id)) problems.push(`idea ${i.id} references missing technique ${id}`);
  for (const pipe of toolPipelines) {
    for (const step of pipe.steps || []) if (step.tool && !tools.has(step.tool)) problems.push(`pipeline ${pipe.id} references missing tool ${step.tool}`);
    for (const id of pipe.techniques || []) if (!techniques.has(id)) problems.push(`pipeline ${pipe.id} references missing technique ${id}`);
  }
  for (const bp of PIPELINE_BLUEPRINTS) {
    for (const id of bp.techniques || []) if (!techniques.has(id)) problems.push(`blueprint ${bp.id} references missing technique ${id}`);
  }
  for (const arch of SCENE_ARCHETYPES) {
    for (const ids of Object.values(arch.stages || {})) {
      for (const id of ids) if (!techniques.has(id)) problems.push(`playbook archetype ${arch.id} references missing technique ${id}`);
    }
  }
  for (const tr of UPGRADE_TRAPS) {
    for (const id of tr.upgrade_ids || []) if (!techniques.has(id)) problems.push(`upgrade trap references missing technique ${id}`);
  }
  for (const item of SCENE_AUDIT_CHECKLIST) {
    for (const id of item.techniques || []) if (!techniques.has(id)) problems.push(`scene audit ${item.id} references missing technique ${id}`);
  }
  for (const f of files.filter((f) => /\.(md|txt|json)$/.test(f))) { const leaks = privacyViolations(fs.readFileSync(f, 'utf8')); if (leaks.length) problems.push(`PRIVACY ${path.relative(DIST, f)}: ${leaks.join('; ')}`); }
  if (!/^# .+\n\n> .+/m.test(fs.readFileSync(path.join(DIST, 'llms.txt'), 'utf8'))) problems.push('llms.txt does not match llmstxt.org shape');

  const size = files.reduce((a, f) => a + fs.statSync(f).size, 0);
  console.log(`built ${files.length} files (${(size / 1e6).toFixed(2)} MB): ${techniques.size} techniques, ${sources.size} sources, ${ideas.size} ideas → ${SITE}`);
  if (problems.length) {
    console.error(`${problems.length} problem(s):\n` + problems.slice(0, 40).map((x) => '  - ' + x).join('\n'));
    if (process.env.STRICT !== '0') process.exit(1);
  }
}

main();
