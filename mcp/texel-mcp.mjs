#!/usr/bin/env node
// texel-mcp.mjs: Zero-dependency MCP (Model Context Protocol) server over stdio JSON-RPC 2.0.
// Gives any coding agent 1-call lookup, constraint solving, composable shader code,
// Cross dataflow checking, open Arena bounty discovery, and local CI Referee verification.
//
// Configure in Claude Code / OpenCode / Cursor:
//   { "command": "node", "args": ["mcp/texel-mcp.mjs"] }
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { p, readJSON, writeJSON, listJSON, today } from '../scripts/lib/util.mjs';
import { classifyTechniqueFidelity, classifyPresetFidelity } from '../scripts/lib/fidelity.mjs';
import { search, rerank } from '../scripts/lib/bm25.mjs';

const SERVER_INFO = { name: 'texel-mcp', version: '1.1.0' };

// Lazy-loaded corpus cache (works offline directly from data/ & data/_build/)
let CACHE = null;
function loadCorpus() {
  if (CACHE) return CACHE;
  const siteConfig = readJSON(p('site.config.json'), {});
  const siteUrl = String(siteConfig.url || 'https://texelatlas.vercel.app').replace(/\/$/, '');
  const techniques = new Map(listJSON(p('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
  const sources = new Map(listJSON(p('data/sources')).map((f) => { const s = readJSON(f); return [s.key, s]; }));
  const ideas = new Map(listJSON(p('data/ideas')).map((f) => { const i = readJSON(f); return [i.id, i]; }).filter(([, i]) => i.status !== 'rejected'));
  const support = readJSON(p('data/_provenance/support.json'), {});
  const presetProofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
  const submissions = readJSON(p('data/_provenance/submissions.json'), { items: [] });
  const benchmarks = readJSON(p('data/_provenance/benchmarks.json'), { by_technique: {} });
  const gpuWeights = readJSON(p('data/_provenance/gpu-weights.json'), { count: 0, hardware: null, baseline: null, methodology: null, by_technique: {} });
  const gpuWeightsL4 = readJSON(p('data/_provenance/gpu-weights-l4.json'), null);
  const gpuWeightsA100 = readJSON(p('data/_provenance/gpu-weights-a100.json'), null);
  const bm25Data = readJSON(p('data/_build/bm25.json'), null);
  const facts = readJSON(p('data/_build/facts.json'), {});
  CACHE = { siteUrl, techniques, sources, ideas, support, presetProofs, submissions, benchmarks, gpuWeights, gpuWeightsL4, gpuWeightsA100, bm25Data, facts };
  return CACHE;
}

function fidelityOf(C, id, preferredPresetId = null) {
  const t = C.techniques.get(id);
  if (!t) {
    return {
      preset_id: null,
      execution_fidelity: 'none',
      label: 'No Live Specimen',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: 'Unknown technique',
      glsl: null,
    };
  }
  return classifyTechniqueFidelity(t, preferredPresetId);
}

function gpuWeightOf(C, id) {
  const row = C.gpuWeights?.by_technique?.[id];
  if (!row) return null;
  const fid = fidelityOf(C, id, row.preset_id || null);
  const l4 = C.gpuWeightsL4?.by_technique?.[id] || null;
  const a100 = C.gpuWeightsA100?.by_technique?.[id] || null;
  return {
    weight_x: row.weight_x,
    tier: row.tier,
    p50_ms: row.p50_ms,
    p95_ms: row.p95_ms,
    min_ms: row.min_ms,
    iqr_ms: row.iqr_ms,
    preset_id: row.preset_id,
    execution_fidelity: fid.execution_fidelity,
    fidelity_label: fid.label,
    benchmark_eligible: fid.benchmark_eligible,
    frames: row.frames,
    method: row.method,
    gpu: C.gpuWeights.hardware?.gpu || 'NVIDIA Tesla T4',
    resolution: C.gpuWeights.hardware?.resolution || '1920x1080',
    baseline_ms: C.gpuWeights.baseline?.p50_ms || null,
    ...(l4 && Number.isFinite(l4.p50_ms) ? {
      l4: {
        weight_x: l4.weight_x,
        tier: l4.tier,
        p50_ms: l4.p50_ms,
        p95_ms: l4.p95_ms,
        speedup_x: row.p50_ms > 0 && l4.p50_ms > 0 ? Number((row.p50_ms / l4.p50_ms).toFixed(2)) : null,
        gpu: C.gpuWeightsL4.hardware?.gpu || 'NVIDIA L4',
        baseline_ms: C.gpuWeightsL4.baseline?.p50_ms || null,
      },
    } : {}),
    ...(a100 && Number.isFinite(a100.p50_ms) ? {
      a100: {
        weight_x: a100.weight_x,
        tier: a100.tier,
        p50_ms: a100.p50_ms,
        p95_ms: a100.p95_ms,
        speedup_x: row.p50_ms > 0 && a100.p50_ms > 0 ? Number((row.p50_ms / a100.p50_ms).toFixed(2)) : null,
        gpu: C.gpuWeightsA100.hardware?.gpu || 'NVIDIA A100',
        baseline_ms: C.gpuWeightsA100.baseline?.p50_ms || null,
      },
    } : {}),
  };
}

const DOMAIN_IDS = new Set([
  'gi', 'visibility', 'materials', 'npr', 'geometry', 'procgen',
  'volumes', 'simulation', 'capture', 'genai', 'post', 'performance',
]);
const STAGE_IDS = new Set([
  'geometry', 'material', 'lighting', 'visibility', 'volume',
  'post', 'simulation', 'procedural', 'capture', 'generation', 'performance',
]);
function normalizeEngine(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  if (/^(three|threejs|three\.js|r3f)$/.test(s)) return 'threejs';
  if (/^(babylon|babylonjs|babylon\.js)$/.test(s)) return 'babylonjs';
  if (/^(godot)$/.test(s)) return 'godot';
  if (/^(unity|urp|hdrp)$/.test(s)) return 'unity';
  if (/^(unreal|ue|ue4|ue5)$/.test(s)) return 'unreal';
  if (/^(blender|cycles|eevee)$/.test(s)) return 'blender';
  if (/^(webgpu|wgsl)$/.test(s)) return 'webgpu';
  if (/^(metal|metalfx)$/.test(s)) return 'metal';
  return s;
}

function buildToolList() {
  const count = loadCorpus().techniques.size;
  return TOOLS.map((t) => (
    t.name === 'texel_search'
      ? { ...t, description: `Search ${count} verified 3D graphics techniques using constraint-aware BM25 (engine, mobile/cheap, realtime, dynamic boosts), returning execution_fidelity and standardized T4 gpu_weight when measured.` }
      : t
  ));
}

const TOOLS = [
  {
    name: 'texel_search',
    description: 'Search verified 3D graphics techniques using constraint-aware BM25 (engine, mobile/cheap, realtime, dynamic boosts), returning execution_fidelity and standardized T4 gpu_weight when measured.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Technique name, visual symptom, engine, or rendering goal' },
        limit: { type: 'integer', minimum: 1, maximum: 25, default: 8 },
      },
      required: ['query'],
    },
  },
  {
    name: 'texel_choose',
    description: 'Select 3D techniques by hard constraints (engine, stage, realtime, style, dynamic, max_cost, max_weight_x, weight_tier), returning standardized T4 gpu_weight and sorting by gpu_weight.weight_x ascending when a budget or weight filter is set.',
    inputSchema: {
      type: 'object',
      properties: {
        engine: { type: 'string', enum: ['threejs', 'babylonjs', 'godot', 'unity', 'unreal', 'blender', 'webgpu', 'metal'] },
        stage: { type: 'string', enum: ['geometry', 'material', 'lighting', 'visibility', 'volume', 'post', 'simulation', 'procedural', 'capture', 'generation', 'performance'] },
        realtime: { type: 'string', enum: ['realtime', 'interactive', 'offline'] },
        style: { type: 'string', enum: ['photoreal', 'stylized', 'both'] },
        dynamic: { type: 'string', enum: ['dynamic', 'static', 'both'] },
        max_cost: { type: 'string', enum: ['cheap', 'medium', 'heavy', 'offline'] },
        max_weight_x: { type: 'number', minimum: 0, description: 'Maximum standardized GPU weight (× 1.0× Lambert baseline on Tesla T4 @ 1920×1080)' },
        weight_tier: { type: 'string', enum: ['feather', 'light', 'moderate', 'heavy', 'extreme'], description: 'Filter by standardized GPU weight tier (feather <2×, light 2–6×, moderate 6–20×, heavy 20–60×, extreme >60×)' },
        contains: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 30, default: 10 },
      },
    },
  },
  {
    name: 'texel_get',
    description: 'Fetch a complete verified 3D technique entry: how it works, when to use it, engine switches with docs evidence, runnable shader/material presets, standardized T4 gpu_weight & GPU benchmarks, field marks, and authority-verified citations.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Technique slug, e.g. "radiance-cascades" or "lens-flare"' },
      },
      required: ['id'],
    },
  },
  {
    name: 'texel_cross_check',
    description: 'Check dataflow compatibility (outputs ∩ inputs) across 2 to 4 techniques, find the optimal pipeline order, check existing Crosses, and return a composable pipeline scaffold.',
    inputSchema: {
      type: 'object',
      properties: {
        techniques: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
      },
      required: ['techniques'],
    },
  },
  {
    name: 'texel_arena_list',
    description: 'List open multiplayer research & verification bounties in the Texel Arena: untested Crosses, techniques missing live presets, or unknown engine-support cells.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['crosses', 'missing-presets', 'unknown-support', 'all'], default: 'crosses' },
        domain: { type: 'string' },
        engine: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
      },
    },
  },
  {
    name: 'texel_scaffold_submission',
    description: 'Create a schema-compliant submission JSON in data/submissions/ for a cross-proof, preset, benchmark, engine-support proof, or field-mark.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Unique slug for this submission' },
        kind: { type: 'string', enum: ['cross-proof', 'preset', 'benchmark', 'engine-support', 'field-mark'] },
        contributor_handle: { type: 'string', description: 'GitHub handle or agent name' },
        contributor_type: { type: 'string', enum: ['human', 'agent', 'hybrid'], default: 'agent' },
        payload: { type: 'object', description: 'Kind-specific submission fields' },
        dry_run: { type: 'boolean', default: false, description: 'If true, return JSON without writing to disk' },
      },
      required: ['id', 'kind', 'contributor_handle', 'payload'],
    },
  },
  {
    name: 'texel_validate_submission',
    description: 'Run the deterministic Texel CI Referee (verify-submission.mjs) on a submission file, optionally executing headless Playwright WebGL2 render proof and live network authority checks.',
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string', description: 'Path to submission JSON (relative to repo root or absolute)' },
        prove: { type: 'boolean', default: true, description: 'Run headless Chromium WebGL2 render proof for shader/material presets' },
        network: { type: 'boolean', default: false, description: 'Verify GitHub repos and docs URLs live over HTTP' },
      },
      required: ['file'],
    },
  },
  {
    name: 'texel_budget_plan',
    description: 'Plan a multi-pass rendering stack that fits within a target hardware frame budget (ms) on NVIDIA Tesla T4, NVIDIA L4, or optional NVIDIA A100. Accepts 1–8 domain IDs or free-text stage queries, ranks GPU-timed techniques by relevance, quality, and engine support, and greedily downgrades heaviest passes to lighter valid alternatives when needed.',
    inputSchema: {
      type: 'object',
      properties: {
        stages: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 8,
          description: '1–8 domain IDs (e.g. "gi", "visibility", "post", "materials", "volumes", "npr", "geometry", "simulation", "performance", "procgen") or free-text stage queries (e.g. "ambient occlusion", "bloom", "shadows", "tonemapping", "water")',
        },
        target_fps: { type: 'number', minimum: 1, maximum: 1000, default: 60, description: 'Target frame rate (e.g. 30, 60, 90, 120); sets default budget_ms = 1000 / target_fps' },
        budget_ms: { type: 'number', minimum: 0.05, description: 'Explicit frame budget in milliseconds (defaults to 1000 / target_fps)' },
        gpu: { type: 'string', enum: ['t4', 'l4', 'a100'], default: 't4', description: 'Hardware GPU reference ("t4" for NVIDIA Tesla T4, "l4" for NVIDIA L4, or "a100" for NVIDIA A100 when available)' },
        engine: { type: 'string', description: 'Optional engine filter/boost (e.g. "three", "unreal", "unity", "godot", "blender", "webgpu", "metal")' },
        realtime: { type: 'boolean', default: true, description: 'Restrict to real-time techniques (default true)' },
        include_diagrams: { type: 'boolean', default: false, description: 'If true, also allow educational conceptual-diagram proxy timings (default false: only verified faithful-pass / reduced-sandbox shaders)' },
      },
      required: ['stages'],
    },
  },
];

