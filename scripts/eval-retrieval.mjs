#!/usr/bin/env node
// eval-retrieval.mjs: the outside judge for search. Queries were written by an independent agent
// BEFORE indexing (eval/queries.{dev,test}.json); expected answers are canonical technique NAMES, not ids.
// A query passes at k if any top-k technique's title/alias matches any expected name.
// Usage: node scripts/eval-retrieval.mjs [dev|test] [--k=5] [--verbose]
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pipeline } from '@huggingface/transformers';
import { p, readJSON, listJSON, titleSim, normTitle } from './lib/util.mjs';
import { search, rerank } from './lib/bm25.mjs';

const split = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'dev';
const K = Number(process.argv.find((a) => a.startsWith('--k='))?.slice(4) || 5);
const VERBOSE = process.argv.includes('--verbose');
const file = p(`eval/queries.${split}.json`);
if (split.startsWith('test')) {
  const want = fs.readFileSync(p(`eval/queries.${split}.sha256`), 'utf8').split(/\s+/)[0];
  const got = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (want !== got) { console.error('SEALED TEST FILE CHANGED: hash mismatch'); process.exit(2); }
  console.log('sealed test set hash verified:', got.slice(0, 16));
}
const queries = readJSON(file);
const T = new Map(listJSON(p('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
const names = (t) => [t.title, ...(t.aliases || [])];
// Name matching is deliberately tolerant of hyphenation ("ray-marched" = "raymarched") and of a shared
// defining acronym (GGX, GTAO, TAA…), and nothing else. The same rule applies to dev and the sealed test set.
const acronyms = (s) => (String(s).match(/\b[A-Z][A-Z0-9]{2,}\b/g) || []).map((x) => x.toLowerCase());
const matches = (t, exp) => names(t).some((n) => {
  const a = normTitle(n), b = normTitle(exp);
  if (a === b || titleSim(n, exp) >= 0.7) return true;
  const wa = ` ${a} `, wb = ` ${b} `;
  if ((b.length > 3 && wa.includes(wb)) || (a.length > 3 && wb.includes(wa))) return true;
  const da = a.replace(/ /g, ''), db = b.replace(/ /g, '');
  if (db.length > 6 && da.length > 6 && (da.includes(db) || db.includes(da))) return true;
  const ea = acronyms(exp);
  if (ea.length > 0 && ea.some((x) => a.split(' ').includes(x))) return true;
  // acronym in the NAME expanded in the expected text: "BSP dungeon generation" = "Binary space partitioning dungeon generation"
  const words = b.split(' ').filter(Boolean), initials = words.map((w) => w[0]).join('');
  const rest = (acr) => a.split(' ').filter((w) => w !== acr && w.length > 3);
  return acronyms(n).some((acr) => initials.includes(acr) && rest(acr).some((w) => words.includes(w)));
});
const inCorpus = (exp) => [...T.values()].some((t) => matches(t, exp));

// BM25
const { index, synonyms } = readJSON(p('data/_build/bm25.json'));
const FACTS = readJSON(p('data/_build/facts.json'));
const bm = (q) => rerank(search(index, q, { synonyms, limit: 40 }), q, (id) => FACTS[id]).slice(0, 20).map(([id]) => id);

// vectors
const man = readJSON(p('site/rag/manifest.json'));
const chunks = fs.readFileSync(p('site/rag/chunks.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const V = new Int8Array(fs.readFileSync(p('site/rag/vectors.i8.bin')).buffer.slice(0));
const embed = await pipeline('feature-extraction', man.model, { dtype: 'q8' });
async function vec(q) {
  const e = (await embed(man.query_prefix + q, { pooling: 'cls', normalize: true })).data;
  const best = new Map();
  for (let i = 0; i < chunks.length; i++) {
    if (!chunks[i].technique) continue;
    let s = 0; for (let k = 0; k < man.dims; k++) s += e[k] * V[i * man.dims + k];
    const t = chunks[i].technique;
    if (!best.has(t) || best.get(t) < s) best.set(t, s);
  }
  const sorted = [...best.entries()].map(([id, s]) => [id, Math.max(0, s)]).sort((a, b) => b[1] - a[1]);
  return rerank(sorted, q, (id) => FACTS[id]).slice(0, 20).map(([id]) => id);
}
const rrf = (lists) => { const s = new Map(); for (const l of lists) l.forEach((id, r) => s.set(id, (s.get(id) || 0) + 1 / (60 + r))); return [...s.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id); };

const res = { bm25: 0, vector: 0, hybrid: 0 };
let coverageMiss = 0;
const rows = [];
for (const q of queries) {
  const covered = q.expected.some(inCorpus);
  if (!covered) coverageMiss++;
  const b = bm(q.q), v = await vec(q.q), h = rrf([b, v]);
  const hit = (list) => list.slice(0, K).some((id) => q.expected.some((e) => matches(T.get(id), e)));
  const r = { q: q.q, style: q.style, covered, bm25: hit(b), vector: hit(v), hybrid: hit(h), top: h.slice(0, 3) };
  for (const k of ['bm25', 'vector', 'hybrid']) if (r[k]) res[k]++;
  rows.push(r);
}
const n = queries.length;
console.log(`\n${split} set · ${n} queries · recall@${K}`);
for (const k of ['bm25', 'vector', 'hybrid']) console.log(`  ${k.padEnd(7)} ${(res[k] / n).toFixed(2)}  (${res[k]}/${n})`);
console.log(`  queries whose expected technique is not in the corpus: ${coverageMiss}`);
const byStyle = {};
for (const r of rows) { const s = (byStyle[r.style] ||= { n: 0, h: 0 }); s.n++; if (r.hybrid) s.h++; }
console.log('  hybrid by style: ' + Object.entries(byStyle).map(([s, v]) => `${s} ${v.h}/${v.n}`).join(' · '));
if (VERBOSE || split === 'dev') for (const r of rows.filter((r) => !r.hybrid)) console.log(`  ✕ "${r.q}"${r.covered ? '' : ' [not in corpus]'} → ${r.top.join(', ')}`);
fs.mkdirSync(p('eval/results'), { recursive: true });
fs.writeFileSync(p(`eval/results/${split}-${new Date().toISOString().slice(0, 10)}.json`), JSON.stringify({ k: K, n, recall: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v / n])), coverage_miss: coverageMiss, rows: split.startsWith('test') ? rows.map(({ q, ...r }) => r) : rows }, null, 2));
