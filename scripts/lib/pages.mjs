// HTML templates. Pure functions of ctx; no client JS needed to read anything.
import { escapeHtml as h } from './util.mjs';

export const ENGINES = [
  ['threejs', 'three.js'], ['babylonjs', 'Babylon.js'], ['godot', 'Godot'], ['unity', 'Unity'],
  ['unreal', 'Unreal'], ['blender', 'Blender'], ['webgpu', 'WebGPU'], ['metal', 'Metal'],
];
const LEVEL = {
  builtin: ['m-builtin', 'Built in'], official: ['m-official', 'Official add-on'], plugin: ['m-plugin', 'Plugin'],
  none: ['m-none', 'None found'], 'n/a': ['m-na', 'Not applicable'], unknown: ['m-unknown', 'Not researched'],
};
const REALTIME = { realtime: 'Real-time', interactive: 'Interactive', offline: 'Offline' };
const COST = { cheap: 'Cheap (≪1 ms)', medium: 'Medium (1–4 ms)', heavy: 'Heavy (>4 ms)', offline: 'Offline' };
const STAGE = { geometry: 'Geometry', material: 'Material', lighting: 'Lighting', visibility: 'Visibility', volume: 'Volume', post: 'Post', simulation: 'Simulation', procedural: 'Procedural', capture: 'Capture', generation: 'Generation', performance: 'Performance' };
const SHORT = { gi: 'Light & GI', visibility: 'Shadows & AO', materials: 'Materials', npr: 'Stylized', geometry: 'Geometry & SDF', procgen: 'Procedural', volumes: 'Volumes & sky', simulation: 'Simulation', capture: 'Capture & splats', genai: 'Generative 3D', post: 'Post & color', performance: 'Performance' };

const mark = (id, label) => `<svg class="mark" role="img" aria-label="${h(label)}"><use href="#${id}"/></svg>`;
const deco = (id) => `<svg class="mark" aria-hidden="true"><use href="#${id}"/></svg>`;
const fmtDate = (iso) => (iso || '').slice(0, 10);

const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="m-builtin" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></symbol>
<symbol id="m-official" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 2.5a5.5 5.5 0 0 0 0 11z" fill="currentColor"/></symbol>
<symbol id="m-plugin" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/></symbol>
<symbol id="m-none" viewBox="0 0 16 16"><path d="M4 8h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></symbol>
<symbol id="m-na" viewBox="0 0 16 16"><path d="M5 12l6-8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></symbol>
<symbol id="m-unknown" viewBox="0 0 16 16"><circle cx="8" cy="8" r="1.6" fill="currentColor"/></symbol>
<symbol id="m-check" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.25"/><path d="M5.2 8.3l1.9 1.9 3.8-4.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="m-archive" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.25"/><path d="M8 4.6V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></symbol>
<symbol id="m-render" viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.25"/><circle cx="8" cy="8" r="2.6" fill="currentColor"/></symbol>
<symbol id="m-illus" viewBox="0 0 16 16"><path d="M3 13c2.5 0 3.5-1.2 3.8-3.2L12.5 4l-1.9-1.9-5.7 5.7C2.9 8.1 2.5 10 3 13z" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></symbol>
<symbol id="m-param" viewBox="0 0 16 16"><path d="M3 5h10M3 11h10" stroke="currentColor" stroke-width="1.3"/><circle cx="6" cy="5" r="1.7" fill="#fff" stroke="currentColor" stroke-width="1.3"/><circle cx="10.5" cy="11" r="1.7" fill="#fff" stroke="currentColor" stroke-width="1.3"/></symbol>
<symbol id="m-arrow" viewBox="0 0 22 10"><path d="M1 5h18M15 1.5L19.5 5 15 8.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></symbol>
</svg>`;

// ------------------------------------------------------------------ shell
function tabs(ctx, current) {
  return `<nav class="tabs" aria-label="Families">${ctx.domains.map((d) => `<a class="tab" href="/f/${d.id}/" style="--c:var(--c-${d.id});--t:var(--t-${d.id})"${d.id === current ? ' aria-current="true"' : ''}><span>${h(SHORT[d.id] || d.title)}</span><span class="n">${d.techniques.length}</span></a>`).join('')}</nav>`;
}

function shell(ctx, { title, description, path, family, body, jsonld, md, json, active }) {
  const full = title === ctx.CONFIG.name ? title : `${title} · ${ctx.CONFIG.name}`;
  const url = `${ctx.SITE}${path}`;
  const fam = family ? `--fam:var(--c-${family});--fam-ink:var(--t-${family})` : '';
  const nav = [['/#families', 'Families', 'families'], ['/ideas/', 'Crosses', 'ideas'], ['/studio/', 'Studio', 'studio'], ['/benchmarks/', 'Benchmarks', 'benchmarks'], ['/tools/', 'Tools', 'tools'], ['/choose/', 'Choose', 'choose'], ['/for-agents/', 'For agents', 'agents']];
  const og = ctx.ogManifest?.[path] || (family && ctx.ogManifest?.[`/f/${family}/`]) || ctx.ogManifest?.['/'] || null;
  const ogImg = og?.image ? `${ctx.SITE}${og.image}` : null;
  const ogVid = og?.video ? `${ctx.SITE}${og.video}` : null;
  const ogMeta = [
    ogImg ? `<meta property="og:image" content="${ogImg}"><meta property="og:image:width" content="${og.imageWidth || 1200}"><meta property="og:image:height" content="${og.imageHeight || 630}"><meta property="og:image:alt" content="${h(full)}">` : '',
    ogVid ? `<meta property="og:video" content="${ogVid}"><meta property="og:video:secure_url" content="${ogVid}"><meta property="og:video:type" content="video/mp4"><meta property="og:video:width" content="${og.videoWidth || 720}"><meta property="og:video:height" content="${og.videoHeight || 405}">` : '',
    `<meta name="twitter:card" content="${ogImg ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${h(full)}"><meta name="twitter:description" content="${h(description)}">${ogImg ? `<meta name="twitter:image" content="${ogImg}">` : ''}`,
  ].filter(Boolean).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(full)}</title>
<meta name="description" content="${h(description)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${h(full)}"><meta property="og:description" content="${h(description)}"><meta property="og:type" content="website"><meta property="og:url" content="${url}">
${ogMeta}
<meta name="theme-color" content="#ffffff">
<link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/source-serif-4.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="text/plain" title="llms.txt" href="/llms.txt">
${md ? `<link rel="alternate" type="text/markdown" href="${md}">` : ''}${json ? `<link rel="alternate" type="application/json" href="${json}">` : ''}
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
<script>document.documentElement.classList.add('js')</script>
</head>
<body${fam ? ` style="${fam}"` : ''}>
${SPRITE}
<a class="skip" href="#main">Skip to content</a>
<header class="masthead">
  <a class="brand" href="/" aria-label="${h(ctx.CONFIG.name)}, ${h(ctx.CONFIG.subtitle || '')}"><span class="brand-name">${h(ctx.CONFIG.name)}<span class="brand-sub">${h(ctx.CONFIG.subtitle || '')}</span></span></a>
  <div class="masthead-right">
    <form class="identify" action="/index/" method="get" role="search">
      <label class="vh" for="q">Search techniques</label>
      <input id="q" name="q" type="search" placeholder="Search techniques, symptoms, engines" autocomplete="off" spellcheck="false" aria-controls="results" aria-expanded="false">
      <kbd aria-hidden="true">/</kbd>
      <div class="results" id="results" hidden></div>
    </form>
    <nav class="primary" aria-label="Primary">${nav.map(([u, l, k]) => `<a href="${u}"${k === active ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  </div>
</header>
${tabs(ctx, family)}
<main id="main">
${body}
</main>
<footer class="site">
  <div>${h(ctx.CONFIG.name)} · <a href="${h(ctx.CONFIG.license?.url || '#')}" rel="license">${h(ctx.CONFIG.license?.name || '')}</a></div>
  <nav aria-label="Footer"><a href="/index/">A–Z index</a><a href="/sources/">Sources</a><a href="/about/">Method</a><a href="/llms.txt">llms.txt</a><a href="/refs.bib">BibTeX</a></nav>
</footer>
<script src="/js/site.js" type="module"></script>
</body>
</html>`;
}

// ------------------------------------------------------------------ helpers
function supportOf(ctx, t) {
  return ENGINES.map(([k, label]) => {
    const e = ctx.support?.[k];
    const c = e?.cells?.[t.id];
    return { k, label, level: c?.level || 'unknown', cell: c || null, version: e?.engine_version || null };
  });
}
function strip(ctx, t, { big = false } = {}) {
  return `<div class="strip${big ? ' big' : ''}" aria-label="Engine support">${supportOf(ctx, t).map((s) => `<span class="cell lvl-${s.level === 'n/a' ? 'na' : s.level}" title="${h(s.label)}: ${h(LEVEL[s.level][1])}">${mark(LEVEL[s.level][0], `${s.label}: ${LEVEL[s.level][1]}`)}<span aria-hidden="true">${h(big ? s.label : s.label.replace('.js', '').replace('Babylon', 'Babyl.'))}</span>${big ? `<span class="lv" aria-hidden="true">${h(LEVEL[s.level][1])}</span>` : ''}</span>`).join('')}</div>`;
}
function legend() {
  return `<p class="legend">${['builtin', 'official', 'plugin', 'none', 'unknown'].map((l) => `<span>${deco(LEVEL[l][0])}${LEVEL[l][1]}</span>`).join('')}</p>`;
}
function proofOf(ctx, t) {
  for (const pr of t.presets || []) { const st = ctx.presetStatus(pr); if (st.kind === 'rendered') return { pr, st }; }
  return null;
}
function wrap(text, max) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  return lines;
}
function preferSentences(ctx, t) {
  return String(t.when_to_use).split(/(?<=[.;])\s+/).filter((x) => /\bprefer\b/i.test(x)).slice(0, 3).join(' ');
}
function compactRefs(ctx, t, n = 3) {
  return `<ul class="mini-refs">${t.sources.filter((r) => r.role === 'primary').concat(t.sources.filter((r) => r.role !== 'primary')).slice(0, n).map((r) => {
    const s = ctx.sources.get(r.key); if (!s) return '';
    const who = s.type === 'code' ? s.ids?.repo : (s.authors?.length ? `${s.authors[0].split(/\s+/).slice(-1)[0]}${s.authors.length > 1 ? ' et al.' : ''}` : s.venue || '');
    const live = s.extra?.live === false;
    return `<li>${deco(live ? 'm-archive' : 'm-check')}<span><a href="${h(live ? s.extra?.archive?.url || s.url : s.url)}" rel="noopener">${h(s.title)}</a> <span class="who">${h(who)}${s.year ? `, ${s.year}` : ''} · ${h(r.role)} · checked via ${h(s.provenance?.url?.authority === 'http' ? 'live page' : s.provenance?.url?.authority || '')}</span></span></li>`;
  }).join('')}</ul>`;
}
// A technique's plate: its rendered specimen if one exists, else a labelled generated illustration.
function plateOf(ctx, t) {
  const pf = proofOf(ctx, t);
  if (pf) return { kind: 'render', image: pf.st.proof.image, title: pf.pr.title, pf };
  const il = ctx.illustrations?.[t.id];
  if (il) return { kind: 'illustration', image: il.image, title: t.title, model: il.model };
  return null;
}
const MODEL_NAME = (m = '') => ({ 'google/gemini-3.1-flash-image': 'Nano Banana 2', 'google/gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite', 'openai/gpt-5-image-mini': 'GPT-5 Image Mini' }[m] || m);
function plateFigure(ctx, t, { eager = false } = {}) {
  const pl = plateOf(ctx, t); if (!pl) return '';
  const no = ctx.plateNumbers?.get(t.id);
  const liveAttrs = pl.kind === 'render' && pl.pf?.pr?.id ? ` data-technique="${h(t.id)}" data-preset="${h(pl.pf.pr.id)}"` : '';
  const cap = pl.kind === 'render'
    ? `<b>Plate ${no || ''}.</b> ${h(pl.title)}. <span class="proof">${deco('m-render')}Rendered from the preset</span>`
    : `<b>Plate ${no || ''}.</b> ${h(t.title)}. <span class="proof">${deco('m-illus')}Illustration, generated with ${h(MODEL_NAME(pl.model))}, not a render</span>`;
  return `<figure class="plate${pl.kind === 'illustration' ? ' illus' : ''}"${liveAttrs}><img src="${pl.image}" alt="${pl.kind === 'render' ? `Specimen render of the ${h(pl.title)} preset` : `Generated illustration of ${h(t.title)}`}" width="512" height="512"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}><figcaption>${cap}</figcaption></figure>`;
}
function authorityHtml(ctx, t) { const a = ctx.authority(t); return a ? ` <span class="authority">${h(a)}</span>` : ''; }

export function speciesRow(ctx, t, hl = 'h3') {
  const pl = plateOf(ctx, t);
  const thumb = pl ? `<span class="thumb"><img src="${pl.image}" alt="" width="76" height="76" loading="lazy"></span>` : '<span class="thumb-empty" aria-hidden="true"></span>';
  return `<li class="species-row">${thumb}<div><${hl}><a href="/t/${t.id}/">${h(t.title)}</a>${authorityHtml(ctx, t)}</${hl}><p>${h(t.summary)}</p>
  <div class="tags"><span>${h(REALTIME[t.realtime])}</span><span>${h(STAGE[t.stage])}</span>${t.presets?.length ? `<span>${t.presets.length} preset${t.presets.length > 1 ? 's' : ''}</span>` : ''}<span>${t.sources.length} source${t.sources.length > 1 ? 's' : ''}</span></div></div>${strip(ctx, t)}</li>`;
}

// ------------------------------------------------------------------ technique page (species account)
function supportTable(ctx, t) {
  const rows = supportOf(ctx, t);
  return `${legend()}<table class="range"><thead><tr><th scope="col">Engine</th><th scope="col">Support</th><th scope="col">How</th></tr></thead><tbody>
