// evolution.mjs: Family Evolution Trees (chronological cladograms) — zero dependencies.
// Combines explicit `extends`/`supersedes` edges with chronological Crossref citation edges
// from `data/_provenance/lineage.json`, highlights keystone techniques, and renders a
// static-first, accessible inline SVG Evolution Plate for each /f/<family>/ page.
import { escapeHtml as h } from './util.mjs';

function truncLabel(s, max = 24) {
  const str = String(s || '').trim();
  if (str.length <= max) return str;
  // Try cutting cleanly at a space or parenthesis before max
  const cut = str.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.55 ? cut.slice(0, sp) : cut).replace(/[\s,(\-:]+$/, '') + '…';
}

function estimateLabelWidth(label, keystone = false) {
  return Math.ceil(label.length * (keystone ? 6.9 : 6.4)) + 26;
}

/**
 * Transitive reduction of citation edges given the full reachability of explicit edges + citations.
 * Removes redundant dashed citation hairlines A -> C when a longer chronological path A -> ... -> C exists.
 */
function reduceCitationEdges(nodeIds, explicitEdges, rawCiteEdges) {
  const adj = new Map([...nodeIds].map((id) => [id, new Set()]));
  for (const e of explicitEdges) adj.get(e.from)?.add(e.to);
  for (const e of rawCiteEdges) adj.get(e.from)?.add(e.to);

  function reachableWithoutDirect(start, target) {
    const seen = new Set([start]);
    const stack = [];
    for (const nxt of adj.get(start) || []) {
      if (nxt === target) continue;
      seen.add(nxt);
      stack.push(nxt);
    }
    while (stack.length) {
      const cur = stack.pop();
      if (cur === target) return true;
      for (const nxt of adj.get(cur) || []) {
        if (!seen.has(nxt)) {
          seen.add(nxt);
          stack.push(nxt);
        }
      }
    }
    return false;
  }

  return rawCiteEdges.filter((e) => !reachableWithoutDirect(e.from, e.to));
}

/**
 * Build chronological evolution graph for one family domain.
 */
