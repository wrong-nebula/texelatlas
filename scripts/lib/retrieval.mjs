// retrieval.mjs: Zero-dependency Hybrid Retrieval Engine for Texel Atlas.
// Fuses (1) BM25 + synonym expansion + constraint-aware facet reranking,
// (2) exact title/slug/alias + failure-mode/symptom signals, and
// (3) precomputed bge-small-en-v1.5 semantic neighbors + verified citation/lineage graph via RRF.
import { search as bm25Search, rerank as bm25Rerank, facetsFromQuery, tokenize } from './bm25.mjs';
import { SYMPTOM_ARCHETYPES } from './diagnostics.mjs';

const RRF_K = 48;

function normSlug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function buildGraphNeighbors(lineageEdges = [], techniques = new Map()) {
  const map = new Map();
  const add = (a, b, weight, kind) => {
    if (!a || !b || a === b) return;
    if (!map.has(a)) map.set(a, []);
    map.get(a).push({ id: b, weight, kind });
  };
  for (const e of lineageEdges || []) {
    add(e.from, e.to, 0.72, e.kind || 'cites');
    add(e.to, e.from, 0.58, 'cited_by');
  }
  for (const t of techniques.values()) {
    for (const rel of t.builds_on || []) add(t.id, rel, 0.75, 'builds_on');
    for (const rel of t.combines_with || []) {
      add(t.id, rel, 0.6, 'combines_with');
      add(rel, t.id, 0.6, 'combines_with');
    }
    for (const rel of t.related || []) add(t.id, rel, 0.55, 'related');
  }
  return map;
}

/**
 * Hybrid search across Texel Atlas techniques.
 * @param {object} corpus - { bm25Data, facts, techniques: Map, related?: Record<string, [string, number][]>, lineageEdges?: Array }
 * @param {string} query
 * @param {object} [opts]
 * @returns {Array<{ id: string, score: number, signals: object }>}
 */