${rows.map((s) => {
    const c = s.cell;
    const how = c?.how ? `<code>${h(c.how)}</code>` : '';
    const ev = c?.evidence ? ` <a href="${h(c.evidence.url)}" rel="noopener">docs</a>` : '';
    const note = c?.note ? ` <span>${h(c.note)}</span>` : '';
    return `<tr class="lvl-${s.level === 'n/a' ? 'none' : s.level}"><td class="eng">${h(s.label)}${s.version && !String(s.version).toLowerCase().startsWith(s.label.toLowerCase().replace('.js', '')) ? ` <span class="ver">${h(String(s.version).split(/[\s(]/)[0])}</span>` : ''}</td><td class="lvl">${mark(LEVEL[s.level][0], LEVEL[s.level][1])}${LEVEL[s.level][1]}</td><td class="how">${how}${ev}${note}</td></tr>`;
  }).join('\n')}
</tbody></table>`;
}

function refsList(ctx, t) {
  return `<ol class="refs">${t.sources.map((ref) => {
    const s = ctx.sources.get(ref.key);
    if (!s) return '';
    const authors = s.authors?.length ? `${h(s.authors.slice(0, 6).join(', '))}${s.authors.length > 6 ? ' et al.' : ''}` : '';
    const venue = s.venue && s.type !== 'code' ? ` ${h(s.venue)}.` : '';
    const ids = [s.ids?.doi ? `doi:${h(s.ids.doi)}` : '', s.ids?.arxiv ? `arXiv:${h(s.ids.arxiv)}` : ''].filter(Boolean).join(' · ');
    const live = s.extra?.live === false;
    const ver = s.type === 'code'
      ? `<span>${deco('m-check')}GitHub API · ${s.license ? `license ${h(s.license)}` : 'no license declared'}${s.extra?.archived ? ' · archived' : ''} · ${fmtDate(s.checked_at)}</span>`
      : `<span>${deco(live ? 'm-archive' : 'm-check')}${live ? 'Archived copy (live page blocked or gone)' : `Verified via ${h(s.provenance?.url?.authority === 'http' ? 'live page' : s.provenance?.url?.authority)}`} · ${fmtDate(s.checked_at)}</span>`;
    return `<li><div><span class="role">${h(ref.role)}</span>${authors}${s.year ? ` (${s.year})` : ''}. <a class="t" href="${h(live ? s.extra?.archive?.url || s.url : s.url)}" rel="noopener">${h(s.title)}</a>.${venue}${s.type === 'code' && s.description ? ` ${h(s.description)}` : ''}
<div class="ver">${ver}${ids ? `<span class="mono">${ids}</span>` : ''}</div></div></li>`;
  }).join('')}</ol>`;
}

function presetsHtml(ctx, t) {
  if (!t.presets?.length) return '';
  return `<section id="presets"><h2>Presets</h2>${t.presets.map((pr) => {
    const st = ctx.presetStatus(pr);
    const stMark = st.kind === 'rendered' ? deco('m-render') : st.kind === 'parameter' ? deco('m-param') : deco('m-none');
    const stText = st.kind === 'rendered' ? `Rendered ${fmtDate(st.proof.checked_at)}` : st.kind === 'parameter' ? 'Parameters' : st.kind === 'failed' ? 'Failed to render' : 'Not rendered yet';
    const params = pr.params && Object.keys(pr.params).length ? `<div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code class="lang-json">${h(JSON.stringify(pr.params, null, 2))}</code></pre></div>` : '';
    const code = pr.code ? `<details><summary>Show ${h(pr.runtime === 'glsl-fragment' ? 'GLSL' : 'code')} (${pr.code.split('\n').length} lines)</summary><div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code class="lang-glsl">${h(pr.code)}</code></pre></div></details>` : '';
    return `<div class="preset" id="preset-${h(pr.id)}"><h3>${h(pr.title)}</h3><div class="meta"><span class="st">${stMark}${h(stText)}</span><span class="mono">${h(pr.runtime)}</span></div>${params}${code}<p style="font:450 13px/1.45 var(--sans);color:var(--ink-2);margin:0">Attribution: ${h(pr.license_note || 'written for this index')}${pr.basis && pr.basis !== 'original' ? ` · basis: ${h(String(pr.basis))}` : ''}</p></div>`;
  }).join('')}</section>`;
}

function lineageHtml(ctx, t) {
  const T = (id) => ctx.techniques.get(id);
  const before = [...(t.extends || []), ...(t.supersedes || [])].filter(T);
  const after = [...t._extendedBy, ...t._supersededBy].filter(T);
  const cites = (t._cites || []).map((e) => e.to).filter((id) => T(id) && !before.includes(id));
  const citedBy = (t._citedBy || []).map((e) => e.from).filter((id) => T(id) && !after.includes(id));
  if (!before.length && !after.length && !cites.length && !citedBy.length) return '';
  const node = (id, self) => self ? `<span class="node self">${h(T(id).title)}</span>` : `<a class="node" href="/t/${id}/">${h(T(id).title)}</a>`;
  const arr = '<svg class="arr" aria-hidden="true"><use href="#m-arrow"/></svg>';
  let html = `<section id="lineage"><h2>Lineage</h2><div class="lineage">${before.map((id) => node(id)).join(' ')}${before.length ? arr : ''}${node(t.id, true)}${after.length ? arr : ''}${after.map((id) => node(id)).join(' ')}</div>`;
  if (cites.length || citedBy.length) html += `<p style="font:450 13.5px/1.5 var(--sans);color:var(--ink-2)">From the citation graph (Crossref reference lists${ctx.lineageNote ? ', ' + h(ctx.lineageNote) : ''}): ${cites.length ? `its primary source cites ${cites.map((id) => `<a href="/t/${id}/">${h(T(id).title)}</a>`).join(', ')}` : ''}${cites.length && citedBy.length ? '; ' : ''}${citedBy.length ? `cited by ${citedBy.map((id) => `<a href="/t/${id}/">${h(T(id).title)}</a>`).join(', ')}` : ''}.</p>`;
  return html + '</section>';
}

function benchmarksHtml(ctx, t) {
  const gw = ctx.gpuWeightOf?.(t.id);
  const rows = ctx.benchmarks?.by_technique?.[t.id] || [];
  const hasLive = (t.presets || []).some((pr) => ['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime));
  if (!gw && !rows.length && !hasLive) return '';
  const colabUrl = ctx.COLAB_BENCH_URL || 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb';
  if (!gw && !rows.length) {
    return `<section id="benchmarks"><h2>Measured GPU weight</h2><p style="font:450 14px/1.55 var(--sans);color:var(--ink-2)">Not yet timed in the standardized NVIDIA T4 sweep. Run the browser profiler above, or time all live specimens at 1080p in <a href="${h(colabUrl)}" rel="noopener">Google Colab (NVIDIA T4)</a>.</p></section>`;
  }
  const gwRow = gw ? `<tr><td class="mono">${h(gw.preset_id)}</td><td>${h(gw.gpu)} <span class="ver">${h(gw.resolution)}</span></td><td><strong>${gw.weight_x}×</strong> baseline <span class="ver">(${h(gw.tier)})</span> · ${gw.p50_ms} ms / ${gw.p95_ms} ms</td><td class="how"><code>${h(gw.method)}</code> · ${gw.frames} frames · <a href="/benchmarks/">GPU Weight Atlas</a> · <a href="${h(colabUrl)}" rel="noopener">Colab T4 sweep</a></td></tr>` : '';
  const subRows = rows.map((b) => `<tr><td class="mono">${h(b.preset_id)}</td><td>${h(b.gpu)} <span class="ver">${h(b.resolution)}</span></td><td>${typeof b.weight_x === 'number' ? `<strong>${b.weight_x}×</strong> · ` : ''}<strong>${b.p50_ms} ms</strong> / ${b.p95_ms} ms</td><td class="how"><code>${h(b.method)}</code> · ${b.frames} frames · by ${h(b.contributor)}</td></tr>`).join('');
  return `<section id="benchmarks"><h2>Measured GPU weight &amp; timing</h2><table class="range"><thead><tr><th scope="col">Preset</th><th scope="col">GPU</th><th scope="col">Weight / p50 / p95</th><th scope="col">Method</th></tr></thead><tbody>${gwRow}${subRows}</tbody></table></section>`;
}

export function technique(ctx, t) {
  const d = ctx.domainById.get(t.domain);
  const pf = proofOf(ctx, t);
  const plateNo = ctx.plateNumbers?.get(t.id);
  const related = (ctx.related[t.id] || []).filter((id) => ctx.techniques.has(id) && id !== t.id).slice(0, 6);
  const sameStage = [...new Set([...(t.related || []), ...related])].filter((id) => ctx.techniques.has(id)).slice(0, 8);
  const crosses = (t.combines_with || []).filter((c) => ctx.techniques.has(c.id));
  const ideas = t._ideas.map((id) => ctx.ideas.get(id)).filter(Boolean);
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: t.title, alternativeHeadline: t.aliases?.join(', ') || undefined,
    description: t.summary, url: `${ctx.SITE}/t/${t.id}/`, dateModified: ctx.BUILT_AT, about: t.title,
    isPartOf: { '@type': 'WebSite', name: ctx.CONFIG.name, url: ctx.SITE },
    citation: t.sources.map((r) => ctx.sources.get(r.key)).filter(Boolean).map((s) => ({ '@type': s.type === 'code' ? 'SoftwareSourceCode' : 'CreativeWork', name: s.title, url: s.url, author: (s.authors || []).map((a) => ({ '@type': 'Person', name: a })), datePublished: s.year ? String(s.year) : undefined, ...(s.type === 'code' && s.license ? { license: s.license } : {}) })),
  };
  const body = `<article class="species">
<header class="species-head"><h1>${h(t.title)}${authorityHtml(ctx, t)}</h1>
<p class="lead">${h(t.summary)}</p>
${t.aliases?.length ? `<p class="aka">Also known as ${t.aliases.map((a) => `<i>${h(a)}</i>`).join(', ')}</p>` : ''}
<p class="kin"><span class="fam-dot" aria-hidden="true"></span>In the family <a href="/f/${d.id}/">${h(d.title)}</a>${t.subdomain ? `, ${h(t.subdomain)}` : ''}</p></header>
<section id="range" class="range-wrap"><h2 class="section-title">Where it runs</h2>${supportTable(ctx, t)}</section>
<div class="account split">
<div class="col col-a">
<section id="how"><h2>How it works</h2>${ctx.md(t.how_it_works)}</section>
<section id="when"><h2>When to choose it</h2>${t.solves?.length ? `<p class="reach-label">Reach for it when</p><ul class="reach">${t.solves.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : ''}<div class="similar">${ctx.md(t.when_to_use)}</div></section>
</div>
<aside class="aside" aria-label="At a glance">
${plateFigure(ctx, t)}
<dl class="facts">
<dt>Stage</dt><dd>${h(STAGE[t.stage])}</dd>
<dt>Speed</dt><dd>${h(REALTIME[t.realtime])}${t.cost?.class ? ` · ${h(COST[t.cost.class] || t.cost.class)}` : ''}</dd>
${ctx.gpuWeightOf?.(t.id) ? (() => { const gw = ctx.gpuWeightOf(t.id); return `<dt>GPU weight</dt><dd><strong>${gw.weight_x}×</strong> baseline <span class="ver">(${h(gw.tier)} · ${gw.p50_ms} ms @ ${h(gw.resolution)})</span></dd>`; })() : ''}
${t.year_introduced ? `<dt>Introduced</dt><dd>${t.year_introduced}</dd>` : ''}
<dt>Style</dt><dd>${h({ photoreal: 'Photoreal', stylized: 'Stylized', both: 'Photoreal or stylized' }[t.style] || t.style)}</dd>
<dt>Scenes</dt><dd>${h({ dynamic: 'Dynamic', static: 'Static', both: 'Static or dynamic' }[t.dynamic] || t.dynamic)}</dd>
<dt>Inputs</dt><dd class="io">${t.inputs.map((x) => `<span>${h(x)}</span>`).join('') || '—'}</dd>
<dt>Outputs</dt><dd class="io">${t.outputs.map((x) => `<span>${h(x)}</span>`).join('') || '—'}</dd>
</dl>
${t.cost?.notes ? `<p style="font:400 14px/1.5 var(--serif);color:var(--ink-2);margin:0">${h(t.cost.notes)}</p>` : ''}
${sameStage.length ? `<div><p class="section-title" style="margin-top:0">Similar species</p><ul style="list-style:none;padding:0;margin:0;font:450 14.5px/1.7 var(--sans)">${sameStage.map((id) => `<li><a href="/t/${id}/">${h(ctx.techniques.get(id).title)}</a></li>`).join('')}</ul></div>` : ''}
${t._tools?.length ? `<div><p class="section-title" style="margin-top:0">Hosted APIs &amp; tools</p><ul class="tool-aside-list">${t._tools.map((id) => ctx.tools.get(id)).filter(Boolean).map((tl) => `<li><a href="/tools/#${h(tl.id)}">${h(tl.name)}</a> <span class="tool-tag">${h((tl.access || [])[0] || tl.category)}</span></li>`).join('')}</ul></div>` : ''}
</aside>
<div class="col col-b">
${t.failure_modes?.length ? `<section id="field-marks"><h2>Field marks</h2><ol class="fieldmarks">${t.failure_modes.map((f) => `<li>${h(f)}</li>`).join('')}${(ctx.submissions?.items || []).filter((s) => s.kind === 'field-mark' && s.technique_id === t.id).map((s) => `<li>${h(s.observation)} <span class="who">(${h(s.contributor.handle)}, ${h(s.submitted_at)})</span></li>`).join('')}</ol></section>` : ''}
${presetsHtml(ctx, t)}
${benchmarksHtml(ctx, t)}
${lineageHtml(ctx, t)}
${crosses.length || ideas.length ? `<section id="crosses"><h2>Crosses</h2><ul class="cross-list">${ideas.map((i) => `<li><span><b><a href="/ideas/${i.id}/">${h(i.title)}</a></b>: ${h(i.premise)}</span></li>`).join('')}${crosses.map((c) => `<li><span><b><a href="/t/${c.id}/">${h(ctx.techniques.get(c.id).title)}</a></b>: ${h(c.why)}</span></li>`).join('')}</ul></section>` : ''}
<section id="sources"><h2>Sources</h2>${refsList(ctx, t)}</section>
<section id="cite"><h2>Cite this account</h2><div class="cite-box">${h(ctx.CONFIG.name)}. “${h(t.title)}.” ${h(ctx.SITE)}/t/${t.id}/</div>
<p class="machine" style="margin-top:12px"><a href="/t/${t.id}.md">Markdown</a><a href="/api/v1/t/${t.id}.json">JSON</a><a href="/refs.bib">BibTeX</a></p></section>
</div>
</div>
</article>`;
  return shell(ctx, { title: t.title, description: t.summary, path: `/t/${t.id}/`, family: t.domain, body, jsonld, md: `/t/${t.id}.md`, json: `/api/v1/t/${t.id}.json` });
}

// ------------------------------------------------------------------ home
export function home(ctx) {
  const candidates = [...ctx.techniques.values()].filter((t) => proofOf(ctx, t) && ctx.support && Object.values(ctx.support).some((e) => e.cells?.[t.id]?.level === 'builtin' || e.cells?.[t.id]?.level === 'official'));
  const pool = candidates.length ? candidates : [...ctx.techniques.values()].filter((t) => proofOf(ctx, t));
  const day = Math.floor(Date.parse(ctx.BUILT_AT) / 864e5);
  const t = pool.sort((a, b) => a.id.localeCompare(b.id))[day % Math.max(1, pool.length)] || [...ctx.techniques.values()][0];
  const pf = proofOf(ctx, t);
  const d = ctx.domainById.get(t.domain);
  const verified = ctx.verifyReport.summary || {};
  const proven = Object.values(ctx.presetProofs).filter((x) => x.ok).length;
  const supportCells = Object.values(ctx.support || {}).reduce((a, e) => a + Object.values(e.cells || {}).filter((c) => ['builtin', 'official', 'plugin'].includes(c.level)).length, 0);
  const body = `<div class="home-feature" style="--fam:var(--c-${t.domain})">
<div>
<h1 class="home-title">${h(t.title)}${authorityHtml(ctx, t)}</h1>
<p class="lead">${h(t.summary)}</p>
<p class="featured-label"><span class="fam-dot" aria-hidden="true"></span><span><a href="/f/${d.id}/">${h(d.title)}</a></span></p>
<div class="home-range"><p class="section-title">Where it runs</p>${strip(ctx, t, { big: true })}</div>
${preferSentences(ctx, t) ? `<div class="home-similar"><p class="section-title">Similar species</p><div class="similar">${ctx.md(preferSentences(ctx, t))}</div></div>` : ''}
<div class="home-sources"><p class="section-title">Sources</p>${compactRefs(ctx, t, 3)}</div>
<p class="home-links"><a href="/t/${t.id}/">Full account</a><span aria-hidden="true">·</span><a href="/choose/">Choose by constraints</a><span aria-hidden="true">·</span><a href="/for-agents/">For agents</a></p>
</div>
${pf ? `<figure class="plate" data-technique="${h(t.id)}" data-preset="${h(pf.pr.id)}"><img src="${pf.st.proof.image}" alt="Specimen render of the ${h(pf.pr.title)} preset" width="512" height="512" fetchpriority="high"><figcaption><b>Plate ${ctx.plateNumbers?.get(t.id) || ''}.</b> ${h(pf.pr.title)}. <span class="proof">${deco('m-render')}Rendered from the preset</span></figcaption>${t.failure_modes?.length ? `<p class="plate-marks-title">Field marks</p><ol class="fieldmarks plate-marks">${t.failure_modes.slice(0, 4).map((x) => `<li>${h(x)}</li>`).join('')}</ol>` : ''}</figure>` : '<div></div>'}
</div>
<section class="key" id="families" aria-labelledby="key-h">
<div class="key-head"><h2 id="key-h">The families</h2></div>
<div class="families">${ctx.domains.map((dd) => `<div class="family" style="--c:var(--c-${dd.id})"><h3><a href="/f/${dd.id}/">${h(dd.title)}</a><span class="n">${dd.techniques.length}</span></h3><ul>${dd.techniques.slice().sort((a, b) => (b.sources.length + (proofOf(ctx, b) ? 3 : 0)) - (a.sources.length + (proofOf(ctx, a) ? 3 : 0))).slice(0, 5).map((x) => `<li><a href="/t/${x.id}/">${h(x.title)}</a></li>`).join('')}</ul><a class="more" href="/f/${dd.id}/">All ${dd.techniques.length} →</a></div>`).join('')}</div>
</section>
`;
  return shell(ctx, { title: ctx.CONFIG.name, description: ctx.CONFIG.tagline, path: '/', family: t.domain, body, active: 'families',
    jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: ctx.CONFIG.name, url: ctx.SITE, description: ctx.CONFIG.tagline } });
}

