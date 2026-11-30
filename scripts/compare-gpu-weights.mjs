#!/usr/bin/env node
// compare-gpu-weights.mjs: cross-GPU comparison between T4 (Turing) and L4 (Ada Lovelace)
// standardized GPU Weight benchmark runs.
// Emits data/_provenance/gpu-weights-comparison.json.
import { p, readJSON, writeJSON, privacyViolations } from './lib/util.mjs';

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

function classifyProfile(ratio) {
  if (ratio < 0.78) return 'alu-favoring';
  if (ratio > 1.28) return 'bandwidth-bound';
  return 'balanced';
}

const fileA = p('data/_provenance/gpu-weights.json');
const fileB = p('data/_provenance/gpu-weights-l4.json');
const outFile = p('data/_provenance/gpu-weights-comparison.json');

const dataA = readJSON(fileA);
const dataB = readJSON(fileB);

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
const profileCounts = { 'alu-favoring': 0, balanced: 0, 'bandwidth-bound': 0 };

const perTechnique = {};
const rows = [];

for (const id of sharedIds) {
  const a = mapA[id];
  const b = mapB[id];
  if (!(a.weight_x > 0 && b.weight_x > 0 && a.p50_ms > 0 && b.p50_ms > 0)) continue;

  const speedup = a.p50_ms / b.p50_ms;
  const ratio = b.weight_x / a.weight_x;
  const profile = classifyProfile(ratio);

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
  profileCounts[profile]++;

  const entry = {
    t4_weight_x: round(a.weight_x, 2),
    l4_weight_x: round(b.weight_x, 2),
    t4_ms: round(a.p50_ms, 4),
    l4_ms: round(b.p50_ms, 4),
    speedup_x: round(speedup, 2),
    ratio_l4_t4: round(ratio, 3),
    profile,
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

const byRatioAsc = [...rows].sort((x, y) => x.ratio_l4_t4 - y.ratio_l4_t4 || x.id.localeCompare(y.id));
const byRatioDesc = [...rows].sort((x, y) => y.ratio_l4_t4 - x.ratio_l4_t4 || x.id.localeCompare(y.id));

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
  alu_bound_examples: byRatioAsc.slice(0, 8),
  bw_bound_examples: byRatioDesc.slice(0, 8),
  per_technique: perTechnique,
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
console.log('Wrote data/_provenance/gpu-weights-comparison.json');
