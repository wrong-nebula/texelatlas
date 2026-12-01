#!/usr/bin/env node
// compare-gpu-weights.mjs: cross-GPU comparison between T4 (Turing) and L4 (Ada Lovelace)
// standardized GPU Weight benchmark runs.
// Emits data/_provenance/gpu-weights-comparison.json.
import { p, readJSON, writeJSON, listJSON, privacyViolations } from './lib/util.mjs';
import { classifyTechniqueFidelity } from './lib/fidelity.mjs';

const TIER_ORDER = ['feather', 'light', 'moderate', 'heavy', 'extreme'];
const tierIndex = (t) => TIER_ORDER.indexOf(t);
const round = (x, d = 4) => Number(Number(x).toFixed(d));

function quantile(sorted, q) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function pearson(xs, ys) {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom > 0 ? num / denom : 0;
}

function averageRanks(vals) {
  const indexed = vals.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array(vals.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k].i] = avgRank;
    i = j + 1;
  }
  return ranks;
}

function spearman(xs, ys) {
  return pearson(averageRanks(xs), averageRanks(ys));
}

function classifyProfile(ratio, memoryOps = 0) {
  if (ratio < 0.78) return 'alu-favoring';
  if (ratio > 1.28) return memoryOps > 0 ? 'bandwidth-bound' : 'branch-or-register-bound';
  return 'balanced';
}

function summarizeSubset(items) {
  if (!items.length) return { count: 0 };
  const logA = items.map((r) => Math.log10(r.t4_weight_x));
  const logB = items.map((r) => Math.log10(r.l4_weight_x));
  const wA = items.map((r) => r.t4_weight_x);
  const wB = items.map((r) => r.l4_weight_x);
  const sps = items.map((r) => r.speedup_x).sort((x, y) => x - y);
  const r = pearson(logA, logB);
  let exact = 0;
  let adj = 0;
  for (const it of items) {
    const a = tierIndex(it.t4_tier);
    const b = tierIndex(it.l4_tier);
    if (a >= 0 && b >= 0) {
      if (a === b) exact++;
      if (Math.abs(a - b) <= 1) adj++;
    }
  }
  return {
    count: items.length,
    median_speedup_x: round(quantile(sps, 0.5), 2),
    log_r2: round(r * r, 4),
    spearman_rho: round(spearman(wA, wB), 4),
    tier_agreement_pct: round((exact / items.length) * 100, 2),
    tier_adjacent_pct: round((adj / items.length) * 100, 2),
  };
}

const techniques = new Map();
for (const f of listJSON(p('data/techniques'))) {
  const t = readJSON(f);
  techniques.set(t.id, t);
}

const fileA = p('data/_provenance/gpu-weights.json');
const fileB = p('data/_provenance/gpu-weights-l4.json');
const fileC = p('data/_provenance/gpu-weights-a100.json');
const outFile = p('data/_provenance/gpu-weights-comparison.json');

const dataA = readJSON(fileA);
const dataB = readJSON(fileB);
const dataC = readJSON(fileC, null);

const mapA = dataA.by_technique || {};
const mapB = dataB.by_technique || {};

const sharedIds = Object.keys(mapA)
  .filter((id) => Object.prototype.hasOwnProperty.call(mapB, id))
  .sort();

if (!sharedIds.length) {
  console.error('No overlapping techniques found between T4 and L4 datasets.');
  process.exit(1);
}

const logWeightsA = [];
const logWeightsB = [];
const weightsA = [];
const weightsB = [];
const speedups = [];
const ratios = [];

let exactTierMatches = 0;
let adjacentTierMatches = 0;
const profileCounts = { 'alu-favoring': 0, balanced: 0, 'branch-or-register-bound': 0, 'bandwidth-bound': 0 };

const perTechnique = {};
const rows = [];