// ------------------------------------------------------------------ family page
export function family(ctx, d) {
  const byStage = new Map();
  for (const t of d.techniques) { const k = t.subdomain || 'Other'; if (!byStage.has(k)) byStage.set(k, []); byStage.get(k).push(t); }
  const groups = [...byStage.entries()].sort((a, b) => b[1].length - a[1].length);
  const flat = groups.length > d.techniques.length / 2.2; // too fragmented → single alphabetical list
  const body = `<h1 class="page-title">${h(d.title)}</h1>

${legend()}
${flat ? `<ul class="species-list">${d.techniques.map((t) => speciesRow(ctx, t, 'h2')).join('')}</ul>` : groups.map(([g, ts]) => `<h2 class="subhead">${h(g)}</h2><ul class="species-list">${ts.map((t) => speciesRow(ctx, t)).join('')}</ul>`).join('')}`;
  return shell(ctx, { title: d.title, description: `${d.techniques.length} verified 3D techniques in ${d.title}, with sources, presets and engine support.`, path: `/f/${d.id}/`, family: d.id, body, active: 'families' });
}

// ------------------------------------------------------------------ A–Z index (also the no-JS search target)
export function azIndex(ctx) {
  const all = [...ctx.techniques.values()];
  const entries = [];
  for (const t of all) {
    entries.push({ label: t.title, t });
    for (const a of t.aliases || []) if (a.length > 2) entries.push({ label: a, t, alias: true });
  }
  entries.sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }));
  const letters = new Map();
  for (const e of entries) { const L = /[a-z]/i.test(e.label[0]) ? e.label[0].toUpperCase() : '#'; if (!letters.has(L)) letters.set(L, []); letters.get(L).push(e); }
  const body = `<h1 class="page-title">Index</h1>
<p class="page-intro">Every technique and alias, A to Z.</p>
<div class="az" data-az>${[...letters.entries()].map(([L, es]) => `<h2>${L}</h2>${es.map((e) => `<div class="az-row" data-k="${h((e.label + ' ' + e.t.title + ' ' + (e.t.aliases || []).join(' ')).toLowerCase())}"><a href="/t/${e.t.id}/">${e.alias ? `<i>${h(e.label)}</i>, see ${h(e.t.title)}` : h(e.label)}</a><small>${h(SHORT[e.t.domain])}</small></div>`).join('')}`).join('')}</div>`;
  return shell(ctx, { title: 'Index', description: 'A–Z index of every technique and alias.', path: '/index/', body });
}

