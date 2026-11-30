#!/usr/bin/env node
// embed.mjs: dev-only. Embeds data/_build/chunks.json (written by build.mjs) with bge-small-en-v1.5,
// writes the static RAG pack to site/rag/ and the technique kNN graph to site/rag/related.json.
// Run: node scripts/build.mjs && node scripts/embed.mjs && node scripts/build.mjs
import fs from 'node:fs';
import { pipeline } from '@huggingface/transformers';
import { p, readJSON, writeJSON } from './lib/util.mjs';

const MODEL = 'Xenova/bge-small-en-v1.5';
const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';
const chunks = readJSON(p('data/_build/chunks.json'));
const embed = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });

const dims = 384;
const vecs = new Float32Array(chunks.length * dims);
const B = 32;
for (let i = 0; i < chunks.length; i += B) {
  const batch = chunks.slice(i, i + B).map((c) => `${c.heading}: ${c.text}`.slice(0, 2000));
  const out = await embed(batch, { pooling: 'cls', normalize: true });
  vecs.set(out.data, i * dims);
  if ((i / B) % 10 === 0) process.stdout.write(`\r${Math.min(i + B, chunks.length)}/${chunks.length}`);
}
console.log();

// int8 quantisation (scale 127); vectors are unit-length so components are in [-1, 1]
const i8 = new Int8Array(vecs.length);
for (let k = 0; k < vecs.length; k++) i8[k] = Math.max(-127, Math.min(127, Math.round(vecs[k] * 127)));

fs.mkdirSync(p('site/rag'), { recursive: true });
fs.writeFileSync(p('site/rag/vectors.i8.bin'), Buffer.from(i8.buffer));
fs.writeFileSync(p('site/rag/chunks.jsonl'), chunks.map((c) => JSON.stringify(c)).join('\n') + '\n');
writeJSON(p('site/rag/manifest.json'), {
  name: 'technique-index-rag', version: 1, built_at: new Date().toISOString(),
  model: MODEL, model_card: 'https://huggingface.co/BAAI/bge-small-en-v1.5', dims, dtype: 'int8', scale: 127, pooling: 'cls', normalize: true,
  query_prefix: QUERY_PREFIX, count: chunks.length, chunks: 'chunks.jsonl', vectors: 'vectors.i8.bin',
  layout: 'row-major [count × dims] int8; score = dot(query_unit_vector, row) / 127',
  fields: { id: 'chunk id', technique: 'technique id (or idea for crosses)', heading: 'section', text: 'passage', url: 'page URL', md: 'markdown mirror', citations: 'source keys (see /api/v1/sources.json)' },
});

// technique-level centroids → kNN "related" graph (semantic similar species)
const byT = new Map();
chunks.forEach((c, i) => { if (!c.technique) return; if (!byT.has(c.technique)) byT.set(c.technique, []); byT.get(c.technique).push(i); });
const ids = [...byT.keys()];
const cent = ids.map((id) => {
  const v = new Float32Array(dims);
  for (const i of byT.get(id)) for (let k = 0; k < dims; k++) v[k] += vecs[i * dims + k];
  let n = 0; for (let k = 0; k < dims; k++) n += v[k] * v[k]; n = Math.sqrt(n) || 1;
  for (let k = 0; k < dims; k++) v[k] /= n;
  return v;
});
const related = {};
ids.forEach((id, a) => {
  const s = ids.map((jd, b) => { if (a === b) return [jd, -1]; let d = 0; for (let k = 0; k < dims; k++) d += cent[a][k] * cent[b][k]; return [jd, d]; });
  s.sort((x, y) => y[1] - x[1]);
  related[id] = s.slice(0, 8).map(([jd]) => jd);
});
writeJSON(p('site/rag/related.json'), related);
const size = fs.statSync(p('site/rag/vectors.i8.bin')).size + fs.statSync(p('site/rag/chunks.jsonl')).size;
console.log(`embedded ${chunks.length} chunks · RAG pack ${(size / 1e6).toFixed(2)} MB · related graph for ${ids.length} techniques`);
