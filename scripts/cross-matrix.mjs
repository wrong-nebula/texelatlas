#!/usr/bin/env node
// cross-matrix.mjs: Zwicky-style morphological matrix over techniques.
// A ordered pair (A → B) is a candidate when an output type of A is an input type of B.
// Scores favour cross-family pairs, real-time pairs, entries with proven presets and support, and rarer io links.
// Writes data/_build/cross-candidates.json (top N per family pair) for the curator.
import { p, readJSON, writeJSON, listJSON } from './lib/util.mjs';

const T = listJSON(p('data/techniques')).map(readJSON);
const proofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
const support = readJSON(p('data/_provenance/support.json'), {});
const GENERIC = new Set(['ldr-image', 'hdr-image', 'texture']); // too common to make a pair interesting on their own

const ioFreq = {};
for (const t of T) for (const o of t.outputs || []) ioFreq[o] = (ioFreq[o] || 0) + 1;
const supported = (t) => Object.values(support).filter((e) => ['builtin', 'official', 'plugin'].includes(e.cells?.[t.id]?.level)).length;
const proven = (t) => (t.presets || []).some((pr) => proofs[pr.id]?.ok);

const cands = [];
for (const a of T) for (const b of T) {
  if (a.id === b.id) continue;
  const links = (a.outputs || []).filter((o) => (b.inputs || []).includes(o));
  if (!links.length) continue;
  const specific = links.filter((l) => !GENERIC.has(l));
  let score = 0;
  score += a.domain !== b.domain ? 3 : 0;
  score += a.stage !== b.stage ? 1.5 : 0;
  score += specific.length ? 2 + 4 / Math.sqrt(Math.min(...specific.map((l) => ioFreq[l] || 1))) : 0.5;
  score += (a.realtime === 'realtime' && b.realtime === 'realtime') ? 1.5 : a.realtime === 'offline' && b.realtime === 'realtime' ? 1 : 0;
  score += (proven(a) ? 1 : 0) + (proven(b) ? 1 : 0);
  score += Math.min(2, (supported(a) + supported(b)) / 4);
  if ((a.combines_with || []).some((c) => c.id === b.id) || (b.combines_with || []).some((c) => c.id === a.id)) score += 2; // authors already flagged it
  if (a.style === 'stylized' || b.style === 'stylized') score += 0.5; // stylized crosses are under-explored
  cands.push({ a: a.id, b: b.id, links, score: +score.toFixed(2), domains: [a.domain, b.domain], stages: [a.stage, b.stage] });
}
cands.sort((x, y) => y.score - x.score);
// keep diversity: at most 6 per ordered family pair, 400 total
const per = {};
const kept = [];
for (const c of cands) { const k = c.domains.join('>'); if ((per[k] = (per[k] || 0) + 1) > 6) continue; kept.push(c); if (kept.length >= 400) break; }
writeJSON(p('data/_build/cross-candidates.json'), { generated_at: new Date().toISOString(), total_pairs: cands.length, kept: kept.length, candidates: kept });
console.log(`${cands.length} dataflow-compatible ordered pairs; kept ${kept.length} diverse candidates`);
console.log(kept.slice(0, 12).map((c) => `${c.score}  ${c.a} → ${c.b}  [${c.links.join(',')}]`).join('\n'));