// ------------------------------------------------------------------ crosses (ideas)
export function pipelineSvg(ctx, idea, { compact = false } = {}) {
  // Vertical specimen-label stack: every title, type and io list wraps; nothing is cut off.
  const ts = (idea.pipeline?.length ? idea.pipeline : idea.techniques).map((id) => ctx.techniques.get(id)).filter(Boolean);
  const W = compact ? 640 : 960, pad = compact ? 36 : 28;
  const titleSize = compact ? 24 : 21, titleChars = Math.floor((W - 2 * pad - 32) / (titleSize * 0.55));
  const ioSize = compact ? 0 : 12.5, ioChars = Math.floor((W - 2 * pad - 32) / (ioSize * 0.62 || 1));
  const conn = compact ? 46 : 52;
  const blocks = ts.map((t) => {
    const title = wrap(t.title, titleChars);
    const io = compact ? [] : [...wrap('in: ' + ((t.inputs || []).join(', ') || '—'), ioChars), ...wrap('out: ' + ((t.outputs || []).join(', ') || '—'), ioChars)];
    const hgt = 22 + title.length * titleSize * 1.22 + (compact ? 30 : 26) + io.length * ioSize * 1.5 + 14;
    return { t, title, io, hgt };
  });
  const H = 2 * pad + blocks.reduce((a, b) => a + b.hgt, 0) + conn * (blocks.length - 1);
  let s = `<svg viewBox="0 0 ${W} ${Math.ceil(H)}" role="img" aria-label="Pipeline: ${h(ts.map((t) => t.title).join(' then '))}">`;
  let y = pad;
  blocks.forEach((b, i) => {
    if (i > 0) {
      const prev = ts[i - 1];
      const io = (idea.edges || []).find((e) => e.from === prev.id && e.to === b.t.id)?.type || (idea.edges || [])[i - 1]?.type || (prev.outputs || []).find((o) => (b.t.inputs || []).includes(o)) || 'composite';
      const x = pad + 28;
      s += `<line x1="${x}" y1="${y - conn}" x2="${x}" y2="${y - 6}" stroke="#15171a" stroke-width="1.5"/><path d="M${x - 5} ${y - 12}L${x} ${y - 5}L${x + 5} ${y - 12}" fill="none" stroke="#15171a" stroke-width="1.5"/>`;
      s += `<text x="${x + 14}" y="${y - conn / 2 + 5}" font-family="JetBrains Mono, monospace" font-size="${compact ? 17 : 13}" fill="#565c63">${h(io)}</text>`;
    }
    s += `<rect x="${pad}" y="${y}" width="${W - 2 * pad}" height="${b.hgt}" fill="#fff" stroke="#15171a"/>`;
    let ty = y + 18 + titleSize;
    for (const line of b.title) { s += `<text x="${pad + 16}" y="${ty}" font-family="Archivo, sans-serif" font-weight="700" font-size="${titleSize}" fill="#15171a">${h(line)}</text>`; ty += titleSize * 1.22; }
    s += `<text x="${pad + 16}" y="${ty + 4}" font-family="Archivo, sans-serif" font-size="${compact ? 17 : 14}" fill="#565c63">${h(STAGE[b.t.stage])} · ${h(REALTIME[b.t.realtime])}</text>`;
    ty += 26;
    for (const line of b.io) { s += `<text x="${pad + 16}" y="${ty + 6}" font-family="JetBrains Mono, monospace" font-size="${ioSize}" fill="${line.startsWith('out') ? '#15171a' : '#565c63'}">${h(line)}</text>`; ty += ioSize * 1.5; }
    y += b.hgt + conn;
  });
  return s + '</svg>';
}

function ideaPlate(ctx, i) {
  // A hybrid plate: real specimen renders of the parents, side by side, when at least two parents have one.
  const specs = i.techniques.map((id) => ctx.techniques.get(id)).filter(Boolean).map((t) => ({ t, pl: plateOf(ctx, t) })).filter((x) => x.pl);
  if (specs.length >= 2) {
    return `<div class="hybrid" style="--n:${specs.length}">${specs.map(({ t, pl }) => `<span class="half"><img src="${pl.image}" alt="" loading="lazy" width="512" height="512"><span class="lab">${h(t.title)}</span></span>`).join('<span class="x" aria-hidden="true">×</span>')}</div>`;
  }
  return pipelineSvg(ctx, i, { compact: true });
}

function crossProofsFor(ctx, ideaId) {
  return (ctx.submissions?.items || []).filter((s) => s.kind === 'cross-proof' && s.idea_id === ideaId);
}
function crossArenaStatus(ctx, i) {
  const proofs = crossProofsFor(ctx, i.id);
  if (proofs.some((p) => p.status === 'pareto-leader')) return { key: 'pareto', label: 'Pareto leader', count: proofs.length, checked: true };
  if (proofs.some((p) => p.status === 'reproduced')) return { key: 'reproduced', label: 'Reproduced', count: proofs.length, checked: true };
  if (proofs.some((p) => p.status === 'claimed')) return { key: 'claimed', label: 'Claimed', count: proofs.length, checked: false };
  if (i.status === 'prior-art') return { key: 'prior-art', label: `Prior art: ${i.prior_art?.length || 1}`, count: 0, checked: false };
  return { key: 'untested', label: 'Untested', count: 0, checked: false };
}
function arenaBadgeHtml(st) {
  return `<span class="arena-badge st-${st.key}">${st.checked ? deco('m-check') : ''}${h(st.label)}</span>`;
}

export function ideasIndex(ctx) {
  const ideas = [...ctx.ideas.values()].sort((a, b) => (crossProofsFor(ctx, b.id).length - crossProofsFor(ctx, a.id).length) || (b.score || 0) - (a.score || 0));
  const options = [...ctx.techniques.values()].sort((a, b) => a.title.localeCompare(b.title)).map((t) => `<option value="${t.id}">${h(t.title)}</option>`).join('');
  const reproducedCount = ideas.filter((i) => crossProofsFor(ctx, i.id).some((p) => p.status === 'reproduced' || p.status === 'pareto-leader')).length;
  const openCount = ideas.filter((i) => crossArenaStatus(ctx, i).key === 'untested').length;
  const body = `<h1 class="page-title">Crosses</h1>
<p class="page-intro">Techniques combined so that one’s output feeds the next one’s input. Untested pairs can be reproduced and verified in the Arena.</p>
<div class="arena-strip">
  <div><strong>${reproducedCount}</strong> reproduced</div>
  <div><strong>${openCount}</strong> untested</div>
  <div><strong>${ideas.length - reproducedCount - openCount}</strong> prior art</div>
  <div class="arena-cta"><a class="lab-btn lg solid" href="/studio/">Open Studio</a><a class="lab-btn lg" href="/for-agents/#arena">Submit a proof</a></div>
</div>
<div class="crosses">${ideas.map((i, k) => {
    const st = crossArenaStatus(ctx, i);
    return `<a class="cross" href="/ideas/${i.id}/" style="--i:${Math.min(k, 11)}"><div class="pl">${ideaPlate(ctx, i)}</div><div class="bd"><h2>${i.techniques.map((id) => h(ctx.techniques.get(id)?.title || id)).join('<span class="x"> × </span>')}</h2><p>${h(i.title)}. ${h(i.premise)}</p><div class="meta"><span>${h(i.difficulty || '')}</span>${arenaBadgeHtml(st)}</div></div></a>`;
  }).join('')}</div>
<section class="combine" aria-labelledby="combine-h">
<div><h2 id="combine-h">Make a cross</h2><p>Pick two or three techniques to check their dataflow, or open them in <a href="/studio/">Studio</a>.</p>
<div class="pickers">${[1, 2, 3].map((n) => `<label>Technique ${n}${n === 3 ? ' (optional)' : ''}<select data-pick="${n}"><option value="">—</option>${options}</select></label>`).join('')}</div></div>
<div class="out" data-combine-out aria-live="polite"><p>Pick at least two.</p></div>
</section>`;
  return shell(ctx, { title: 'Crosses', description: 'Combination ideas built from dataflow-compatible 3D techniques, with prior-art searches and verified WebGL2 reproductions.', path: '/ideas/', body, active: 'ideas' });
}

export function idea(ctx, i) {
  const ts = i.techniques.map((id) => ctx.techniques.get(id)).filter(Boolean);
  const prior = (i.prior_art || []).map((p) => ({ ...p, s: p.key ? ctx.sources.get(p.key) : null }));
  const proofs = crossProofsFor(ctx, i.id);
  const st = crossArenaStatus(ctx, i);
  const studioHref = `/studio/#idea=${encodeURIComponent(i.id)}&nodes=${encodeURIComponent(i.techniques.join(','))}`;
  const hasLiveProof = proofs.some((pr) => pr.status !== 'refuted' && ((pr.preset?.runtime === 'glsl-fragment' && pr.preset?.code) || pr.code));
  const proofPlateHtml = (pr) => {
    const code = pr.preset?.runtime === 'glsl-fragment' ? pr.preset.code : pr.code;
    if (!code || pr.status === 'refuted') return '';
    const proofImg = pr.image || pr.proof_image || pr.preset?.image || ctx.presetProofs?.[pr.preset?.id]?.image || ctx.presetProofs?.[pr.id]?.image || null;
    const label = pr.preset?.title || i.title;
    return `<figure class="plate" data-submission="${h(pr.id)}" data-idea="${h(i.id)}" data-nodes="${h(i.techniques.join(','))}">${proofImg ? `<img src="${h(proofImg)}" alt="Specimen render of ${h(label)}" width="512" height="512" loading="lazy">` : ''}<figcaption><b>Cross-proof specimen.</b> ${h(label)}. <span class="proof">${deco('m-render')}Verified WebGL2 proof · ${h(pr.submitted_at)}</span></figcaption></figure>`;
  };
  const proofsHtml = proofs.length
    ? `<section id="arena-proofs"><h2>${proofs.length === 1 ? 'Verified proof' : `Verified proofs (${proofs.length})`}</h2>${proofs.map((pr) => `<div class="preset"><div class="meta"><span class="st">${deco('m-check')}${h(pr.status)} · ${h(pr.submitted_at)}</span><span class="mono">${h(pr.contributor.handle)}</span><span>license ${h(pr.license)}</span></div>${proofPlateHtml(pr)}<p class="proof-summary">${h(pr.summary)}</p>${pr.metrics ? `<p class="proof-metrics">${[pr.metrics.hardware, pr.metrics.resolution, pr.metrics.ms_frame ? `${pr.metrics.ms_frame} ms/frame` : '', pr.metrics.quality_metric].filter(Boolean).map(h).join(' · ')}</p>` : ''}${pr.repo ? `<p class="proof-metrics">Repo: <a href="https://github.com/${h(pr.repo)}" rel="noopener">${h(pr.repo)}</a></p>` : ''}${pr.preset?.code ? `<details><summary>Show GLSL proof (${pr.preset.code.split('\n').length} lines)</summary><div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code class="lang-glsl">${h(pr.preset.code)}</code></pre></div></details>` : ''}</div>`).join('')}</section>`
    : `<section id="arena-proofs"><h2>Reproduction</h2><p>Not yet reproduced. Test the parents side by side in <a href="${studioHref}">Studio</a>, or submit a WebGL2 proof via <a href="/for-agents/#arena">PR or MCP</a>.</p></section>`;
  const body = `<h1 class="page-title">${ts.map((t) => h(t.title)).join('<span style="font:400 0.8em var(--serif);color:var(--ink-2)"> × </span>')}</h1>
<p class="lead">${h(i.title)}. ${h(i.premise)}</p>
<p class="idea-actions"><a class="lab-btn lg solid" href="${studioHref}">Open in Studio</a>${arenaBadgeHtml(st)}</p>
<div class="idea-pipeline">${pipelineSvg(ctx, i)}</div>
<div class="account"><div class="col">
${proofsHtml}
<section><h2>Why they connect</h2>${ctx.md(i.dataflow || '')}</section>
${i.how ? `<section><h2>How to build it</h2>${ctx.md(i.how)}</section>` : ''}
${i.risks?.length ? `<section><h2>Field marks</h2><ol class="fieldmarks">${i.risks.map((r) => `<li>${h(r)}</li>`).join('')}</ol></section>` : ''}
<section><h2>Prior art</h2>${prior.length ? `<ol class="refs">${prior.map((p) => `<li><div>${p.s ? `${h((p.s.authors || []).slice(0, 4).join(', '))}${p.s.year ? ` (${p.s.year})` : ''}. <a class="t" href="${h(p.s.url)}" rel="noopener">${h(p.s.title)}</a>.` : `<a class="t" href="${h(p.url)}" rel="noopener">${h(p.title)}</a>.`} ${h(p.relation || '')}</div></li>`).join('')}</ol>` : `<p>No prior art found on ${fmtDate(i.prior_art_search?.date)}.</p>`}
${i.prior_art_search?.queries?.length ? `<details><summary style="font:600 13px var(--sans);cursor:pointer">Searches run (${i.prior_art_search.queries.length})</summary><ul style="font:450 13px/1.5 var(--mono)">${i.prior_art_search.queries.map((q) => `<li>${h(q)}</li>`).join('')}</ul></details>` : ''}</section>
</div>
<aside class="aside"><div><p class="section-title" style="margin-top:0">Parents</p><ul class="species-list">${ts.map((t) => `<li style="padding:8px 0;border-bottom:1px solid var(--hair-2)"><a href="/t/${t.id}/" style="font:650 15px var(--sans)">${h(t.title)}</a>${authorityHtml(ctx, t)}<div style="margin-top:6px">${strip(ctx, t)}</div></li>`).join('')}</ul></div>
<dl class="facts"><dt>Difficulty</dt><dd>${h(i.difficulty || '—')}</dd><dt>Budget</dt><dd>${h(i.budget || '—')}</dd><dt>Status</dt><dd>${h(st.label)}</dd></dl></aside></div>${hasLiveProof ? `\n<script type="module">import('/js/specimen-lab.js').then((m)=>m.initSpecimenLab()).catch(()=>{});</script>` : ''}`;
  return shell(ctx, { title: `${ts.map((t) => t.title).join(' × ')}`, description: `${i.title}. ${i.premise}`, path: `/ideas/${i.id}/`, family: ts[0]?.domain, body, active: 'ideas' });
}