export function buildFamilyEvolution(ctx, domain) {
  const members = domain.techniques || [];
  const memberMap = new Map(members.map((t) => [t.id, t]));
  const ids = new Set(memberMap.keys());

  const explicitEdges = [];
  const explicitPairs = new Set();
  const addExplicit = (from, to, kind) => {
    if (!ids.has(from) || !ids.has(to) || from === to) return;
    const key = `${from}->${to}`;
    if (explicitPairs.has(key)) return;
    explicitPairs.add(key);
    explicitEdges.push({ from, to, kind });
  };

  for (const t of members) {
    for (const parentId of t.extends || []) addExplicit(parentId, t.id, 'extends');
    for (const oldId of t.supersedes || []) addExplicit(oldId, t.id, 'supersedes');
  }

  // Chronological Crossref citations: lineage edge { from: citing_newer, to: cited_older }
  const rawCites = [];
  const citePairs = new Set();
  for (const e of ctx.lineage?.edges || []) {
    const parent = memberMap.get(e.to);
    const child = memberMap.get(e.from);
    if (!parent || !child || parent.id === child.id) continue;
    const key = `${parent.id}->${child.id}`;
    if (explicitPairs.has(key) || citePairs.has(key)) continue;
    // Keep strictly chronological citation edges (parent year <= child year)
    if (parent.year_introduced && child.year_introduced && parent.year_introduced > child.year_introduced) continue;
    // Avoid creating a 2-cycle if reverse explicit edge exists
    if (explicitPairs.has(`${child.id}->${parent.id}`)) continue;
    citePairs.add(key);
    rawCites.push({ from: parent.id, to: child.id, kind: 'cites' });
  }

  // Ensure DAG acyclicity on same-year citations (break ties deterministically by id)
  const acyclicCites = rawCites.filter((e) => {
    const p = memberMap.get(e.from), c = memberMap.get(e.to);
    if (p.year_introduced && c.year_introduced && p.year_introduced === c.year_introduced) {
      return p.id < c.id;
    }
    return true;
  });

  const displayCites = reduceCitationEdges(ids, explicitEdges, acyclicCites);
  const allDisplayEdges = [...explicitEdges, ...displayCites];
  const allApiEdges = [...explicitEdges, ...acyclicCites];

  // Degree & keystone scoring
  const outExplicit = new Map([...ids].map((id) => [id, []]));
  const inExplicit = new Map([...ids].map((id) => [id, []]));
  const outAll = new Map([...ids].map((id) => [id, []]));
  const inAll = new Map([...ids].map((id) => [id, []]));

  for (const e of explicitEdges) {
    outExplicit.get(e.from).push(e.to);
    inExplicit.get(e.to).push(e.from);
  }
  for (const e of allDisplayEdges) {
    outAll.get(e.from).push(e.to);
    inAll.get(e.to).push(e.from);
  }

  // Full ancestor/descendant sets (for interactive highlight)
  const walkGraph = (start, map) => {
    const out = new Set();
    const stack = [...(map.get(start) || [])];
    while (stack.length) {
      const cur = stack.pop();
      if (out.has(cur)) continue;
      out.add(cur);
      for (const nxt of map.get(cur) || []) if (!out.has(nxt)) stack.push(nxt);
    }
    return [...out];
  };

  const scores = members.map((t) => {
    const descExplicit = walkGraph(t.id, outExplicit).length;
    const descAll = walkGraph(t.id, outAll).length;
    const directOut = outExplicit.get(t.id).length;
    const directIn = inExplicit.get(t.id).length;
    const citeOut = (outAll.get(t.id).length - directOut);
    // Keystones are foundational/branching techniques with multiple descendants or strong hub status
    const score = directOut * 4 + descExplicit * 2.5 + citeOut * 1.5 + descAll * 0.5 + (directIn > 0 && directOut > 0 ? 2 : 0);
    return { id: t.id, score, directOut, citeOut, descAll };
  }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  const maxKeystones = members.length >= 36 ? 5 : 4;
  const keystones = new Set(
    scores.filter((s) => s.score >= 3 && (s.directOut >= 1 || s.citeOut >= 2)).slice(0, maxKeystones).map((s) => s.id)
  );
  // Guarantee at least 2 keystones if there are any edges at all
  if (keystones.size < 2) {
    for (const s of scores) {
      if (s.score > 0 && keystones.size < 2) keystones.add(s.id);
    }
  }

  const years = members.map((t) => t.year_introduced).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.min(...years) : null;
  const maxYear = years.length ? Math.max(...years) : null;

  const nodes = members.map((t) => {
    const isKey = keystones.has(t.id);
    return {
      id: t.id,
      title: t.title,
      short_label: truncLabel(t.title, isKey ? 26 : 23),
      year: t.year_introduced || null,
      subdomain: t.subdomain || 'Other',
      authority: ctx.authority ? ctx.authority(t) : null,
      summary: String(t.summary || '').slice(0, 180),
      keystone: isKey,
      parents_explicit: inExplicit.get(t.id),
      children_explicit: outExplicit.get(t.id),
      ancestors_all: walkGraph(t.id, inAll),
      descendants_all: walkGraph(t.id, outAll),
      ancestors_explicit: walkGraph(t.id, inExplicit),
      descendants_explicit: walkGraph(t.id, outExplicit),
    };
  }).sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title));

  return {
    family: domain.id,
    title: domain.title,
    count: nodes.length,
    year_span: minYear && maxYear ? [minYear, maxYear] : null,
    explicit_edge_count: explicitEdges.length,
    citation_edge_count: displayCites.length,
    total_citation_edges: acyclicCites.length,
    keystones: [...keystones],
    nodes,
    edges: allDisplayEdges,
    all_edges: allApiEdges,
  };
}

