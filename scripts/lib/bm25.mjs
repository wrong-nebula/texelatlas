// BM25 index shared by the build (serialize) and the browser (site/js/search.js mirrors tokenize/score).
// Fields are weighted by repetition at index time to keep the runtime trivial.

export const STOP = new Set('a an and are as at be by for from has in into is it its of on or that the this to via with without your you how what when which why can do does use using my i'.split(' '));

export function stem(t) {
  // tiny suffix stripper: enough to fold plurals/gerunds of technical words
  if (t.length <= 4) return t;
  return t.replace(/(ies)$/, 'y').replace(/(sses)$/, 'ss').replace(/([^s])s$/, '$1').replace(/(ing|ed)$/, '').replace(/(ation)$/, 'ate');
}

export function tokenize(s) {
  return String(s).toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/([a-z])([0-9])/g, '$1 $2').replace(/([0-9])([a-z])/g, '$1 $2')
    .split(/[^a-z0-9]+/).filter((t) => t && !STOP.has(t)).map(stem);
}

/** Expand a query with synonym groups: every phrase in a group that appears expands to all others. */
export function expandQuery(q, synonyms) {
  const lower = ` ${String(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const extra = [];
  for (const group of synonyms) {
    if (group.some((ph) => lower.includes(` ${ph.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `))) extra.push(...group);
  }
  return [q, ...extra].join(' ');
}

export function buildIndex(docs, { k1 = 1.2, b = 0.75 } = {}) {
  // docs: [{id, fields: [{text, weight}]}]
  const df = new Map();
  const lens = [];
  const postings = new Map(); // term -> [[docIdx, tf], ...]
  docs.forEach((d, i) => {
    const tf = new Map();
    let len = 0;
    for (const f of d.fields) {
      const toks = tokenize(f.text);
      for (const t of toks) { tf.set(t, (tf.get(t) || 0) + f.weight); len += f.weight; }
    }
    lens.push(len);
    for (const [t, c] of tf) {
      df.set(t, (df.get(t) || 0) + 1);
      if (!postings.has(t)) postings.set(t, []);
      postings.get(t).push([i, Math.round(c * 10) / 10]);
    }
  });
  const N = docs.length;
  const avgdl = lens.reduce((a, b) => a + b, 0) / Math.max(1, N);
  const terms = {};
  for (const [t, list] of postings) terms[t] = list;
  return { v: 1, k1, b, N, avgdl: Math.round(avgdl * 100) / 100, ids: docs.map((d) => d.id), lens, terms };
}

export function search(index, query, { synonyms = [], limit = 10 } = {}) {
  const q = tokenize(expandQuery(query, synonyms));
  const seen = new Set();
  const scores = new Float64Array(index.N);
  for (const t of q) {
    if (seen.has(t)) continue; seen.add(t);
    let list = index.terms[t];
    let damp = 1;
    if (!list) {
      // prefix fallback for the last partial token ("radi" → radiance)
      const pref = Object.keys(index.terms).filter((k) => k.startsWith(t) && t.length >= 3).slice(0, 8);
      if (!pref.length) continue;
      list = pref.flatMap((k) => index.terms[k]); damp = 0.6;
    }
    const idf = Math.log(1 + (index.N - list.length + 0.5) / (list.length + 0.5));
    for (const [i, tf] of list) {
      const norm = tf + index.k1 * (1 - index.b + (index.b * index.lens[i]) / index.avgdl);
      scores[i] += damp * idf * ((tf * (index.k1 + 1)) / norm);
    }
  }
  const out = [];
  scores.forEach((s, i) => { if (s > 0) out.push([index.ids[i], s]); });
  out.sort((a, b) => b[1] - a[1]);
  return out.slice(0, limit);
}

// ---------------------------------------------------------------- constraint-aware re-ranking (the Choose layer applied to search)
// Parses engine / budget / speed / scene constraints out of a query and re-weights candidates by their VERIFIED facets.
// Mirrored in site/js/site.js: keep in sync.
export const ENGINE_PATTERNS = [
  ['threejs', /\bthree(\.?js)?\b|\bthreejs\b|\br3f\b|react[- ]three/i], ['babylonjs', /\bbabylon(\.?js)?\b/i], ['godot', /\bgodot\b/i],
  ['unity', /\bunity\b|\bhdrp\b|\burp\b/i], ['unreal', /\bunreal\b|\bue ?[45]\b/i], ['blender', /\bblender\b|\bcycles\b|\beevee\b/i],
  ['webgpu', /\bwebgpu\b|\bwgsl\b/i], ['metal', /\bmetal\b|\bmetalfx\b/i],
];
export function facetsFromQuery(q) {
  const s = String(q);
  return {
    engines: ENGINE_PATTERNS.filter(([, re]) => re.test(s)).map(([k]) => k),
    cheap: /\b(cheap|mobile|phone|low[- ]?end|budget|lightweight|fast|quest|switch)\b/i.test(s),
    realtime: /\b(real[- ]?time|realtime|game|games|interactive|fps|vr|web(gl|gpu)?)\b/i.test(s),
    dynamic: /\b(dynamic|moving|animated|destructible|day[- ]night|time of day)\b/i.test(s),
  };
}
const LEVEL_BOOST = { builtin: 1.45, official: 1.35, plugin: 1.15, none: 1, 'n/a': 0.4, unknown: 1 };
/** facts(id) → { support:{engine:level}, cost, realtime, mobile:boolean, dynamic } */
export function rerank(scored, q, facts) {
  const f = facetsFromQuery(q);
  if (!f.engines.length && !f.cheap && !f.realtime && !f.dynamic) return scored;
  return scored.map(([id, s]) => {
    const x = facts(id) || {};
    let m = 1;
    if (f.engines.length) m *= Math.max(...f.engines.map((e) => LEVEL_BOOST[x.support?.[e] || 'unknown']));
    if (f.cheap) m *= x.cost === 'cheap' ? 1.2 : x.cost === 'heavy' || x.cost === 'offline' ? 0.8 : 1;
    if (f.cheap && x.mobile) m *= 1.1;
    if (f.realtime) m *= x.realtime === 'offline' ? 0.7 : 1;
    if (f.dynamic) m *= x.dynamic === 'static' ? 0.75 : 1;
    return [id, s * m];
  }).sort((a, b) => b[1] - a[1]);
}