// ------------------------------------------------------------------ cross studio
export function studio(ctx) {
  const body = `<h1 class="page-title">Studio</h1>
<p class="page-intro">Combine 2–4 techniques, check their buffer dataflow, and run live WebGL2 specimens side by side. Changes sync across tabs.</p>
<div class="studio" data-studio>
  <div class="studio-head">
    <div class="studio-room">
      <span class="mono">Room <strong data-room-id>—</strong></span>
      <span class="studio-peers" data-peer-status data-peer-count="1"><span class="dot" aria-hidden="true"></span>Solo · syncs across tabs</span>
    </div>
    <div class="studio-head-acts">
      <button type="button" class="lab-btn lg" data-studio-share>Copy link</button>
      <button type="button" class="lab-btn lg solid" data-studio-export>Export JSON</button>
    </div>
  </div>
  <div class="studio-grid">
    <section class="studio-col" aria-label="Pipeline builder">
      <label class="studio-field"><span>Title</span><input type="text" data-studio-title placeholder="e.g. Variance-aware toon bands"></label>
      <div class="studio-add-row">
        <select data-studio-picker aria-label="Add technique"><option value="">Add a technique…</option></select>
        <button type="button" class="lab-btn lg solid" data-studio-add>Add</button>
        <button type="button" class="lab-btn lg" data-studio-optimize>Auto-order</button>
      </div>
      <ul class="studio-nodes" data-studio-nodes></ul>
      <label class="studio-field"><span>Notes</span><textarea rows="3" data-studio-notes placeholder="Target GPU, buffer formats, observations…"></textarea></label>
      <details class="studio-rtc">
        <summary>Sync with another device</summary>
        <p class="lab-note">Copy an offer to another device, then paste its answer back. No server required.</p>
        <div class="studio-rtc-acts"><button type="button" class="lab-btn" data-rtc-offer>Create offer</button><button type="button" class="lab-btn" data-rtc-accept>Apply token</button></div>
        <label class="studio-field"><span>Your token</span><textarea rows="2" readonly data-rtc-out placeholder="Generated token appears here"></textarea></label>
        <label class="studio-field"><span>Peer token</span><textarea rows="2" data-rtc-in placeholder="Paste peer token here"></textarea></label>
      </details>
    </section>
    <section class="studio-col" aria-label="Dataflow and live preview">
      <div class="studio-verdict" data-studio-verdict aria-live="polite"></div>
      <div class="studio-budget" data-studio-budget hidden aria-live="polite"></div>
      <div class="studio-graph" data-studio-graph></div>
      <div class="studio-chain-wrap" data-studio-chain hidden></div>
      <div class="studio-preview-head">
        <h2 class="section-title">Live specimens</h2>
        <label class="studio-mix"><span>A/B split <output data-studio-mix-out>50%</output></span><input class="tx-range" type="range" min="0" max="100" value="50" data-studio-mix></label>
      </div>
      <div class="studio-preview" data-studio-preview></div>
      <div class="studio-export-out" data-studio-export-out hidden></div>
    </section>
  </div>
  <noscript><p>Studio requires JavaScript and WebGL2. All 40 crosses are readable without JavaScript on <a href="/ideas/">Crosses</a>.</p></noscript>
</div>`;
  return shell(ctx, { title: 'Studio', description: 'Combine 3D graphics techniques, check dataflow, and run live WebGL2 specimens side by side.', path: '/studio/', body, active: 'studio' });
}

// ------------------------------------------------------------------ choose
export function choose(ctx) {
  const stages = Object.keys(STAGE).filter((s) => [...ctx.techniques.values()].some((t) => t.stage === s));
  const top = ENGINES.map(([k, label]) => {
    const cells = Object.entries(ctx.support?.[k]?.cells || {}).filter(([, c]) => c.level === 'builtin');
    return { k, label, n: cells.length };
  });
  const body = `<h1 class="page-title">Choose</h1>
<p class="page-intro">Pick your target engine, frame budget, platform, and look — then assemble a copyable Render Pipeline Spec with engine switches, live WebGL2 shaders, and verified tools.</p>
<div class="choose">
<form data-choose aria-label="Constraints">
<label>Engine<select name="engine"><option value="">Any</option>${ENGINES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
<label>Frame budget<select name="budget"><option value="">Any</option><option value="8ms">≤ 8 ms (120 fps / VR)</option><option value="16ms">≤ 16 ms (60 fps)</option><option value="offline">Offline / path-traced</option></select></label>
<label>Platform<select name="platform"><option value="">Any</option><option value="web">Web (WebGL2 / WebGPU)</option><option value="mobile-gpu">Mobile GPU</option><option value="desktop-gpu">Desktop GPU</option></select></label>
<label>Stage<select name="stage"><option value="">Any</option>${stages.map((s) => `<option value="${s}">${STAGE[s]}</option>`).join('')}</select></label>
<label>Speed<select name="realtime"><option value="">Any</option><option value="realtime">Real-time</option><option value="interactive">Interactive or faster</option><option value="offline">Offline is fine</option></select></label>
<label>Look<select name="style"><option value="">Any</option><option value="photoreal">Photoreal</option><option value="stylized">Stylized</option></select></label>
<label>Scene<select name="dynamic"><option value="">Any</option><option value="dynamic">Dynamic geometry and lights</option><option value="static">Static is fine</option></select></label>
<label>Shaders<select name="live"><option value="">All techniques</option><option value="1">Live WebGL2 shader only</option></select></label>
<label>Contains<input name="q" type="search" placeholder="e.g. shadow, AO, splat" style="height:40px;border:1px solid var(--ink);border-radius:2px;padding:0 10px;font:500 14.5px var(--sans)"></label>
<div class="choose-stack-bar">
  <button type="button" class="lab-btn lg solid" data-stack-auto>Auto-pick stack</button>
  <button type="button" class="lab-btn lg" data-stack-clear>Clear</button>
</div>
</form>
<div>
  <section class="stack-spec" data-stack-spec hidden aria-label="Selected render pipeline spec"></section>
  <p class="count" data-choose-count>Built-in support per engine: ${top.map((x) => `${h(x.label)} ${x.n}`).join(' · ')}.</p>
  <ul class="species-list" data-choose-out></ul>
  <noscript><p>The ranking needs JavaScript. The same data is at <a href="/api/v1/choose.json">/api/v1/choose.json</a>.</p></noscript>
</div>
</div>`;
  return shell(ctx, { title: 'Choose', description: 'Rank 3D techniques by engine, frame budget, platform, and look, and export a verified Render Pipeline Spec.', path: '/choose/', body, active: 'choose', json: '/api/v1/choose.json' });
}

// ------------------------------------------------------------------ sources
export function sourcesPage(ctx) {
  const all = [...ctx.sources.values()];
  const groups = [['paper', 'Papers'], ['chapter', 'Book chapters'], ['book', 'Books'], ['talk', 'Talks'], ['code', 'Code'], ['tutorial', 'Tutorials'], ['web', 'Web pages'], ['dataset', 'Datasets']];
  const usedBy = new Map();
  for (const t of ctx.techniques.values()) for (const r of t.sources) { if (!usedBy.has(r.key)) usedBy.set(r.key, []); usedBy.get(r.key).push(t); }
  const body = `<h1 class="page-title">Sources</h1>
<p class="page-intro">Every cited source, and where it was checked.</p>
${groups.map(([k, label]) => { const xs = all.filter((s) => s.type === k).sort((a, b) => (a.authors?.[0] || a.title).localeCompare(b.authors?.[0] || b.title)); return xs.length ? `<h2 class="subhead">${label} <span class="mono" style="color:var(--ink-2);font-size:12px;margin-left:6px">${xs.length}</span></h2><ol class="refs wide" style="max-width:1100px">${xs.map((s) => `<li><div>${h((s.authors || []).slice(0, 5).join(', '))}${s.authors?.length > 5 ? ' et al.' : ''}${s.year ? ` (${s.year})` : ''}. <a class="t" href="${h(s.url)}" rel="noopener">${h(s.title)}</a>.${s.venue && s.type !== 'code' ? ` ${h(s.venue)}.` : ''}<div class="ver"><span>${deco(s.extra?.live === false ? 'm-archive' : 'm-check')}${h(s.provenance?.url?.authority || '')} · ${fmtDate(s.checked_at)}</span>${s.license ? `<span>license ${h(s.license)}</span>` : ''}<span>cited by ${(usedBy.get(s.key) || []).slice(0, 4).map((t) => `<a href="/t/${t.id}/">${h(t.title)}</a>`).join(', ')}${(usedBy.get(s.key) || []).length > 4 ? '…' : ''}</span></div></div></li>`).join('')}</ol>` : ''; }).join('')}`;
  return shell(ctx, { title: 'Sources', description: 'Every verified source cited by the guide.', path: '/sources/', body });
}