export function buildAllEvolutions(ctx) {
  const families = {};
  for (const d of ctx.domains) {
    const evo = buildFamilyEvolution(ctx, d);
    families[d.id] = {
      family: evo.family,
      title: evo.title,
      count: evo.count,
      year_span: evo.year_span,
      explicit_edge_count: evo.explicit_edge_count,
      citation_edge_count: evo.citation_edge_count,
      total_citation_edges: evo.total_citation_edges,
      keystones: evo.keystones,
      nodes: evo.nodes.map(({ short_label, ...rest }) => rest),
      edges: evo.all_edges,
      display_edges: evo.edges,
    };
  }
  return {
    built_at: ctx.BUILT_AT,
    family_count: Object.keys(families).length,
    families,
  };
}

/**
 * Compute deterministic, collision-free (x, y) coordinates for an Evolution Plate.
 */
function layoutEvolution(evo) {
  const nodes = evo.nodes;
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // 1. Chronological X scale (compressed rank-blended timeline so dense modern years stay legible)
  const datedYears = [...new Set(nodes.map((n) => n.year).filter((y) => y !== null))].sort((a, b) => a - b);
  const hasUndated = nodes.some((n) => n.year === null);
  const padL = 26;
  const padR = 190; // generous room for right-most node labels
  const padTop = 38;
  const padBot = 18;

  // Scale distinct year columns so the entire timeline + right-most labels fit cleanly on 1440px desktop
  const totalCols = datedYears.length + (hasUndated ? 1 : 0);
  const colStep = Math.max(36, Math.min(64, Math.round(900 / Math.max(1, totalCols - 1))));
  const yearX = new Map();
  datedYears.forEach((y, i) => yearX.set(y, padL + i * colStep));
  const undatedX = hasUndated ? padL + datedYears.length * colStep + 18 : null;

  const xOf = (n) => (n.year !== null ? yearX.get(n.year) : undatedX);

  // 2. Partition into connected clades (preferring explicit edges, then citations)
  const undir = new Map(nodes.map((n) => [n.id, new Set()]));
  for (const e of evo.edges) {
    undir.get(e.from)?.add(e.to);
    undir.get(e.to)?.add(e.from);
  }

  const visited = new Set();
  const clades = [];
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const comp = [];
    const q = [n.id];
    visited.add(n.id);
    while (q.length) {
      const cur = q.shift();
      comp.push(nodeById.get(cur));
      for (const nb of undir.get(cur) || []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          q.push(nb);
        }
      }
    }
    comp.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || b.descendants_all.length - a.descendants_all.length || a.title.localeCompare(b.title));
    clades.push(comp);
  }

  // Sort clades: multi-node lineages first (largest first), then singletons grouped by subdomain
  const multiClades = clades.filter((c) => c.length > 1).sort((a, b) => b.length - a.length || (a[0].year ?? 9999) - (b[0].year ?? 9999));
  const singletons = clades.filter((c) => c.length === 1).map((c) => c[0]).sort((a, b) => a.subdomain.localeCompare(b.subdomain) || (a.year ?? 9999) - (b.year ?? 9999));

  // 3. Interval-packed row assignment with zero label collisions
  // Each row tracks occupied [xStart, xEnd] spans.
  const rows = []; // Array<Array<[number, number]>>
  const pos = new Map();
  const ROW_H = 33;
  const GAP_X = 12;

  const fitsRow = (rowIdx, x1, x2) => {
    const spans = rows[rowIdx];
    if (!spans) return true;
    for (const [a, b] of spans) {
      if (!(x2 + GAP_X <= a || x1 >= b + GAP_X)) return false;
    }
    return true;
  };

  const placeNode = (n, preferredRow, minRow = 0) => {
    const x = xOf(n);
    const w = estimateLabelWidth(n.short_label, n.keystone);
    const x1 = x - 10;
    const x2 = x + w;

    // Search outward from preferredRow (but never above minRow)
    let chosen = -1;
    const start = Math.max(minRow, Math.round(preferredRow));
    for (let delta = 0; delta <= rows.length + 2; delta++) {
      const candidates = delta === 0 ? [start] : [start + delta, start - delta];
      for (const r of candidates) {
        if (r < minRow) continue;
        if (fitsRow(r, x1, x2)) { chosen = r; break; }
      }
      if (chosen !== -1) break;
    }
    if (chosen === -1) chosen = rows.length;
    while (rows.length <= chosen) rows.push([]);
    rows[chosen].push([x1, x2]);
    pos.set(n.id, { x, row: chosen, w });
    return chosen;
  };

  // Place each multi-node clade in its own contiguous band (keeping connected ancestors/descendants close!)
  const parentsMap = new Map(nodes.map((n) => [n.id, []]));
  for (const e of evo.edges) parentsMap.get(e.to)?.push(e.from);

  let cladeBaseRow = 0;
  for (const comp of multiClades) {
    let maxUsedRow = cladeBaseRow;
    for (const n of comp) {
      const placedParents = (parentsMap.get(n.id) || []).map((pid) => pos.get(pid)).filter(Boolean);
      const pref = placedParents.length
        ? placedParents.reduce((acc, p) => acc + p.row, 0) / placedParents.length
        : cladeBaseRow;
      const r = placeNode(n, pref, cladeBaseRow);
      if (r > maxUsedRow) maxUsedRow = r;
    }
    cladeBaseRow = maxUsedRow + 1;
  }

  // Pack singletons cleanly below the clades (sharing rows whenever their year labels don't overlap!)
  const singletonStartRow = cladeBaseRow;
  for (const n of singletons) {
    placeNode(n, singletonStartRow, singletonStartRow);
  }

  let maxNodeRight = (hasUndated ? undatedX : (datedYears.length ? yearX.get(datedYears[datedYears.length - 1]) : padL)) + padR;
  for (const p of pos.values()) {
    const rightEdge = p.x + p.w + 22;
    if (rightEdge > maxNodeRight) maxNodeRight = rightEdge;
  }
  const width = Math.max(820, Math.ceil(maxNodeRight));
  const height = padTop + Math.max(3, rows.length) * ROW_H + padBot;

  // Final coordinates
  const coords = new Map();
  for (const [id, p] of pos.entries()) {
    coords.set(id, { x: p.x, y: padTop + p.row * ROW_H + 16, w: p.w, row: p.row });
  }

  // Axis ticks: pick well-spaced year labels so ticks never collide (min 46px apart)
  const ticks = [];
  let lastTickX = -999;
  for (const y of datedYears) {
    const x = yearX.get(y);
    if (x - lastTickX >= 46) {
      ticks.push({ x, label: String(y), major: y % 10 === 0 || ticks.length === 0 });
      lastTickX = x;
    }
  }
  // Ensure the final dated year is labelled if space permits
  if (datedYears.length > 1) {
    const lastY = datedYears[datedYears.length - 1];
    const lx = yearX.get(lastY);
    if (ticks.length && ticks[ticks.length - 1].label !== String(lastY) && lx - ticks[ticks.length - 1].x >= 38) {
      ticks.push({ x: lx, label: String(lastY), major: false });
    }
  }
  if (hasUndated) {
    ticks.push({ x: undatedX, label: 'Undated', major: false, undated: true });
  }

  return { width, height, padTop, padBot, coords, ticks, rowCount: rows.length, singletonStartRow };
}

