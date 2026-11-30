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
import { search, rerank } from '../scripts/lib/bm25.mjs';

const SERVER_INFO = { name: 'texel-mcp', version: '1.0.0' };

// Lazy-loaded corpus cache (works offline directly from data/ & data/_build/)
let CACHE = null;
function loadCorpus() {
  if (CACHE) return CACHE;
  const techniques = new Map(listJSON(p('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
  const sources = new Map(listJSON(p('data/sources')).map((f) => { const s = readJSON(f); return [s.key, s]; }));
  const ideas = new Map(listJSON(p('data/ideas')).map((f) => { const i = readJSON(f); return [i.id, i]; }).filter(([, i]) => i.status !== 'rejected'));
  const support = readJSON(p('data/_provenance/support.json'), {});
  const presetProofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
  const submissions = readJSON(p('data/_provenance/submissions.json'), { items: [] });
  const benchmarks = readJSON(p('data/_provenance/benchmarks.json'), { by_technique: {} });
  const gpuWeights = readJSON(p('data/_provenance/gpu-weights.json'), { count: 0, hardware: null, baseline: null, methodology: null, by_technique: {} });
  const bm25Data = readJSON(p('data/_build/bm25.json'), null);
  const facts = readJSON(p('data/_build/facts.json'), {});
  CACHE = { techniques, sources, ideas, support, presetProofs, submissions, benchmarks, gpuWeights, bm25Data, facts };
  return CACHE;
}

function gpuWeightOf(C, id) {
  const row = C.gpuWeights?.by_technique?.[id];
  if (!row) return null;
  return {
    weight_x: row.weight_x,
    tier: row.tier,
    p50_ms: row.p50_ms,
    p95_ms: row.p95_ms,
    min_ms: row.min_ms,
    iqr_ms: row.iqr_ms,
    preset_id: row.preset_id,
    frames: row.frames,
    method: row.method,
    gpu: C.gpuWeights.hardware?.gpu || 'NVIDIA Tesla T4',
    resolution: C.gpuWeights.hardware?.resolution || '1920x1080',
    baseline_ms: C.gpuWeights.baseline?.p50_ms || null,
  };
}

const TOOLS = [
  {
    name: 'texel_search',
    description: 'Search 401 verified 3D graphics techniques using constraint-aware BM25 (engine, mobile/cheap, realtime, dynamic boosts), returning standardized T4 gpu_weight when measured.',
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
      return {
        id,
        title: t.title,
        domain: t.domain,
        stage: t.stage,
        realtime: t.realtime,
        cost: t.cost?.class || null,
        gpu_weight: gpuWeightOf(C, id),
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
      if (args.engine && C.support?.[args.engine]?.cells?.[t.id]?.level === 'n/a') return false;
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
      const sa = args.engine ? RANK[C.support?.[args.engine]?.cells?.[a.id]?.level || 'unknown'] : 0;
      const sb = args.engine ? RANK[C.support?.[args.engine]?.cells?.[b.id]?.level || 'unknown'] : 0;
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
    return list.slice(0, limit).map((t) => ({
      id: t.id,
      title: t.title,
      stage: t.stage,
      realtime: t.realtime,
      cost: t.cost?.class || null,
      gpu_weight: gpuWeightOf(C, t.id),
      engine_support: args.engine ? (C.support?.[args.engine]?.cells?.[t.id] || { level: 'unknown' }) : undefined,
      live_presets: (t.presets || []).filter((pr) => C.presetProofs[pr.id]?.ok).map((pr) => pr.id),
      benchmarks: C.benchmarks.by_technique?.[t.id] || [],
      summary: t.summary,
    }));
  }

  if (name === 'texel_get') {
    const t = C.techniques.get(args.id);
    if (!t) throw new Error(`Technique "${args.id}" not found`);
    const engSupport = Object.fromEntries(
      Object.entries(C.support).map(([eng, e]) => [eng, e.cells?.[t.id] || { level: 'unknown' }])
    );
    const extraMarks = (C.submissions.items || []).filter((s) => s.kind === 'field-mark' && s.technique_id === t.id);
    return {
      ...t,
      engine_support: engSupport,
      sources: t.sources.map((r) => ({ role: r.role, ...C.sources.get(r.key) })),
      presets: (t.presets || []).map((pr) => ({ ...pr, proof: C.presetProofs[pr.id] || null })),
      gpu_weight: gpuWeightOf(C, t.id),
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
      const engs = args.engine ? [args.engine] : Object.keys(C.support);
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
    const doc = {
      id: args.id,
      kind: args.kind,
      contributor: { handle: args.contributor_handle, type: args.contributor_type || 'agent' },
      submitted_at: today(),
      ...(args.payload || {}),
    };
    const rel = `data/submissions/${args.id}.json`;
    if (!args.dry_run) writeJSON(p(rel), doc);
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
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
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