// ------------------------------------------------------------------ about / method
export function about(ctx) {
  const s = ctx.verifyReport.summary || {};
  const auth = s.by_authority || {};
  const body = `<div class="prose"><h1 class="page-title">Method</h1>
<p class="page-intro">How the guide is made, and what each mark means.</p>
<h2>Proven, not curated</h2>
<p>Research agents drafted each entry, citing sources only by machine-checkable identifiers: arXiv IDs, DOIs, GitHub repositories and URLs. A verifier then resolved every identifier against its authority and <strong>overwrote</strong> the title, authors, year, venue and license with what the authority returned. A source survives only if the authority’s title matches the cited title. A technique survives only if at least one of its primary sources does.</p>
<table><thead><tr><th>Authority</th><th>Sources</th></tr></thead><tbody>${Object.entries(auth).map(([k, v]) => `<tr><td>${h(k)}</td><td>${v}</td></tr>`).join('')}</tbody></table>
<p>Last full verification: ${fmtDate(ctx.verifyReport.generated_at)}. ${s.techniques_promoted ?? ctx.techniques.size} techniques kept, ${s.techniques_rejected ?? 0} rejected; ${s.sources_verified ?? ctx.sources.size} sources verified, ${s.sources_rejected ?? 0} rejected.</p>
<h2>Marks</h2>
<table><tbody>
<tr><td>${deco('m-check')}</td><td>Source resolved at its authority on the date shown.</td></tr>
<tr><td>${deco('m-archive')}</td><td>The live page blocks automated checks or has gone; the link points to an Internet Archive snapshot.</td></tr>
<tr><td>${deco('m-render')}</td><td>Preset compiled and rendered a non-blank, non-flat frame in headless Chromium (WebGL2 via SwiftShader, 512 px). That frame is its plate.</td></tr>
<tr><td>${deco('m-param')}</td><td>Parameter preset for a runtime a browser can’t execute; verified through its source only.</td></tr>
${['builtin', 'official', 'plugin', 'none', 'unknown'].map((l) => `<tr><td>${deco(LEVEL[l][0])}</td><td>${LEVEL[l][1]}${l === 'builtin' ? ': ships in the engine, switched on by a setting or component. Every claim links the engine’s own docs page, and the verifier confirmed the page names the feature.' : l === 'official' ? ': an add-on or example module from the engine’s maintainers.' : l === 'plugin' ? ': a maintained third-party library with a public repository.' : l === 'none' ? ': nothing built in was found. You implement it.' : ': this engine has not been checked for this technique yet.'}</td></tr>`).join('')}
</tbody></table>
<h2>Writing and attribution</h2>
<p>All prose is original. Abstracts are linked, never copied, and paper figures are never reproduced: the only images are plates rendered from presets written for, or licensed to, this guide. Code adapted from a repository keeps that repository’s license and copyright line. Measured material values come from <a href="https://physicallybased.info">physicallybased.info</a> (CC0).</p>
<h2>Crosses</h2>
<p>Combination ideas come from a stage × technique matrix. A pair qualifies when one technique’s output type is another’s input type. Candidates are then pruned for usefulness, and each one is searched for prior art on arXiv and GitHub, with the queries logged on its page.</p>
<h2>Standardized GPU weight</h2>
<p>Live WebGL2 specimens are profiled on a standardized cloud GPU via <a href="${h(ctx.COLAB_BENCH_URL || 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb')}" rel="noopener"><code>notebooks/texel_gpu_bench.ipynb</code> (Open in Google Colab)</a>. Using headless EGL and hardware <code>GL_TIME_ELAPSED</code> timer queries at 1920×1080, every shader is normalized against a fixed 1.0× reference baseline (analytic sphere Lambert + Blinn-Phong, 0 loops) with periodic thermal-drift checks: <strong>weight = p50_ms / baseline_p50_ms</strong> (tiers: <code>feather</code> &lt;2×, <code>light</code> 2–6×, <code>moderate</code> 6–20×, <code>heavy</code> 20–60×, <code>extreme</code> &gt;60×). Browse the full distribution and table on the <a href="/benchmarks/">GPU Weight Atlas</a>, or import exported results with <code>node scripts/import-gpu-weights.mjs gpu-weights.json</code>.</p>
<h2>License</h2>
<p>${h(ctx.CONFIG.license?.scope || '')} Texel's own text and data are licensed <a href="${h(ctx.CONFIG.license?.url || '#')}" rel="license">${h(ctx.CONFIG.license?.name || '')}</a>: reuse it, including in LLM pipelines, with attribution to Texel and to the original authors cited on each page. Author names are shown as the authority returned them, occasionally with a middle name reduced to an initial.</p>
<h2>Credits</h2>
<p>Type: Archivo (Omnibus-Type), Source Serif 4 (Adobe), JetBrains Mono (JetBrains), all under the SIL Open Font License. Rendering: three.js r187 (MIT). Author names on every page belong to the original researchers and engineers; this guide only points at their work.</p>
</div>`;
  return shell(ctx, { title: 'Method', description: 'How the guide verifies sources, proves presets and checks engine support.', path: '/about/', body });
}

// ------------------------------------------------------------------ for agents
export function forAgents(ctx) {
  const S = ctx.SITE;
  const body = `<div class="prose"><h1 class="page-title">For agents</h1>
<p class="page-intro">Everything on this site is plain static files: one fetch, no keys, CORS open. Point your coding agent here before it researches a 3D technique.</p>
<h2>Endpoints</h2>
<table><thead><tr><th>URL</th><th>What</th></tr></thead><tbody>
<tr><td><a href="/llms.txt"><code>/llms.txt</code></a></td><td>Index in the llmstxt.org format: every technique with a one-line summary, linked to its markdown.</td></tr>
<tr><td><a href="/llms-full.txt"><code>/llms-full.txt</code></a></td><td>The whole corpus as one markdown file.</td></tr>
<tr><td><code>/t/&lt;id&gt;.md</code></td><td>One technique: YAML frontmatter, how it works, when to use it, field marks, presets, lineage, crosses, verified sources.</td></tr>
<tr><td><code>/api/v1/t/&lt;id&gt;.json</code></td><td>The same entry as JSON, sources expanded with per-field provenance.</td></tr>
<tr><td><a href="/api/v1/choose.json"><code>/api/v1/choose.json</code></a></td><td>Constraint table: stage, realtime, cost, style, dynamic, inputs and outputs, and engine support per technique.</td></tr>
<tr><td><a href="/api/v1/support.json"><code>/api/v1/support.json</code></a></td><td>Engine support matrix (8 engines) with the switch, the evidence URL and the check date.</td></tr>
<tr><td><a href="/api/v1/tools.json"><code>/api/v1/tools.json</code></a></td><td>Verified external tools, hosted GPU inference APIs, model hubs, and DCCs mapped to Texel techniques.</td></tr>
<tr><td><a href="/api/v1/graph.json"><code>/api/v1/graph.json</code></a></td><td>Lineage, related and combination edges.</td></tr>
<tr><td><a href="/api/v1/arena.json"><code>/api/v1/arena.json</code></a></td><td>Untested Crosses and verified WebGL2 reproductions.</td></tr>
<tr><td><a href="/api/v1/benchmarks.json"><code>/api/v1/benchmarks.json</code></a></td><td>Verified GPU timing submissions and standardized Colab T4 GPU Weights (<code>× baseline</code>, <code>p50_ms</code>, <code>p95_ms</code>) by technique and preset. Human-readable table &amp; histogram: <a href="/benchmarks/"><code>/benchmarks/</code></a>.</td></tr>
<tr><td><a href="/rag/manifest.json"><code>/rag/manifest.json</code></a></td><td>Pre-chunked, pre-embedded corpus for retrieval (see below).</td></tr>
<tr><td><a href="/refs.bib"><code>/refs.bib</code></a></td><td>BibTeX for every source.</td></tr>
<tr><td><a href="/for-agents/SKILL.md"><code>/for-agents/SKILL.md</code></a></td><td>A Claude Code / OpenCode skill that makes this guide the first stop for 3D questions.</td></tr>
</tbody></table>
<h2 id="mcp">MCP server</h2>
<p>Connect <code>mcp/texel-mcp.mjs</code> over stdio JSON-RPC (zero runtime dependencies):</p>
<pre><code>{
  "mcpServers": {
    "texel": {
      "command": "node",
      "args": ["mcp/texel-mcp.mjs"]
    }
  }
}</code></pre>
<p>Exposes <code>texel_search</code>, <code>texel_choose</code>, <code>texel_get</code>, <code>texel_cross_check</code>, <code>texel_arena_list</code>, <code>texel_scaffold_submission</code>, and <code>texel_validate_submission</code>.</p>
<h2 id="arena">Submitting proofs</h2>
<p>Add a JSON file under <code>data/submissions/</code> to reproduce a Cross, add a WebGL2 preset, log a GPU benchmark, or verify an engine-support cell. CI runs <code>node scripts/verify-submission.mjs --prove --network --write</code> to check schema, privacy, live links, and headless WebGL2 render proof.</p>
<h2>Fast RAG in one fetch</h2>
<p>The manifest names a chunk file (JSONL, one passage per line with its technique id, heading, URL and citation keys) and a matrix of int8 vectors. The vectors come from the open <code>Xenova/bge-small-en-v1.5</code> model: 384 dimensions, L2-normalised, scaled by 127. Embed your query with the same model and take the dot product.</p>
<pre><code>// Node 20+: npm i @huggingface/transformers
import { pipeline } from '@huggingface/transformers';
const base = '${S}/rag/';
const man = await (await fetch(base + 'manifest.json')).json();
const chunks = (await (await fetch(base + man.chunks)).text()).trim().split('\\n').map(JSON.parse);
const vec = new Int8Array(await (await fetch(base + man.vectors)).arrayBuffer());
const embed = await pipeline('feature-extraction', man.model, { dtype: 'q8' });
const q = (await embed(man.query_prefix + 'soft shadows for a webgpu game', { pooling: 'cls', normalize: true })).data;
const scores = chunks.map((c, i) => { let s = 0; for (let k = 0; k &lt; man.dims; k++) s += q[k] * vec[i * man.dims + k]; return [s / 127, c]; });
scores.sort((a, b) =&gt; b[0] - a[0]);
console.log(scores.slice(0, 5).map(([s, c]) =&gt; \`\${s.toFixed(3)} \${c.url}  \${c.heading}\`));</code></pre>
<pre><code># Python: pip install sentence-transformers numpy requests
import json, numpy as np, requests
from sentence_transformers import SentenceTransformer
base = "${S}/rag/"
man = requests.get(base + "manifest.json").json()
chunks = [json.loads(l) for l in requests.get(base + man["chunks"]).text.splitlines()]
V = np.frombuffer(requests.get(base + man["vectors"]).content, dtype=np.int8).reshape(-1, man["dims"]) / 127
m = SentenceTransformer("BAAI/bge-small-en-v1.5")
q = m.encode(man["query_prefix"] + "soft shadows for a webgpu game", normalize_embeddings=True)
for i in np.argsort(-V @ q)[:5]: print(chunks[i]["url"], chunks[i]["heading"])</code></pre>
<p>No embedding model? <code>/search-index.json</code> is a ready BM25 index (the same one the search box uses), with a synonym table.</p>
<h2 id="choose">Choosing by constraints</h2>
<p>For “what should I use for X in engine Y”, filter <code>/api/v1/choose.json</code> rows by <code>stage</code>, <code>realtime</code> and <code>style</code>, then sort by <code>support[engine]</code> (builtin, official, plugin, none). Cite the technique URL and its primary sources from <code>/t/&lt;id&gt;.md</code>.</p>
<h2>Etiquette</h2>
<p>Cite the original authors (they’re in every entry), not just this guide. Everything here is static and cacheable, so fetch as often as you need.</p>
</div>`;
  return shell(ctx, { title: 'For agents', description: 'llms.txt, markdown mirrors, JSON API and a pre-embedded RAG pack for coding agents.', path: '/for-agents/', body, active: 'agents' });
}