/**
 * Render the complete Evolution Plate HTML section (inline SVG + controls + specimen readout)
 * for a /f/<family>/ page. Static-first, accessible without JS, progressively enhanced by site.js.
 */
export function renderEvolutionPlate(ctx, domain) {
  const evo = buildFamilyEvolution(ctx, domain);
  const lay = layoutEvolution(evo);
  const markerId = `evo-arr-${domain.id}`;
  const markerHiId = `evo-arr-hi-${domain.id}`;
  const spanLabel = evo.year_span ? `${evo.year_span[0]}–${evo.year_span[1]}` : '';

  // Grid lines & year axis labels
  const gridSvg = lay.ticks.map((tk) => `
    <line class="evo-grid${tk.undated ? ' evo-grid-undated' : ''}" x1="${tk.x}" y1="${lay.padTop - 8}" x2="${tk.x}" y2="${lay.height - lay.padBot + 4}" />
    <text class="evo-year" x="${tk.x}" y="24" text-anchor="middle">${h(tk.label)}</text>`).join('');

  // Edges (render citations first underneath, then explicit extends/supersedes on top)
  const orderedEdges = [
    ...evo.edges.filter((e) => e.kind === 'cites'),
    ...evo.edges.filter((e) => e.kind !== 'cites'),
  ];
  const edgesSvg = orderedEdges.map((e) => {
    const a = lay.coords.get(e.from);
    const b = lay.coords.get(e.to);
    if (!a || !b) return '';
    const rA = evo.keystones.includes(e.from) ? 8 : 5;
    const rB = evo.keystones.includes(e.to) ? 10 : 7;
    const x1 = a.x + rA;
    const y1 = a.y;
    const x2 = Math.abs(b.x - a.x) < 10 ? b.x : b.x - rB;
    const y2 = b.y;
    let d;
    if (Math.abs(b.x - a.x) < 10) {
      // Same-year vertical branch: subtle right-bowing curve
      const bulge = Math.min(34, Math.max(18, Math.abs(y2 - y1) * 0.35));
      d = `M${a.x} ${y1 + (y2 > y1 ? rA : -rA)} C${a.x + bulge} ${y1}, ${b.x + bulge} ${y2}, ${b.x} ${y2 + (y2 > y1 ? -rB : rB)}`;
    } else {
      const dx = Math.max(24, (x2 - x1) * 0.45);
      d = `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
    }
    const cls = e.kind === 'cites' ? 'evo-edge evo-edge-cites' : `evo-edge evo-edge-explicit evo-edge-${e.kind}`;
    const marker = e.kind === 'cites' ? '' : ` marker-end="url(#${markerId})"`;
    return `<path class="${cls}" data-from="${h(e.from)}" data-to="${h(e.to)}" data-kind="${h(e.kind)}" d="${d}"${marker} />`;
  }).join('\n    ');

  // Nodes (SVG links for zero-JS accessibility + keyboard focusability)
  const nodesSvg = evo.nodes.map((n) => {
    const c = lay.coords.get(n.id);
    if (!c) return '';
    const r = n.keystone ? 6 : 4.2;
    const pillX = c.x + (n.keystone ? 14 : 9);
    const pillW = Math.max(36, c.w - 12);
    const ariaDesc = `${n.title}${n.year ? ` (${n.year})` : ''}${n.keystone ? ', keystone technique' : ''}${n.parents_explicit.length ? `, extends ${n.parents_explicit.length}` : ''}${n.children_explicit.length ? `, extended by ${n.children_explicit.length}` : ''}`;
    return `<a class="evo-node${n.keystone ? ' is-keystone' : ''}" href="/t/${h(n.id)}/" data-evo-node="${h(n.id)}" aria-label="${h(ariaDesc)}">
      <title>${h(n.title)}${n.year ? ` (${n.year})` : ''}${n.authority ? ` — ${n.authority}` : ''}</title>
      ${n.keystone ? `<circle class="evo-ring" cx="${c.x}" cy="${c.y}" r="9.5" />` : ''}
      <circle class="evo-dot" cx="${c.x}" cy="${c.y}" r="${r}" />
      <rect class="evo-label-bg" x="${pillX - 3}" y="${c.y - 10}" width="${pillW}" height="20" rx="2" />
      <text class="evo-label" x="${pillX + 2}" y="${c.y + 4}">${h(n.short_label)}</text>
    </a>`;
  }).join('\n    ');

  const keystoneNodes = evo.keystones.map((id) => evo.nodes.find((n) => n.id === id)).filter(Boolean);
  const compareKeystonesUrl = keystoneNodes.length >= 2
    ? `/compare/?t=${encodeURIComponent(keystoneNodes.slice(0, 4).map((n) => n.id).join(','))}`
    : null;

  const defaultReadoutHtml = keystoneNodes.length
    ? `<div class="evo-readout-row"><span class="evo-readout-kicker">Keystone species</span><span class="evo-readout-links">${keystoneNodes.map((n) => `<a href="/t/${h(n.id)}/">${h(n.title)}${n.year ? ` <span class="mono">(${n.year})</span>` : ''}</a>`).join('<span aria-hidden="true"> · </span>')}</span>${compareKeystonesUrl ? `<a class="evo-readout-cmp" href="${h(compareKeystonesUrl)}">Compare keystones →</a>` : ''}</div><p class="evo-readout-hint">Hover or focus any node to trace its ancestors and descendants across the ${h(domain.title)} timeline.</p>`
    : `<p class="evo-readout-hint">Hover or focus any node to inspect its timeline entry and lineage connections.</p>`;

  const clientData = {
    family: evo.family,
    title: evo.title,
    keystones: evo.keystones,
    nodes: Object.fromEntries(evo.nodes.map((n) => [n.id, {
      id: n.id,
      title: n.title,
      year: n.year,
      authority: n.authority,
      summary: n.summary,
      keystone: n.keystone,
      parents_explicit: n.parents_explicit,
      children_explicit: n.children_explicit,
      ancestors_all: n.ancestors_all,
      descendants_all: n.descendants_all,
      ancestors_explicit: n.ancestors_explicit,
      descendants_explicit: n.descendants_explicit,
    }])),
  };

  return `<section class="evo-plate" data-evo-plate data-family="${h(domain.id)}" aria-labelledby="evo-h-${h(domain.id)}">
  <div class="evo-head">
    <div class="evo-head-main">
      <h2 id="evo-h-${h(domain.id)}" class="evo-title">Evolution Plate <span class="evo-span mono">${h(spanLabel)}</span></h2>
      <p class="evo-stats">${evo.count} species · ${evo.explicit_edge_count} explicit lineage${evo.explicit_edge_count === 1 ? '' : 's'}${evo.citation_edge_count ? ` · ${evo.citation_edge_count} citation link${evo.citation_edge_count === 1 ? '' : 's'}` : ''}</p>
    </div>
    <div class="evo-controls">
      <div class="evo-toggle" role="group" aria-label="Edge display mode">
        <button type="button" class="evo-btn is-active" data-evo-mode="all" aria-pressed="true">All edges</button>
        <button type="button" class="evo-btn" data-evo-mode="explicit" aria-pressed="false">Explicit extends</button>
      </div>
      <div class="evo-legend" aria-hidden="true">
        <span><i class="evo-sw-solid"></i>extends</span>
        <span><i class="evo-sw-dash"></i>cites</span>
        <span><i class="evo-sw-key"></i>keystone</span>
      </div>
    </div>
  </div>
  <div class="evo-scroll" tabindex="0" role="region" aria-label="${h(domain.title)} chronological evolution diagram (${evo.count} techniques)">
    <svg class="evo-svg" viewBox="0 0 ${lay.width} ${lay.height}" width="${lay.width}" height="${lay.height}" role="group" aria-label="Chronological evolution tree for ${h(domain.title)}${spanLabel ? ` from ${spanLabel}` : ''}, showing ${evo.explicit_edge_count} explicit lineage links and ${evo.citation_edge_count} citation links.">
      <defs>
        <marker id="${markerId}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M1 1.5 L7 4 L1 6.5 z" fill="currentColor" />
        </marker>
        <marker id="${markerHiId}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M1 1.5 L7 4 L1 6.5 z" fill="#15171a" />
        </marker>
      </defs>
      <g class="evo-grid-layer">${gridSvg}</g>
      <g class="evo-edges-layer">${edgesSvg}</g>
      <g class="evo-nodes-layer">${nodesSvg}</g>
    </svg>
  </div>
  <div class="evo-readout" data-evo-readout aria-live="polite">${defaultReadoutHtml}</div>
  <script type="application/json" data-evo-data>${JSON.stringify(clientData).replace(/</g, '\\u003c')}</script>
</section>`;
}