function handleTool(name, args = {}) {
  const C = loadCorpus();

  if (name === 'texel_search') {
    if (!C.bm25Data) throw new Error('Search index not built yet; run `node scripts/build.mjs`.');
    const limit = Math.min(25, Math.max(1, Number(args.limit || 8)));
    const raw = search(C.bm25Data.index, args.query, { synonyms: C.bm25Data.synonyms, limit: 40 });
    const ranked = rerank(raw, args.query, (id) => C.facts[id]).slice(0, limit);
    return ranked.map(([id, score]) => {
      const t = C.techniques.get(id);
      const gw = gpuWeightOf(C, id);
      const fid = fidelityOf(C, id, gw?.preset_id || null);
      return {
        id,
        title: t.title,
        domain: t.domain,
        stage: t.stage,
        realtime: t.realtime,
        cost: t.cost?.class || null,
        execution_fidelity: fid.execution_fidelity,
        benchmark_eligible: fid.benchmark_eligible,
        gpu_weight: gw,
        score: Number(score.toFixed(3)),
        has_live_preset: (t.presets || []).some((pr) => C.presetProofs[pr.id]?.ok),
        summary: t.summary,
      };
    });
  }

  if (name === 'texel_choose') {
    const RANK = { builtin: 0, official: 1, plugin: 2, none: 3, unknown: 4, 'n/a': 5 };
    const SPEED = { realtime: 0, interactive: 1, offline: 2 };
    const COST = { cheap: 0, medium: 1, heavy: 2, offline: 3 };
    const limit = Math.min(30, Math.max(1, Number(args.limit || 10)));
    const engKey = normalizeEngine(args.engine);
    const qt = (args.contains || '').toLowerCase().split(/\s+/).filter(Boolean);
    const hasMaxWeight = args.max_weight_x !== undefined && args.max_weight_x !== null && args.max_weight_x !== '';
    const maxWeight = hasMaxWeight ? Number(args.max_weight_x) : null;
    const hasBudgetOrWeight = (hasMaxWeight && Number.isFinite(maxWeight)) || Boolean(args.weight_tier) || Boolean(args.max_cost);
    const list = [...C.techniques.values()].filter((t) => {
      if (args.stage && t.stage !== args.stage) return false;
      if (args.realtime && SPEED[t.realtime] > SPEED[args.realtime]) return false;
      if (args.style && args.style !== 'both' && t.style !== args.style && t.style !== 'both') return false;
      if (args.dynamic && args.dynamic !== 'both' && t.dynamic !== args.dynamic && t.dynamic !== 'both') return false;
      if (args.max_cost && (COST[t.cost?.class] ?? 2) > COST[args.max_cost]) return false;
      if (engKey && C.support?.[engKey]?.cells?.[t.id]?.level === 'n/a') return false;
      const gw = gpuWeightOf(C, t.id);
      if (hasMaxWeight && Number.isFinite(maxWeight) && (!gw || !Number.isFinite(gw.weight_x) || gw.weight_x > maxWeight)) return false;
      if (args.weight_tier && (!gw || gw.tier !== args.weight_tier)) return false;
      if (qt.length && !qt.every((w) => `${t.title} ${t.summary} ${t.when_to_use}`.toLowerCase().includes(w))) return false;
      return true;
    });
    const weightVal = (t) => {
      const w = C.gpuWeights?.by_technique?.[t.id]?.weight_x;
      return typeof w === 'number' && Number.isFinite(w) ? w : Infinity;
    };
    list.sort((a, b) => {
      const sa = engKey ? RANK[C.support?.[engKey]?.cells?.[a.id]?.level || 'unknown'] : 0;
      const sb = engKey ? RANK[C.support?.[engKey]?.cells?.[b.id]?.level || 'unknown'] : 0;
      if (sa !== sb) return sa - sb;
      if (hasBudgetOrWeight) {
        const wa = weightVal(a);
        const wb = weightVal(b);
        if (wa !== wb) return wa - wb;
      }
      const pa = (a.presets || []).filter((pr) => C.presetProofs[pr.id]?.ok).length;
      const pb = (b.presets || []).filter((pr) => C.presetProofs[pr.id]?.ok).length;
      if (pa !== pb) return pb - pa;
      return (COST[a.cost?.class] ?? 2) - (COST[b.cost?.class] ?? 2) || a.title.localeCompare(b.title);
    });
    return list.slice(0, limit).map((t) => {
      const gw = gpuWeightOf(C, t.id);
      const fid = fidelityOf(C, t.id, gw?.preset_id || null);
      return {
        id: t.id,
        title: t.title,
        stage: t.stage,
        realtime: t.realtime,
        cost: t.cost?.class || null,
        execution_fidelity: fid.execution_fidelity,
        benchmark_eligible: fid.benchmark_eligible,
        gpu_weight: gw,
        engine_support: engKey ? (C.support?.[engKey]?.cells?.[t.id] || { level: 'unknown' }) : undefined,
        live_presets: (t.presets || []).filter((pr) => C.presetProofs[pr.id]?.ok).map((pr) => pr.id),
        benchmarks: C.benchmarks.by_technique?.[t.id] || [],
        summary: t.summary,
      };
    });
  }

  if (name === 'texel_get') {
    const t = C.techniques.get(args.id);
    if (!t) throw new Error(`Technique "${args.id}" not found`);
    const engSupport = Object.fromEntries(
      Object.entries(C.support).map(([eng, e]) => [eng, e.cells?.[t.id] || { level: 'unknown' }])
    );
    const extraMarks = (C.submissions.items || []).filter((s) => s.kind === 'field-mark' && s.technique_id === t.id);
    const gw = gpuWeightOf(C, t.id);
    const fid = fidelityOf(C, t.id, gw?.preset_id || null);
    return {
      ...t,
      execution_fidelity: fid.execution_fidelity,
      fidelity_label: fid.label,
      benchmark_eligible: fid.benchmark_eligible,
      engine_support: engSupport,
      sources: t.sources.map((r) => ({ role: r.role, ...C.sources.get(r.key) })),
      presets: (t.presets || []).map((pr) => ({
        ...pr,
        execution_fidelity: classifyPresetFidelity(t, pr).execution_fidelity,
        proof: C.presetProofs[pr.id] || null,
      })),
      gpu_weight: gw,
      benchmarks: C.benchmarks.by_technique?.[t.id] || [],
      community_field_marks: extraMarks,
    };
  }

  if (name === 'texel_cross_check') {
    const ids = args.techniques || [];
    const ts = ids.map((id) => {
      const t = C.techniques.get(id);
      if (!t) throw new Error(`Unknown technique "${id}"`);
      return t;
    });
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
    let best = null;
    for (const order of perms(ts)) {
      const edges = order.slice(1).map((t, i) => ({
        from: order[i].id,
        to: t.id,
        shared_io: (order[i].outputs || []).filter((o) => (t.inputs || []).includes(o)),
      }));
      const connected = edges.filter((e) => e.shared_io.length > 0).length;
      if (!best || connected > best.connected) best = { order, edges, connected };
    }
    const existing = [...C.ideas.values()].filter((i) => ids.every((id) => i.techniques.includes(id)) || i.techniques.every((id) => ids.includes(id)));
    return {
      connected_edges: best.connected,
      max_edges: best.order.length - 1,
      connects_end_to_end: best.connected === best.order.length - 1,
      pipeline: best.order.map((t) => ({
        id: t.id,
        title: t.title,
        stage: t.stage,
        inputs: t.inputs,
        outputs: t.outputs,
        has_glsl_preset: (t.presets || []).some((pr) => pr.runtime === 'glsl-fragment'),
      })),
      edges: best.edges,
      existing_crosses: existing.map((i) => ({ id: i.id, title: i.title, status: i.status })),
      studio_url: `/studio/#nodes=${encodeURIComponent(best.order.map((t) => t.id).join(','))}`,
    };
  }

  if (name === 'texel_arena_list') {
    const kind = args.kind || 'crosses';
    const limit = Math.min(50, Math.max(1, Number(args.limit || 15)));
    const out = {};
    if (kind === 'crosses' || kind === 'all') {
      const proofMap = new Map();
      for (const s of C.submissions.items || []) if (s.kind === 'cross-proof') (proofMap.get(s.idea_id) || proofMap.set(s.idea_id, []).get(s.idea_id)).push(s);
      out.total_crosses = C.ideas.size;
      out.reproduced_crosses_count = proofMap.size;
      out.open_crosses = [...C.ideas.values()]
        .filter((i) => i.status === 'untested' && !proofMap.has(i.id))
        .sort((a, b) => (b.score || 0) - (a.score || 0))
        .slice(0, limit)
        .map((i) => ({ id: i.id, title: i.title, techniques: i.techniques, difficulty: i.difficulty, budget: i.budget, premise: i.premise }));
    }
    if (kind === 'missing-presets' || kind === 'all') {
      out.missing_presets = [...C.techniques.values()]
        .filter((t) => (!args.domain || t.domain === args.domain) && (t.platforms || []).some((pl) => pl === 'webgl2' || pl === 'webgpu') && !(t.presets || []).some((pr) => C.presetProofs[pr.id]?.ok))
        .slice(0, limit)
        .map((t) => ({ id: t.id, title: t.title, domain: t.domain, stage: t.stage, realtime: t.realtime }));
    }
    if (kind === 'unknown-support' || kind === 'all') {
      const engNorm = normalizeEngine(args.engine);
      const engs = engNorm ? [engNorm] : Object.keys(C.support);
      const gaps = [];
      for (const eng of engs) {
        const cells = C.support[eng]?.cells || {};
        for (const t of C.techniques.values()) {
          if (args.domain && t.domain !== args.domain) continue;
          if (!cells[t.id] || cells[t.id].level === 'unknown') {
            gaps.push({ engine: eng, technique_id: t.id, title: t.title, domain: t.domain });
            if (gaps.length >= limit) break;
          }
        }
        if (gaps.length >= limit) break;
      }
      out.unknown_support = gaps;
    }
    return out;
  }

  if (name === 'texel_scaffold_submission') {
    const rawId = String(args.id || '').trim();
    if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(rawId)) {
      throw new Error(`Invalid submission id "${rawId}": must match /^[a-z0-9][a-z0-9-]{1,80}$/ (lowercase slug only, no path separators).`);
    }
    const subDir = path.resolve(p('data/submissions'));
    const rel = `data/submissions/${rawId}.json`;
    const abs = path.resolve(p(rel));
    if (!abs.startsWith(subDir + path.sep)) {
      throw new Error(`Invalid submission path for id "${rawId}".`);
    }
    const doc = {
      id: rawId,
      kind: args.kind,
      contributor: { handle: args.contributor_handle, type: args.contributor_type || 'agent' },
      submitted_at: today(),
      ...(args.payload || {}),
    };
    if (!args.dry_run) writeJSON(abs, doc);
    return { file: rel, written: !args.dry_run, submission: doc };
  }

  if (name === 'texel_validate_submission') {
    const flags = [`--file=${path.isAbsolute(args.file) ? args.file : p(args.file)}`, '--json'];
    if (args.prove !== false) flags.push('--prove');
    if (args.network === true) flags.push('--network');
    try {
      const stdout = execFileSync(process.execPath, [p('scripts/verify-submission.mjs'), ...flags], { cwd: p(), encoding: 'utf8', timeout: 90000 });
      return JSON.parse(stdout);
    } catch (e) {
      const raw = (e.stdout || '').toString().trim();
      try { return JSON.parse(raw); } catch { return { ok: false, error: (e.stderr || e.message || '').toString() }; }
    }
  }

  if (name === 'texel_budget_plan') {
    const rawStages = Array.isArray(args.stages) ? args.stages.map((s) => String(s || '').trim()).filter(Boolean) : [];
    if (rawStages.length < 1 || rawStages.length > 8) {
      throw new Error('texel_budget_plan requires stages: an array of 1 to 8 non-empty strings.');
    }
    const targetFps = Number.isFinite(Number(args.target_fps)) && Number(args.target_fps) > 0 ? Number(args.target_fps) : 60;
    const budgetMs = Number.isFinite(Number(args.budget_ms)) && Number(args.budget_ms) > 0 ? Number(args.budget_ms) : (1000 / targetFps);
    const rawGpu = args.gpu === undefined || args.gpu === null || args.gpu === '' ? 't4' : String(args.gpu).trim().toLowerCase();
    const VALID_GPUS = new Set(['t4', 'l4', 'a100']);
    if (!VALID_GPUS.has(rawGpu)) {
      throw new Error(`Unsupported gpu "${args.gpu}". Measured GPU weight tables exist only for: t4, l4, a100.`);
    }
    const hasA100 = Boolean(C.gpuWeightsA100?.by_technique && Object.keys(C.gpuWeightsA100.by_technique).length > 0);
    const hasL4 = Boolean(C.gpuWeightsL4?.by_technique && Object.keys(C.gpuWeightsL4.by_technique).length > 0);
    if (rawGpu === 'a100' && !hasA100) {
      throw new Error('NVIDIA A100 GPU weight table is not present in this checkout. Use gpu: "t4" or "l4".');
    }
    if (rawGpu === 'l4' && !hasL4) {
      throw new Error('NVIDIA L4 GPU weight table is not present in this checkout. Use gpu: "t4".');
    }
    const activeGpu = rawGpu;
    const weightTable = activeGpu === 'a100' ? C.gpuWeightsA100 : activeGpu === 'l4' ? C.gpuWeightsL4 : C.gpuWeights;
    const byTech = weightTable?.by_technique || {};
    const engKey = normalizeEngine(args.engine);
    const onlyRealtime = args.realtime !== false;
    const includeDiagrams = args.include_diagrams === true;

    const ENG_BONUS = { builtin: 45, official: 32, plugin: 18, unknown: 4, none: 0 };
    const timedPool = [];
    for (const [id, gw] of Object.entries(byTech)) {
      const t = C.techniques.get(id);
      if (!t || !Number.isFinite(gw?.p50_ms) || !Number.isFinite(gw?.weight_x)) continue;
      if (engKey && C.support?.[engKey]?.cells?.[id]?.level === 'n/a') continue;
      const fid = fidelityOf(C, id, gw.preset_id || null);
      if (!includeDiagrams && !fid.benchmark_eligible) continue;
      timedPool.push({ t, gw, fid });
    }
    const pool = onlyRealtime ? timedPool.filter((x) => x.t.realtime === 'realtime') : timedPool;
    const fallbackPool = onlyRealtime ? timedPool.filter((x) => x.t.realtime !== 'offline') : timedPool;

    const qualityBonus = (t, gw, fid) => {
      const engLvl = engKey ? (C.support?.[engKey]?.cells?.[t.id]?.level || 'unknown') : null;
      const engScore = engLvl ? (ENG_BONUS[engLvl] ?? 0) : 0;
      const liveCount = (t.presets || []).filter((pr) => C.presetProofs[pr.id]?.ok).length;
      const liveScore = liveCount > 0 ? 12 + Math.min(4, liveCount) : 0;
      const citeScore = Math.min(12, (t.sources?.length || 0) * 1.5 + (t.combines_with?.length || 0) * 1.5);
      const fidBonus = fid?.execution_fidelity === 'faithful-pass' ? 10 : fid?.execution_fidelity === 'reduced-sandbox' ? 4 : -15;
      // Slight preference for practical real-time weights when relevance is tied
      const practical = gw.p50_ms <= budgetMs ? 6 : 0;
      return engScore + liveScore + citeScore + fidBonus + practical;
    };

    const candidatesForStage = (query) => {
      const qNorm = query.toLowerCase();
      const searchIn = (activePool) => {
        if (DOMAIN_IDS.has(qNorm)) {
          return activePool
            .filter(({ t }) => t.domain === qNorm)
            .map(({ t, gw, fid }) => ({ t, gw, fid, score: 100 + qualityBonus(t, gw, fid) }))
            .sort((a, b) => b.score - a.score || a.gw.p50_ms - b.gw.p50_ms || a.t.title.localeCompare(b.t.title));
        }
        if (STAGE_IDS.has(qNorm)) {
          return activePool
            .filter(({ t }) => t.stage === qNorm)
            .map(({ t, gw, fid }) => ({ t, gw, fid, score: 100 + qualityBonus(t, gw, fid) }))
            .sort((a, b) => b.score - a.score || a.gw.p50_ms - b.gw.p50_ms || a.t.title.localeCompare(b.t.title));
        }
        const poolMap = new Map(activePool.map((x) => [x.t.id, x]));
        const scoreMap = new Map();
        if (C.bm25Data) {
          const raw = search(C.bm25Data.index, query, { synonyms: C.bm25Data.synonyms, limit: 100 });
          const ranked = rerank(raw, query, (id) => C.facts[id]);
          const topScore = ranked[0]?.[1] || 1;
          for (const [id, sc] of ranked) {
            const entry = poolMap.get(id);
            if (!entry) continue;
            const rel = (sc / topScore) * 100;
            scoreMap.set(id, { ...entry, score: rel + qualityBonus(entry.t, entry.gw, entry.fid) * 0.45 });
          }
        }
        const toks = qNorm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
        if (toks.length) {
          for (const entry of activePool) {
            const { t, gw, fid } = entry;
            const titleHay = `${t.id} ${t.title} ${(t.aliases || []).join(' ')}`.toLowerCase();
            const bodyHay = `${titleHay} ${t.domain} ${t.subdomain || ''} ${t.stage} ${t.summary || ''}`.toLowerCase();
            const titleHits = toks.filter((w) => titleHay.includes(w)).length;
            const bodyHits = toks.filter((w) => bodyHay.includes(w)).length;
            if (bodyHits === 0) continue;
            const bonus = titleHits * 30 + bodyHits * 12;
            const prev = scoreMap.get(t.id);
            if (prev) prev.score += bonus * 0.5;
            else scoreMap.set(t.id, { ...entry, score: bonus + qualityBonus(t, gw, fid) * 0.45 });
          }
        }
        return [...scoreMap.values()].sort((a, b) => b.score - a.score || a.gw.p50_ms - b.gw.p50_ms || a.t.title.localeCompare(b.t.title));
      };
      // If the user explicitly names an offline-only technique while realtime=true, fail closed on that stage
      if (onlyRealtime && !DOMAIN_IDS.has(qNorm) && !STAGE_IDS.has(qNorm)) {
        const directMatch = [...C.techniques.values()].find((t) => {
          const idSpaces = t.id.replace(/-/g, ' ');
          const titleNorm = t.title.toLowerCase();
          return qNorm === t.id || qNorm === idSpaces || qNorm === titleNorm
            || (t.aliases || []).some((a) => a.toLowerCase() === qNorm);
        });
        if (directMatch && directMatch.realtime === 'offline') {
          return { cands: [], reason: `"${directMatch.title}" is an offline technique and excluded when realtime=true.` };
        }
      }
      let cands = searchIn(pool);
      if (!cands.length && fallbackPool !== pool) cands = searchIn(fallbackPool);
      if (!cands.length) {
        return {
          cands: [],
          reason: includeDiagrams
            ? `No GPU-timed technique matched "${query}" under current filters.`
            : `No verified-shader (faithful-pass / reduced-sandbox) GPU-timed technique matched "${query}". Educational conceptual-diagram proxies are excluded by default.`,
        };
      }
      return { cands, reason: null };
    };

    const stageCands = rawStages.map((q) => ({ query: q, ...candidatesForStage(q) }));
    const chosenIdx = stageCands.map(() => -1);
    const usedIds = new Set();

    // Initial greedy pick: top-ranked unique candidate per stage
    for (let i = 0; i < stageCands.length; i++) {
      const cands = stageCands[i].cands;
      let pick = cands.findIndex((c) => !usedIds.has(c.t.id));
      if (pick === -1 && cands.length > 0) pick = 0;
      chosenIdx[i] = pick;
      if (pick >= 0) usedIds.add(cands[pick].t.id);
    }

    const currentPick = (i) => (chosenIdx[i] >= 0 ? stageCands[i].cands[chosenIdx[i]] : null);
    const computeTotalMs = () => stageCands.reduce((acc, _, i) => acc + (currentPick(i)?.gw.p50_ms || 0), 0);

    // Greedily downgrade heaviest stages to lighter valid alternatives until within budget_ms
    let guard = 0;
    while (computeTotalMs() > budgetMs && guard++ < 200) {
      const otherIds = (skipIdx) => new Set(
        stageCands.map((_, j) => (j !== skipIdx ? currentPick(j)?.t.id : null)).filter(Boolean)
      );
      let bestMove = null;
      for (let i = 0; i < stageCands.length; i++) {
        const cur = currentPick(i);
        if (!cur) continue;
        const blocked = otherIds(i);
        const cands = stageCands[i].cands;
        // Find highest-ranked strictly lighter alternative in this stage
        let nextIdx = -1;
        for (let j = 0; j < cands.length; j++) {
          if (j === chosenIdx[i]) continue;
          if (blocked.has(cands[j].t.id)) continue;
          if (cands[j].gw.p50_ms < cur.gw.p50_ms - 1e-6) {
            nextIdx = j;
            break;
          }
        }
        if (nextIdx === -1) continue;
        const saved = cur.gw.p50_ms - cands[nextIdx].gw.p50_ms;
        // Prefer downgrading the heaviest stage first, breaking ties by ms saved
        if (
          !bestMove
          || cur.gw.p50_ms > bestMove.curMs + 1e-6
          || (Math.abs(cur.gw.p50_ms - bestMove.curMs) <= 1e-6 && saved > bestMove.saved)
        ) {
          bestMove = { stageIdx: i, nextIdx, curMs: cur.gw.p50_ms, saved };
        }
      }
      if (!bestMove) break;
      chosenIdx[bestMove.stageIdx] = bestMove.nextIdx;
    }

    const formatPick = (entry) => ({
      id: entry.t.id,
      title: entry.t.title,
      domain: entry.t.domain,
      execution_fidelity: entry.fid.execution_fidelity,
      weight_x: entry.gw.weight_x,
      tier: entry.gw.tier,
      p50_ms: entry.gw.p50_ms,
      url: `${C.siteUrl}/t/${entry.t.id}/`,
    });

    const totalMs = computeTotalMs();
    const totalWeightX = stageCands.reduce((acc, _, i) => acc + (currentPick(i)?.gw.weight_x || 0), 0);
    const headroomMs = budgetMs - totalMs;
    const headroomPct = budgetMs > 0 ? (headroomMs / budgetMs) * 100 : 0;
    const unmatchedStages = stageCands.filter((_, i) => !currentPick(i)).map((st) => ({ query: st.query, reason: st.reason }));

    return {
      gpu: activeGpu,
      fidelity_policy: includeDiagrams ? 'all-timed-including-diagrams' : 'verified-shaders-only',
      target_fps: targetFps,
      budget_ms: Number(budgetMs.toFixed(2)),
      total_ms: Number(totalMs.toFixed(4)),
      total_weight_x: Number(totalWeightX.toFixed(2)),
      fits_budget: unmatchedStages.length === 0 && totalMs <= budgetMs,
      unmatched_stages: unmatchedStages,
      headroom_ms: Number(headroomMs.toFixed(4)),
      headroom_pct: Number(headroomPct.toFixed(1)),
      stages: stageCands.map((st, i) => {
        const sel = currentPick(i);
        const alts = st.cands
          .filter((c) => !sel || c.t.id !== sel.t.id)
          .slice(0, 4)
          .map(formatPick);
        return {
          query: st.query,
          selected: sel ? formatPick(sel) : null,
          ...(st.reason ? { reason: st.reason } : {}),
          alternatives: alts,
        };
      }),
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try { req = JSON.parse(trimmed); } catch { return; }
  const { id, method, params } = req;
  if (id === undefined && method === 'notifications/initialized') return;
  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: buildToolList() } });
    } else if (method === 'tools/call') {
      const result = handleTool(params?.name, params?.arguments || {});
      send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] },
      });
    } else if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: String(e.message || e) }] },
      });
    }
  }
});