for (const id of sharedIds) {
  const a = mapA[id];
  const b = mapB[id];
  if (!(a.weight_x > 0 && b.weight_x > 0 && a.p50_ms > 0 && b.p50_ms > 0)) continue;

  const t = techniques.get(id) || null;
  const fid = t ? classifyTechniqueFidelity(t, a.preset_id || null) : { execution_fidelity: 'unknown', benchmark_eligible: false, glsl: null };
  const memoryOps = fid.glsl?.memory_ops ?? 0;
  const textureCalls = fid.glsl?.texture_calls ?? 0;
  const nestedLoopIters = fid.glsl?.nested_loop_iters ?? 0;

  const speedup = a.p50_ms / b.p50_ms;
  const ratio = b.weight_x / a.weight_x;
  const profile = classifyProfile(ratio, memoryOps);

  logWeightsA.push(Math.log10(a.weight_x));
  logWeightsB.push(Math.log10(b.weight_x));
  weightsA.push(a.weight_x);
  weightsB.push(b.weight_x);
  speedups.push(speedup);
  ratios.push(ratio);

  const tiA = tierIndex(a.tier);
  const tiB = tierIndex(b.tier);
  if (tiA >= 0 && tiB >= 0) {
    if (tiA === tiB) exactTierMatches++;
    if (Math.abs(tiA - tiB) <= 1) adjacentTierMatches++;
  }
  profileCounts[profile] = (profileCounts[profile] || 0) + 1;

  const entry = {
    t4_weight_x: round(a.weight_x, 2),
    l4_weight_x: round(b.weight_x, 2),
    t4_ms: round(a.p50_ms, 4),
    l4_ms: round(b.p50_ms, 4),
    speedup_x: round(speedup, 2),
    ratio_l4_t4: round(ratio, 3),
    profile,
    execution_fidelity: fid.execution_fidelity,
    benchmark_eligible: Boolean(fid.benchmark_eligible),
    memory_ops: memoryOps,
    texture_calls: textureCalls,
    nested_loop_iters: nestedLoopIters,
  };
  perTechnique[id] = entry;
  rows.push({ id, t4_tier: a.tier, l4_tier: b.tier, ...entry });
}

const count = rows.length;
const sortedSpeedups = [...speedups].sort((x, y) => x - y);
const sortedRatios = [...ratios].sort((x, y) => x - y);

const pearsonR = pearson(logWeightsA, logWeightsB);
const logR2 = pearsonR * pearsonR;
const spearmanRho = spearman(weightsA, weightsB);

const verifiedRows = rows.filter((r) => r.benchmark_eligible);
const examplePool = verifiedRows.length >= 8 ? verifiedRows : rows;
const byRatioAsc = [...examplePool].sort((x, y) => x.ratio_l4_t4 - y.ratio_l4_t4 || x.id.localeCompare(y.id));
const byRatioDesc = [...examplePool].sort((x, y) => y.ratio_l4_t4 - x.ratio_l4_t4 || x.id.localeCompare(y.id));

const byFidelity = {
  'faithful-pass': summarizeSubset(rows.filter((r) => r.execution_fidelity === 'faithful-pass')),
  'reduced-sandbox': summarizeSubset(rows.filter((r) => r.execution_fidelity === 'reduced-sandbox')),
  'conceptual-diagram': summarizeSubset(rows.filter((r) => r.execution_fidelity === 'conceptual-diagram')),
  verified_shaders: summarizeSubset(verifiedRows),
};

let a100Block = null;
const mapC = dataC?.by_technique || null;
if (mapC && Object.keys(mapC).length > 0) {
  const sharedA100 = Object.keys(mapA)
    .filter((id) => Object.prototype.hasOwnProperty.call(mapC, id))
    .sort();
  const logWA = [];
  const logWC = [];
  const wA = [];
  const wC = [];
  const spC = [];
  let exactC = 0;
  let adjC = 0;
  const byTechC = {};
  for (const id of sharedA100) {
    const a = mapA[id];
    const c = mapC[id];
    if (!(a.weight_x > 0 && c.weight_x > 0 && a.p50_ms > 0 && c.p50_ms > 0)) continue;
    const sp = a.p50_ms / c.p50_ms;
    const ratioC = c.weight_x / a.weight_x;
    logWA.push(Math.log10(a.weight_x));
    logWC.push(Math.log10(c.weight_x));
    wA.push(a.weight_x);
    wC.push(c.weight_x);
    spC.push(sp);
    const tiA = tierIndex(a.tier);
    const tiC = tierIndex(c.tier);
    if (tiA >= 0 && tiC >= 0) {
      if (tiA === tiC) exactC++;
      if (Math.abs(tiA - tiC) <= 1) adjC++;
    }
    byTechC[id] = {
      t4_weight_x: round(a.weight_x, 2),
      a100_weight_x: round(c.weight_x, 2),
      t4_ms: round(a.p50_ms, 4),
      a100_ms: round(c.p50_ms, 4),
      speedup_x: round(sp, 2),
      ratio_a100_t4: round(ratioC, 3),
      tier: c.tier || null,
    };
  }
  const nC = spC.length;
  if (nC > 0) {
    const sortedSpC = [...spC].sort((x, y) => x - y);
    const rC = pearson(logWA, logWC);
    a100Block = {
      gpu: dataC.hardware?.gpu ?? 'NVIDIA A100',
      resolution: dataC.hardware?.resolution ?? null,
      baseline_p50_ms: dataC.baseline?.p50_ms ?? null,
      count: nC,
      log_r2: round(rC * rC, 4),
      spearman_rho: round(spearman(wA, wC), 4),
      exact_tier_pct: round((exactC / nC) * 100, 2),
      within_one_tier_pct: round((adjC / nC) * 100, 2),
      raw_speedup: {
        median: round(quantile(sortedSpC, 0.5), 2),
        p25: round(quantile(sortedSpC, 0.25), 2),
        p75: round(quantile(sortedSpC, 0.75), 2),
      },
      by_technique: byTechC,
    };
  }
}

