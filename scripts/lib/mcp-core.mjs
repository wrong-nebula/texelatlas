// mcp-core.mjs: Texel Atlas MCP 2.0 server runtime (zero external dependencies).
// Runs in either:
//   1. Local checkout mode (reads data/ & data/_build/ directly with zero network), OR
//   2. Remote/cached static-API mode (fetches from https://texelatlas.vercel.app or --base-url
//      and caches JSON artifacts under ~/.cache/texelatlas-mcp/ for offline reuse).
//
// Exposes 14 tools, 4 MCP resources, and 4 workflow prompts over stdio JSON-RPC 2.0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { classifyTechniqueFidelity, classifyPresetFidelity } from './fidelity.mjs';
import { search as bm25Search, rerank as bm25Rerank } from './bm25.mjs';
import { SYMPTOM_ARCHETYPES, SYMPTOM_CATEGORIES, CURATED_COMPARISONS } from './diagnostics.mjs';
import { hybridSearch } from './retrieval.mjs';
import { generatePipelineScaffold } from './scaffolds.mjs';
import { buildSceneRecipe, PLAYBOOK_ENGINES, SCENE_ARCHETYPES } from './playbooks.mjs';

export const SERVER_INFO = { name: 'texelatlas-mcp', version: '2.0.0' };
const DEFAULT_BASE_URL = 'https://texelatlas.vercel.app';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const DOMAIN_IDS = new Set([
  'gi', 'visibility', 'materials', 'npr', 'geometry', 'procgen',
  'volumes', 'simulation', 'capture', 'genai', 'post', 'performance',
]);
const STAGE_IDS = new Set([
  'geometry', 'material', 'lighting', 'visibility', 'volume',
  'post', 'simulation', 'procedural', 'capture', 'generation', 'performance',
]);
const ENGINES = ['threejs', 'babylonjs', 'godot', 'unity', 'unreal', 'blender', 'webgpu', 'metal'];

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Bad JSON in ${file}: ${e.message}`);
  }
}

function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function listJSON(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listJSON(f));
    else if (ent.name.endsWith('.json')) out.push(f);
  }
  return out.sort();
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeEngine(raw) {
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

function isRepoCheckout(dir) {
  return Boolean(dir && fs.existsSync(path.join(dir, 'data', 'techniques')) && fs.existsSync(path.join(dir, 'data', 'support')));
}

function detectRepoRoot(preferredRoot) {
  const candidates = [
    preferredRoot,
    process.env.TEXEL_ROOT,
    process.cwd(),
  ].filter(Boolean);
  for (const c of candidates) {
    const abs = path.resolve(c);
    if (isRepoCheckout(abs)) return abs;
  }
  return null;
}

async function fetchCachedJson(baseUrl, relPath, { cacheDir, refresh = false, optional = false } = {}) {
  const url = `${baseUrl.replace(/\/+$/, '')}/${relPath.replace(/^\/+/, '')}`;
  const key = crypto.createHash('sha1').update(url).digest('hex');
  const cacheFile = cacheDir ? path.join(cacheDir, `${key}.json`) : null;
  if (cacheFile && !refresh && fs.existsSync(cacheFile)) {
    try {
      const st = fs.statSync(cacheFile);
      if (Date.now() - st.mtimeMs < CACHE_TTL_MS) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      }
    } catch { /* fall through to fetch */ }
  }
  try {
    const res = await fetch(url, { headers: { 'user-agent': `texelatlas-mcp/${SERVER_INFO.version}` } });
    if (!res.ok) {
      if (optional) return null;
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    const data = await res.json();
    if (cacheFile) {
      try { writeJSON(cacheFile, data); } catch { /* ignore cache write error */ }
    }
    return data;
  } catch (err) {
    if (cacheFile && fs.existsSync(cacheFile)) {
      return readJSON(cacheFile, optional ? null : undefined);
    }
    if (optional) return null;
    throw err;
  }
}

export function createTexelServer(options = {}) {
  const repoRoot = options.baseUrl ? null : detectRepoRoot(options.repoRoot);
  const baseUrl = String(options.baseUrl || process.env.TEXEL_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const cacheDir = options.cacheDir || process.env.TEXEL_CACHE_DIR || path.join(os.homedir(), '.cache', 'texelatlas-mcp');
  const refresh = Boolean(options.refresh);

  let CACHE = null;
  const remoteDetailCache = new Map();

  async function loadCorpus() {
    if (CACHE) return CACHE;
    if (repoRoot) {
      const rp = (...xs) => path.join(repoRoot, ...xs);
      const siteConfig = readJSON(rp('site.config.json'), {});
      const siteUrl = String(siteConfig.url || DEFAULT_BASE_URL).replace(/\/+$/, '');
      const techniques = new Map(listJSON(rp('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
      const sources = new Map(listJSON(rp('data/sources')).map((f) => { const s = readJSON(f); return [s.key, s]; }));
      const ideas = new Map(listJSON(rp('data/ideas')).map((f) => { const i = readJSON(f); return [i.id, i]; }));
      const provSupport = readJSON(rp('data/_provenance/support.json'), null);
      const support = provSupport && Object.keys(provSupport).length
        ? provSupport
        : Object.fromEntries(listJSON(rp('data/support')).map((f) => { const e = readJSON(f); return [e.engine, e]; }));
      const presetProofs = readJSON(rp('data/_provenance/preset-proofs.json'), null)
        || readJSON(rp('data/_provenance/presets.json'), {});
      const benchmarks = readJSON(rp('data/_provenance/benchmarks.json'), { by_technique: {}, submissions: [] });
      const gpuWeights = readJSON(rp('data/_provenance/gpu-weights.json'), { by_technique: {} });
      const gpuWeightsL4 = readJSON(rp('data/_provenance/gpu-weights-l4.json'), null);
      const gpuWeightsA100 = readJSON(rp('data/_provenance/gpu-weights-a100.json'), null);
      const submissions = readJSON(rp('data/_provenance/submissions.json'), { items: [] });
      const bm25Data = readJSON(rp('data/_build/bm25.json'), null);
      const facts = readJSON(rp('data/_build/facts.json'), {});
      const related = readJSON(rp('site/rag/related.json'), {});
      const lineage = readJSON(rp('data/_provenance/lineage.json'), { edges: [] });
      const taxonomy = readJSON(rp('data/taxonomy.json'), { domains: [] });
      const domainById = new Map((taxonomy.domains || []).map((d) => [d.id, d]));

      CACHE = {
        mode: 'local',
        repoRoot,
        siteUrl,
        techniques,
        sources,
        ideas,
        support,
        presetProofs,
        benchmarks,
        gpuWeights,
        gpuWeightsL4,
        gpuWeightsA100,
        submissions,
        bm25Data,
        facts,
        related,
        lineageEdges: lineage.edges || [],
        domainById,
      };
      return CACHE;
    }

    // Remote / static-API mode
    const fetchOpts = { cacheDir, refresh };
    const [cmpIdx, supportArr, benchApi, arenaApi, graphApi, searchIdx, related] = await Promise.all([
      fetchCachedJson(baseUrl, '/api/v1/compare-index.json', fetchOpts),
      fetchCachedJson(baseUrl, '/api/v1/support.json', fetchOpts),
      fetchCachedJson(baseUrl, '/api/v1/benchmarks.json', fetchOpts),
      fetchCachedJson(baseUrl, '/api/v1/arena.json', { ...fetchOpts, optional: true }),
      fetchCachedJson(baseUrl, '/api/v1/graph.json', { ...fetchOpts, optional: true }),
      fetchCachedJson(baseUrl, '/search-index.json', { ...fetchOpts, optional: true }),
      fetchCachedJson(baseUrl, '/rag/related.json', { ...fetchOpts, optional: true }),
    ]);

    const support = {};
    const engMap = supportArr?.engines && typeof supportArr.engines === 'object' ? supportArr.engines : supportArr;
    if (Array.isArray(engMap)) {
      for (const e of engMap) if (e?.engine) support[e.engine] = e;
    } else if (engMap && typeof engMap === 'object') {
      for (const [k, v] of Object.entries(engMap)) {
        if (v && typeof v === 'object' && v.cells) {
          support[k] = { engine: k, name: v.name || k, version: v.version || v.engine_version || null, ...v };
        }
      }
    }

    const techniques = new Map();
    const facts = {};
    const gpuByT4 = {};
    const gpuByL4 = {};
    const gpuByA100 = {};
    const domainById = new Map();

    for (const item of cmpIdx?.items || []) {
      const t = {
        id: item.id,
        title: item.title,
        aliases: [],
        domain: item.domain,
        stage: item.stage,
        realtime: item.realtime,
        style: item.style,
        dynamic: item.dynamic,
        year_introduced: item.year || null,
        cost: { class: item.cost, notes: item.cost_notes || '' },
        summary: item.summary,
        when_to_use: item.when_to_use || '',
        inputs: item.inputs || [],
        outputs: item.outputs || [],
        failure_modes: item.failure_modes || [],
        builds_on: item.builds_on || [],
        combines_with: item.combines_with || [],
        related: [],
        sources: [],
        presets: item.has_live_preset ? [{ id: `${item.id}-live`, runtime: 'glsl-fragment', code: '// fetch full preset via texel_get' }] : [],
        _fidelity: item.fidelity,
        _remote_summary: true,
      };
      techniques.set(item.id, t);
      if (item.domain && item.domain_title) domainById.set(item.domain, { id: item.domain, title: item.domain_title });
      facts[item.id] = {
        support: Object.fromEntries(ENGINES.map((e) => [e, item.support?.[e]?.level || support[e]?.cells?.[item.id]?.level || 'unknown'])),
        cost: item.cost,
        realtime: item.realtime,
        mobile: false,
        dynamic: item.dynamic,
      };
      if (item.gpu_weight) {
        gpuByT4[item.id] = {
          weight_x: item.gpu_weight.weight_x,
          tier: item.gpu_weight.tier,
          p50_ms: item.gpu_weight.p50_ms,
          p95_ms: item.gpu_weight.p95_ms || item.gpu_weight.p50_ms,
          preset_id: item.gpu_weight.preset_id || null,
          execution_fidelity: item.fidelity?.execution_fidelity,
        };
        if (item.gpu_weight.l4) {
          gpuByL4[item.id] = { ...item.gpu_weight.l4, preset_id: item.gpu_weight.preset_id || null };
        }
        if (item.gpu_weight.a100) {
          gpuByA100[item.id] = { ...item.gpu_weight.a100, preset_id: item.gpu_weight.preset_id || null };
        }
      }
    }

    const ideas = new Map();
    for (const c of arenaApi?.open_crosses || arenaApi?.ideas || []) {
      if (c?.id) ideas.set(c.id, c);
    }

    const lineageEdges = (graphApi?.edges || []).filter((e) => e.kind === 'cites' || e.kind === 'extends');

    CACHE = {
      mode: 'remote',
      repoRoot: null,
      siteUrl: baseUrl,
      techniques,
      sources: new Map(),
      ideas,
      support,
      presetProofs: {},
      benchmarks: benchApi || { by_technique: {}, submissions: [] },
      gpuWeights: { by_technique: gpuByT4, hardware: { gpu: 'NVIDIA Tesla T4', resolution: '1920x1080' } },
      gpuWeightsL4: Object.keys(gpuByL4).length ? { by_technique: gpuByL4, hardware: { gpu: 'NVIDIA L4', resolution: '1920x1080' } } : null,
      gpuWeightsA100: Object.keys(gpuByA100).length ? { by_technique: gpuByA100, hardware: { gpu: 'NVIDIA A100', resolution: '1920x1080' } } : null,
      submissions: { items: arenaApi?.proofs || [] },
      bm25Data: searchIdx ? { index: searchIdx.index || searchIdx, synonyms: searchIdx.synonyms || [] } : null,
      facts,
      related: related || {},
      lineageEdges,
      domainById,
    };
    return CACHE;
  }

  async function fetchFullTechnique(C, id) {
    const local = C.techniques.get(id);
    if (!local) throw new Error(`Technique "${id}" not found`);
    if (C.mode === 'local') return local;
    if (remoteDetailCache.has(id)) return remoteDetailCache.get(id);
    const full = await fetchCachedJson(baseUrl, `/api/v1/t/${encodeURIComponent(id)}.json`, { cacheDir, refresh, optional: true });
    if (full) {
      remoteDetailCache.set(id, full);
      return full;
    }
    return local;
  }

  function fidelityOf(C, id, preferredPresetId = null) {
    const t = C.techniques.get(id);
    if (!t) {
      return {
        execution_fidelity: 'none',
        label: 'No live shader',
        benchmark_eligible: false,
        preset_id: null,
        glsl: null,
      };
    }
    if (t._remote_summary && t._fidelity) return t._fidelity;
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
      p95_ms: row.p95_ms ?? null,
      min_ms: row.min_ms ?? null,
      iqr_ms: row.iqr_ms ?? null,
      preset_id: row.preset_id ?? null,
      execution_fidelity: fid.execution_fidelity,
      fidelity_label: fid.label,
      benchmark_eligible: fid.benchmark_eligible,
      frames: row.frames ?? null,
      method: row.method ?? null,
      gpu: C.gpuWeights.hardware?.gpu || 'NVIDIA Tesla T4',
      resolution: C.gpuWeights.hardware?.resolution || '1920x1080',
      baseline_ms: C.gpuWeights.baseline?.p50_ms || null,
      ...(l4 && Number.isFinite(l4.p50_ms) ? {
        l4: {
          weight_x: l4.weight_x,
          tier: l4.tier,
          p50_ms: l4.p50_ms,
          p95_ms: l4.p95_ms ?? null,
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
          p95_ms: a100.p95_ms ?? null,
          speedup_x: row.p50_ms > 0 && a100.p50_ms > 0 ? Number((row.p50_ms / a100.p50_ms).toFixed(2)) : null,
          gpu: C.gpuWeightsA100.hardware?.gpu || 'NVIDIA A100',
          baseline_ms: C.gpuWeightsA100.baseline?.p50_ms || null,
        },
      } : {}),
    };
  }

  function orderPipeline(ts) {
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
    return best;
  }

  function buildToolsSchema(count) {
    return [
      {
        name: 'texel_search',
        description: `Hybrid retrieval (BM25 + facet rerank + bge-small-en-v1.5 semantic neighbors + lineage graph RRF + symptom matching) across ${count} verified 3D graphics techniques. Returns execution_fidelity, standardized GPU weight, and retrieval signals.`,
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Technique name, visual symptom, engine, or rendering goal' },
            mode: { type: 'string', enum: ['hybrid', 'bm25', 'symptom'], default: 'hybrid' },
            domain: { type: 'string', enum: [...DOMAIN_IDS] },
            stage: { type: 'string', enum: [...STAGE_IDS] },
            engine: { type: 'string', enum: ENGINES },
            realtime: { type: 'string', enum: ['realtime', 'interactive', 'offline'] },
            max_weight_x: { type: 'number', minimum: 0 },
            limit: { type: 'integer', minimum: 1, maximum: 25, default: 8 },
          },
          required: ['query'],
        },
      },
      {
        name: 'texel_choose',
        description: 'Select 3D techniques by hard constraints (engine, stage, realtime, style, dynamic, max_cost, max_weight_x, weight_tier), sorting by gpu_weight.weight_x ascending when a budget or weight filter is set.',
        inputSchema: {
          type: 'object',
          properties: {
            engine: { type: 'string', enum: ENGINES },
            stage: { type: 'string', enum: [...STAGE_IDS] },
            realtime: { type: 'string', enum: ['realtime', 'interactive', 'offline'] },
            style: { type: 'string', enum: ['photoreal', 'stylized', 'both'] },
            dynamic: { type: 'string', enum: ['dynamic', 'static', 'both'] },
            max_cost: { type: 'string', enum: ['cheap', 'medium', 'heavy', 'offline'] },
            max_weight_x: { type: 'number', minimum: 0 },
            weight_tier: { type: 'string', enum: ['feather', 'light', 'medium', 'heavy', 'extreme'] },
            contains: { type: 'string' },
            limit: { type: 'integer', minimum: 1, maximum: 30, default: 10 },
          },
        },
      },
      {
        name: 'texel_get',
        description: 'Fetch a complete verified 3D technique entry: how it works, when to use it, engine switches with docs evidence, runnable presets with execution_fidelity, standardized GPU weights (T4/L4/A100), field marks, and authority-verified citations.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Technique slug, e.g. "radiance-cascades" or "anisotropic-kuwahara"' },
          },
          required: ['id'],
        },
      },
      {
        name: 'texel_diagnose',
        description: 'Diagnose a visual rendering artifact (shadow acne, peter-panning, light leaking, ghosting, disocclusion halos, specular shimmer, fireflies, banding, etc.) using 16 curated artifact archetypes and 1,866+ documented field marks.',
        inputSchema: {
          type: 'object',
          properties: {
            symptom: { type: 'string', description: 'What you see on screen, e.g. "diagonal stripes on lit slopes", "ghosting trails", "shadow acne"' },
            category: { type: 'string', enum: SYMPTOM_CATEGORIES.map((c) => c.id) },
            engine: { type: 'string', enum: ENGINES },
            limit: { type: 'integer', minimum: 1, maximum: 20, default: 8 },
          },
          required: ['symptom'],
        },
      },
      {
        name: 'texel_compare',
        description: 'Compare 2 to 4 techniques head-to-head across execution fidelity, measured GPU weight (T4/L4/A100), cost class, inputs/outputs, pairwise pipeline compatibility, 8-engine support switches, and failure modes.',
        inputSchema: {
          type: 'object',
          properties: {
            techniques: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
            gpu: { type: 'string', enum: ['t4', 'l4', 'a100'], default: 't4' },
            engines: { type: 'array', items: { type: 'string', enum: ENGINES } },
          },
          required: ['techniques'],
        },
      },
      {
        name: 'texel_engine_matrix',
        description: 'Inspect verified engine/API support (builtin, official, plugin, none, unknown) with exact API switches and docs links for an engine across a domain, stage, or explicit technique list.',
        inputSchema: {
          type: 'object',
          properties: {
            engine: { type: 'string', enum: ENGINES },
            level: { type: 'string', enum: ['builtin', 'official', 'plugin', 'none', 'unknown', 'n/a'] },
            domain: { type: 'string', enum: [...DOMAIN_IDS] },
            stage: { type: 'string', enum: [...STAGE_IDS] },
            techniques: { type: 'array', items: { type: 'string' }, maxItems: 40 },
            limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
          },
          required: ['engine'],
        },
      },
      {
        name: 'texel_pipeline_scaffold',
        description: 'Generate a ready-to-paste, dataflow-ordered starter scaffold for 1 to 4 techniques targeting threejs, webgpu, godot, unity, unreal, or raw glsl, with combined verified GPU frame budget and engine switch checklist.',
        inputSchema: {
          type: 'object',
          properties: {
            techniques: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4 },
            engine: { type: 'string', enum: ['threejs', 'webgpu', 'godot', 'unity', 'unreal', 'glsl'], default: 'threejs' },
            gpu: { type: 'string', enum: ['t4', 'l4', 'a100'], default: 't4' },
          },
          required: ['techniques'],
        },
      },
      {
        name: 'texel_lineage',
        description: 'Trace verified academic citation ancestry, conceptual builds_on links, descendants, semantic neighbors, and best pairings for a technique.',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Technique slug' },
            depth: { type: 'integer', minimum: 1, maximum: 2, default: 1 },
          },
          required: ['id'],
        },
      },
      {
        name: 'texel_cross_check',
        description: 'Check dataflow compatibility (outputs ∩ inputs) across 2 to 4 techniques, find the optimal pipeline order, check existing Crosses, and return a Studio deep-link.',
        inputSchema: {
          type: 'object',
          properties: {
            techniques: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
          },
          required: ['techniques'],
        },
      },
      {
        name: 'texel_budget_plan',
        description: 'Plan a multi-stage rendering pipeline within a frame budget (e.g. 60 fps = 16.67 ms) using verified-shader GPU weights (T4/L4/A100), downgrading the heaviest stages until the pipeline fits.',
        inputSchema: {
          type: 'object',
          properties: {
            stages: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 8 },
            target_fps: { type: 'number', minimum: 1, maximum: 240, default: 60 },
            budget_ms: { type: 'number', minimum: 0.1 },
            gpu: { type: 'string', enum: ['t4', 'l4', 'a100'], default: 't4' },
            engine: { type: 'string', enum: ENGINES },
            realtime: { type: 'boolean', default: true },
            include_diagrams: { type: 'boolean', default: false },
          },
          required: ['stages'],
        },
      },
      {
        name: 'texel_scene_recipe',
        description: 'Return a complete 6-stage 3D look-dev recipe (Sky/IBL, Shadows, AO/GI, Materials/Micro-Relief, Water/Atmosphere, Post/AA) with verified engine switches, GPU budget, shortcut-to-upgrade warnings, starter scaffold, 8-point visual audit checklist, and optional symptom diagnosis.',
        inputSchema: {
          type: 'object',
          properties: {
            engine: {
              type: 'string',
              enum: PLAYBOOK_ENGINES.map((e) => e.id),
              default: 'threejs',
              description: 'Target rendering engine (threejs, babylonjs, godot, unity, unreal, blender, webgpu)',
            },
            archetype: {
              type: 'string',
              description: `Scene archetype slug (${SCENE_ARCHETYPES.map((a) => a.id).join(', ')}) or any free-text 3D scene/game description (e.g. "rainy cyberpunk street at night", "automotive studio turntable", "stylized anime forest", "outdoor plaza").`,
              default: 'outdoor-architecture',
            },
            features: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional scene features/modifiers (e.g. ["neon", "rain", "character", "metal", "foliage", "water", "fog", "interior", "stylized"])',
            },
            lighting: {
              type: 'string',
              description: 'Optional lighting mood (e.g. "twilight", "golden-hour", "overcast", "night", "interior")',
            },
            target_fps: {
              type: 'number',
              minimum: 15,
              maximum: 240,
              default: 60,
            },
            visual_flaws: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional observed screenshot flaws to diagnose and fold into upgrade recommendations (e.g. ["blurry shadows", "flat plastic tiles", "repeating stone pattern"])',
            },
          },
        },
      },
      {
        name: 'texel_arena_list',
        description: 'List open Open Graphics Arena bounties: untested Crosses, WebGL2/WebGPU techniques lacking a verified live preset, or unknown engine support cells.',
        inputSchema: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['crosses', 'missing-presets', 'unknown-support', 'all'], default: 'crosses' },
            domain: { type: 'string' },
            engine: { type: 'string', enum: ENGINES },
            limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
          },
        },
      },
      {
        name: 'texel_scaffold_submission',
        description: 'Create a schema-valid submission JSON under data/submissions/<id>.json (local repository checkout mode only).',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            kind: { type: 'string', enum: ['cross-proof', 'preset', 'benchmark', 'support-update', 'field-mark'] },
            contributor_handle: { type: 'string' },
            contributor_type: { type: 'string', enum: ['human', 'agent'], default: 'agent' },
            payload: { type: 'object' },
            dry_run: { type: 'boolean', default: false },
          },
          required: ['id', 'kind', 'contributor_handle', 'payload'],
        },
      },
      {
        name: 'texel_validate_submission',
        description: 'Run the local Texel CI Referee (verify-submission.mjs --prove) against a submission file (local repository checkout mode only).',
        inputSchema: {
          type: 'object',
          properties: {
            file: { type: 'string' },
            prove: { type: 'boolean', default: true },
            network: { type: 'boolean', default: false },
          },
          required: ['file'],
        },
      },
    ];
  }

  async function handleTool(name, args = {}) {
    const C = await loadCorpus();

    if (name === 'texel_search') {
      if (!C.bm25Data) throw new Error('Search index not available; run `node scripts/build.mjs` in a local checkout or use remote mode.');
      const limit = Math.min(25, Math.max(1, Number(args.limit || 8)));
      const mode = ['hybrid', 'bm25', 'symptom'].includes(args.mode) ? args.mode : 'hybrid';
      const engKey = normalizeEngine(args.engine);
      const hits = hybridSearch(C, args.query, {
        limit,
        mode,
        domain: args.domain || null,
        stage: args.stage || null,
        engine: engKey,
        realtime: args.realtime || null,
        maxWeightX: args.max_weight_x ?? null,
        weightOf: (id) => gpuWeightOf(C, id),
      });
      return hits.map(({ id, score, signals }) => {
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
          mode,
          signals,
          has_live_preset: C.mode === 'local'
            ? (t.presets || []).some((pr) => C.presetProofs[pr.id]?.ok)
            : (t.presets || []).length > 0,
          url: `${C.siteUrl}/t/${id}/`,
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
          live_presets: (t.presets || []).filter((pr) => C.mode === 'remote' || C.presetProofs[pr.id]?.ok).map((pr) => pr.id),
          benchmarks: C.benchmarks.by_technique?.[t.id] || [],
          url: `${C.siteUrl}/t/${t.id}/`,
          summary: t.summary,
        };
      });
    }

    if (name === 'texel_get') {
      const t = await fetchFullTechnique(C, args.id);
      const engSupport = Object.fromEntries(
        Object.entries(C.support).map(([eng, e]) => [eng, e.cells?.[t.id] || { level: 'unknown' }])
      );
      const extraMarks = (C.submissions.items || []).filter((s) => s.kind === 'field-mark' && s.technique_id === t.id);
      const gw = gpuWeightOf(C, t.id);
      const fid = classifyTechniqueFidelity(t, gw?.preset_id || null);
      const citedBy = C.lineageEdges.filter((e) => e.to === t.id).map((e) => e.from);
      const cites = C.lineageEdges.filter((e) => e.from === t.id).map((e) => e.to);
      return {
        ...t,
        url: `${C.siteUrl}/t/${t.id}/`,
        execution_fidelity: fid.execution_fidelity,
        fidelity_label: fid.label,
        benchmark_eligible: fid.benchmark_eligible,
        engine_support: engSupport,
        sources: C.mode === 'local'
          ? (t.sources || []).map((r) => ({ role: r.role, ...(C.sources.get(r.key) || { key: r.key }) }))
          : (t.sources || []),
        presets: (t.presets || []).map((pr) => ({
          ...pr,
          execution_fidelity: classifyPresetFidelity(t, pr).execution_fidelity,
          proof: C.presetProofs[pr.id] || null,
        })),
        gpu_weight: gw,
        lineage_summary: {
          cites,
          cited_by: citedBy,
          semantic_neighbors: (C.related[t.id] || []).slice(0, 5).map((entry) => (
            Array.isArray(entry) ? { id: entry[0], sim: entry[1] } : { id: entry }
          )),
        },
        benchmarks: C.benchmarks.by_technique?.[t.id] || [],
        community_field_marks: extraMarks,
      };
    }

    if (name === 'texel_diagnose') {
      const symptom = String(args.symptom || '').trim();
      if (!symptom) throw new Error('texel_diagnose requires a non-empty symptom string.');
      const cat = args.category || null;
      const engKey = normalizeEngine(args.engine);
      const limit = Math.min(20, Math.max(1, Number(args.limit || 8)));
      const low = symptom.toLowerCase();
      const tokens = low.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

      const archMatches = [];
      for (const a of SYMPTOM_ARCHETYPES) {
        if (cat && a.category !== cat) continue;
        const regexHit = (a.patterns || []).some((re) => re.test(symptom));
        const textHay = `${a.id} ${a.title} ${a.summary} ${a.quick_check}`.toLowerCase();
        const tokHits = tokens.filter((w) => textHay.includes(w)).length;
        if (!regexHit && tokHits === 0) continue;
        const score = (regexHit ? 10 : 0) + tokHits * 2;
        const culprits = [...C.techniques.values()]
          .filter((t) => (t.failure_modes || []).some((m) => (a.patterns || []).some((re) => re.test(m))))
          .slice(0, 8)
          .map((t) => ({ id: t.id, title: t.title, domain: t.domain }));
        const remedies = (a.remedies || [])
          .filter((r) => C.techniques.has(r.id))
          .map((r) => {
            const rt = C.techniques.get(r.id);
            const gw = gpuWeightOf(C, r.id);
            return {
              id: r.id,
              title: rt.title,
              why: r.why,
              gpu_weight_x: gw?.benchmark_eligible ? gw.weight_x : null,
              engine_support: engKey ? (C.support?.[engKey]?.cells?.[r.id] || { level: 'unknown' }) : undefined,
              url: `${C.siteUrl}/t/${r.id}/`,
            };
          });
        archMatches.push({
          id: a.id,
          title: a.title,
          category: a.category,
          score,
          summary: a.summary,
          quick_check: a.quick_check,
          culprits,
          remedies,
          compare_url: `${C.siteUrl}/compare/?t=${encodeURIComponent((a.compare_ids || []).join(','))}`,
        });
      }
      archMatches.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

      // Direct corpus failure-mode search across all techniques (stop-word filtered + matched archetype patterns)
      const DIAG_STOP = new Set(['a', 'an', 'the', 'on', 'in', 'at', 'of', 'to', 'for', 'with', 'from', 'by', 'as', 'is', 'are', 'my', 'i', 'see', 'seeing', 'look', 'looks', 'like', 'very', 'too', 'when', 'and', 'or', 'it', 'its', 'this', 'that', 'around', 'across', 'surfaces', 'objects']);
      const contentTokens = tokens.filter((w) => !DIAG_STOP.has(w));
      const activeTokens = contentTokens.length ? contentTokens : tokens;
      const topArchPatterns = archMatches.slice(0, 2).flatMap((am) => {
        const raw = SYMPTOM_ARCHETYPES.find((x) => x.id === am.id);
        return raw?.patterns || [];
      });
      const fieldMarkHits = [];
      for (const t of C.techniques.values()) {
        const matchedMarks = [];
        let score = 0;
        for (const m of t.failure_modes || []) {
          const ml = m.toLowerCase();
          if (ml.includes(low)) {
            score += 8;
            matchedMarks.push(m);
          } else if (activeTokens.length && activeTokens.every((w) => ml.includes(w))) {
            score += 6;
            matchedMarks.push(m);
          } else if (topArchPatterns.some((re) => re.test(m))) {
            score += 4;
            matchedMarks.push(m);
          } else if (activeTokens.length >= 2) {
            const hits = activeTokens.filter((w) => ml.includes(w)).length;
            if (hits >= Math.max(2, Math.ceil(activeTokens.length * 0.5))) {
              score += hits;
              matchedMarks.push(m);
            }
          }
        }
        if (matchedMarks.length) {
          fieldMarkHits.push({
            id: t.id,
            title: t.title,
            domain: t.domain,
            stage: t.stage,
            score,
            matched_failure_modes: matchedMarks.slice(0, 3),
            engine_support: engKey ? (C.support?.[engKey]?.cells?.[t.id] || { level: 'unknown' }) : undefined,
            url: `${C.siteUrl}/t/${t.id}/`,
          });
        }
      }
      fieldMarkHits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

      return {
        symptom,
        diagnose_url: `${C.siteUrl}/diagnose/?q=${encodeURIComponent(symptom)}`,
        matched_archetypes: archMatches.slice(0, 4),
        corpus_field_mark_hits: fieldMarkHits.slice(0, limit),
      };
    }

    if (name === 'texel_compare') {
      const ids = Array.isArray(args.techniques) ? [...new Set(args.techniques.map((s) => String(s || '').trim()).filter(Boolean))] : [];
      if (ids.length < 2 || ids.length > 4) {
        throw new Error('texel_compare requires techniques: 2 to 4 unique technique ids.');
      }
      const gpu = ['t4', 'l4', 'a100'].includes(String(args.gpu || 't4').toLowerCase()) ? String(args.gpu || 't4').toLowerCase() : 't4';
      const engList = Array.isArray(args.engines) && args.engines.length
        ? args.engines.map(normalizeEngine).filter((e) => ENGINES.includes(e))
        : ENGINES;

      const ts = ids.map((id) => {
        const t = C.techniques.get(id);
        if (!t) throw new Error(`Unknown technique "${id}"`);
        return t;
      });
      const pipeline = orderPipeline(ts);

      const items = ts.map((t) => {
        const gw = gpuWeightOf(C, t.id);
        const fid = fidelityOf(C, t.id, gw?.preset_id || null);
        const gpuMetrics = !gw ? null : gpu === 'l4' && gw.l4 ? gw.l4 : gpu === 'a100' && gw.a100 ? gw.a100 : {
          weight_x: gw.weight_x, tier: gw.tier, p50_ms: gw.p50_ms, p95_ms: gw.p95_ms, gpu: gw.gpu,
        };
        const sup = Object.fromEntries(engList.map((e) => [e, C.support?.[e]?.cells?.[t.id] || { level: 'unknown' }]));
        return {
          id: t.id,
          title: t.title,
          domain: t.domain,
          stage: t.stage,
          realtime: t.realtime,
          style: t.style,
          dynamic: t.dynamic,
          year: t.year_introduced || null,
          cost: t.cost?.class || null,
          execution_fidelity: fid.execution_fidelity,
          benchmark_eligible: fid.benchmark_eligible,
          gpu_metrics: fid.benchmark_eligible ? gpuMetrics : null,
          gpu_note: !gw ? 'unmeasured' : !fid.benchmark_eligible ? `excluded (${fid.execution_fidelity})` : 'verified',
          inputs: t.inputs || [],
          outputs: t.outputs || [],
          failure_modes: (t.failure_modes || []).slice(0, 3),
          engine_support: sup,
          url: `${C.siteUrl}/t/${t.id}/`,
        };
      });

      const eligibleWithMs = items.filter((x) => x.benchmark_eligible && Number.isFinite(x.gpu_metrics?.p50_ms));
      const fastest = eligibleWithMs.length ? [...eligibleWithMs].sort((a, b) => a.gpu_metrics.p50_ms - b.gpu_metrics.p50_ms)[0] : null;
      const keyDifferences = [];
      if (new Set(items.map((x) => x.cost)).size > 1) keyDifferences.push(`cost: ${items.map((x) => `${x.id}=${x.cost || 'n/a'}`).join(', ')}`);
      if (new Set(items.map((x) => x.realtime)).size > 1) keyDifferences.push(`realtime: ${items.map((x) => `${x.id}=${x.realtime}`).join(', ')}`);
      if (fastest && eligibleWithMs.length > 1) {
        const slowest = [...eligibleWithMs].sort((a, b) => b.gpu_metrics.p50_ms - a.gpu_metrics.p50_ms)[0];
        const ratio = (slowest.gpu_metrics.p50_ms / Math.max(1e-6, fastest.gpu_metrics.p50_ms)).toFixed(2);
        keyDifferences.push(`verified ${gpu.toUpperCase()} timing: ${fastest.id} (${fastest.gpu_metrics.p50_ms} ms) is ${ratio}x faster than ${slowest.id} (${slowest.gpu_metrics.p50_ms} ms)`);
      }

      return {
        gpu,
        compare_url: `${C.siteUrl}/compare/?t=${encodeURIComponent(ids.join(','))}`,
        studio_url: `${C.siteUrl}/studio/#nodes=${encodeURIComponent(pipeline.order.map((t) => t.id).join(','))}`,
        fastest_verified: fastest ? { id: fastest.id, p50_ms: fastest.gpu_metrics.p50_ms, weight_x: fastest.gpu_metrics.weight_x } : null,
        pipeline_compatibility: {
          connects_end_to_end: pipeline.connected === pipeline.order.length - 1,
          recommended_order: pipeline.order.map((t) => t.id),
          edges: pipeline.edges,
        },
        key_differences: keyDifferences,
        items,
      };
    }

    if (name === 'texel_engine_matrix') {
      const engKey = normalizeEngine(args.engine);
      if (!engKey || !C.support[engKey]) {
        throw new Error(`Unknown engine "${args.engine}". Supported engines: ${Object.keys(C.support).join(', ')}`);
      }
      const limit = Math.min(50, Math.max(1, Number(args.limit || 20)));
      const cells = C.support[engKey].cells || {};
      const counts = { builtin: 0, official: 0, plugin: 0, none: 0, unknown: 0, 'n/a': 0 };
      const filterSet = Array.isArray(args.techniques) && args.techniques.length ? new Set(args.techniques) : null;
      const rows = [];
      for (const t of C.techniques.values()) {
        if (filterSet && !filterSet.has(t.id)) continue;
        if (args.domain && t.domain !== args.domain) continue;
        if (args.stage && t.stage !== args.stage) continue;
        const c = cells[t.id] || { level: 'unknown' };
        const lvl = c.level || 'unknown';
        counts[lvl] = (counts[lvl] || 0) + 1;
        if (args.level && lvl !== args.level) continue;
        rows.push({
          id: t.id,
          title: t.title,
          domain: t.domain,
          stage: t.stage,
          level: lvl,
          how: c.how || null,
          evidence: c.evidence || null,
          checked: c.checked || null,
          url: `${C.siteUrl}/t/${t.id}/`,
        });
      }
      const RANK = { builtin: 0, official: 1, plugin: 2, none: 3, unknown: 4, 'n/a': 5 };
      rows.sort((a, b) => (RANK[a.level] ?? 9) - (RANK[b.level] ?? 9) || a.title.localeCompare(b.title));
      return {
        engine: engKey,
        engine_name: C.support[engKey].name || engKey,
        engine_version: C.support[engKey].version || null,
        summary_counts: counts,
        total_matching: rows.length,
        items: rows.slice(0, limit),
      };
    }

    if (name === 'texel_pipeline_scaffold') {
      const ids = Array.isArray(args.techniques) ? [...new Set(args.techniques.map((s) => String(s || '').trim()).filter(Boolean))] : [];
      if (ids.length < 1 || ids.length > 4) {
        throw new Error('texel_pipeline_scaffold requires techniques: 1 to 4 unique technique ids.');
      }
      const rawEng = String(args.engine || 'threejs').toLowerCase();
      const targetEngine = ['threejs', 'webgpu', 'godot', 'unity', 'unreal', 'glsl'].includes(rawEng) ? rawEng : 'threejs';
      const gpu = ['t4', 'l4', 'a100'].includes(String(args.gpu || 't4').toLowerCase()) ? String(args.gpu || 't4').toLowerCase() : 't4';

      const ts = await Promise.all(ids.map((id) => fetchFullTechnique(C, id)));
      const pipeline = ts.length > 1 ? orderPipeline(ts) : { order: ts, edges: [], connected: 0 };

      const requiredInputs = new Set();
      const producedOutputs = new Set();
      let totalVerifiedMs = 0;
      const warnings = [];
      const passes = pipeline.order.map((t, idx) => {
        for (const inp of t.inputs || []) if (!producedOutputs.has(inp)) requiredInputs.add(inp);
        for (const out of t.outputs || []) producedOutputs.add(out);
        const gw = gpuWeightOf(C, t.id);
        const fid = classifyTechniqueFidelity(t, gw?.preset_id || null);
        const ms = fid.benchmark_eligible && gw
          ? (gpu === 'l4' && gw.l4 ? gw.l4.p50_ms : gpu === 'a100' && gw.a100 ? gw.a100.p50_ms : gw.p50_ms)
          : null;
        if (Number.isFinite(ms)) totalVerifiedMs += ms;
        else warnings.push(`${t.id}: no verified-shader ${gpu.toUpperCase()} timing (${fid.execution_fidelity}).`);
        const engCell = targetEngine !== 'glsl' ? (C.support?.[targetEngine]?.cells?.[t.id] || { level: 'unknown' }) : null;
        const glslPreset = (t.presets || []).find((pr) => pr.runtime === 'glsl-fragment' && pr.code) || null;
        return {
          pass: idx + 1,
          id: t.id,
          title: t.title,
          stage: t.stage,
          execution_fidelity: fid.execution_fidelity,
          estimated_p50_ms: ms,
          inputs: t.inputs || [],
          outputs: t.outputs || [],
          engine_switch: engCell,
          has_glsl_reference: Boolean(glslPreset),
          preset_id: glslPreset?.id || null,
          preset_snippet: glslPreset?.code ? glslPreset.code.slice(0, 600) : null,
        };
      });

      const unlinked = pipeline.edges.filter((e) => e.shared_io.length === 0);
      for (const e of unlinked) {
        warnings.push(`Dataflow bridge needed between ${e.from} -> ${e.to} (no direct outputs ∩ inputs match).`);
      }

      const generated = generatePipelineScaffold(pipeline.order, {
        engine: targetEngine,
        gpu,
        siteUrl: C.siteUrl,
        getSupport: (t, e) => (e === 'glsl' ? null : (C.support?.[e]?.cells?.[t.id] || { level: 'unknown' })),
        getMs: (t, g) => {
          const gw = gpuWeightOf(C, t.id);
          const fid = classifyTechniqueFidelity(t, gw?.preset_id || null);
          if (!fid.benchmark_eligible || !gw) return null;
          return g === 'l4' && gw.l4 ? gw.l4.p50_ms : g === 'a100' && gw.a100 ? gw.a100.p50_ms : gw.p50_ms;
        },
      });

      return {
        engine: targetEngine,
        ext: generated.ext,
        gpu,
        connects_end_to_end: pipeline.order.length <= 1 || pipeline.connected === pipeline.order.length - 1,
        required_scene_inputs: [...requiredInputs],
        final_outputs: [...producedOutputs],
        estimated_verified_ms: Number(totalVerifiedMs.toFixed(4)),
        warnings,
        passes,
        scaffold_code: generated.code,
        compare_url: ids.length >= 2 ? `${C.siteUrl}/compare/?t=${encodeURIComponent(ids.join(','))}` : null,
        studio_url: `${C.siteUrl}/studio/#nodes=${encodeURIComponent(pipeline.order.map((t) => t.id).join(','))}`,
      };
    }

    if (name === 'texel_lineage') {
      const id = String(args.id || '').trim();
      const root = C.techniques.get(id);
      if (!root) throw new Error(`Technique "${id}" not found`);
      const depth = Math.min(2, Math.max(1, Number(args.depth || 1)));

      const describe = (tid, relation, via = null) => {
        const t = C.techniques.get(tid);
        if (!t) return null;
        return {
          id: tid,
          title: t.title,
          year: t.year_introduced || null,
          domain: t.domain,
          relation,
          ...(via ? { via } : {}),
          url: `${C.siteUrl}/t/${tid}/`,
        };
      };

      const ancestorsMap = new Map();
      const descendantsMap = new Map();

      const walkAncestors = (curId, d) => {
        if (d > depth) return;
        const t = C.techniques.get(curId);
        for (const b of t?.builds_on || []) {
          if (b !== id && !ancestorsMap.has(b)) {
            const item = describe(b, d === 1 ? 'builds_on' : 'builds_on (2-hop)');
            if (item) { ancestorsMap.set(b, item); walkAncestors(b, d + 1); }
          }
        }
        for (const e of C.lineageEdges) {
          if (e.from === curId && e.to !== id && !ancestorsMap.has(e.to)) {
            const item = describe(e.to, d === 1 ? `cites (${e.authority || 'graph'})` : 'cites (2-hop)', e.via || null);
            if (item) { ancestorsMap.set(e.to, item); walkAncestors(e.to, d + 1); }
          }
        }
      };

      const walkDescendants = (curId, d) => {
        if (d > depth) return;
        for (const t of C.techniques.values()) {
          if ((t.builds_on || []).includes(curId) && t.id !== id && !descendantsMap.has(t.id)) {
            const item = describe(t.id, d === 1 ? 'extended_by' : 'extended_by (2-hop)');
            if (item) { descendantsMap.set(t.id, item); walkDescendants(t.id, d + 1); }
          }
        }
        for (const e of C.lineageEdges) {
          if (e.to === curId && e.from !== id && !descendantsMap.has(e.from)) {
            const item = describe(e.from, d === 1 ? `cited_by (${e.authority || 'graph'})` : 'cited_by (2-hop)', e.via || null);
            if (item) { descendantsMap.set(e.from, item); walkDescendants(e.from, d + 1); }
          }
        }
      };

      walkAncestors(id, 1);
      walkDescendants(id, 1);

      const ancestors = [...ancestorsMap.values()].sort((a, b) => (a.year || 9999) - (b.year || 9999));
      const descendants = [...descendantsMap.values()].sort((a, b) => (a.year || 9999) - (b.year || 9999));
      const pairings = (root.combines_with || []).map((pid) => describe(pid, 'combines_with')).filter(Boolean);
      const semanticNeighbors = (C.related[id] || [])
        .map((entry, idx) => {
          const nid = Array.isArray(entry) ? entry[0] : entry;
          const sim = Array.isArray(entry) ? Number(Number(entry[1]).toFixed(3)) : null;
          const item = describe(nid, 'semantic_neighbor');
          return item ? { ...item, rank: idx + 1, ...(sim !== null ? { cosine_sim: sim } : {}) } : null;
        })
        .filter(Boolean);

      return {
        technique: describe(id, 'self'),
        depth,
        ancestors,
        descendants,
        combines_with: pairings,
        semantic_neighbors: semanticNeighbors,
      };
    }

    if (name === 'texel_cross_check') {
      const ids = args.techniques || [];
      const ts = ids.map((id) => {
        const t = C.techniques.get(id);
        if (!t) throw new Error(`Unknown technique "${id}"`);
        return t;
      });
      const best = orderPipeline(ts);
      const existing = [...C.ideas.values()].filter((i) => ids.every((id) => (i.techniques || []).includes(id)) || (i.techniques || []).every((id) => ids.includes(id)));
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
        for (const s of C.submissions.items || []) if (s.kind === 'cross-proof' || s.idea_id) (proofMap.get(s.idea_id) || proofMap.set(s.idea_id, []).get(s.idea_id)).push(s);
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
          .filter((t) => (!args.domain || t.domain === args.domain) && (C.mode === 'remote' || (t.platforms || []).some((pl) => pl === 'webgl2' || pl === 'webgpu')) && !(t.presets || []).some((pr) => C.presetProofs[pr.id]?.ok))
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
      if (C.mode !== 'local') {
        throw new Error('texel_scaffold_submission requires a local Texel Atlas git checkout (pass --repo=<path> or run inside the repository).');
      }
      const rawId = String(args.id || '').trim();
      if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(rawId)) {
        throw new Error(`Invalid submission id "${rawId}": must match /^[a-z0-9][a-z0-9-]{1,80}$/ (lowercase slug only, no path separators).`);
      }
      const subDir = path.resolve(path.join(C.repoRoot, 'data', 'submissions'));
      const rel = `data/submissions/${rawId}.json`;
      const abs = path.resolve(path.join(C.repoRoot, rel));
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
      if (C.mode !== 'local') {
        throw new Error('texel_validate_submission requires a local Texel Atlas git checkout (pass --repo=<path> or run inside the repository).');
      }
      const fileAbs = path.isAbsolute(args.file) ? args.file : path.join(C.repoRoot, args.file);
      const flags = [`--file=${fileAbs}`, '--json'];
      if (args.prove !== false) flags.push('--prove');
      if (args.network === true) flags.push('--network');
      try {
        const stdout = execFileSync(process.execPath, [path.join(C.repoRoot, 'scripts', 'verify-submission.mjs'), ...flags], {
          cwd: C.repoRoot,
          encoding: 'utf8',
          timeout: 90000,
        });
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
      if (rawGpu === 'a100' && !hasA100) throw new Error('NVIDIA A100 GPU weight table is not present. Use gpu: "t4" or "l4".');
      if (rawGpu === 'l4' && !hasL4) throw new Error('NVIDIA L4 GPU weight table is not present. Use gpu: "t4".');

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
        const liveCount = (t.presets || []).filter((pr) => C.mode === 'remote' || C.presetProofs[pr.id]?.ok).length;
        const liveScore = liveCount > 0 ? 12 + Math.min(4, liveCount) : 0;
        const citeScore = Math.min(12, (t.sources?.length || 0) * 1.5 + (t.combines_with?.length || 0) * 1.5);
        const fidBonus = fid?.execution_fidelity === 'faithful-pass' ? 10 : fid?.execution_fidelity === 'reduced-sandbox' ? 4 : -15;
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
            const raw = bm25Search(C.bm25Data.index, query, { synonyms: C.bm25Data.synonyms, limit: 100 });
            const ranked = bm25Rerank(raw, query, (id) => C.facts[id]);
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
      for (let i = 0; i < stageCands.length; i++) {
        const cands = stageCands[i].cands;
        let pick = cands.findIndex((c) => !usedIds.has(c.t.id));
        if (pick === -1 && cands.length > 0) pick = 0;
        chosenIdx[i] = pick;
        if (pick >= 0) usedIds.add(cands[pick].t.id);
      }
      const currentPick = (i) => (chosenIdx[i] >= 0 ? stageCands[i].cands[chosenIdx[i]] : null);
      const computeTotalMs = () => stageCands.reduce((acc, _, i) => acc + (currentPick(i)?.gw.p50_ms || 0), 0);

      let guard = 0;
      while (computeTotalMs() > budgetMs && guard++ < 200) {
        const otherIds = (skipIdx) => new Set(stageCands.map((_, j) => (j !== skipIdx ? currentPick(j)?.t.id : null)).filter(Boolean));
        let bestMove = null;
        for (let i = 0; i < stageCands.length; i++) {
          const cur = currentPick(i);
          if (!cur) continue;
          const blocked = otherIds(i);
          const cands = stageCands[i].cands;
          let nextIdx = -1;
          for (let j = 0; j < cands.length; j++) {
            if (j === chosenIdx[i] || blocked.has(cands[j].t.id)) continue;
            if (cands[j].gw.p50_ms < cur.gw.p50_ms - 1e-6) { nextIdx = j; break; }
          }
          if (nextIdx === -1) continue;
          const saved = cur.gw.p50_ms - cands[nextIdx].gw.p50_ms;
          if (!bestMove || cur.gw.p50_ms > bestMove.curMs + 1e-6 || (Math.abs(cur.gw.p50_ms - bestMove.curMs) <= 1e-6 && saved > bestMove.saved)) {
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
          const alts = st.cands.filter((c) => !sel || c.t.id !== sel.t.id).slice(0, 4).map(formatPick);
          return {
            query: st.query,
            selected: sel ? formatPick(sel) : null,
            ...(st.reason ? { reason: st.reason } : {}),
            alternatives: alts,
          };
        }),
      };
    }

    if (name === 'texel_scene_recipe') {
      const engNorm = normalizeEngine(args.engine) || 'threejs';
      const targetEngine = PLAYBOOK_ENGINES.some((e) => e.id === engNorm) ? engNorm : 'threejs';
      const archetype = String(args.archetype || 'outdoor-architecture').trim() || 'outdoor-architecture';
      const features = Array.isArray(args.features)
        ? args.features.map((s) => String(s || '').trim()).filter(Boolean)
        : (typeof args.features === 'string' && args.features.trim()
          ? args.features.split(',').map((s) => s.trim()).filter(Boolean)
          : []);
      const lighting = args.lighting ? String(args.lighting).trim() : '';
      const targetFps = Number.isFinite(Number(args.target_fps)) && Number(args.target_fps) > 0 ? Number(args.target_fps) : 60;

      const recipe = buildSceneRecipe({
        engine: targetEngine,
        archetype,
        features,
        lighting,
        targetFps,
        support: C.support,
        techniquesMap: C.techniques,
        gpuWeights: C.gpuWeights,
      });

      const rawFlaws = Array.isArray(args.visual_flaws)
        ? args.visual_flaws.map((s) => String(s || '').trim()).filter(Boolean)
        : (typeof args.visual_flaws === 'string' && args.visual_flaws.trim() ? [args.visual_flaws.trim()] : []);

      const diagnosedUpgrades = [];
      for (const flaw of rawFlaws.slice(0, 5)) {
        const diag = await handleTool('texel_diagnose', { symptom: flaw, engine: targetEngine, limit: 3 });
        diagnosedUpgrades.push({
          flaw,
          matched_archetypes: (diag.matched_archetypes || []).slice(0, 2).map((a) => ({
            id: a.id,
            title: a.title,
            quick_check: a.quick_check,
            remedies: a.remedies,
          })),
          recommended_techniques: (diag.recommended_techniques || []).slice(0, 3).map((r) => ({
            id: r.id,
            title: r.title,
            engine_support: r.engine_support?.level || 'unknown',
            engine_how: r.engine_support?.how || null,
            url: `${C.siteUrl}/t/${r.id}.md`,
          })),
        });
      }

      let starterScaffold = null;
      if (['threejs', 'webgpu', 'godot', 'unity', 'unreal'].includes(recipe.engine)) {
        const scaffoldTechs = recipe.primary_technique_ids
          .map((id) => C.techniques.get(id))
          .filter(Boolean)
          .slice(0, 4);
        if (scaffoldTechs.length) {
          const gen = generatePipelineScaffold(scaffoldTechs, {
            engine: recipe.engine,
            gpu: 't4',
            siteUrl: C.siteUrl,
            getSupport: (t, e) => C.support?.[e]?.cells?.[t.id] || { level: 'unknown' },
            getMs: (t) => {
              const gw = gpuWeightOf(C, t.id);
              const fid = fidelityOf(C, t.id, gw?.preset_id || null);
              return fid.benchmark_eligible && gw && Number.isFinite(gw.p50_ms) ? gw.p50_ms : null;
            },
          });
          starterScaffold = {
            engine: recipe.engine,
            ext: gen.ext,
            techniques: scaffoldTechs.map((t) => t.id),
            code: gen.code,
          };
        }
      }

      return {
        ...recipe,
        playbook_url: `${C.siteUrl}/guides/${recipe.engine}.md`,
        audit_guide_url: `${C.siteUrl}/guides/scene-audit.md`,
        ...(diagnosedUpgrades.length ? { diagnosed_upgrades: diagnosedUpgrades } : {}),
        ...(starterScaffold ? { starter_scaffold: starterScaffold } : {}),
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  }

  const RESOURCES = [
    { uri: 'texel://overview', name: 'Texel Atlas Overview', description: 'Corpus counts, execution-fidelity breakdown, engines, and available endpoints.', mimeType: 'application/json' },
    { uri: 'texel://symptoms', name: 'Visual Artifact Archetypes', description: 'All 16 curated visual rendering symptom archetypes with quick checks and remedies.', mimeType: 'application/json' },
    { uri: 'texel://compare-curated', name: 'Curated Comparisons', description: '12 canonical head-to-head technique matchups.', mimeType: 'application/json' },
  ];

  const RESOURCE_TEMPLATES = [
    { uriTemplate: 'texel://technique/{id}', name: 'Verified Technique Dossier', description: 'Full JSON dossier for a specific Texel Atlas technique slug.', mimeType: 'application/json' },
  ];

  const PROMPTS = [
    {
      name: 'diagnose-artifact',
      description: 'Identify a visual rendering bug using texel_diagnose and propose concrete engine-specific fixes.',
      arguments: [
        { name: 'symptom', description: 'Visual symptom observed on screen', required: true },
        { name: 'engine', description: 'Target engine (threejs, godot, unity, unreal, webgpu, etc.)', required: false },
      ],
    },
    {
      name: 'design-render-pipeline',
      description: 'Architect a frame-budgeted multi-pass rendering pipeline using texel_budget_plan and texel_pipeline_scaffold.',
      arguments: [
        { name: 'engine', description: 'Target engine', required: true },
        { name: 'target_fps', description: 'Target frame rate (default 60)', required: false },
        { name: 'style', description: 'photoreal or stylized', required: false },
      ],
    },
    {
      name: 'compare-techniques',
      description: 'Compare 2–4 candidate 3D techniques with execution fidelity, measured GPU weights, and engine support.',
      arguments: [
        { name: 'techniques', description: 'Comma-separated technique slugs', required: true },
      ],
    },
    {
      name: 'upgrade-3d-scene',
      description: 'Run the 3-Phase Texel Atlas Look-Dev Director workflow (6-stage recipe → verified implementation → 8-point visual screenshot critique).',
      arguments: [
        { name: 'engine', description: 'Target engine (threejs, babylonjs, godot, unity, unreal, blender, webgpu)', required: true },
        { name: 'scene_description', description: 'What the 3D scene depicts, key materials, and lighting mood', required: true },
        { name: 'visual_flaws', description: 'Optional flaws spotted in screenshots of an existing scene', required: false },
      ],
    },
  ];

  async function readResource(uri) {
    const C = await loadCorpus();
    if (uri === 'texel://overview') {
      const payload = {
        name: 'Texel Atlas',
        mode: C.mode,
        site_url: C.siteUrl,
        techniques: C.techniques.size,
        engines: Object.keys(C.support),
        symptom_archetypes: SYMPTOM_ARCHETYPES.length,
        curated_comparisons: CURATED_COMPARISONS.length,
        lineage_edges: C.lineageEdges.length,
      };
      return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) }] };
    }
    if (uri === 'texel://symptoms') {
      const payload = SYMPTOM_ARCHETYPES.map((a) => ({
        id: a.id, title: a.title, category: a.category, summary: a.summary, quick_check: a.quick_check, remedies: a.remedies, compare_ids: a.compare_ids,
      }));
      return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) }] };
    }
    if (uri === 'texel://compare-curated') {
      return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(CURATED_COMPARISONS, null, 2) }] };
    }
    const m = /^texel:\/\/technique\/([a-z0-9-]+)$/.exec(uri);
    if (m) {
      const doc = await handleTool('texel_get', { id: m[1] });
      return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(doc, null, 2) }] };
    }
    throw new Error(`Unknown resource URI: ${uri}`);
  }

  function getPrompt(name, args = {}) {
    if (name === 'diagnose-artifact') {
      const sym = args.symptom || 'rendering artifact';
      const eng = args.engine ? ` targeting ${args.engine}` : '';
      return {
        description: 'Diagnose a 3D rendering artifact using verified Texel Atlas field marks.',
        messages: [{
          role: 'user',
          content: {
            type: 'text',
            text: `Call texel_diagnose(symptom=${JSON.stringify(sym)}${args.engine ? `, engine=${JSON.stringify(args.engine)}` : ''}) to diagnose this artifact${eng}. Then compare the top recommended remedies using texel_compare and cite their Texel Atlas URLs and GPU weights.`,
          },
        }],
      };
    }
    if (name === 'design-render-pipeline') {
      const eng = args.engine || 'threejs';
      const fps = args.target_fps || '60';
      const style = args.style || 'photoreal';
      return {
        description: 'Architect a frame-budgeted rendering pipeline.',
        messages: [{
          role: 'user',
          content: {
            type: 'text',
            text: `Design a ${style} ${fps} fps rendering pipeline for ${eng}. Call texel_budget_plan with appropriate stages and engine="${eng}", then call texel_pipeline_scaffold on the selected techniques to generate a ready-to-use pass skeleton with verified GPU timings.`,
          },
        }],
      };
    }
    if (name === 'compare-techniques') {
      const ids = String(args.techniques || '').split(',').map((s) => s.trim()).filter(Boolean);
      return {
        description: 'Compare 3D techniques head-to-head.',
        messages: [{
          role: 'user',
          content: {
            type: 'text',
            text: `Call texel_compare(techniques=${JSON.stringify(ids)}) and summarize trade-offs across execution_fidelity, verified GPU ms, engine support switches, and failure modes.`,
          },
        }],
      };
    }
    if (name === 'upgrade-3d-scene') {
      const eng = args.engine || 'threejs';
      const desc = args.scene_description || '3D architectural scene';
      const flaws = args.visual_flaws ? String(args.visual_flaws).trim() : '';
      const flawsArg = flaws ? `, visual_flaws=${JSON.stringify(flaws.split(',').map((s) => s.trim()).filter(Boolean))}` : '';
      return {
        description: 'Architect and visually polish a 3D scene using the 3-Phase Texel Atlas Director workflow.',
        messages: [{
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Follow the 3-Phase Texel Atlas Look-Dev Director workflow for ${eng}: "${desc}".`,
              `Phase 1 (Architect): Call texel_scene_recipe(engine=${JSON.stringify(eng)}, archetype=${JSON.stringify(desc)}${flawsArg}) to pick a complete 6-stage rendering stack (Sky/IBL, Shadows, AO/GI, Materials/Micro-Relief, Water/Atmosphere, Post/AA) and avoid prototype shortcuts.`,
              `Phase 2 (Implement): Call texel_get on the chosen techniques to verify exact engine API switches, equations, and known failure modes, then implement all 6 stages cleanly.`,
              `Phase 3 (Visual Critique): Render and inspect screenshots at wide, close-up, and shadow-boundary angles against the 8-point visual_audit_checklist. For every flaw found, call texel_diagnose(symptom, engine=${JSON.stringify(eng)}), fix the root cause, and re-capture until all 8 checks pass.`,
            ].join('\n'),
          },
        }],
      };
    }
    throw new Error(`Unknown prompt: ${name}`);
  }

  async function dispatchRpc(req) {
    const { id, method, params } = req;
    if (id === undefined && (method === 'notifications/initialized' || method?.startsWith('notifications/'))) {
      return null;
    }
    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {}, resources: {}, prompts: {} },
            serverInfo: SERVER_INFO,
          },
        };
      }
      if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
      if (method === 'tools/list') {
        const C = await loadCorpus();
        return { jsonrpc: '2.0', id, result: { tools: buildToolsSchema(C.techniques.size) } };
      }
      if (method === 'tools/call') {
        const result = await handleTool(params?.name, params?.arguments || {});
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] },
        };
      }
      if (method === 'resources/list') {
        return { jsonrpc: '2.0', id, result: { resources: RESOURCES } };
      }
      if (method === 'resources/templates/list') {
        return { jsonrpc: '2.0', id, result: { resourceTemplates: RESOURCE_TEMPLATES } };
      }
      if (method === 'resources/read') {
        return { jsonrpc: '2.0', id, result: await readResource(params?.uri) };
      }
      if (method === 'prompts/list') {
        return { jsonrpc: '2.0', id, result: { prompts: PROMPTS } };
      }
      if (method === 'prompts/get') {
        return { jsonrpc: '2.0', id, result: getPrompt(params?.name, params?.arguments || {}) };
      }
      if (id !== undefined) {
        return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
      }
      return null;
    } catch (e) {
      if (id !== undefined) {
        return { jsonrpc: '2.0', id, error: { code: -32000, message: e.message || String(e) } };
      }
      return null;
    }
  }

  return { loadCorpus, handleTool, dispatchRpc, buildToolsSchema };
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {};
  for (const arg of argv) {
    if (arg === '--version' || arg === '-v') opts.version = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--list-tools') opts.listTools = true;
    else if (arg === '--self-test') opts.selfTest = true;
    else if (arg === '--refresh') opts.refresh = true;
    else if (arg.startsWith('--repo=')) opts.repoRoot = arg.slice('--repo='.length);
    else if (arg.startsWith('--base-url=')) opts.baseUrl = arg.slice('--base-url='.length);
    else if (arg.startsWith('--cache-dir=')) opts.cacheDir = arg.slice('--cache-dir='.length);
  }
  return opts;
}

export async function runMcpCli(argv = process.argv.slice(2), defaults = {}) {
  const opts = { ...defaults, ...parseCliArgs(argv) };

  if (opts.version) {
    process.stdout.write(`${SERVER_INFO.name} ${SERVER_INFO.version}\n`);
    return;
  }
  if (opts.help) {
    process.stdout.write([
      `${SERVER_INFO.name} v${SERVER_INFO.version} — Texel Atlas MCP Server (zero dependencies)`,
      ``,
      `Usage:`,
      `  npx texelatlas-mcp [options]`,
      `  node mcp/texel-mcp.mjs [options]`,
      ``,
      `Options:`,
      `  --repo=<dir>       Use a local Texel Atlas git checkout (offline, enables submission tools)`,
      `  --base-url=<url>   Fetch static API from URL (default: ${DEFAULT_BASE_URL})`,
      `  --cache-dir=<dir>  Directory for cached remote JSON artifacts`,
      `  --refresh          Bypass local cache TTL when using --base-url`,
      `  --list-tools       Print all 14 MCP tool names and exit`,
      `  --self-test        Run an offline/online smoke check across core tools and exit`,
      `  --version, -v      Print version`,
      `  --help, -h         Show this help`,
      ``,
    ].join('\n'));
    return;
  }

  const server = createTexelServer(opts);

  if (opts.listTools) {
    const C = await server.loadCorpus();
    const tools = server.buildToolsSchema(C.techniques.size);
    for (const t of tools) process.stdout.write(`${t.name}\t${t.description}\n`);
    return;
  }

  if (opts.selfTest) {
    const C = await server.loadCorpus();
    const tools = server.buildToolsSchema(C.techniques.size);
    const searchRes = await server.handleTool('texel_search', { query: 'soft shadows', limit: 3 });
    const diagRes = await server.handleTool('texel_diagnose', { symptom: 'shadow acne' });
    const cmpRes = await server.handleTool('texel_compare', { techniques: ['smaa', 'fxaa'] });
    const matRes = await server.handleTool('texel_engine_matrix', { engine: 'threejs', level: 'builtin', limit: 3 });
    const linRes = await server.handleTool('texel_lineage', { id: 'radiance-cascades', depth: 1 });
    const recipeRes = await server.handleTool('texel_scene_recipe', {
      engine: 'threejs',
      archetype: 'outdoor-architecture',
      features: ['water', 'foliage', 'twilight'],
      visual_flaws: ['blurry shadows'],
    });
    process.stdout.write(JSON.stringify({
      ok: true,
      server: SERVER_INFO,
      mode: C.mode,
      techniques: C.techniques.size,
      tools: tools.length,
      checks: {
        search_hits: searchRes.length,
        diagnose_archetypes: diagRes.matched_archetypes.length,
        compare_items: cmpRes.items.length,
        engine_matrix_builtin: matRes.summary_counts.builtin,
        lineage_ancestors_plus_descendants: linRes.ancestors.length + linRes.descendants.length,
        scene_recipe_stages: recipeRes.stages.length,
        scene_recipe_diagnosed: (recipeRes.diagnosed_upgrades || []).length,
      },
    }, null, 2) + '\n');
    return;
  }

  // Stdio JSON-RPC 2.0 server loop (serialized queue to preserve message order)
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  let chain = Promise.resolve();
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try { req = JSON.parse(trimmed); } catch { return; }
    chain = chain.then(async () => {
      const resp = await server.dispatchRpc(req);
      if (resp) process.stdout.write(JSON.stringify(resp) + '\n');
    });
  });
}
