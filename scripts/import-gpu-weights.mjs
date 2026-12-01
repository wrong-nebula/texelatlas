#!/usr/bin/env node
// import-gpu-weights.mjs: validate and install a standardized GPU Weight benchmark export
// produced by notebooks/texel_gpu_bench.ipynb into data/_provenance/gpu-weights.json.
// Usage: node scripts/import-gpu-weights.mjs <path/to/gpu-weights.json> [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { p, readJSON, writeJSON, listJSON, privacyViolations } from './lib/util.mjs';
import { classifyTechniqueFidelity } from './lib/fidelity.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const SRC = args.find((a) => !a.startsWith('--'));

if (!SRC) {
  console.error('Usage: node scripts/import-gpu-weights.mjs <path/to/gpu-weights.json> [--dry]');
  process.exit(1);
}

const raw = fs.readFileSync(path.resolve(SRC), 'utf8');
const leaks = privacyViolations(raw);
if (leaks.length) {
  console.error('Privacy check failed:', leaks.join('; '));
  process.exit(1);
}

const data = JSON.parse(raw);
const errors = [];

if (!data.hardware?.gpu || typeof data.hardware.gpu !== 'string') errors.push('missing hardware.gpu');
if (!data.hardware?.resolution || !/^\d+x\d+$/.test(data.hardware.resolution)) errors.push('invalid hardware.resolution');
if (!data.baseline || typeof data.baseline.p50_ms !== 'number' || data.baseline.p50_ms <= 0) errors.push('invalid baseline.p50_ms');
if (!data.by_technique || typeof data.by_technique !== 'object') errors.push('missing by_technique object');

const validTechniques = new Map();
const techniqueDocs = new Map();
for (const f of listJSON(p('data/techniques'))) {
  const t = readJSON(f);
  validTechniques.set(t.id, new Set((t.presets || []).map((pr) => pr.id)));
  techniqueDocs.set(t.id, t);
}

const TIERS = new Set(['feather', 'light', 'moderate', 'heavy', 'extreme']);
const tierOf = (w) => (w < 2 ? 'feather' : w < 6 ? 'light' : w < 20 ? 'moderate' : w < 60 ? 'heavy' : 'extreme');

const cleaned = {};
const skipped = [];
const baseMs = Number(data.baseline?.p50_ms || 0);

for (const [tid, row] of Object.entries(data.by_technique || {})) {
  if (!validTechniques.has(tid)) {
    skipped.push(`unknown technique ${tid}`);
    continue;
  }
  const presets = validTechniques.get(tid);
  if (!row.preset_id || !presets.has(row.preset_id)) {
    skipped.push(`unknown preset ${row.preset_id} on ${tid}`);
    continue;
  }
  if (typeof row.p50_ms !== 'number' || row.p50_ms <= 0 || row.p50_ms > 5000) {
    errors.push(`${tid}: invalid p50_ms (${row.p50_ms})`);
    continue;
  }
  if (typeof row.p95_ms !== 'number' || row.p95_ms < row.p50_ms || row.p95_ms > 10000) {
    errors.push(`${tid}: invalid p95_ms (${row.p95_ms})`);
    continue;
  }
  const weightX = Number((row.p50_ms / baseMs).toFixed(2));
  const tier = TIERS.has(row.tier) ? row.tier : tierOf(weightX);
  const fid = classifyTechniqueFidelity(techniqueDocs.get(tid), row.preset_id);
  cleaned[tid] = {
    preset_id: row.preset_id,
    runtime: row.runtime || 'glsl-fragment',
    execution_fidelity: fid.execution_fidelity,
    benchmark_eligible: fid.benchmark_eligible,
    p50_ms: Number(row.p50_ms.toFixed(4)),
    p95_ms: Number(row.p95_ms.toFixed(4)),
    ...(typeof row.min_ms === 'number' ? { min_ms: Number(row.min_ms.toFixed(4)) } : {}),
    ...(typeof row.iqr_ms === 'number' ? { iqr_ms: Number(row.iqr_ms.toFixed(4)) } : {}),
    weight_x: weightX,
    tier,
    frames: Number(row.frames || 40),
    ...(row.batch ? { batch: Number(row.batch) } : {}),
    method: row.method || 'opengl-timer-query',
  };
}

if (errors.length) {
  console.error(`Validation failed with ${errors.length} error(s):\n  - ${errors.slice(0, 20).join('\n  - ')}`);
  process.exit(1);
}

const sortedKeys = Object.keys(cleaned).sort();
const byTechnique = Object.fromEntries(sortedKeys.map((k) => [k, cleaned[k]]));

const out = {
  schema_version: 1,
  generated_at: data.generated_at || new Date().toISOString(),
  notebook: data.notebook || 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb',
  hardware: {
    gpu: data.hardware.gpu,
    vendor: data.hardware.vendor || null,
    gl_version: data.hardware.gl_version || null,
    resolution: data.hardware.resolution,
  },
  methodology: data.methodology || {
    method: 'opengl-timer-query',
    baseline_shader: '_baseline_fullscreen_lambert',
    tiers: { feather: '<2x', light: '2x-6x', moderate: '6x-20x', heavy: '20x-60x', extreme: '>60x' },
  },
  baseline: {
    id: data.baseline.id || '_baseline_fullscreen_lambert',
    p50_ms: Number(baseMs.toFixed(4)),
    p95_ms: Number((data.baseline.p95_ms ?? baseMs).toFixed(4)),
    ...(typeof data.baseline.min_ms === 'number' ? { min_ms: Number(data.baseline.min_ms.toFixed(4)) } : {}),
    ...(typeof data.baseline.max_ms === 'number' ? { max_ms: Number(data.baseline.max_ms.toFixed(4)) } : {}),
  },
  count: sortedKeys.length,
  by_technique: byTechnique,
};

const outLeaks = privacyViolations(JSON.stringify(out));
if (outLeaks.length) {
  console.error('Output privacy check failed:', outLeaks.join('; '));
  process.exit(1);
}

const tierCounts = { feather: 0, light: 0, moderate: 0, heavy: 0, extreme: 0 };
for (const v of Object.values(byTechnique)) tierCounts[v.tier] = (tierCounts[v.tier] || 0) + 1;

if (!DRY) {
  writeJSON(p('data/_provenance/gpu-weights.json'), out);
}

console.log(`${DRY ? '[DRY RUN] ' : ''}Imported ${out.count} standardized GPU weights (${out.hardware.gpu} @ ${out.hardware.resolution}, baseline ${out.baseline.p50_ms} ms)`);
console.log('Tiers:', tierCounts);
if (skipped.length) console.log(`Skipped ${skipped.length}:`, skipped.slice(0, 10).join(', '));
if (!DRY) console.log('Wrote data/_provenance/gpu-weights.json — next run: node scripts/build.mjs');
