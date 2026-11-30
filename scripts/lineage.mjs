#!/usr/bin/env node
// lineage.mjs: citation edges between techniques from authority reference lists.
// For each technique's primary paper, fetch its references (Crossref `reference[].DOI`; Semantic Scholar for
// arXiv-only papers) and record an edge A → B when A's primary paper cites one of B's primary papers.
// Output: data/_provenance/lineage.json { edges: [{from, to, kind:'cites', via:[keyA,keyB], authority}] }
import fs from 'node:fs';
import path from 'node:path';
import { p, sha1, readJSON, writeJSON, listJSON, sleep, titleSim } from './lib/util.mjs';

const CACHE = p('data/_provenance/cache/refs');
const UA = '3d-technique-index-lineage/0.1';
async function cached(id, fn) {
  const f = path.join(CACHE, sha1(id) + '.json');
  if (fs.existsSync(f)) return readJSON(f);
  const v = await fn();
  writeJSON(f, v);
  return v;
}
async function crossrefRefs(doi) {
  return cached('cr:' + doi, async () => {
    const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { 'user-agent': UA } }).catch(() => null);
    if (!r?.ok) return { error: `crossref ${r?.status || 'net'}`, refs: [] };
    const m = (await r.json()).message;
    return { refs: (m.reference || []).map((x) => x.DOI?.toLowerCase()).filter(Boolean), count: m['reference-count'] || 0 };
  });
}
async function s2Refs(arxivId) {
  return cached('s2:' + arxivId, async () => {
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`https://api.semanticscholar.org/graph/v1/paper/arXiv:${arxivId}/references?fields=externalIds&limit=1000`, { headers: { 'user-agent': UA } }).catch(() => null);
      if (r?.ok) {
        const j = await r.json();
        const refs = (j.data || []).map((x) => x.citedPaper?.externalIds).filter(Boolean);
        return { refs: refs.flatMap((e) => [e.DOI ? e.DOI.toLowerCase() : null, e.ArXiv ? `arxiv:${e.ArXiv}` : null]).filter(Boolean) };
      }
      await sleep(3000 * (i + 1));
    }
    return { error: 's2 unavailable', refs: [] };
  });
}

async function main() {
  const sources = new Map(listJSON(p('data/sources')).map((f) => { const s = readJSON(f); return [s.key, s]; }));
  const T = listJSON(p('data/techniques')).map(readJSON);
  // index: identifier (doi or arxiv) → technique ids whose PRIMARY source it is
  const byId = new Map();
  const add = (k, tid, skey) => { if (!byId.has(k)) byId.set(k, []); byId.get(k).push({ tid, skey }); };
  // only each technique's DEFINING paper (its first primary paper) can be a citation target
  for (const t of T) {
    const r = t.sources.find((x) => x.role === 'primary' && sources.get(x.key)?.type === 'paper');
    const s = r && sources.get(r.key); if (!s) continue;
    if (s.ids?.doi) add(s.ids.doi.toLowerCase(), t.id, s.key);
    if (s.ids?.arxiv) { add(`arxiv:${s.ids.arxiv}`, t.id, s.key); add(`10.48550/arxiv.${s.ids.arxiv}`.toLowerCase(), t.id, s.key); }
  }
  // shared defining paper → the technique whose name best matches the paper title wins; true ties are dropped
  const tById = new Map(T.map((t) => [t.id, t]));
  for (const [k, v] of byId) {
    if (new Set(v.map((x) => x.tid)).size <= 1) continue;
    const title = sources.get(v[0].skey)?.title || '';
    const scored = v.map((x) => ({ ...x, sim: Math.max(titleSim(tById.get(x.tid).title, title), ...(tById.get(x.tid).aliases || []).map((a) => titleSim(a, title))) })).sort((a, b) => b.sim - a.sim);
    if (scored[0].sim > 0 && scored[0].sim > (scored[1]?.sim ?? -1)) byId.set(k, [scored[0]]); else byId.delete(k);
  }
  const edges = [];
  const seen = new Set();
  let papers = 0, withRefs = 0;
  for (const t of T) {
    for (const r of t.sources.filter((x) => x.role === 'primary')) {
      const s = sources.get(r.key); if (!s || s.type !== 'paper') continue;
      papers++;
      let res = { refs: [] }, authority = null;
      if (s.ids?.doi && !s.ids.doi.startsWith('10.48550')) { res = await crossrefRefs(s.ids.doi); authority = 'crossref'; if (!fs.existsSync(path.join(CACHE, sha1('cr:' + s.ids.doi) + '.json'))) await sleep(120); }
      if ((!res.refs.length) && s.ids?.arxiv) { res = await s2Refs(s.ids.arxiv); authority = 'semanticscholar'; await sleep(1100); }
      if (res.refs.length) withRefs++;
      for (const ref of res.refs) for (const hit of byId.get(ref) || []) {
        if (hit.tid === t.id) continue;
        const k = `${t.id}>${hit.tid}`;
        if (seen.has(k)) continue; seen.add(k);
        edges.push({ from: t.id, to: hit.tid, kind: 'cites', via: [s.key, hit.skey], authority });
      }
    }
  }
  writeJSON(p('data/_provenance/lineage.json'), { generated_at: new Date().toISOString(), papers_checked: papers, papers_with_reference_lists: withRefs, edges });
  console.log(`${papers} primary papers checked, ${withRefs} had reference lists, ${edges.length} citation edges between techniques`);
}
main().catch((e) => { console.error(e); process.exit(1); });