const comparison = {
  schema_version: 1,
  generated_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  count,
  hardware_a: {
    gpu: dataA.hardware?.gpu ?? null,
    resolution: dataA.hardware?.resolution ?? null,
    baseline_p50_ms: dataA.baseline?.p50_ms ?? null,
    thermal_drift_pct: dataA.methodology?.thermal_drift_pct ?? null,
  },
  hardware_b: {
    gpu: dataB.hardware?.gpu ?? null,
    resolution: dataB.hardware?.resolution ?? null,
    baseline_p50_ms: dataB.baseline?.p50_ms ?? null,
    thermal_drift_pct: dataB.methodology?.thermal_drift_pct ?? null,
  },
  raw_speedup: {
    median: round(quantile(sortedSpeedups, 0.5), 2),
    p25: round(quantile(sortedSpeedups, 0.25), 2),
    p75: round(quantile(sortedSpeedups, 0.75), 2),
    min: round(sortedSpeedups[0], 2),
    max: round(sortedSpeedups[sortedSpeedups.length - 1], 2),
  },
  correlation: {
    pearson_r: round(pearsonR, 4),
    log_r2: round(logR2, 4),
    spearman_rho: round(spearmanRho, 4),
    tier_agreement_pct: round((exactTierMatches / count) * 100, 2),
    tier_adjacent_pct: round((adjacentTierMatches / count) * 100, 2),
  },
  median_ratio_l4_over_t4: round(quantile(sortedRatios, 0.5), 3),
  profile_counts: profileCounts,
  by_fidelity: byFidelity,
  alu_bound_examples: byRatioAsc.slice(0, 8),
  tightest_scaling_examples: byRatioDesc.slice(0, 8),
  bw_bound_examples: byRatioDesc.slice(0, 8),
  per_technique: perTechnique,
  ...(a100Block ? { a100: a100Block } : {}),
};

const leaks = privacyViolations(JSON.stringify(comparison));
if (leaks.length) {
  console.error('Privacy check failed on comparison output:', leaks.join('; '));
  process.exit(1);
}

writeJSON(outFile, comparison);

console.log(`Compared ${count} techniques: ${comparison.hardware_a.gpu} vs ${comparison.hardware_b.gpu}`);
console.log(
  `Raw speedup (T4/L4): median ${comparison.raw_speedup.median}x (IQR ${comparison.raw_speedup.p25}x–${comparison.raw_speedup.p75}x)`
);
console.log(
  `Correlation: log10 Pearson r=${comparison.correlation.pearson_r} (R^2=${comparison.correlation.log_r2}), Spearman rho=${comparison.correlation.spearman_rho}`
);
console.log(
  `Tier agreement: ${comparison.correlation.tier_agreement_pct}% exact, ${comparison.correlation.tier_adjacent_pct}% within ±1 tier`
);
console.log(`Median ratio (L4/T4 weight_x): ${comparison.median_ratio_l4_over_t4} | Profiles:`, profileCounts);
if (a100Block) {
  console.log(
    `A100 (${a100Block.count} paired): median speedup ${a100Block.raw_speedup.median}x, R^2=${a100Block.log_r2}, rho=${a100Block.spearman_rho}, exact tier=${a100Block.exact_tier_pct}%`
  );
}
console.log('Wrote data/_provenance/gpu-weights-comparison.json');