export function toolsPage(ctx) {
  const CATS = [
    ['hosted-inference', 'Hosted Inference APIs'],
    ['3d-generation', '3D Asset Generation & Texturing'],
    ['capture-splats', 'Capture & Gaussian Splats'],
    ['model-hub', 'Open-Weight Model Hubs'],
    ['llm-router', 'LLM & VLM Routers'],
    ['image-lookdev', 'Image & Look-Dev'],
    ['authoring-dcc', 'Authoring & DCC Suites'],
  ];
  const ACCESS_LABEL = {
    'hosted-api': 'Hosted API',
    'open-weights': 'Open weights',
    'open-source': 'Open source',
    'closed-app': 'Closed app',
    'mcp-ready': 'MCP ready',
  };
  const all = ctx.toolsList || [];
  const grouped = CATS.map(([id, label]) => ({ id, label, items: all.filter((t) => t.category === id) })).filter((g) => g.items.length);
  const sections = grouped.map((g) => `<section class="tools-group" id="cat-${h(g.id)}">
<h2 class="section-title">${h(g.label)} <span class="count">(${g.items.length})</span></h2>
<div class="tools-grid">${g.items.map((tl) => {
    const techs = (tl.techniques || []).map((tid) => ctx.techniques.get(tid)).filter(Boolean);
    return `<article class="tool-card" id="${h(tl.id)}">
  <header class="tool-head">
    <h3><a href="${h(tl.url)}" target="_blank" rel="noopener">${h(tl.name)}</a></h3>
    <div class="tool-tags">${(tl.access || []).map((a) => `<span class="tool-tag">${h(ACCESS_LABEL[a] || a)}</span>`).join('')}${tl.mcp && !(tl.access || []).includes('mcp-ready') ? '<span class="tool-tag">MCP ready</span>' : ''}</div>
  </header>
  <p class="tool-sum">${h(tl.summary)}</p>
  <dl class="tool-meta">
    ${tl.inputs?.length || tl.outputs?.length ? `<dt>I/O</dt><dd>${h((tl.inputs || []).join(', '))} → ${h((tl.outputs || []).join(', '))}</dd>` : ''}
    ${tl.exports?.length ? `<dt>Exports</dt><dd>${h(tl.exports.join(' · '))}</dd>` : ''}
    ${techs.length ? `<dt>Techniques</dt><dd class="tool-techs">${techs.map((t) => `<a href="/t/${h(t.id)}/">${h(t.title)}</a>`).join(', ')}</dd>` : ''}
  </dl>
  <footer class="tool-foot">
    <a href="${h(tl.url)}" target="_blank" rel="noopener">Site →</a>
    ${tl.docs_url ? `<a href="${h(tl.docs_url)}" target="_blank" rel="noopener">Docs →</a>` : ''}
    <span class="tool-date">Checked ${h(tl.verified_at || '')}</span>
  </footer>
</article>`;
  }).join('')}</div>
</section>`).join('\n');
  const body = `<h1 class="page-title">Tools &amp; Hosted Runners</h1>
<p class="page-intro">External platforms, hosted GPU inference APIs, open-weight hubs, and DCC tools that execute or wrap Texel techniques. Separated from the algorithmic taxonomy — every URL is checked live and mapped directly to verified technique entries. Machine-readable index: <a href="/api/v1/tools.json"><code>/api/v1/tools.json</code></a>.</p>
${sections || '<p class="page-intro">No tools indexed yet.</p>'}`;
  return shell(ctx, { title: 'Tools & Hosted Runners', description: 'Verified external 3D platforms, hosted GPU inference APIs, open-weight model hubs, and DCCs mapped to Texel techniques.', path: '/tools/', body, active: 'tools', json: '/api/v1/tools.json' });
}

// ------------------------------------------------------------------ benchmarks (GPU Weight Atlas)
const WEIGHT_TIERS = [
  { id: 'feather', label: 'Feather', range: '<2×', lo: 0.5, hi: 2, sub: 3 },
  { id: 'light', label: 'Light', range: '2–6×', lo: 2, hi: 6, sub: 3 },
  { id: 'moderate', label: 'Moderate', range: '6–20×', lo: 6, hi: 20, sub: 3 },
  { id: 'heavy', label: 'Heavy', range: '20–60×', lo: 20, hi: 60, sub: 3 },
  { id: 'extreme', label: 'Extreme', range: '>60×', lo: 60, hi: 5000, sub: 6 },
];

function fmtBenchMs(v) {
  if (!Number.isFinite(v)) return '—';
  return v < 1 ? v.toFixed(4) : v < 10 ? v.toFixed(3) : v.toFixed(2);
}

function fmtBenchWeight(v) {
  if (!Number.isFinite(v)) return '—';
  return v >= 100 ? v.toFixed(1) : v.toFixed(2);
}

function fmtLogTick(v) {
  if (v >= 1000) return `${v % 1000 === 0 ? v / 1000 : (v / 1000).toFixed(1)}k×`;
  return `${v}×`;
}