export function hybridSearch(corpus, query, opts = {}) {
  const {
    limit = 10,
    mode = 'hybrid', // 'hybrid' | 'bm25' | 'symptom'
    domain = null,
    stage = null,
    engine = null,
    realtime = null,
    maxWeightX = null,
    weightOf = null,
  } = opts;

  const q = String(query || '').trim();
  if (!q) return [];
  const qNorm = normSlug(q);
  const qToks = tokenize(q);

  const bm25Data = corpus.bm25Data;
  const facts = corpus.facts || {};
  const techniques = corpus.techniques || new Map();
  const related = corpus.related || {};

  // 1. Lexical BM25 + facet rerank
  const rawBm25 = bm25Data
    ? bm25Search(bm25Data.index, q, { synonyms: bm25Data.synonyms || [], limit: 60 })
    : [];
  const rerankedBm25 = bm25Rerank(rawBm25, q, (id) => facts[id]);

  // Pure BM25 mode shortcut (still respects optional filters below)
  const scores = new Map();
  const signals = new Map();
  const ensureSig = (id) => {
    if (!signals.has(id)) {
      signals.set(id, {
        bm25_rank: null,
        bm25_score: 0,
        exact_boost: 0,
        semantic_rrf: 0,
        semantic_via: [],
        graph_rrf: 0,
        symptom_boost: 0,
        symptom_matches: [],
      });
    }
    return signals.get(id);
  };
  const addScore = (id, delta) => {
    if (!techniques.has(id)) return;
    scores.set(id, (scores.get(id) || 0) + delta);
  };

  if (mode === 'bm25') {
    rerankedBm25.forEach(([id, sc], idx) => {
      if (!techniques.has(id)) return;
      scores.set(id, sc);
      const s = ensureSig(id);
      s.bm25_rank = idx + 1;
      s.bm25_score = Number(sc.toFixed(3));
    });
  } else {
    // Normalize BM25 top score so lexical precision leads strongly while RRF can lift true semantic/symptom hits
    const topBm25 = rerankedBm25[0]?.[1] || 1;
    rerankedBm25.forEach(([id, sc], idx) => {
      if (!techniques.has(id)) return;
      const bm25Weight = mode === 'symptom' ? 0.45 : 1.0;
      const normLex = (sc / topBm25) * 0.55 + (1 / (RRF_K + idx + 1)) * 28;
      addScore(id, normLex * bm25Weight);
      const s = ensureSig(id);
      s.bm25_rank = idx + 1;
      s.bm25_score = Number(sc.toFixed(3));
    });

    // 2. Exact / alias / slug precision boost
    for (const t of techniques.values()) {
      const idNorm = normSlug(t.id);
      const titleNorm = normSlug(t.title);
      const aliasNorms = (t.aliases || []).map(normSlug);
      let boost = 0;
      if (qNorm === idNorm || qNorm === titleNorm || aliasNorms.includes(qNorm)) {
        boost = 1.25;
      } else if (
        qNorm.length >= 4 &&
        (titleNorm.startsWith(qNorm) || aliasNorms.some((a) => a && a.startsWith(qNorm)))
      ) {
        boost = 0.45;
      }
      if (boost > 0) {
        addScore(t.id, boost);
        ensureSig(t.id).exact_boost = boost;
      }
    }

    // 3. Visual symptom & failure-mode signal (always active in symptom mode; active in hybrid when symptom terms match)
    const archMatchesText = (a, text) => (a.patterns || []).some((re) => re.test(text));
    const matchedArchetypes = SYMPTOM_ARCHETYPES.filter((a) => {
      const hay = `${a.title} ${a.summary} ${a.category}`.toLowerCase();
      if (archMatchesText(a, q)) return true;
      return qToks.length >= 2 && qToks.every((tok) => hay.includes(tok));
    });
    const symptomBoostScale = mode === 'symptom' ? 1.0 : 0.42;
    for (const arch of matchedArchetypes) {
      for (const rem of arch.remedies || []) {
        if (!techniques.has(rem.id)) continue;
        const delta = 0.42 * symptomBoostScale;
        addScore(rem.id, delta);
        const s = ensureSig(rem.id);
        s.symptom_boost = Number((s.symptom_boost + delta).toFixed(3));
        s.symptom_matches.push(`${arch.id}:remedy`);
      }
      for (const t of techniques.values()) {
        const hit = (t.failure_modes || []).some((m) => archMatchesText(arch, m));
        if (hit) {
          const delta = 0.24 * symptomBoostScale;
          addScore(t.id, delta);
          const s = ensureSig(t.id);
          s.symptom_boost = Number((s.symptom_boost + delta).toFixed(3));
          s.symptom_matches.push(`${arch.id}:culprit`);
        }
      }
    }
    if (mode === 'symptom' || matchedArchetypes.length > 0 || /\b(artifact|acne|ghost|flicker|shimmer|firefl|band|bleed|leak|halo|ringing|seam|popping|z-fight|overdraw|smear|blur|alias|noise)\b/i.test(q)) {
      const lowTokens = q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      if (lowTokens.length) {
        for (const t of techniques.values()) {
          let hits = 0;
          for (const fm of t.failure_modes || []) {
            const low = fm.toLowerCase();
            if (lowTokens.every((w) => low.includes(w))) hits += 2;
            else if (lowTokens.some((w) => low.includes(w))) hits += 0.5;
          }
          if (hits > 0) {
            const delta = Math.min(0.65, hits * 0.14) * (mode === 'symptom' ? 1.2 : 0.45);
            addScore(t.id, delta);
            const s = ensureSig(t.id);
            s.symptom_boost = Number((s.symptom_boost + delta).toFixed(3));
          }
        }
      }
    }

    // 4. Semantic neighbor (bge-small-en-v1.5 related.json) + Citation/Lineage Graph RRF expansion
    if (mode === 'hybrid' && rerankedBm25.length > 0) {
      const anchors = rerankedBm25.slice(0, 6);
      const graphNeighbors = corpus._graphNeighbors || (corpus._graphNeighbors = buildGraphNeighbors(corpus.lineageEdges || [], techniques));

      anchors.forEach(([anchorId], anchorRank) => {
        const anchorWeight = 1 / (1 + anchorRank * 0.55);
        // Semantic vector neighbors (precomputed bge-small-en-v1.5 top-K; supports string IDs or [id, sim] tuples)
        const semList = related[anchorId] || [];
        semList.forEach((entry, nbrRank) => {
          const nbrId = Array.isArray(entry) ? entry[0] : entry;
          const sim = Array.isArray(entry) ? (Number(entry[1]) || 0.78) : Math.max(0.55, 0.88 - nbrRank * 0.04);
          if (!techniques.has(nbrId) || nbrId === anchorId) return;
          const rrf = anchorWeight * sim * (1 / (RRF_K + nbrRank + 1)) * 12;
          addScore(nbrId, rrf);
          const s = ensureSig(nbrId);
          s.semantic_rrf = Number((s.semantic_rrf + rrf).toFixed(4));
          if (s.semantic_via.length < 3 && !s.semantic_via.includes(anchorId)) s.semantic_via.push(anchorId);
        });

        // Citation / lineage / combines_with graph neighbors (lighter weight than semantic cosine)
        const gList = graphNeighbors.get(anchorId) || [];
        gList.slice(0, 8).forEach((edge, eIdx) => {
          if (!techniques.has(edge.id) || edge.id === anchorId) return;
          const rrf = anchorWeight * edge.weight * (1 / (RRF_K + eIdx + 4)) * 5.5;
          addScore(edge.id, rrf);
          const s = ensureSig(edge.id);
          s.graph_rrf = Number((s.graph_rrf + rrf).toFixed(4));
        });
      });

      // Re-apply facet boosts gently on fused candidates so engine/budget queries stay sharp
      const f = facetsFromQuery(q);
      if (f.engines.length || f.cheap || f.realtime || f.dynamic) {
        const LEVEL_BOOST = { builtin: 1.25, official: 1.18, plugin: 1.08, none: 1, 'n/a': 0.5, unknown: 1 };
        for (const [id, sc] of scores) {
          const x = facts[id] || {};
          let m = 1;
          if (f.engines.length) m *= Math.max(...f.engines.map((e) => LEVEL_BOOST[x.support?.[e] || 'unknown']));
          if (f.cheap) m *= x.cost === 'cheap' ? 1.12 : x.cost === 'heavy' || x.cost === 'offline' ? 0.85 : 1;
          if (f.realtime) m *= x.realtime === 'offline' ? 0.75 : 1;
          if (f.dynamic) m *= x.dynamic === 'static' ? 0.82 : 1;
          scores.set(id, sc * m);
        }
      }
    }
  }

  // Optional hard filters
  const SPEED = { realtime: 0, interactive: 1, offline: 2 };
  const rows = [];
  for (const [id, score] of scores) {
    const t = techniques.get(id);
    if (!t) continue;
    if (domain && t.domain !== domain) continue;
    if (stage && t.stage !== stage) continue;
    if (realtime && SPEED[t.realtime] > SPEED[realtime]) continue;
    if (engine && facts[id]?.support?.[engine] === 'n/a') continue;
    if (maxWeightX !== null && maxWeightX !== undefined && Number.isFinite(Number(maxWeightX)) && weightOf) {
      const gw = weightOf(id);
      if (!gw || !Number.isFinite(gw.weight_x) || gw.weight_x > Number(maxWeightX)) continue;
    }
    rows.push({
      id,
      score: Number(score.toFixed(4)),
      signals: signals.get(id) || {},
    });
  }

  rows.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return rows.slice(0, limit);
}