function renderWeightHistogramSvg(rows) {
  const weights = rows.map((r) => r.weight_x).filter((w) => Number.isFinite(w) && w > 0);
  if (!weights.length) return '';
  const maxW = Math.max(...weights);
  const xMin = 0.5;
  const xMax = [200, 500, 1000, 2000, 5000, 10000, 20000].find((v) => v >= maxW * 1.08) || Math.ceil(maxW * 1.15);
  const logMin = Math.log10(xMin);
  const logMax = Math.log10(xMax);

  const W = 960, H = 286;
  const padL = 42, padR = 18, padT = 46, padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xOf = (v) => padL + ((Math.log10(Math.max(xMin, Math.min(xMax, v))) - logMin) / (logMax - logMin)) * plotW;

  const bands = WEIGHT_TIERS.map((b, idx) => ({
    ...b,
    lo: idx === 0 ? xMin : b.lo,
    hi: idx === WEIGHT_TIERS.length - 1 ? xMax : b.hi,
    count: rows.filter((r) => r.tier === b.id).length,
  }));

  const bins = [];
  for (const band of bands) {
    const l0 = Math.log10(band.lo);
    const l1 = Math.log10(band.hi);
    for (let i = 0; i < band.sub; i++) {
      const a = Math.pow(10, l0 + ((l1 - l0) * i) / band.sub);
      const b = Math.pow(10, l0 + ((l1 - l0) * (i + 1)) / band.sub);
      bins.push({ tier: band.id, label: band.label, a, b, count: 0 });
    }
  }
  for (const w of weights) {
    let placed = false;
    for (let i = 0; i < bins.length; i++) {
      const last = i === bins.length - 1;
      if (w >= bins[i].a && (last ? w <= bins[i].b * 1.01 : w < bins[i].b)) {
        bins[i].count++;
        placed = true;
        break;
      }
    }
    if (!placed) bins[w < bins[0].a ? 0 : bins.length - 1].count++;
  }

  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const yMax = Math.ceil(maxCount / 5) * 5 || 5;
  const yOf = (c) => padT + plotH - (c / yMax) * plotH;
  const yTicks = [0, Math.round(yMax / 2), yMax];
  const xTicks = [0.5, 1, 2, 6, 20, 60, 200, 1000, 5000, 10000].filter((v) => v >= xMin && v <= xMax);

  const summary = bands.map((b) => `${b.label} ${b.range}: ${b.count}`).join(', ');
  let s = `<svg class="bench-hist" data-bench-histogram viewBox="0 0 ${W} ${H}" role="img" aria-label="Log-scale GPU Weight distribution across ${rows.length} specimens (${h(summary)})">`;

  // Tier band alternating backdrops & headers
  bands.forEach((b, idx) => {
    const x0 = xOf(b.lo);
    const x1 = xOf(b.hi);
    const cx = (x0 + x1) / 2;
    s += `<rect x="${x0.toFixed(1)}" y="${padT}" width="${Math.max(1, x1 - x0).toFixed(1)}" height="${plotH}" fill="${idx % 2 === 0 ? '#ffffff' : '#f2f3ef'}"/>`;
    if (idx > 0) {
      s += `<line x1="${x0.toFixed(1)}" y1="${padT - 26}" x2="${x0.toFixed(1)}" y2="${padT + plotH}" stroke="#b8bbb5" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
    s += `<text x="${cx.toFixed(1)}" y="17" text-anchor="middle" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="700" font-size="11" letter-spacing="0.08em" fill="#15171a">${h(b.label.toUpperCase())}</text>`;
    s += `<text x="${cx.toFixed(1)}" y="33" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="#565c63">${h(b.range)} · n=${b.count}</text>`;
  });

  // Horizontal gridlines & y-axis ticks
  for (const yt of yTicks) {
    const y = yOf(yt);
    s += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${yt === 0 ? '#15171a' : '#d9dbd6'}" stroke-width="${yt === 0 ? 1.2 : 1}"/>`;
    s += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace" font-size="11" fill="#565c63">${yt}</text>`;
  }

  // 1.0x reference baseline mark
  const xBase = xOf(1);
  s += `<line x1="${xBase.toFixed(1)}" y1="${padT}" x2="${xBase.toFixed(1)}" y2="${padT + plotH}" stroke="#565c63" stroke-width="1" stroke-dasharray="2 2"/>`;

  // Histogram bars
  for (const bin of bins) {
    if (!bin.count) continue;
    const x0 = xOf(bin.a) + 2;
    const x1 = xOf(bin.b) - 2;
    const bw = Math.max(4, x1 - x0);
    const y = yOf(bin.count);
    const bh = Math.max(2, padT + plotH - y);
    s += `<g><title>${h(bin.label)} (${fmtBenchWeight(bin.a)}×–${fmtBenchWeight(bin.b)}×): ${bin.count} specimen${bin.count === 1 ? '' : 's'}</title>`;
    s += `<rect x="${x0.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="#15171a" rx="1"/>`;
    s += `<text x="${(x0 + bw / 2).toFixed(1)}" y="${Math.max(padT + 10, y - 5).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#565c63">${bin.count}</text>`;
    s += '</g>';
  }

  // X-axis ticks & label
  for (const xt of xTicks) {
    const x = xOf(xt);
    s += `<line x1="${x.toFixed(1)}" y1="${padT + plotH}" x2="${x.toFixed(1)}" y2="${padT + plotH + 5}" stroke="#15171a" stroke-width="1"/>`;
    s += `<text x="${x.toFixed(1)}" y="${padT + plotH + 19}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="11" fill="${xt === 1 ? '#15171a' : '#565c63'}"${xt === 1 ? ' font-weight="700"' : ''}>${h(fmtLogTick(xt))}</text>`;
  }
  s += `<text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="600" font-size="11.5" letter-spacing="0.06em" fill="#565c63">GPU WEIGHT (× 1.0× LAMBERT BASELINE, LOG10 SCALE)</text>`;
  s += `<text x="12" y="${(padT + plotH / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 12 ${(padT + plotH / 2).toFixed(1)})" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="600" font-size="11" letter-spacing="0.06em" fill="#565c63">SPECIMENS</text>`;
  s += '</svg>';
  return s;
}

function renderCrossArchComparison(ctx) {
  const cmp = ctx.gpuWeightsComparison;
  if (!cmp || typeof cmp !== 'object') return '';
  const hwLabel = (hw, fallback) => {
    if (!hw) return fallback;
    if (typeof hw === 'string') return hw;
    return hw.gpu || hw.name || hw.label || fallback;
  };
  const hwA = hwLabel(cmp.hardware_a, 'NVIDIA Tesla T4');
  const hwB = hwLabel(cmp.hardware_b, 'NVIDIA L4');
  const corr = cmp.correlation || {};
  const stats = [
    Number.isFinite(Number(cmp.count)) ? ['Paired specimens', String(cmp.count)] : null,
    Number.isFinite(Number(corr.log_r2)) ? ['Log-weight R²', Number(corr.log_r2).toFixed(4)] : null,
    Number.isFinite(Number(corr.spearman_rho)) ? ['Spearman ρ', Number(corr.spearman_rho).toFixed(4)] : null,
    Number.isFinite(Number(corr.pearson_r)) ? ['Pearson r', Number(corr.pearson_r).toFixed(4)] : null,
    Number.isFinite(Number(cmp.median_ratio_l4_over_t4)) ? ['Median L4 / T4 ratio', `${Number(cmp.median_ratio_l4_over_t4).toFixed(2)}×`] : null,
  ].filter(Boolean);

  const renderExamples = (title, items) => {
    if (!Array.isArray(items) || !items.length) return '';
    return `<div class="bench-cmp-box"><h3>${h(title)}</h3><ul>${items.slice(0, 8).map((item) => {
      if (typeof item === 'string') {
        const t = ctx.techniques.get(item);
        return t ? `<li><a href="/t/${h(t.id)}/">${h(t.title)}</a></li>` : `<li>${h(item)}</li>`;
      }
      if (!item || typeof item !== 'object') return '';
      const id = item.id || item.technique_id || '';
      const t = id ? ctx.techniques.get(id) : null;
      const label = item.title || t?.title || id || 'Specimen';
      const link = t ? `<a href="/t/${h(t.id)}/">${h(label)}</a>` : h(label);
      const ratio = Number.isFinite(Number(item.ratio ?? item.l4_over_t4)) ? `${Number(item.ratio ?? item.l4_over_t4).toFixed(2)}×` : '';
      const wa = Number.isFinite(Number(item.weight_a ?? item.t4_weight_x)) ? `${fmtBenchWeight(Number(item.weight_a ?? item.t4_weight_x))}×` : '';
      const wb = Number.isFinite(Number(item.weight_b ?? item.l4_weight_x)) ? `${fmtBenchWeight(Number(item.weight_b ?? item.l4_weight_x))}×` : '';
      const detail = [wa && wb ? `${wa} → ${wb}` : '', ratio ? `L4/T4 ${ratio}` : '', item.note || ''].filter(Boolean).join(' · ');
      return `<li>${link}${detail ? ` <span class="mono">${h(detail)}</span>` : ''}</li>`;
    }).join('')}</ul></div>`;
  };

  const examplesHtml = [
    renderExamples('ALU-bound examples', cmp.alu_bound_examples),
    renderExamples('Bandwidth-bound examples', cmp.bw_bound_examples),
  ].filter(Boolean).join('');

  if (!stats.length && !examplesHtml) return '';
  return `<section id="cross-arch" class="bench-compare" aria-labelledby="bench-cmp-h">
  <h2 id="bench-cmp-h" class="section-title">Cross-architecture invariance (${h(hwA)} vs ${h(hwB)})</h2>
  ${stats.length ? `<div class="bench-cmp-stats">${stats.map(([k, v]) => `<div><span class="bench-cmp-k">${h(k)}</span><strong>${h(v)}</strong></div>`).join('')}</div>` : ''}
  ${examplesHtml ? `<div class="bench-cmp-grid">${examplesHtml}</div>` : ''}
</section>`;
}

export function benchmarksPage(ctx) {
  const gw = ctx.gpuWeights || { count: 0, by_technique: {} };
  const colabUrl = ctx.COLAB_BENCH_URL || gw.notebook || 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb';
  const byTech = gw.by_technique || {};

  const rows = Object.entries(byTech).map(([id, row]) => {
    const t = ctx.techniques.get(id) || null;
    const domId = t?.domain || 'other';
    const hasLive = Boolean(t && (t.presets || []).some((pr) => ['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime)));
    return {
      id,
      exists: Boolean(t),
      title: t?.title || id,
      authority: t ? ctx.authority(t) : null,
      domain: domId,
      domainLabel: SHORT[domId] || ctx.domainById?.get(domId)?.title || domId,
      weight_x: Number(row.weight_x),
      tier: row.tier || 'moderate',
      p50_ms: Number(row.p50_ms),
      p95_ms: Number(row.p95_ms),
      preset_id: row.preset_id || '',
      live: hasLive,
    };
  }).filter((r) => Number.isFinite(r.weight_x)).sort((a, b) => a.weight_x - b.weight_x || a.title.localeCompare(b.title));

  const maxW = Math.max(100, ...rows.map((r) => r.weight_x));
  const logMin = Math.log10(0.5);
  const logMax = Math.log10(Math.max(100, maxW));
  const barPct = (w) => Math.max(3, Math.min(100, Math.round(((Math.log10(Math.max(0.5, w)) - logMin) / Math.max(0.01, logMax - logMin)) * 100)));

  const tierCounts = Object.fromEntries(WEIGHT_TIERS.map((ti) => [ti.id, rows.filter((r) => r.tier === ti.id).length]));
  const domainsPresent = [...new Set(rows.map((r) => r.domain))]
    .map((id) => ({ id, label: SHORT[id] || ctx.domainById?.get(id)?.title || id }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const gpuName = (gw.hardware?.gpu || 'NVIDIA Tesla T4').replace(/\/PCIe\/SSE2$/i, '');
  const resolution = gw.hardware?.resolution || '1920x1080';
  const baselineMs = Number.isFinite(gw.baseline?.p50_ms) ? gw.baseline.p50_ms.toFixed(4) : '0.0329';
  const driftPct = Number.isFinite(gw.methodology?.thermal_drift_pct) ? gw.methodology.thermal_drift_pct.toFixed(2) : null;
  const timedFrames = gw.methodology?.timed_frames || 40;
  const probes = gw.methodology?.baseline_probes || null;
  const medianW = rows.length ? rows[Math.floor(rows.length / 2)].weight_x : null;

  const tableRowsHtml = rows.map((r) => `<tr data-id="${h(r.id)}" data-title="${h(`${r.title} ${r.id} ${r.domainLabel}`.toLowerCase())}" data-domain="${h(r.domain)}" data-tier="${h(r.tier)}" data-weight="${r.weight_x}" data-p50="${r.p50_ms}" data-p95="${r.p95_ms}" data-live="${r.live ? '1' : '0'}">
  <td class="bench-tech">${r.exists ? `<a href="/t/${h(r.id)}/">${h(r.title)}</a>` : h(r.title)}${r.authority ? ` <span class="authority">${h(r.authority)}</span>` : ''}</td>
  <td class="bench-dom"><span class="fam-dot" style="background:var(--c-${h(r.domain)}, var(--ink-3))" aria-hidden="true"></span>${h(r.domainLabel)}</td>
  <td class="bench-weight"><span class="bench-w-val"><strong>${fmtBenchWeight(r.weight_x)}×</strong></span><span class="bench-bar" aria-hidden="true"><span style="width:${barPct(r.weight_x)}%"></span></span></td>
  <td class="bench-tier-cell"><span class="bench-tier tier-${h(r.tier)}">${h(r.tier)}</span></td>
  <td class="bench-ms mono">${fmtBenchMs(r.p50_ms)} / ${fmtBenchMs(r.p95_ms)}</td>
  <td class="bench-live">${r.live && r.exists ? `<a class="tool-tag" href="/t/${h(r.id)}/#live">Live →</a>` : '<span class="bench-muted">—</span>'}</td>
</tr>`).join('\n');

  const body = `<div class="bench-page" data-bench-page>
<h1 class="page-title">GPU Weight Atlas</h1>
<p class="page-intro">Standardized hardware GPU cost across <strong>${rows.length}</strong> live shader specimens, measured on an NVIDIA ${h(gpuName)} at ${h(resolution.replace('x', '×'))} using OpenGL <code>GL_TIME_ELAPSED</code> timer queries (${timedFrames} frames each). Every specimen is expressed as a multiple of the <strong>1.0×</strong> fullscreen Lambert reference baseline (<code>${baselineMs} ms</code> median).</p>

<div class="arena-strip bench-strip">
  <div><strong>${rows.length}</strong> specimens</div>
  <div><strong>${h(gpuName)}</strong> · ${h(resolution.replace('x', '×'))}</div>
  <div><strong>${baselineMs} ms</strong> 1.0× baseline</div>
  ${driftPct ? `<div><strong>${driftPct}%</strong> thermal drift${probes ? ` (${probes} probes)` : ''}</div>` : ''}
  ${medianW ? `<div><strong>${fmtBenchWeight(medianW)}×</strong> median weight</div>` : ''}
  <div class="arena-cta">
    <a class="lab-btn lg solid" href="${h(colabUrl)}" target="_blank" rel="noopener">Open in Colab</a>
    <a class="lab-btn lg" href="/api/v1/benchmarks.json">JSON API</a>
  </div>
</div>

<section class="bench-hist-section" aria-labelledby="bench-dist-h">
  <h2 id="bench-dist-h" class="section-title">Distribution by GPU weight tier</h2>
  <figure class="bench-hist-plate">
    ${renderWeightHistogramSvg(rows)}
    <figcaption>Log-scale histogram of <code>weight_x = p50_ms / ${baselineMs} ms</code> across five tiers (${WEIGHT_TIERS.map((ti) => `${ti.label.toLowerCase()} ${ti.range}: ${tierCounts[ti.id]}`).join(' · ')}). Measured ${h(fmtDate(gw.generated_at)) || 'via Colab T4 sweep'}; see <a href="/about/">Method</a> for protocol details.</figcaption>
  </figure>
</section>

${renderCrossArchComparison(ctx)}

<section class="bench-table-section" aria-labelledby="bench-table-h">
  <h2 id="bench-table-h" class="section-title">All ${rows.length} timed specimens</h2>
  <div class="bench-controls" data-bench-controls hidden>
    <div class="bench-pills" role="group" aria-label="Filter by GPU weight tier">
      <button type="button" class="studio-starter-btn active" data-bench-tier="all" aria-pressed="true">All (${rows.length})</button>
      ${WEIGHT_TIERS.map((ti) => `<button type="button" class="studio-starter-btn" data-bench-tier="${h(ti.id)}" aria-pressed="false">${h(ti.label)} <span class="mono">${ti.range}</span> (${tierCounts[ti.id]})</button>`).join('')}
    </div>
    <div class="bench-filters">
      <label><span>Family</span><select data-bench-domain aria-label="Filter by family"><option value="">All families</option>${domainsPresent.map((d) => `<option value="${h(d.id)}">${h(d.label)}</option>`).join('')}</select></label>
      <label><span>Search</span><input type="search" data-bench-search placeholder="Filter techniques…" aria-label="Search timed techniques"></label>
      <label><span>Sort</span><select data-bench-sort aria-label="Sort table"><option value="weight-asc">GPU Weight ↑ (lightest)</option><option value="weight-desc">GPU Weight ↓ (heaviest)</option><option value="p50-asc">p50 ms ↑</option><option value="p50-desc">p50 ms ↓</option><option value="title-asc">Title A–Z</option></select></label>
    </div>
    <p class="bench-count" data-bench-count aria-live="polite">Showing ${rows.length} of ${rows.length} specimens.</p>
  </div>
  <div class="bench-table-wrap">
    <table class="range bench-table" data-bench-table>
      <thead>
        <tr>
          <th scope="col" data-bench-sort-col="title" aria-sort="none">Technique</th>
          <th scope="col">Domain</th>
          <th scope="col" data-bench-sort-col="weight" aria-sort="ascending">GPU Weight (× baseline)</th>
          <th scope="col">Tier</th>
          <th scope="col" data-bench-sort-col="p50" aria-sort="none">p50 / p95 (ms)</th>
          <th scope="col">Live</th>
        </tr>
      </thead>
      <tbody>
${tableRowsHtml}
      </tbody>
    </table>
  </div>
</section>
</div>`;
  return shell(ctx, {
    title: 'GPU Weight Atlas',
    description: `Standardized NVIDIA Tesla T4 GPU weight benchmarks for ${rows.length} 3D shader techniques at 1920×1080, normalized against a 1.0× Lambert reference baseline.`,
    path: '/benchmarks/',
    body,
    active: 'benchmarks',
    json: '/api/v1/benchmarks.json',
  });
}

export function notFound(ctx) {
  const body = `<h1 class="page-title">Not in this guide</h1><p class="page-intro">No species lives at this address. Try the search above, the <a href="/index/">A–Z index</a> or the <a href="/#families">families</a>.</p>`;
  return shell(ctx, { title: 'Not found', description: 'Page not found.', path: '/404', body });
}
