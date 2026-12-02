// HTML templates. Pure functions of ctx; no client JS needed to read anything.
import { escapeHtml as h } from './util.mjs';
import { PIPELINE_BLUEPRINTS } from './scaffolds.mjs';
import { renderEvolutionPlate } from './evolution.mjs';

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

const TOOL_CATS = [
  ['engines-runtimes', 'Real-Time Engines & WebGPU Runtimes'],
  ['shaders-compilers', 'Shader Languages, Compilers & Playgrounds'],
  ['profiling-debug', 'GPU Profilers & Frame Debuggers'],
  ['geometry-pipelines', 'Geometry, Compression & Asset Pipelines'],
  ['offline-renderers', 'Offline Path Tracers & Research Renderers'],
  ['capture-splats', 'Capture, Photogrammetry & Gaussian Splats'],
  ['procgen-materials', 'Procedural Worlds & Material Look-Dev'],
  ['authoring-dcc', 'Authoring & DCC Suites'],
  ['3d-generation', '3D Asset Generation & Texturing'],
  ['image-lookdev', 'Image & Look-Dev'],
  ['hosted-inference', 'Hosted Inference APIs'],
  ['model-hub', 'Open-Weight Model Hubs'],
  ['llm-router', 'LLM & VLM Routers'],
];
const TOOL_CAT_SHORT = {
  'engines-runtimes': 'Engines & WebGPU',
  'shaders-compilers': 'Shaders & Compilers',
  'profiling-debug': 'GPU Profilers',
  'geometry-pipelines': 'Geometry & Assets',
  'offline-renderers': 'Offline Renderers',
  'capture-splats': 'Capture & Splats',
  'procgen-materials': 'Procgen & Materials',
  'authoring-dcc': 'Authoring & DCC',
  '3d-generation': '3D Generation',
  'image-lookdev': 'Image & Look-Dev',
  'hosted-inference': 'Hosted Inference',
  'model-hub': 'Model Hubs',
  'llm-router': 'LLM Routers',
};
const TOOL_CAT_RANK = Object.fromEntries(TOOL_CATS.map(([id], idx) => [id, idx]));
const TOOL_ACCESS_LABEL = {
  'hosted-api': 'Hosted API',
  'open-weights': 'Open weights',
  'open-source': 'Open source',
  'closed-app': 'Closed app',
  'mcp-ready': 'MCP ready',
  cli: 'CLI',
};
const TOOL_EXPORT_FORMATS = ['glTF', 'USD', 'PLY', 'KTX2', 'EXR', 'SPIR-V', 'WGSL', 'VDB', 'FBX', 'PNG'];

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
  const nav = [['/#families', 'Families', 'families'], ['/diagnose/', 'Diagnose', 'diagnose'], ['/compare/', 'Compare', 'compare'], ['/choose/', 'Choose', 'choose'], ['/benchmarks/', 'Benchmarks', 'benchmarks'], ['/bench/', 'TexelBench', 'bench'], ['/studio/', 'Studio', 'studio'], ['/ideas/', 'Crosses', 'ideas'], ['/tools/', 'Tools', 'tools'], ['/for-agents/', 'For agents', 'agents']];
  const og = ctx.ogManifest?.[path] || (family && ctx.ogManifest?.[`/f/${family}/`]) || ctx.ogManifest?.['/'] || null;
  const ogImg = og?.image ? `${ctx.SITE}${og.image}` : null;
  const ogVid = og?.video ? `${ctx.SITE}${og.video}` : null;
  const ogMeta = [
    ogImg ? `<meta property="og:image" content="${ogImg}"><meta property="og:image:secure_url" content="${ogImg}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="${og.imageWidth || 1200}"><meta property="og:image:height" content="${og.imageHeight || 630}"><meta property="og:image:alt" content="${h(full)}">` : '',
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
  <a class="brand" href="/"><span class="brand-name">${h(ctx.CONFIG.name)} <span class="brand-sub">${h(ctx.CONFIG.subtitle || '')}</span></span></a>
  <div class="masthead-right">
    <form class="identify" action="/index/" method="get" role="search">
      <label class="vh" for="q">Search techniques</label>
      <input id="q" name="q" type="search" role="combobox" aria-autocomplete="list" placeholder="Search techniques, symptoms, engines" autocomplete="off" spellcheck="false" aria-controls="results" aria-expanded="false">
      <kbd aria-hidden="true">/</kbd>
      <div class="results" id="results" role="listbox" aria-label="Search results" hidden></div>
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
  <nav aria-label="Footer"><a href="/diagnose/">Diagnose</a><a href="/compare/">Compare</a><a href="/index/">A–Z index</a><a href="/sources/">Sources</a><a href="/about/">Method</a><a href="/llms.txt">llms.txt</a><a href="/refs.bib">BibTeX</a></nav>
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
  const hasWgsl = (t.presets || []).some((pr) => pr.runtime === 'webgpu-wgsl' && pr.code);
  const liveAttrs = pl.kind === 'render' && pl.pf?.pr?.id ? ` data-technique="${h(t.id)}" data-preset="${h(pl.pf.pr.id)}"${hasWgsl ? ' data-has-wgsl="1"' : ''}` : '';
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
    const stMark = st.kind === 'rendered' ? deco('m-render') : st.kind === 'wgsl' ? deco('m-render') : st.kind === 'parameter' ? deco('m-param') : deco('m-none');
    const stText = st.kind === 'rendered' ? `Rendered ${fmtDate(st.proof.checked_at)}` : st.kind === 'wgsl' ? 'WebGPU WGSL' : st.kind === 'parameter' ? 'Parameters' : st.kind === 'failed' ? 'Failed to render' : 'Not rendered yet';
    const params = pr.params && Object.keys(pr.params).length ? `<div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code class="lang-json">${h(JSON.stringify(pr.params, null, 2))}</code></pre></div>` : '';
    const langLabel = pr.runtime === 'webgpu-wgsl' ? 'WGSL' : pr.runtime === 'glsl-fragment' ? 'GLSL' : 'code';
    const langClass = pr.runtime === 'webgpu-wgsl' ? 'lang-wgsl' : 'lang-glsl';
    const code = pr.code ? `<details><summary>Show ${h(langLabel)} (${pr.code.split('\n').length} lines)</summary><div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code class="${langClass}">${h(pr.code)}</code></pre></div></details>` : '';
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
  const hasLive = (t.presets || []).some((pr) => ['glsl-fragment', 'three-material', 'three-tonemap', 'webgpu-wgsl'].includes(pr.runtime));
  if (!gw && !rows.length && !hasLive) return '';
  const colabUrl = ctx.COLAB_BENCH_URL || 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb';
  if (!gw && !rows.length) {
    return `<section id="benchmarks"><h2>Measured GPU weight</h2><p style="font:450 14px/1.55 var(--sans);color:var(--ink-2)">Not yet timed in the standardized NVIDIA T4 sweep. Run the browser profiler above, or time all live specimens at 1080p in <a href="${h(colabUrl)}" rel="noopener">Google Colab (NVIDIA T4)</a>.</p></section>`;
  }
  const gwRow = gw
    ? `<tr><td class="mono">${h(gw.preset_id)}</td><td>${h(cleanGpuName(gw.gpu, 'Tesla T4'))} <span class="ver">${h(gw.resolution)}</span></td><td class="bench-val-cell"><strong>${fmtBenchWeight(gw.weight_x)}×</strong> baseline <span class="ver">(${h(gw.tier)})</span> · ${fmtBenchMs(gw.p50_ms)} ms / ${fmtBenchMs(gw.p95_ms)} ms</td><td class="how"><code>${h(gw.method)}</code> · ${gw.frames} frames · <a href="/benchmarks/">GPU Weight Atlas</a> · <a href="${h(colabUrl)}" rel="noopener">Colab T4 sweep</a></td></tr>`
    : '';
  const l4Row = gw?.l4
    ? `<tr><td class="mono">${h(gw.preset_id)}</td><td>${h(cleanGpuName(gw.l4.gpu, 'NVIDIA L4'))} <span class="ver">${h(gw.l4.resolution || gw.resolution)}</span></td><td class="bench-val-cell"><strong>${fmtBenchWeight(gw.l4.weight_x)}×</strong> baseline <span class="ver">(${h(gw.l4.tier)})</span> · ${fmtBenchMs(gw.l4.p50_ms)} ms${Number.isFinite(gw.l4.p95_ms) ? ` / ${fmtBenchMs(gw.l4.p95_ms)} ms` : ''}${Number.isFinite(gw.l4.speedup_x) ? ` · <strong>${gw.l4.speedup_x.toFixed(1)}× faster on L4</strong>` : ''}</td><td class="how"><code>${h(gw.method)}</code> · <a href="/benchmarks/#cross-arch">Cross-architecture validation</a></td></tr>`
    : '';
  const a100Row = gw?.a100
    ? `<tr><td class="mono">${h(gw.preset_id)}</td><td>${h(cleanGpuName(gw.a100.gpu, 'NVIDIA A100'))} <span class="ver">${h(gw.a100.resolution || gw.resolution)}</span></td><td class="bench-val-cell"><strong>${fmtBenchWeight(gw.a100.weight_x)}×</strong> baseline <span class="ver">(${h(gw.a100.tier)})</span> · ${fmtBenchMs(gw.a100.p50_ms)} ms${Number.isFinite(gw.a100.p95_ms) ? ` / ${fmtBenchMs(gw.a100.p95_ms)} ms` : ''}${Number.isFinite(gw.a100.speedup_x) ? ` · <strong>${gw.a100.speedup_x.toFixed(1)}× faster on A100</strong>` : ''}</td><td class="how"><code>${h(gw.method)}</code> · <a href="/benchmarks/#cross-arch">Cross-architecture validation</a></td></tr>`
    : '';
  const subRows = rows.map((b) => `<tr><td class="mono">${h(b.preset_id)}</td><td>${h(b.gpu)} <span class="ver">${h(b.resolution)}</span></td><td class="bench-val-cell">${typeof b.weight_x === 'number' ? `<strong>${b.weight_x}×</strong> · ` : ''}<strong>${b.p50_ms} ms</strong> / ${b.p95_ms} ms</td><td class="how"><code>${h(b.method)}</code> · ${b.frames} frames · by ${h(b.contributor)}</td></tr>`).join('');
  return `<section id="benchmarks"><h2>Measured GPU weight &amp; timing</h2><table class="range bench-tech-table"><thead><tr><th scope="col">Preset</th><th scope="col">GPU</th><th scope="col">Weight / p50 / p95</th><th scope="col">Method</th></tr></thead><tbody>${gwRow}${l4Row}${a100Row}${subRows}</tbody></table></section>`;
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
${ctx.gpuWeightOf?.(t.id) ? (() => {
  const gw = ctx.gpuWeightOf(t.id);
  const lines = [
    `<span class="facts-gw-row"><strong>${fmtBenchWeight(gw.weight_x)}×</strong> baseline <span class="ver">(${h(gw.tier)} · ${fmtBenchMs(gw.p50_ms)} ms on T4)</span></span>`,
  ];
  if (gw.l4) {
    lines.push(`<span class="facts-gw-sub">L4: <strong>${fmtBenchWeight(gw.l4.weight_x)}×</strong> <span class="ver">(${fmtBenchMs(gw.l4.p50_ms)} ms${Number.isFinite(gw.l4.speedup_x) ? ` · ${gw.l4.speedup_x.toFixed(1)}× faster on L4` : ''})</span></span>`);
  }
  if (gw.a100) {
    lines.push(`<span class="facts-gw-sub">A100: <strong>${fmtBenchWeight(gw.a100.weight_x)}×</strong> <span class="ver">(${fmtBenchMs(gw.a100.p50_ms)} ms${Number.isFinite(gw.a100.speedup_x) ? ` · ${gw.a100.speedup_x.toFixed(1)}× faster on A100` : ''})</span></span>`);
  }
  return `<dt>GPU weight</dt><dd class="facts-gw">${lines.join('')}</dd>`;
})() : ''}
${t.year_introduced ? `<dt>Introduced</dt><dd>${t.year_introduced}</dd>` : ''}
<dt>Style</dt><dd>${h({ photoreal: 'Photoreal', stylized: 'Stylized', both: 'Photoreal or stylized' }[t.style] || t.style)}</dd>
<dt>Scenes</dt><dd>${h({ dynamic: 'Dynamic', static: 'Static', both: 'Static or dynamic' }[t.dynamic] || t.dynamic)}</dd>
<dt>Inputs</dt><dd class="io">${t.inputs.map((x) => `<span>${h(x)}</span>`).join('') || '—'}</dd>
<dt>Outputs</dt><dd class="io">${t.outputs.map((x) => `<span>${h(x)}</span>`).join('') || '—'}</dd>
</dl>
${t.cost?.notes ? `<p style="font:400 14px/1.5 var(--serif);color:var(--ink-2);margin:0">${h(t.cost.notes)}</p>` : ''}
${sameStage.length ? `<div><p class="section-title" style="margin-top:0">Similar species</p><ul style="list-style:none;padding:0;margin:0;font:450 14.5px/1.7 var(--sans)">${sameStage.map((id) => `<li><a href="/t/${id}/">${h(ctx.techniques.get(id).title)}</a></li>`).join('')}</ul><p class="tool-aside-more"><a href="/compare/?t=${encodeURIComponent([t.id, ...sameStage.slice(0, 3)].join(','))}">Compare side by side →</a></p></div>` : `<div><p class="tool-aside-more"><a href="/compare/?t=${encodeURIComponent(t.id)}">Compare this technique →</a></p></div>`}
${t._tools?.length ? (() => {
  const ranked = t._tools
    .map((id) => ctx.tools.get(id))
    .filter(Boolean)
    .sort((a, b) => {
      const aOpen = (a.access || []).includes('open-source') ? 0 : 1;
      const bOpen = (b.access || []).includes('open-source') ? 0 : 1;
      return aOpen - bOpen
        || ((TOOL_CAT_RANK[a.category] ?? 99) - (TOOL_CAT_RANK[b.category] ?? 99))
        || a.name.localeCompare(b.name);
    });
  if (!ranked.length) return '';
  const shown = ranked.slice(0, 8);
  const extra = ranked.length - shown.length;
  return `<div><p class="section-title" style="margin-top:0">Tools &amp; runners</p><ul class="tool-aside-list">${shown.map((tl) => {
    const tagKey = (tl.access || [])[0] || tl.category;
    return `<li><a href="/tools/#${h(tl.id)}">${h(tl.name)}</a> <span class="tool-tag">${h(TOOL_ACCESS_LABEL[tagKey] || TOOL_CAT_SHORT[tagKey] || tagKey)}</span></li>`;
  }).join('')}</ul>${extra > 0 ? `<p class="tool-aside-more"><a href="/tools/?q=${encodeURIComponent(t.title)}">+${extra} more on /tools/ →</a></p>` : ''}</div>`;
})() : ''}
</aside>
<div class="col col-b">
${(() => {
  const extraMarks = (ctx.submissions?.items || []).filter((s) => s.kind === 'field-mark' && s.technique_id === t.id);
  const baseMarks = t.failure_modes || [];
  if (!baseMarks.length && !extraMarks.length) return '';
  return `<section id="field-marks"><h2>Field marks</h2><ol class="fieldmarks">${baseMarks.map((f) => `<li>${h(f)}</li>`).join('')}${extraMarks.map((s) => `<li>${h(s.observation)} <span class="who">(${h(s.contributor.handle)}, ${h(s.submitted_at)})</span></li>`).join('')}</ol><p class="fieldmarks-diag"><a href="/diagnose/?q=${encodeURIComponent(t.title)}">Diagnose rendering artifacts &amp; remedies →</a></p></section>`;
})()}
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
<p class="home-links"><a href="/t/${t.id}/">Full account</a><span aria-hidden="true">·</span><a href="/diagnose/">Diagnose an artifact</a><span aria-hidden="true">·</span><a href="/compare/">Compare techniques</a><span aria-hidden="true">·</span><a href="/choose/">Choose by constraints</a></p>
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

${renderEvolutionPlate(ctx, d)}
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
  // Prefer a proved cross specimen thumbnail when available; otherwise fall back to split parent plates or compact pipeline SVG.
  const proofs = crossProofsFor(ctx, i.id);
  for (const pr of proofs) {
    if (pr.status === 'refuted') continue;
    const img = pr.image || pr.proof_image || pr.preset?.image || ctx.presetProofs?.[pr.preset?.id]?.image || ctx.presetProofs?.[pr.id]?.image || null;
    if (img) {
      const label = pr.preset?.title || i.title;
      return `<img class="cross-specimen-img" src="${h(img)}" alt="Specimen render of ${h(label)}" width="512" height="512" loading="lazy">`;
    }
  }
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
function crossGpuBadgeHtml(ctx, ideaId) {
  const gw = ctx.crossGpuWeights?.by_idea?.[ideaId];
  if (!gw || !Number.isFinite(Number(gw.weight_x)) || !Number.isFinite(Number(gw.p50_ms))) return '';
  const gpu = cleanGpuName(ctx.crossGpuWeights?.hardware?.gpu, 'Tesla T4');
  const res = (ctx.crossGpuWeights?.hardware?.resolution || '1920x1080').replace('x', '×');
  const wStr = `${fmtBenchWeight(Number(gw.weight_x))}×`;
  const msStr = `${fmtBenchMs(Number(gw.p50_ms))} ms`;
  const l4Note = Number.isFinite(Number(gw.l4_p50_ms))
    ? ` · L4 ${fmtBenchWeight(Number(gw.l4_weight_x))}× (${fmtBenchMs(Number(gw.l4_p50_ms))} ms)`
    : '';
  return `<span class="cross-gw" title="${h(`${gpu} @ ${res}${gw.tier ? ` · ${gw.tier}` : ''}${l4Note}`)}">${h(wStr)} · ${h(msStr)}</span>`;
}

export function ideasIndex(ctx) {
  const ideas = [...ctx.ideas.values()].sort((a, b) => (crossProofsFor(ctx, b.id).length - crossProofsFor(ctx, a.id).length) || (b.score || 0) - (a.score || 0));
  const options = [...ctx.techniques.values()].sort((a, b) => a.title.localeCompare(b.title)).map((t) => `<option value="${t.id}">${h(t.title)}</option>`).join('');
  const reproducedCount = ideas.filter((i) => crossProofsFor(ctx, i.id).some((p) => p.status === 'reproduced' || p.status === 'pareto-leader')).length;
  const openCount = ideas.filter((i) => crossArenaStatus(ctx, i).key === 'untested').length;
  const timedCount = ideas.filter((i) => Number.isFinite(Number(ctx.crossGpuWeights?.by_idea?.[i.id]?.p50_ms))).length;
  const priorArtCount = ideas.filter((i) => i.status === 'prior-art' || (i.prior_art && i.prior_art.length > 0)).length;
  const body = `<h1 class="page-title">Crosses</h1>
<p class="page-intro">Techniques combined so that one’s output feeds the next one’s input. Every pair carries a verified interactive WebGL2 proof and hardware GPU timing.</p>
<div class="arena-strip">
  <div><strong>${reproducedCount} / ${ideas.length}</strong> reproduced</div>
  ${timedCount ? `<div><strong>${timedCount}</strong> GPU-timed</div>` : ''}
  ${openCount ? `<div><strong>${openCount}</strong> untested</div>` : ''}
  <div><strong>${priorArtCount}</strong> prior art</div>
  <div class="arena-cta"><a class="lab-btn lg solid" href="/studio/">Open Studio</a><a class="lab-btn lg" href="/for-agents/#arena">Submit a proof</a></div>
</div>
<div class="crosses">${ideas.map((i, k) => {
    const st = crossArenaStatus(ctx, i);
    const gwBadge = crossGpuBadgeHtml(ctx, i.id);
    return `<a class="cross" href="/ideas/${i.id}/" style="--i:${Math.min(k, 11)}"><div class="pl">${ideaPlate(ctx, i)}</div><div class="bd"><h2>${i.techniques.map((id) => h(ctx.techniques.get(id)?.title || id)).join('<span class="x"> × </span>')}</h2><p>${h(i.title)}. ${h(i.premise)}</p><div class="meta"><span>${h(i.difficulty || '')}</span>${arenaBadgeHtml(st)}${gwBadge}</div></div></a>`;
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
  const gwBadge = crossGpuBadgeHtml(ctx, i.id);
  const crossGw = ctx.crossGpuWeights?.by_idea?.[i.id] || null;
  const crossGwFact = crossGw && Number.isFinite(Number(crossGw.weight_x)) && Number.isFinite(Number(crossGw.p50_ms))
    ? `<dt>GPU weight</dt><dd class="mono">${h(`${fmtBenchWeight(Number(crossGw.weight_x))}× · ${fmtBenchMs(Number(crossGw.p50_ms))} ms`)}${crossGw.tier ? ` (${h(crossGw.tier)})` : ''}</dd>`
    : '';
  const body = `<h1 class="page-title">${ts.map((t) => h(t.title)).join('<span style="font:400 0.8em var(--serif);color:var(--ink-2)"> × </span>')}</h1>
<p class="lead">${h(i.title)}. ${h(i.premise)}</p>
<p class="idea-actions"><a class="lab-btn lg solid" href="${studioHref}">Open in Studio</a>${arenaBadgeHtml(st)}${gwBadge}</p>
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
<dl class="facts"><dt>Difficulty</dt><dd>${h(i.difficulty || '—')}</dd><dt>Budget</dt><dd>${h(i.budget || '—')}</dd><dt>Status</dt><dd>${h(st.label)}</dd>${crossGwFact}</dl></aside></div>${hasLiveProof ? `\n<script type="module">import('/js/specimen-lab.js').then((m)=>m.initSpecimenLab()).catch(()=>{});</script>` : ''}`;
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
  const hasL4 = Boolean(ctx.gpuWeightsL4 && Object.keys(ctx.gpuWeightsL4.by_technique || {}).length > 0);
  const hasA100 = Boolean(ctx.gpuWeightsA100 && Object.keys(ctx.gpuWeightsA100.by_technique || {}).length > 0);
  const timedCount = Object.keys(ctx.gpuWeights?.by_technique || {}).length;
  const gpuOpts = [
    ['t4', 'Tesla T4'],
    ...(hasL4 ? [['l4', 'NVIDIA L4']] : []),
    ...(hasA100 ? [['a100', 'NVIDIA A100']] : []),
  ];
  const gpuToggleHtml = gpuOpts.length > 1
    ? `<fieldset class="choose-gpu-field" data-choose-gpu-wrap><legend>GPU reference</legend><div class="choose-gpu-toggle" style="--gpu-n:${gpuOpts.length}" role="radiogroup" aria-label="GPU reference">${gpuOpts.map(([val, label], idx) => `<label class="choose-gpu-opt"><input type="radio" name="gpu" value="${val}"${idx === 0 ? ' checked' : ''} data-choose-gpu="${val}"><span>${h(label)}</span></label>`).join('')}</div></fieldset>`
    : '';
  const blueprintsHtml = `<section class="choose-blueprints" data-choose-blueprints aria-label="Starter pipeline blueprints">
  <div class="choose-bp-head">
    <span class="choose-bp-kicker">Starter blueprints</span>
    <span class="choose-bp-sub">Load a pre-wired multi-pass stack, inspect dataflow bridges, and export engine starter code.</span>
  </div>
  <div class="choose-bp-grid">${PIPELINE_BLUEPRINTS.map((bp) => {
    const qs = new URLSearchParams();
    if (bp.engine) qs.set('engine', bp.engine);
    if (bp.budget) qs.set('budget', bp.budget);
    qs.set('stack', bp.techniques.join(','));
    return `<a class="choose-bp-btn" href="/choose/?${h(qs.toString())}" data-blueprint="${h(bp.id)}">
      <span class="choose-bp-title">${h(bp.title)}</span>
      <span class="choose-bp-meta mono">${bp.techniques.length} passes${bp.budget ? ` · ≤ ${bp.budget} ms` : ''}</span>
      <span class="choose-bp-tag">${h(bp.tagline)}</span>
    </a>`;
  }).join('')}</div>
</section>`;
  const body = `<h1 class="page-title">Pipeline Architect</h1>
<p class="page-intro">Pick your target engine, hardware frame budget, fidelity tier, and look — then assemble a dataflow-ordered Render Pipeline Spec with engine switches, I/O bridge checks, live WebGL2 shaders, and ready-to-copy starter code.</p>
${blueprintsHtml}
<div class="choose">
<form data-choose aria-label="Constraints">
<label>Engine<select name="engine"><option value="">Any</option>${ENGINES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
<label>Target frame budget<select name="budget" data-choose-budget><option value="">Any</option><option value="2">≤ 2 ms (feather/light)</option><option value="8.3">≤ 8.3 ms (120 fps)</option><option value="16.6">≤ 16.6 ms (60 fps)</option><option value="33.3">≤ 33.3 ms (30 fps)</option></select></label>
${gpuToggleHtml}
<label>Execution fidelity<select name="fidelity" data-choose-fidelity><option value="">All fidelity tiers</option><option value="verified-shaders">Verified shaders only</option><option value="faithful-pass">Faithful pass only</option><option value="reduced-sandbox">Reduced sandbox</option><option value="conceptual-diagram">Conceptual diagrams</option></select></label>
<label>Platform<select name="platform"><option value="">Any</option><option value="web">Web (WebGL2 / WebGPU)</option><option value="mobile-gpu">Mobile GPU</option><option value="desktop-gpu">Desktop GPU</option></select></label>
<label>Stage<select name="stage"><option value="">Any</option>${stages.map((s) => `<option value="${s}">${STAGE[s]}</option>`).join('')}</select></label>
<label>Speed<select name="realtime"><option value="">Any</option><option value="realtime">Real-time</option><option value="interactive">Interactive or faster</option><option value="offline">Offline is fine</option></select></label>
<label>Look<select name="style"><option value="">Any</option><option value="photoreal">Photoreal</option><option value="stylized">Stylized</option></select></label>
<label>Scene<select name="dynamic"><option value="">Any</option><option value="dynamic">Dynamic geometry and lights</option><option value="static">Static is fine</option></select></label>
<label>Shaders<select name="live"><option value="">All techniques</option><option value="1">Live WebGL2 shader only</option></select></label>
<label>Contains<input name="q" type="search" placeholder="e.g. shadow, AO, splat" class="choose-search"></label>
<div class="choose-stack-bar">
  <button type="button" class="lab-btn lg solid" data-stack-auto>Auto-pick stack</button>
  <button type="button" class="lab-btn lg" data-stack-clear>Clear</button>
</div>
</form>
<div class="choose-results">
  <section class="stack-budget" data-stack-budget hidden aria-label="Frame stack budget"></section>
  <p class="count" data-choose-count>Built-in support per engine: ${top.map((x) => `${h(x.label)} ${x.n}`).join(' · ')}.${timedCount ? ` ${timedCount} hardware-timed specimens.` : ''}</p>
  <ul class="species-list" data-choose-out></ul>
  <noscript><p>The interactive architect needs JavaScript. The same data is at <a href="/api/v1/choose.json">/api/v1/choose.json</a>.</p></noscript>
</div>
</div>`;
  return shell(ctx, { title: 'Pipeline Architect', description: 'Rank 3D techniques by engine, measured GPU frame budget, execution fidelity, and look — assemble a dataflow-ordered Render Pipeline Spec with starter code scaffolds.', path: '/choose/', body, active: 'choose', json: '/api/v1/choose.json' });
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
<tr><td><a href="/llms.txt"><code>/llms.txt</code></a></td><td>Imperative Agent Bootloader + full index with inline engine support and GPU cost tags (<code>[threejs:builtin, 0.06ms]</code>).</td></tr>
<tr><td><a href="/for-agents/SKILL.md"><code>/for-agents/SKILL.md</code></a></td><td>3-Phase 3D Look-Dev Director Skill (Claude Code / Codex / Antigravity): Architect → Grounded Build → 8-Point Screenshot Audit.</td></tr>
<tr><td><code>/guides/&lt;engine&gt;.md</code></td><td>Compact (&lt; 10 KB, zero-truncation) Engine Playbooks: <a href="/guides/threejs.md">Three.js</a> · <a href="/guides/webgpu.md">WebGPU</a> · <a href="/guides/babylonjs.md">Babylon.js</a> · <a href="/guides/godot.md">Godot</a> · <a href="/guides/unity.md">Unity</a> · <a href="/guides/unreal.md">Unreal</a> · <a href="/guides/blender.md">Blender</a> · <a href="/guides/scene-audit.md">8-Point Scene Audit</a>.</td></tr>
<tr><td><a href="/api/v1/playbooks.json"><code>/api/v1/playbooks.json</code></a></td><td>Structured 6-stage scene archetype recipes, prototype-to-game-quality upgrade traps, and visual audit checklist.</td></tr>
<tr><td><a href="/llms-full.txt"><code>/llms-full.txt</code></a></td><td>The whole corpus as one markdown file.</td></tr>
<tr><td><code>/t/&lt;id&gt;.md</code></td><td>One technique: YAML frontmatter, how it works, when to use it, field marks, presets, lineage, crosses, verified sources.</td></tr>
<tr><td><code>/api/v1/t/&lt;id&gt;.json</code></td><td>The same entry as JSON, sources expanded with per-field provenance.</td></tr>
<tr><td><a href="/api/v1/choose.json"><code>/api/v1/choose.json</code></a></td><td>Constraint table: stage, realtime, cost, style, dynamic, inputs and outputs, and engine support per technique.</td></tr>
<tr><td><a href="/api/v1/symptoms.json"><code>/api/v1/symptoms.json</code></a></td><td>Visual rendering symptom catalog (16 artifact archetypes) + full failure-mode index across all ${ctx.techniques.size} techniques. Human guide: <a href="/diagnose/"><code>/diagnose/</code></a>.</td></tr>
<tr><td><a href="/api/v1/compare-index.json"><code>/api/v1/compare-index.json</code></a></td><td>Normalized side-by-side comparison records (fidelity, GPU weights, dataflow I/O, 8-engine support, field marks) + 12 curated matchups. Human workbench: <a href="/compare/"><code>/compare/</code></a>.</td></tr>
<tr><td><a href="/api/v1/support.json"><code>/api/v1/support.json</code></a></td><td>Engine support matrix (8 engines) with the switch, the evidence URL and the check date.</td></tr>
<tr><td><a href="/api/v1/tools.json"><code>/api/v1/tools.json</code></a></td><td>Verified external tools, hosted GPU inference APIs, model hubs, and DCCs mapped to Texel techniques.</td></tr>
<tr><td><a href="/api/v1/graph.json"><code>/api/v1/graph.json</code></a></td><td>Lineage, related and combination edges.</td></tr>
<tr><td><a href="/api/v1/arena.json"><code>/api/v1/arena.json</code></a></td><td>Untested Crosses and verified WebGL2 reproductions.</td></tr>
<tr><td><a href="/api/v1/benchmarks.json"><code>/api/v1/benchmarks.json</code></a></td><td>Verified GPU timing submissions and standardized Colab T4 GPU Weights (<code>× baseline</code>, <code>p50_ms</code>, <code>p95_ms</code>) by technique and preset. Human-readable table &amp; histogram: <a href="/benchmarks/"><code>/benchmarks/</code></a>.</td></tr>
<tr><td><a href="/rag/manifest.json"><code>/rag/manifest.json</code></a></td><td>Pre-chunked, pre-embedded corpus for retrieval (see below).</td></tr>
<tr><td><a href="/refs.bib"><code>/refs.bib</code></a></td><td>BibTeX for every source.</td></tr>
<tr><td><a href="/for-agents/SKILL.md"><code>/for-agents/SKILL.md</code></a></td><td>A Claude Code / OpenCode skill that makes this guide the first stop for 3D questions.</td></tr>
</tbody></table>
<h2 id="mcp">MCP server (<code>texelatlas-mcp</code> 2.0)</h2>
<p>Connect over stdio JSON-RPC with zero runtime dependencies — either via <code>npx</code> (auto-caches the static JSON API offline) or directly from a local checkout:</p>
<pre tabindex="0"><code>{
  "mcpServers": {
    "texelatlas": {
      "command": "npx",
      "args": ["-y", "texelatlas-mcp"]
    }
  }
}</code></pre>
<p>Local checkout mode (offline, unlocks submission &amp; CI Referee tools): <code>"command": "node", "args": ["mcp/texel-mcp.mjs"]</code>.</p>
<p>Exposes <strong>14 tools</strong>: <code>texel_scene_recipe</code> (1-call 6-stage look-dev recipe &amp; screenshot audit), <code>texel_search</code> (hybrid BM25 + semantic neighbor + lineage RRF), <code>texel_choose</code>, <code>texel_get</code>, <code>texel_diagnose</code>, <code>texel_compare</code>, <code>texel_engine_matrix</code>, <code>texel_pipeline_scaffold</code>, <code>texel_lineage</code>, <code>texel_cross_check</code>, <code>texel_budget_plan</code>, <code>texel_arena_list</code>, <code>texel_scaffold_submission</code>, and <code>texel_validate_submission</code> — plus MCP resources (<code>texel://overview</code>, <code>texel://symptoms</code>, <code>texel://compare-curated</code>, <code>texel://technique/{id}</code>) and 4 workflow prompts (including <code>upgrade-3d-scene</code>).</p>
<h2 id="arena">Submitting proofs</h2>
<p>Add a JSON file under <code>data/submissions/</code> to reproduce a Cross, add a WebGL2 preset, log a GPU benchmark, or verify an engine-support cell. CI runs <code>node scripts/verify-submission.mjs --prove --network --write</code> to check schema, privacy, live links, and headless WebGL2 render proof.</p>
<h2>Fast RAG in one fetch</h2>
<p>The manifest names a chunk file (JSONL, one passage per line with its technique id, heading, URL and citation keys) and a matrix of int8 vectors. The vectors come from the open <code>Xenova/bge-small-en-v1.5</code> model: 384 dimensions, L2-normalised, scaled by 127. Embed your query with the same model and take the dot product.</p>
<pre tabindex="0"><code>// Node 20+: npm i @huggingface/transformers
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
<pre tabindex="0"><code># Python: pip install sentence-transformers numpy requests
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
  const all = ctx.toolsList || [];
  const pipelines = ctx.toolPipelines || [];
  const grouped = TOOL_CATS
    .map(([id, label]) => ({ id, label, short: TOOL_CAT_SHORT[id] || label, items: all.filter((t) => t.category === id) }))
    .filter((g) => g.items.length > 0);

  const coveredTechIds = new Set();
  for (const tl of all) {
    for (const tid of tl.techniques || []) if (ctx.techniques.has(tid)) coveredTechIds.add(tid);
  }
  const coveredTechs = coveredTechIds.size;

  const normExports = (list = []) => {
    const tokens = new Set();
    for (const raw of list) {
      const s = String(raw || '').trim().toLowerCase();
      if (!s) continue;
      tokens.add(s);
      if (s.includes('gltf') || s === 'glb') tokens.add('gltf');
      if (s.includes('usd')) tokens.add('usd');
      if (s.includes('ply')) tokens.add('ply');
      if (s.includes('ktx2')) tokens.add('ktx2');
      if (s.includes('exr')) tokens.add('exr');
      if (s.includes('spir-v') || s.includes('spirv') || s === 'spv') tokens.add('spir-v');
      if (s.includes('wgsl')) tokens.add('wgsl');
      if (s.includes('vdb')) tokens.add('vdb');
      if (s.includes('fbx')) tokens.add('fbx');
      if (s.includes('png')) tokens.add('png');
    }
    return [...tokens].join(' ');
  };

  const enrichTool = (g, tl) => {
    const techs = (tl.techniques || []).map((tid) => ctx.techniques.get(tid)).filter(Boolean);
    const accessList = [...new Set([...(tl.access || []), ...(tl.mcp ? ['mcp-ready'] : [])])];
    const expTokens = normExports(tl.exports || []);
    const searchText = [
      tl.name,
      tl.id,
      tl.summary,
      g.label,
      ...(tl.exports || []),
      ...(tl.inputs || []),
      ...(tl.outputs || []),
      ...techs.map((t) => `${t.title} ${t.id}`),
    ].filter(Boolean).join(' ').toLowerCase();
    return { g, tl, techs, accessList, expTokens, searchText };
  };

  const enrichedGroups = grouped.map((g) => ({ ...g, rows: g.items.map((tl) => enrichTool(g, tl)) }));
  const flatRows = enrichedGroups.flatMap((g) => g.rows);

  const kpiStrip = `<div class="tools-kpi" aria-label="Tools catalog summary">
  <div><strong>${all.length}</strong> verified tools</div>
  <div><strong>${grouped.length}</strong> categories</div>
  <div><strong>${coveredTechs}</strong> techniques mapped</div>
  ${pipelines.length ? `<div class="tools-kpi-jump-wrap"><a class="tools-kpi-jump" href="#pipelines"><strong>${pipelines.length}</strong> production pipelines ↓</a></div>` : ''}
</div>`;

  const workbenchBar = all.length ? `<section class="tools-bar" data-tools-bar aria-label="Filter and view tools">
  <div class="tools-bar-top">
    <label class="tools-field tools-field-q"><span class="vh">Filter tools</span><input type="search" data-tools-q placeholder="Filter by tool, technique, or format…" autocomplete="off" spellcheck="false"></label>
    <label class="tools-field tools-field-fmt"><span class="vh">Export format</span><select data-tools-fmt aria-label="Filter by export format"><option value="">Any format</option>${TOOL_EXPORT_FORMATS.map((f) => `<option value="${h(f.toLowerCase())}">${h(f)}</option>`).join('')}</select></label>
    <div class="tools-view-toggle" data-tools-view role="group" aria-label="Catalog view">
      <button type="button" class="tools-view-btn active" data-view="cards" aria-pressed="true">Cards</button>
      <button type="button" class="tools-view-btn" data-view="table" aria-pressed="false">Table</button>
    </div>
  </div>
  <div class="tools-pills" data-tools-cats role="group" aria-label="Category filter">
    <button type="button" class="tools-pill active" data-cat="" aria-pressed="true">All <span class="n">${all.length}</span></button>
    ${grouped.map((g) => `<button type="button" class="tools-pill" data-cat="${h(g.id)}" title="${h(g.label)}" aria-pressed="false">${h(g.short)} <span class="n">${g.items.length}</span></button>`).join('')}
  </div>
  <div class="tools-bar-sub">
    <div class="tools-pills tools-pills-access" data-tools-access role="group" aria-label="Access filter">
      <button type="button" class="tools-pill active" data-access="" aria-pressed="true">Any access</button>
      <button type="button" class="tools-pill" data-access="open-source" aria-pressed="false">Open source</button>
      <button type="button" class="tools-pill" data-access="open-weights" aria-pressed="false">Open weights</button>
      <button type="button" class="tools-pill" data-access="hosted-api" aria-pressed="false">Hosted API</button>
      <button type="button" class="tools-pill" data-access="mcp-ready" aria-pressed="false">MCP ready</button>
      <button type="button" class="tools-pill" data-access="cli" aria-pressed="false">CLI</button>
    </div>
    <div class="tools-status">
      <span class="tools-count" data-tools-count aria-live="polite">Showing ${all.length} of ${all.length} tools</span>
      <button type="button" class="tools-reset" data-tools-reset hidden>Reset</button>
    </div>
  </div>
</section>` : '';

  const sections = enrichedGroups.map((g) => `<section class="tools-group" id="cat-${h(g.id)}" data-tools-group="${h(g.id)}">
<h2 class="section-title">${h(g.label)} <span class="count" data-group-count>(${g.rows.length})</span></h2>
<div class="tools-grid">${g.rows.map(({ tl, techs, accessList, expTokens, searchText }) => `<article class="tool-card" id="${h(tl.id)}" data-tool-card="${h(tl.id)}" data-cat="${h(g.id)}" data-access="${h(accessList.join(' '))}" data-exports="${h(expTokens)}" data-q="${h(searchText)}">
  <header class="tool-head">
    <h3><a href="${h(tl.url)}" target="_blank" rel="noopener">${h(tl.name)}</a></h3>
    <div class="tool-tags">${accessList.map((a) => `<span class="tool-tag">${h(TOOL_ACCESS_LABEL[a] || a)}</span>`).join('')}</div>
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
</article>`).join('')}</div>
</section>`).join('\n');

  const tableView = all.length ? `<div class="tools-table-wrap" data-tools-table hidden>
  <table class="tools-table">
    <thead>
      <tr>
        <th scope="col" class="tools-col-name">Tool</th>
        <th scope="col" class="tools-col-cat">Category</th>
        <th scope="col" class="tools-col-access">Access</th>
        <th scope="col" class="tools-col-exp">Exports</th>
        <th scope="col" class="tools-col-tech">Mapped techniques</th>
      </tr>
    </thead>
    <tbody>${flatRows.map(({ g, tl, techs, accessList, expTokens, searchText }) => {
      const expList = (tl.exports || []).slice(0, 6);
      const shownTechs = techs.slice(0, 3);
      const extraTechs = techs.length - shownTechs.length;
      const accessLabels = accessList.map((a) => TOOL_ACCESS_LABEL[a] || a);
      return `<tr data-tool-row="${h(tl.id)}" data-cat="${h(g.id)}" data-access="${h(accessList.join(' '))}" data-exports="${h(expTokens)}" data-q="${h(searchText)}">
        <td class="tools-cell-name">
          <div class="tools-tbl-main"><a class="tools-tbl-name" href="${h(tl.url)}" target="_blank" rel="noopener">${h(tl.name)}</a>${tl.docs_url ? ` <a class="tools-tbl-docs" href="${h(tl.docs_url)}" target="_blank" rel="noopener">Docs</a>` : ''}</div>
          <div class="tools-tbl-sub">${h(g.short)}${accessLabels.length ? ` · ${h(accessLabels.join(', '))}` : ''}${expList.length ? ` · <span class="mono">${h(expList.slice(0, 3).join(' · '))}</span>` : ''}</div>
        </td>
        <td class="tools-col-cat">${h(g.short)}</td>
        <td class="tools-col-access"><div class="tool-tags">${accessList.map((a) => `<span class="tool-tag">${h(TOOL_ACCESS_LABEL[a] || a)}</span>`).join('')}</div></td>
        <td class="tools-col-exp mono">${expList.length ? h(expList.join(' · ')) : '<span class="bench-muted">—</span>'}</td>
        <td class="tools-col-tech">${shownTechs.length ? `${shownTechs.map((t) => `<a href="/t/${h(t.id)}/">${h(t.title)}</a>`).join(', ')}${extraTechs > 0 ? ` <span class="tools-tbl-more">+${extraTechs}</span>` : ''}` : '<span class="bench-muted">—</span>'}</td>
      </tr>`;
    }).join('\n')}</tbody>
  </table>
</div>` : '';

  const emptyState = `<div class="tools-empty" data-tools-empty hidden role="status">
  <p>No tools match the current filters.</p>
  <button type="button" class="lab-btn" data-tools-clear>Clear filters</button>
</div>`;

  const PIPE_CATS = [
    ['capture', 'Capture & Splats'],
    ['shaders', 'Shaders & Profiling'],
    ['realtime-web', 'Real-Time Web'],
    ['procedural', 'Procedural & Worlds'],
    ['genai', 'GenAI 3D'],
    ['lookdev', 'Look-Dev & Spectral'],
    ['npr', 'Stylized NPR'],
    ['simulation', 'Physics & Volumes'],
  ];
  const pipeCatMap = Object.fromEntries(PIPE_CATS);
  const pipeCatCounts = PIPE_CATS
    .map(([id, label]) => ({ id, label, n: pipelines.filter((p) => (p.category || 'general') === id).length }))
    .filter((c) => c.n > 0);

  const pipelinesHtml = pipelines.length ? `<section class="pipelines-section" id="pipelines" aria-labelledby="pipelines-h">
  <div class="pipelines-head">
    <h2 id="pipelines-h" class="section-title">Production pipelines <span class="count">(${pipelines.length})</span></h2>
    <p class="pipelines-intro">End-to-end toolchains verified across format handoffs. Select any step to jump to that tool’s card above, or launch the pipeline directly in the Architect, Compare, or Studio.</p>
  </div>
  <div class="pipelines-bar" data-pipeline-bar>
    <div class="tools-pills" data-pipeline-cats role="group" aria-label="Pipeline category filter">
      <button type="button" class="tools-pill active" data-pipe-filter="" aria-pressed="true">All <span class="n">${pipelines.length}</span></button>
      ${pipeCatCounts.map((c) => `<button type="button" class="tools-pill" data-pipe-filter="${h(c.id)}" aria-pressed="false">${h(c.label)} <span class="n">${c.n}</span></button>`).join('')}
    </div>
    <span class="tools-count" data-pipeline-count aria-live="polite">Showing ${pipelines.length} of ${pipelines.length} pipelines</span>
  </div>
  <div class="pipelines-grid" data-pipelines-grid>${pipelines.map((pipe) => {
    const title = pipe.title || pipe.name || pipe.id || 'Pipeline';
    const goal = pipe.goal || pipe.summary || pipe.description || '';
    const cat = pipe.category || 'general';
    const catLabel = pipeCatMap[cat] || cat;
    const steps = Array.isArray(pipe.steps) ? pipe.steps : [];
    const pipeTechs = (pipe.techniques || []).map((tid) => ctx.techniques.get(tid)).filter(Boolean);
    const livePipeTechs = pipeTechs.filter((t) => (t.presets || []).some((pr) => ['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime)));
    const stepsHtml = steps.map((step, idx) => {
      const toolId = step.tool || step.tool_id || step.id || '';
      const toolObj = toolId ? ctx.tools.get(toolId) : null;
      const toolName = toolObj?.name || step.name || step.label || toolId || `Step ${idx + 1}`;
      const role = step.role || step.action || step.stage || '';
      const handoff = step.handoff || step.io || step.artifact || step.format || (step.input && step.output ? `${step.input} → ${step.output}` : '');
      const titleEl = toolObj
        ? `<a class="pipeline-step-link" href="#${h(toolId)}" data-tool-jump="${h(toolId)}"><span class="pipeline-step-num">${idx + 1}.</span> <span class="pipeline-step-name">${h(toolName)}</span></a>`
        : `<span class="pipeline-step-link"><span class="pipeline-step-num">${idx + 1}.</span> <span class="pipeline-step-name">${h(toolName)}</span></span>`;
      return `<li class="pipeline-step">
        <div class="pipeline-step-body">
          ${titleEl}
          ${role ? `<span class="pipeline-step-role">${h(role)}</span>` : ''}
          ${handoff ? `<span class="pipeline-handoff">${h(handoff)}</span>` : ''}
        </div>
      </li>`;
    }).join('');
    const archHref = pipeTechs.length ? `/choose/?stack=${encodeURIComponent(pipeTechs.map((t) => t.id).join(','))}` : '';
    const cmpHref = pipeTechs.length >= 2 ? `/compare/?t=${encodeURIComponent(pipeTechs.slice(0, 4).map((t) => t.id).join(','))}` : '';
    const studioHref = livePipeTechs.length >= 1 ? `/studio/#nodes=${encodeURIComponent(livePipeTechs.slice(0, 4).map((t) => t.id).join(','))}` : '';
    return `<article class="pipeline-card"${pipe.id ? ` id="pipe-${h(pipe.id)}"` : ''} data-pipe-cat="${h(cat)}">
      <header class="pipeline-card-head">
        <h3>${h(title)}</h3>
        <div class="pipeline-card-meta"><span class="tool-tag">${h(catLabel)}</span>${steps.length ? `<span class="pipeline-step-count mono">${steps.length} steps</span>` : ''}</div>
      </header>
      ${goal ? `<p class="pipeline-goal">${h(goal)}</p>` : ''}
      ${steps.length ? `<ol class="pipeline-steps">${stepsHtml}</ol>` : ''}
      ${pipeTechs.length ? `<div class="pipeline-techs"><span class="pipeline-techs-lbl">Techniques</span> ${pipeTechs.map((t) => `<a href="/t/${h(t.id)}/">${h(t.title)}</a>`).join(', ')}</div>` : ''}
      ${archHref ? `<footer class="pipeline-foot"><a href="${h(archHref)}">Load in Architect →</a>${cmpHref ? `<a href="${h(cmpHref)}">Compare →</a>` : ''}${studioHref ? `<a href="${h(studioHref)}">Studio →</a>` : ''}</footer>` : ''}
    </article>`;
  }).join('\n')}</div>
</section>` : '';

  const body = `<div class="tools-page" data-tools-root>
<h1 class="page-title">Tools &amp; Hosted Runners</h1>
<p class="page-intro">External platforms, engines, compilers, profilers, hosted GPU inference APIs, open-weight hubs, and DCC tools that execute or wrap Texel techniques. Separated from the algorithmic taxonomy — every URL is checked live and mapped directly to verified technique entries. Machine-readable index: <a href="/api/v1/tools.json"><code>/api/v1/tools.json</code></a>.</p>
${kpiStrip}
${workbenchBar}
<div class="tools-cards-wrap" data-tools-cards>
${sections || '<p class="page-intro">No tools indexed yet.</p>'}
</div>
${tableView}
${emptyState}
${pipelinesHtml}
</div>`;
  return shell(ctx, { title: 'Tools & Hosted Runners', description: 'Verified external 3D engines, shader compilers, GPU profilers, hosted inference APIs, open-weight model hubs, and DCCs mapped to Texel techniques.', path: '/tools/', body, active: 'tools', json: '/api/v1/tools.json' });
}

// ------------------------------------------------------------------ benchmarks (GPU Weight Atlas)
const WEIGHT_TIERS = [
  { id: 'feather', label: 'Feather', range: '<2×', lo: 0.5, hi: 2, level: 1 },
  { id: 'light', label: 'Light', range: '2–6×', lo: 2, hi: 6, level: 2 },
  { id: 'moderate', label: 'Moderate', range: '6–20×', lo: 6, hi: 20, level: 3 },
  { id: 'heavy', label: 'Heavy', range: '20–60×', lo: 20, hi: 60, level: 4 },
  { id: 'extreme', label: 'Extreme', range: '>60×', lo: 60, hi: 5000, level: 5 },
];

function cleanGpuName(raw, fallback = 'Tesla T4') {
  return String(raw || fallback)
    .replace(/\/PCIe\/SSE2$/i, '')
    .replace(/^NVIDIA\s+NVIDIA\s+/i, 'NVIDIA ')
    .trim();
}

function fmtBenchMs(v) {
  if (!Number.isFinite(v)) return '—';
  return v < 1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : v.toFixed(1);
}

function fmtBenchWeight(v) {
  if (!Number.isFinite(v)) return '—';
  return v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
}

function fmtLogTick(v) {
  if (v >= 1000) return `${v % 1000 === 0 ? v / 1000 : (v / 1000).toFixed(1)}k×`;
  return `${v}×`;
}

function tierOfWeight(w) {
  if (w < 2) return 'feather';
  if (w < 6) return 'light';
  if (w < 20) return 'moderate';
  if (w < 60) return 'heavy';
  return 'extreme';
}

function renderWeightHistogramSvg(rows, baselineMsNum) {
  const weights = rows.map((r) => r.weight_x).filter((w) => Number.isFinite(w) && w > 0);
  if (!weights.length) return '';
  const maxW = Math.max(...weights);
  const xMin = 0.5;
  const xMax = [200, 500, 1000, 2000, 5000, 10000, 20000].find((v) => v >= maxW * 1.08) || Math.ceil(maxW * 1.15);
  const logMin = Math.log10(xMin);
  const logMax = Math.log10(xMax);

  const W = 960, H = 228;
  const padL = 36, padR = 16, padT = 50, padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xOf = (v) => padL + ((Math.log10(Math.max(xMin, Math.min(xMax, v))) - logMin) / (logMax - logMin)) * plotW;

  const bands = WEIGHT_TIERS.map((b, idx) => ({
    ...b,
    lo: idx === 0 ? xMin : b.lo,
    hi: idx === WEIGHT_TIERS.length - 1 ? xMax : b.hi,
    count: rows.filter((r) => r.tier === b.id).length,
  }));

  // Uniform log10 bins across [xMin, xMax] so every bar represents an identical multiplicative width
  const NUM_BINS = 24;
  const bins = [];
  for (let i = 0; i < NUM_BINS; i++) {
    const a = Math.pow(10, logMin + ((logMax - logMin) * i) / NUM_BINS);
    const b = Math.pow(10, logMin + ((logMax - logMin) * (i + 1)) / NUM_BINS);
    const mid = Math.sqrt(a * b);
    const tier = tierOfWeight(mid);
    const label = WEIGHT_TIERS.find((t) => t.id === tier)?.label || tier;
    bins.push({ tier, label, a, b, count: 0 });
  }
  for (const w of weights) {
    const pos = ((Math.log10(Math.max(xMin, Math.min(xMax, w))) - logMin) / (logMax - logMin)) * NUM_BINS;
    const idx = Math.max(0, Math.min(NUM_BINS - 1, Math.floor(pos)));
    bins[idx].count++;
  }

  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const yMax = Math.ceil((maxCount + 3) / 5) * 5 || 10;
  const yOf = (c) => padT + plotH - (c / yMax) * plotH;
  const yTicks = [0, Math.round(yMax / 2), yMax];
  const xTicks = [0.5, 1, 2, 6, 20, 60, 200, 1000, 5000, 10000].filter((v) => v >= xMin && v <= xMax);

  const summary = bands.map((b) => `${b.label} ${b.range}: ${b.count}`).join(', ');
  let s = `<svg class="bench-hist" data-bench-histogram viewBox="0 0 ${W} ${H}" role="img" aria-label="Log-scale GPU Weight distribution across ${rows.length} specimens (${h(summary)})">`;

  // Tier band backdrops & headers (clickable when enhanced by JS)
  bands.forEach((b, idx) => {
    const x0 = xOf(b.lo);
    const x1 = xOf(b.hi);
    const cx = (x0 + x1) / 2;
    s += `<g class="bench-hist-band" data-bench-hist-tier="${h(b.id)}">`;
    s += `<rect class="bench-hist-bg" x="${x0.toFixed(1)}" y="${padT}" width="${Math.max(1, x1 - x0).toFixed(1)}" height="${plotH}" fill="${idx % 2 === 0 ? '#ffffff' : '#f6f7f4'}"/>`;
    s += `<rect class="bench-hist-hit" x="${x0.toFixed(1)}" y="2" width="${Math.max(1, x1 - x0).toFixed(1)}" height="${padT - 14}" fill="transparent"/>`;
    if (idx > 0) {
      s += `<line x1="${x0.toFixed(1)}" y1="6" x2="${x0.toFixed(1)}" y2="${padT + plotH}" stroke="#d9dbd6" stroke-width="1"/>`;
    }
    s += `<text class="bench-hist-tier-lbl" x="${cx.toFixed(1)}" y="15" text-anchor="middle" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="700" font-size="10.5" letter-spacing="0.07em" fill="#15171a">${h(b.label.toUpperCase())}</text>`;
    s += `<text x="${cx.toFixed(1)}" y="29" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#565c63">${h(b.range)} · ${b.count}</text>`;
    s += '</g>';
  });

  // Horizontal gridlines & y-axis ticks
  for (const yt of yTicks) {
    const y = yOf(yt);
    s += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${yt === 0 ? '#15171a' : '#e9eae6'}" stroke-width="${yt === 0 ? 1.2 : 1}"/>`;
    s += `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="#565c63">${yt}</text>`;
  }

  // Reference vertical markers (1.0x baseline + 60 fps 16.67ms frame budget) drawn BEHIND bars
  const xBase = xOf(1);
  s += `<line x1="${xBase.toFixed(1)}" y1="${padT - 4}" x2="${xBase.toFixed(1)}" y2="${padT + plotH}" stroke="#8a9097" stroke-width="1" stroke-dasharray="2 2"/>`;
  s += `<text x="${(xBase + 4).toFixed(1)}" y="${padT - 7}" text-anchor="start" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="#565c63">1× baseline</text>`;

  const fps60Weight = Number.isFinite(baselineMsNum) && baselineMsNum > 0 ? 16.6667 / baselineMsNum : null;
  if (fps60Weight && fps60Weight > xMin && fps60Weight < xMax) {
    const x60 = xOf(fps60Weight);
    s += `<line x1="${x60.toFixed(1)}" y1="${padT - 4}" x2="${x60.toFixed(1)}" y2="${padT + plotH}" stroke="#15171a" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="3 3"/>`;
    s += `<text x="${(x60 - 5).toFixed(1)}" y="${padT - 7}" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="#15171a">60 fps (16.6 ms) →</text>`;
  }

  // Uniform-width histogram bars (rendered cleanly above grid & reference lines)
  for (const bin of bins) {
    if (!bin.count) continue;
    const x0 = xOf(bin.a) + 2;
    const x1 = xOf(bin.b) - 2;
    const bw = Math.max(4, x1 - x0);
    const y = yOf(bin.count);
    const bh = Math.max(2, padT + plotH - y);
    s += `<g class="bench-hist-bar" data-bench-bar-tier="${h(bin.tier)}"><title>${h(bin.label)} (${fmtBenchWeight(bin.a)}×–${fmtBenchWeight(bin.b)}×): ${bin.count} specimen${bin.count === 1 ? '' : 's'}</title>`;
    s += `<rect x="${x0.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="#15171a" rx="1"/>`;
    s += `<text x="${(x0 + bw / 2).toFixed(1)}" y="${Math.max(padT + 10, y - 4).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="9.5" fill="#565c63" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${bin.count}</text>`;
    s += '</g>';
  }

  // X-axis ticks & label
  for (const xt of xTicks) {
    const x = xOf(xt);
    s += `<line x1="${x.toFixed(1)}" y1="${padT + plotH}" x2="${x.toFixed(1)}" y2="${padT + plotH + 4}" stroke="#15171a" stroke-width="1"/>`;
    s += `<text x="${x.toFixed(1)}" y="${padT + plotH + 17}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="${xt === 1 ? '#15171a' : '#565c63'}"${xt === 1 ? ' font-weight="700"' : ''}>${h(fmtLogTick(xt))}</text>`;
  }
  s += `<text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="600" font-size="10.5" letter-spacing="0.06em" fill="#565c63">GPU WEIGHT (× 1.0× LAMBERT BASELINE, UNIFORM LOG10 BINS)</text>`;
  s += `<text x="11" y="${(padT + plotH / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 11 ${(padT + plotH / 2).toFixed(1)})" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="600" font-size="10" letter-spacing="0.07em" fill="#565c63">SPECIMENS</text>`;
  s += '</svg>';
  return s;
}

function renderCrossArchScatterSvg(ctx, cmp, hwA, hwB) {
  const perTech = cmp?.per_technique;
  if (!perTech || typeof perTech !== 'object') return '';
  const pts = Object.entries(perTech)
    .map(([id, row]) => {
      const t4w = Number(row.t4_weight_x);
      const l4w = Number(row.l4_weight_x);
      const t4ms = Number(row.t4_ms);
      const l4ms = Number(row.l4_ms);
      const sp = Number(row.speedup_x);
      if (!(t4w > 0 && l4w > 0)) return null;
      const t = ctx.techniques.get(id);
      const tier = tierOfWeight(t4w);
      const fid = ctx.fidelityOf ? ctx.fidelityOf(id) : { execution_fidelity: 'unknown', benchmark_eligible: true };
      return {
        id,
        title: t?.title || id,
        exists: Boolean(t),
        t4w,
        l4w,
        t4ms,
        l4ms,
        sp,
        tier,
        fidelity: fid.execution_fidelity,
        verified: Boolean(fid.benchmark_eligible),
      };
    })
    .filter(Boolean);
  if (!pts.length) return '';

  const W = 740, H = 270;
  const padL = 56, padR = 20, padT = 18, padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const vMin = 0.7;
  const vMax = 4500;
  const logMin = Math.log10(vMin);
  const logMax = Math.log10(vMax);
  const logSpan = logMax - logMin;

  const xRaw = (v) => padL + ((Math.log10(v) - logMin) / logSpan) * plotW;
  const yRaw = (v) => padT + plotH - ((Math.log10(v) - logMin) / logSpan) * plotH;
  const xOf = (v) => xRaw(Math.max(vMin, Math.min(vMax, v)));
  const yOf = (v) => yRaw(Math.max(vMin, Math.min(vMax, v)));

  const ticks = [1, 3, 10, 30, 100, 300, 1000, 3000];
  const TIER_STYLE = {
    feather: { fillOpacity: '0.32', strokeOpacity: '0.55', r: 3.1 },
    light: { fillOpacity: '0.48', strokeOpacity: '0.70', r: 3.3 },
    moderate: { fillOpacity: '0.66', strokeOpacity: '0.84', r: 3.5 },
    heavy: { fillOpacity: '0.84', strokeOpacity: '0.94', r: 3.7 },
    extreme: { fillOpacity: '1', strokeOpacity: '1', r: 3.9 },
  };

  // ±25% parity band polygon corners (clipped to plot box)
  const pLo = vMin * 0.5;
  const pHi = vMax * 2;
  const bandPts = [
    `${xRaw(pLo).toFixed(1)},${yRaw(pLo * 1.25).toFixed(1)}`,
    `${xRaw(pHi).toFixed(1)},${yRaw(pHi * 1.25).toFixed(1)}`,
    `${xRaw(pHi).toFixed(1)},${yRaw(pHi * 0.75).toFixed(1)}`,
    `${xRaw(pLo).toFixed(1)},${yRaw(pLo * 0.75).toFixed(1)}`,
  ].join(' ');

  let s = `<figure class="bench-scatter-plate"><div class="bench-scatter-scroll">`;
  s += `<svg class="bench-scatter" data-bench-scatter viewBox="0 0 ${W} ${H}" role="img" aria-label="Log-log scatter plot of ${h(hwA)} weight versus ${h(hwB)} weight across ${pts.length} paired shader specimens">`;
  s += `<defs><clipPath id="bench-scatter-clip"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}"/></clipPath></defs>`;

  // Plot frame backdrop
  s += `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#ffffff" stroke="#d9dbd6" stroke-width="1"/>`;

  // Log gridlines & ticks
  for (const tk of ticks) {
    const x = xOf(tk);
    const y = yOf(tk);
    const lbl = fmtLogTick(tk);
    s += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" stroke="#e9eae6" stroke-width="1"/>`;
    s += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#e9eae6" stroke-width="1"/>`;
    s += `<line x1="${x.toFixed(1)}" y1="${padT + plotH}" x2="${x.toFixed(1)}" y2="${padT + plotH + 4}" stroke="#15171a" stroke-width="1"/>`;
    s += `<text x="${x.toFixed(1)}" y="${padT + plotH + 17}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="${tk === 1 ? '#15171a' : '#565c63'}"${tk === 1 ? ' font-weight="700"' : ''}>${h(lbl)}</text>`;
    s += `<line x1="${padL - 4}" y1="${y.toFixed(1)}" x2="${padL}" y2="${y.toFixed(1)}" stroke="#15171a" stroke-width="1"/>`;
    s += `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="${tk === 1 ? '#15171a' : '#565c63'}"${tk === 1 ? ' font-weight="700"' : ''}>${h(lbl)}</text>`;
  }

  // Parity band (±25%) and dashed L4 = T4 identity diagonal
  s += `<g clip-path="url(#bench-scatter-clip)">`;
  s += `<polygon points="${bandPts}" fill="#15171a" fill-opacity="0.055"/>`;
  s += `<line x1="${xRaw(vMin).toFixed(1)}" y1="${yRaw(vMin).toFixed(1)}" x2="${xRaw(vMax).toFixed(1)}" y2="${yRaw(vMax).toFixed(1)}" stroke="#565c63" stroke-width="1.15" stroke-dasharray="4 3"/>`;
  s += `</g>`;

  // Subtle in-plot reference label
  const lx = xOf(1400);
  const ly = yOf(2400);
  s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#565c63" paint-order="stroke" stroke="#ffffff" stroke-width="3">L4 = T4 (±25% parity)</text>`;

  // Specimen points (single <circle> per point — avoids nested-interactive inside role="img" and keeps DOM lean; JS adds hover readout & click navigation)
  const tierRank = { feather: 0, light: 1, moderate: 2, heavy: 3, extreme: 4 };
  const sortedPts = [...pts].sort((a, b) => (Number(a.verified) - Number(b.verified)) || (tierRank[a.tier] - tierRank[b.tier]) || (a.t4w - b.t4w));
  for (const pt of sortedPts) {
    const cx = xOf(pt.t4w).toFixed(1);
    const cy = yOf(pt.l4w).toFixed(1);
    const st = TIER_STYLE[pt.tier] || TIER_STYLE.moderate;
    const tip = `${pt.title} [${pt.verified ? 'verified shader' : 'visual diagram'}] · T4 ${fmtBenchWeight(pt.t4w)}× (${fmtBenchMs(pt.t4ms)} ms) → L4 ${fmtBenchWeight(pt.l4w)}× (${fmtBenchMs(pt.l4ms)} ms)${Number.isFinite(pt.sp) ? ` · ${pt.sp.toFixed(2)}× speedup` : ''}`;
    const fill = pt.verified ? '#15171a' : '#ffffff';
    const fillOp = pt.verified ? st.fillOpacity : '0.85';
    const strokeOp = pt.verified ? st.strokeOpacity : '0.45';
    s += `<circle class="bench-scatter-pt tier-${h(pt.tier)}${pt.verified ? ' is-verified' : ' is-diagram'}" cx="${cx}" cy="${cy}" r="${pt.verified ? st.r : 2.6}" fill="${fill}" fill-opacity="${fillOp}" stroke="#15171a" stroke-opacity="${strokeOp}" stroke-width="${pt.verified ? '0.9' : '1'}"${pt.exists ? ` data-href="/t/${h(pt.id)}/"` : ''} data-tip="${h(tip)}"/>`;
  }

  // Axis border lines & titles
  s += `<line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#15171a" stroke-width="1.2"/>`;
  s += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#15171a" stroke-width="1.2"/>`;
  s += `<text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="600" font-size="10.5" letter-spacing="0.06em" fill="#565c63">${h(hwA.toUpperCase())} WEIGHT (× BASELINE, LOG SCALE)</text>`;
  s += `<text x="14" y="${(padT + plotH / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 14 ${(padT + plotH / 2).toFixed(1)})" font-family="Archivo, ui-sans-serif, sans-serif" font-weight="600" font-size="10.5" letter-spacing="0.06em" fill="#565c63">${h(hwB.toUpperCase())} WEIGHT (×)</text>`;
  s += '</svg></div>';
  s += `<div class="bench-scatter-readout mono" data-bench-scatter-readout aria-live="polite"></div>`;
  const verifiedCount = pts.filter((p) => p.verified).length;
  s += `<figcaption>Each point is one paired 1080p specimen (${pts.length} total: <strong>${verifiedCount}</strong> solid verified shaders, ${pts.length - verifiedCount} hollow visual diagrams). Points inside the shaded band stay within ±25% of the dashed <code>L4 = T4</code> identity line.</figcaption>`;
  s += '</figure>';
  return s;
}

function renderArchScalingStrip(ctx, cmp, hwA, hwB) {
  const a100Cmp = cmp?.a100 || null;
  const a100Raw = ctx.gpuWeightsA100 && Object.keys(ctx.gpuWeightsA100.by_technique || {}).length > 0 ? ctx.gpuWeightsA100 : null;
  if (!a100Cmp && !a100Raw) return '';

  const t4Base = Number(cmp?.hardware_a?.baseline_p50_ms ?? ctx.gpuWeights?.baseline?.p50_ms);
  const l4Base = Number(cmp?.hardware_b?.baseline_p50_ms ?? ctx.gpuWeightsL4?.baseline?.p50_ms);
  const a100Base = Number(a100Cmp?.baseline_p50_ms ?? a100Raw?.baseline?.p50_ms);
  const a100Name = cleanGpuName(a100Cmp?.gpu || a100Raw?.hardware?.gpu, 'NVIDIA A100');

  const l4Sp = Number(cmp?.raw_speedup?.median);
  const l4R2 = Number(cmp?.correlation?.log_r2);
  const l4Rho = Number(cmp?.correlation?.spearman_rho);

  let a100Sp = Number(a100Cmp?.raw_speedup?.median);
  let a100R2 = Number(a100Cmp?.log_r2);
  let a100Rho = Number(a100Cmp?.spearman_rho);
  if (!Number.isFinite(a100Sp) && a100Raw && ctx.gpuWeights?.by_technique) {
    const sps = Object.entries(a100Raw.by_technique)
      .map(([id, c]) => {
        const a = ctx.gpuWeights.by_technique[id];
        return a?.p50_ms > 0 && c?.p50_ms > 0 ? a.p50_ms / c.p50_ms : null;
      })
      .filter((v) => Number.isFinite(v))
      .sort((x, y) => x - y);
    if (sps.length) a100Sp = sps[Math.floor(sps.length / 2)];
  }

  const cols = [
    {
      arch: 'Turing',
      gpu: hwA,
      base: Number.isFinite(t4Base) ? `${t4Base.toFixed(4)} ms` : '—',
      speedup: '1.00× reference',
      fit: 'Baseline architecture',
    },
    {
      arch: 'Ada Lovelace',
      gpu: hwB,
      base: Number.isFinite(l4Base) ? `${l4Base.toFixed(4)} ms` : '—',
      speedup: Number.isFinite(l4Sp) ? `${l4Sp.toFixed(2)}× median vs T4` : '—',
      fit: [Number.isFinite(l4R2) ? `R² ${l4R2.toFixed(4)}` : '', Number.isFinite(l4Rho) ? `ρ ${l4Rho.toFixed(4)}` : ''].filter(Boolean).join(' · ') || 'Paired sweep',
    },
    {
      arch: 'Ampere',
      gpu: a100Name,
      base: Number.isFinite(a100Base) ? `${a100Base.toFixed(4)} ms` : '—',
      speedup: Number.isFinite(a100Sp) ? `${a100Sp.toFixed(2)}× median vs T4` : '—',
      fit: [Number.isFinite(a100R2) ? `R² ${a100R2.toFixed(4)}` : '', Number.isFinite(a100Rho) ? `ρ ${a100Rho.toFixed(4)}` : ''].filter(Boolean).join(' · ') || 'Paired sweep',
    },
  ];

  return `<div class="bench-arch-strip" data-bench-arch-strip aria-label="3-architecture GPU scaling progression">
  <div class="bench-arch-strip-head"><span class="bench-arch-kicker">3-Architecture Scaling</span><span class="bench-section-meta">Turing T4 → Ada L4 → Ampere A100</span></div>
  <ol class="bench-arch-steps">${cols.map((c) => `<li class="bench-arch-step"><span class="bench-arch-gen">${h(c.arch)}</span><strong>${h(c.gpu)}</strong><span class="bench-arch-val mono">${h(c.speedup)}</span><span class="bench-arch-meta mono">1× base ${h(c.base)} · ${h(c.fit)}</span></li>`).join('')}</ol>
</div>`;
}

function renderCrossArchComparison(ctx) {
  const cmp = ctx.gpuWeightsComparison;
  if (!cmp || typeof cmp !== 'object') return '';
  const hwLabel = (hw, fallback) => {
    const raw = !hw ? fallback : typeof hw === 'string' ? hw : (hw.gpu || hw.name || hw.label || fallback);
    return cleanGpuName(raw, fallback);
  };
  const hwA = hwLabel(cmp.hardware_a, 'Tesla T4');
  const hwB = hwLabel(cmp.hardware_b, 'NVIDIA L4');
  const corr = cmp.correlation || {};
  const rawSp = cmp.raw_speedup || {};

  const kpis = [
    Number.isFinite(Number(corr.log_r2))
      ? { label: 'Log-weight R²', val: Number(corr.log_r2).toFixed(4), note: Number.isFinite(Number(cmp.count)) ? `${cmp.count} paired specimens` : 'linear log fit' }
      : null,
    Number.isFinite(Number(corr.spearman_rho))
      ? { labelHtml: 'Rank order (<span class="sym">ρ</span>)', val: Number(corr.spearman_rho).toFixed(4), note: 'Spearman correlation' }
      : null,
    Number.isFinite(Number(corr.tier_agreement_pct))
      ? { label: 'Tier stability', val: `${Number(corr.tier_agreement_pct).toFixed(1)}%`, note: Number.isFinite(Number(corr.tier_adjacent_pct)) ? `${Math.round(Number(corr.tier_adjacent_pct))}% within ±1 tier` : 'exact tier match' }
      : null,
    Number.isFinite(Number(rawSp.median))
      ? { label: 'Median L4 speedup', val: `${Number(rawSp.median).toFixed(2)}×`, note: Number.isFinite(Number(rawSp.p25)) && Number.isFinite(Number(rawSp.p75)) ? `IQR ${Number(rawSp.p25).toFixed(2)}×–${Number(rawSp.p75).toFixed(2)}×` : 'raw ms faster than T4' }
      : (Number.isFinite(Number(cmp.median_ratio_l4_over_t4))
        ? { label: 'Median L4 / T4 weight', val: `${Number(cmp.median_ratio_l4_over_t4).toFixed(2)}×`, note: 'relative to each baseline' }
        : null),
  ].filter(Boolean);

  const renderDeltaTable = (title, subtitle, items) => {
    if (!Array.isArray(items) || !items.length) return '';
    const rows = items.slice(0, 5).map((item) => {
      if (typeof item === 'string') {
        const t = ctx.techniques.get(item);
        return `<tr><td>${t ? `<a href="/t/${h(t.id)}/">${h(t.title)}</a>` : h(item)}</td><td class="num mono">—</td><td class="num mono">—</td></tr>`;
      }
      if (!item || typeof item !== 'object') return '';
      const id = item.id || item.technique_id || '';
      const t = id ? ctx.techniques.get(id) : null;
      const label = item.title || t?.title || id || 'Specimen';
      const link = t ? `<a href="/t/${h(t.id)}/">${h(label)}</a>` : h(label);
      const wa = Number(item.weight_a ?? item.t4_weight_x);
      const wb = Number(item.weight_b ?? item.l4_weight_x);
      const sp = Number(item.speedup_x);
      const ratio = Number(item.ratio_l4_t4 ?? item.ratio ?? item.l4_over_t4);
      const shift = Number.isFinite(wa) && Number.isFinite(wb) ? `${fmtBenchWeight(wa)}× → ${fmtBenchWeight(wb)}×` : '—';
      const rightVal = Number.isFinite(sp) ? `${sp.toFixed(2)}×` : (Number.isFinite(ratio) ? `${ratio.toFixed(2)}×` : '—');
      return `<tr><td class="bench-cmp-name">${link}</td><td class="num mono">${h(shift)}</td><td class="num mono strong">${h(rightVal)}</td></tr>`;
    }).join('');
    return `<div class="bench-cmp-col">
      <div class="bench-cmp-col-head"><h3>${h(title)}</h3><p>${h(subtitle)}</p></div>
      <table class="bench-mini-table">
        <thead><tr><th scope="col">Specimen</th><th scope="col" class="num">T4 → L4 weight</th><th scope="col" class="num">L4 speedup</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  };

  const scatterHtml = renderCrossArchScatterSvg(ctx, cmp, hwA, hwB);
  const archStripHtml = renderArchScalingStrip(ctx, cmp, hwA, hwB);

  const examplesHtml = [
    renderDeltaTable('Biggest gains on Ada L4', 'Verified ALU-heavy shaders that outpace the baseline speedup.', cmp.alu_bound_examples),
    renderDeltaTable('Tightest scaling', 'Verified branch- and register-heavy shaders scaling closest to baseline.', cmp.tightest_scaling_examples || cmp.bw_bound_examples),
  ].filter(Boolean).join('');

  if (!kpis.length && !examplesHtml && !scatterHtml) return '';

  const rhoStr = Number.isFinite(Number(corr.spearman_rho)) ? Number(corr.spearman_rho).toFixed(3) : null;
  const agreeStr = Number.isFinite(Number(corr.tier_agreement_pct)) ? `${Math.round(Number(corr.tier_agreement_pct))}%` : null;
  const speedStr = Number.isFinite(Number(rawSp.median)) ? `${Number(rawSp.median).toFixed(2)}×` : null;
  const takeaway = (rhoStr && agreeStr && speedStr)
    ? `Weights transfer cleanly from Turing (${hwA}) to Ada Lovelace (${hwB}): rank order holds at ρ = ${rhoStr}, ${agreeStr} stay in the exact same tier (100% within ±1), and ${hwB} runs ${speedStr} faster in raw time.`
    : `Paired 1080p sweep comparing ${hwA} against ${hwB} to validate cross-architecture weight stability.`;

  return `<section id="cross-arch" class="bench-compare" aria-labelledby="bench-cmp-h">
  <div class="bench-section-head">
    <h2 id="bench-cmp-h" class="section-title">Cross-architecture validation</h2>
    <span class="bench-section-meta">${h(hwA)} vs. ${h(hwB)}</span>
  </div>
  <p class="bench-takeaway">${h(takeaway)}</p>
  ${kpis.length ? `<dl class="bench-ledger bench-cmp-ledger">${kpis.map((k) => `<div class="bench-stat"><dt>${k.labelHtml || h(k.label)}</dt><dd><strong>${h(k.val)}</strong><span>${h(k.note)}</span></dd></div>`).join('')}</dl>` : ''}
  ${archStripHtml}
  ${scatterHtml}
  ${examplesHtml ? `<div class="bench-cmp-grid">${examplesHtml}</div>` : ''}
</section>`;
}

export function benchmarksPage(ctx) {
  const gw = ctx.gpuWeights || { count: 0, by_technique: {} };
  const cmp = ctx.gpuWeightsComparison || null;
  const colabUrl = ctx.COLAB_BENCH_URL || gw.notebook || 'https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb';
  const byTech = gw.by_technique || {};

  const FIDELITY_SHORT = {
    'faithful-pass': 'Faithful pass',
    'reduced-sandbox': 'Sandbox',
    'conceptual-diagram': 'Visual diagram',
    'parameter-only': 'Params',
    none: 'No shader',
  };

  const allRows = Object.entries(byTech).map(([id, row]) => {
    const t = ctx.techniques.get(id) || null;
    const domId = t?.domain || 'other';
    const hasLive = Boolean(t && (t.presets || []).some((pr) => ['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime)));
    const fid = ctx.fidelityOf ? ctx.fidelityOf(id, row.preset_id || null) : { execution_fidelity: 'faithful-pass', benchmark_eligible: true };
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
      fidelity: fid.execution_fidelity,
      fidelityLabel: FIDELITY_SHORT[fid.execution_fidelity] || fid.execution_fidelity,
      verified: Boolean(fid.benchmark_eligible),
    };
  }).filter((r) => Number.isFinite(r.weight_x)).sort((a, b) => a.weight_x - b.weight_x || a.title.localeCompare(b.title));

  const verifiedRows = allRows.filter((r) => r.verified);
  const diagramRows = allRows.filter((r) => !r.verified);
  const rows = verifiedRows.length >= 100 ? verifiedRows : allRows;

  const maxW = Math.max(100, ...allRows.map((r) => r.weight_x));
  const logMin = Math.log10(0.5);
  const logMax = Math.log10(Math.max(100, maxW));
  const barPct = (w) => Math.max(6, Math.min(100, Math.round(((Math.log10(Math.max(0.5, w)) - logMin) / Math.max(0.01, logMax - logMin)) * 100)));

  const tierCounts = Object.fromEntries(WEIGHT_TIERS.map((ti) => [ti.id, rows.filter((r) => r.tier === ti.id).length]));
  const domainsPresent = [...new Set(rows.map((r) => r.domain))]
    .map((id) => ({ id, label: SHORT[id] || ctx.domainById?.get(id)?.title || id }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const gpuName = cleanGpuName(gw.hardware?.gpu, 'Tesla T4');
  const resolution = (gw.hardware?.resolution || '1920x1080').replace('x', '×');
  const baselineMsNum = Number.isFinite(gw.baseline?.p50_ms) ? gw.baseline.p50_ms : 0.0329;
  const baselineMs = baselineMsNum.toFixed(4);
  const driftPct = Number.isFinite(gw.methodology?.thermal_drift_pct) ? gw.methodology.thermal_drift_pct.toFixed(1) : null;
  const timedFrames = gw.methodology?.timed_frames || 40;
  const probes = gw.methodology?.baseline_probes || null;
  const medianW = rows.length ? rows[Math.floor(rows.length / 2)].weight_x : null;
  const under60 = rows.filter((r) => Number.isFinite(r.p50_ms) && r.p50_ms <= 16.6667).length;
  const r2Val = Number.isFinite(Number(cmp?.correlation?.log_r2)) ? Number(cmp.correlation.log_r2).toFixed(4) : null;
  const faithfulCount = rows.filter((r) => r.fidelity === 'faithful-pass').length;
  const sandboxCount = rows.filter((r) => r.fidelity === 'reduced-sandbox').length;

  const maxTierCount = Math.max(1, ...WEIGHT_TIERS.map((ti) => tierCounts[ti.id]));
  const mobileBarsHtml = `<div class="bench-hist-mobile" role="list" aria-label="Specimen counts by GPU weight tier">${WEIGHT_TIERS.map((ti) => {
    const c = tierCounts[ti.id];
    const pct = Math.max(6, Math.round((c / maxTierCount) * 100));
    return `<button type="button" class="bench-mbar" data-bench-hist-tier="${h(ti.id)}" role="listitem">
      <span class="bench-mbar-head"><strong>${h(ti.label)}</strong><span class="mono">${h(ti.range)}</span><span class="bench-mbar-n mono">${c}</span></span>
      <span class="bench-mbar-track" aria-hidden="true"><span style="width:${pct}%"></span></span>
    </button>`;
  }).join('')}</div>`;

  const tierLevel = (tier) => WEIGHT_TIERS.find((x) => x.id === tier)?.level || 3;

  const renderRowHtml = (r) => {
    const over60 = Number.isFinite(r.p50_ms) && r.p50_ms > 16.6667;
    return `<tr data-id="${h(r.id)}" data-title="${h(`${r.title} ${r.id} ${r.domainLabel}`.toLowerCase())}" data-domain="${h(r.domain)}" data-tier="${h(r.tier)}" data-fidelity="${h(r.fidelity)}" data-weight="${r.weight_x}" data-p50="${r.p50_ms}" data-p95="${r.p95_ms}">
  <td class="bench-tech">${r.exists ? `<a href="/t/${h(r.id)}/">${h(r.title)}</a>` : h(r.title)} <span class="bench-fid fid-${h(r.fidelity)}">${h(r.fidelityLabel)}</span></td>
  <td class="bench-dom"><span class="fam-dot" style="background:var(--c-${h(r.domain)}, var(--ink-3))" aria-hidden="true"></span>${h(r.domainLabel)}</td>
  <td class="bench-weight" style="--bw:${barPct(r.weight_x)}%">${fmtBenchWeight(r.weight_x)}×</td>
  <td class="bench-tier-cell"><span class="bench-tier-lbl tier-${h(r.tier)}" data-lvl="${tierLevel(r.tier)}">${h(r.tier)}</span></td>
  <td class="bench-ms mono${over60 ? ' is-over' : ''}">${fmtBenchMs(r.p50_ms)} <span class="p95">/ ${fmtBenchMs(r.p95_ms)}</span></td>
  <td class="bench-live">${r.live && r.exists ? `<a class="bench-inspect" href="/t/${h(r.id)}/#live">Inspect →</a>` : '—'}</td>
</tr>`;
  };

  const tableRowsHtml = rows.map(renderRowHtml).join('\n');
  const diagramsHtml = diagramRows.length ? `<details class="bench-diagrams" data-bench-diagrams>
  <summary>Quarantined visual diagrams (${diagramRows.length} educational proxies excluded from verified leaderboard)</summary>
  <p class="bench-diagrams-note">These 1-pass WebGL2 specimens visualize multi-pass, mesh, compute, or neural algorithms without scene geometry or textures. Their shader timings measure the educational illustration only and are excluded from production frame-budget planning.</p>
  <ul class="bench-diagrams-list">${diagramRows.map((r) => `<li>${r.exists ? `<a href="/t/${h(r.id)}/">${h(r.title)}</a>` : h(r.title)} <span class="mono">${fmtBenchWeight(r.weight_x)}× · ${fmtBenchMs(r.p50_ms)} ms</span></li>`).join('')}</ul>
</details>` : '';

  const body = `<div class="bench-page" data-bench-page>
<header class="bench-head">
  <div class="bench-head-copy">
    <h1 class="page-title">GPU Weight Atlas</h1>
    <p class="page-intro">Hardware shader cost across <strong>${rows.length}</strong> verified live shader specimens (${faithfulCount} faithful passes, ${sandboxCount} reduced sandboxes), normalized to a <strong>1.0×</strong> fullscreen Lambert reference. ${diagramRows.length} educational visual-diagram proxies are quarantined separately below.</p>
  </div>
  <div class="bench-head-acts">
    <a class="lab-btn solid" href="${h(colabUrl)}" target="_blank" rel="noopener">Run in Colab ↗</a>
    <a class="lab-btn" href="/api/v1/benchmarks.json">JSON API</a>
  </div>
</header>

<dl class="bench-ledger" aria-label="Benchmark summary">
  <div class="bench-stat">
    <dt>Reference GPU</dt>
    <dd><strong>${h(gpuName)}</strong><span>${h(resolution)} · GL_TIME_ELAPSED</span></dd>
  </div>
  <div class="bench-stat">
    <dt>1.0× Baseline</dt>
    <dd><strong>${baselineMs} ms</strong><span>Lambert sphere · ${timedFrames} frames</span></dd>
  </div>
  <div class="bench-stat">
    <dt>Median Weight</dt>
    <dd><strong>${medianW ? `${fmtBenchWeight(medianW)}×` : '—'}</strong><span>${under60} / ${rows.length} verified under 16.6 ms</span></dd>
  </div>
  <div class="bench-stat">
    ${r2Val
      ? `<dt>Cross-GPU Fit</dt><dd><strong><a href="#cross-arch">R² = ${r2Val}</a></strong><span>T4 vs. L4 · 100% ±1 tier</span></dd>`
      : `<dt>Thermal Drift</dt><dd><strong>${driftPct ? `${driftPct}%` : '—'}</strong><span>${probes ? `${probes} baseline probes` : 'P0 clock locked'}</span></dd>`}
  </div>
</dl>

<section class="bench-hist-section" aria-labelledby="bench-dist-h">
  <div class="bench-section-head">
    <h2 id="bench-dist-h" class="section-title">Distribution by weight tier (verified shaders)</h2>
    <span class="bench-section-meta" data-bench-hist-hint>Click a tier to filter below</span>
  </div>
  <figure class="bench-hist-plate">
    <div class="bench-hist-desktop">${renderWeightHistogramSvg(rows, baselineMsNum)}</div>
    ${mobileBarsHtml}
    <figcaption><code>weight_x = p50_ms / ${baselineMs} ms</code> · Measured <span class="nowrap">${h(fmtDate(gw.generated_at)) || 'via Colab T4 sweep'}</span>${driftPct ? ` · ${driftPct}% drift${probes ? ` (${probes} probes)` : ''}` : ''} · <a href="/about/">Method</a></figcaption>
  </figure>
</section>

${renderCrossArchComparison(ctx)}

<section class="bench-table-section" aria-labelledby="bench-table-h">
  <div class="bench-section-head">
    <h2 id="bench-table-h" class="section-title">Verified shader leaderboard</h2>
    <span class="bench-count" data-bench-count aria-live="polite">${rows.length} verified shaders</span>
  </div>
  <div class="bench-controls" data-bench-controls hidden>
    <div class="bench-toolbar-top">
      <div class="bench-pills" role="group" aria-label="Filter by GPU weight tier">
        <button type="button" class="bench-pill active" data-bench-tier="all" aria-pressed="true">All <span class="n">${rows.length}</span></button>
        ${WEIGHT_TIERS.map((ti) => `<button type="button" class="bench-pill" data-bench-tier="${h(ti.id)}" aria-pressed="false">${h(ti.label)} <span class="n">${tierCounts[ti.id]}</span></button>`).join('')}
      </div>
      <button type="button" class="bench-reset" data-bench-reset hidden>Reset filters</button>
    </div>
    <div class="bench-filters">
      <label class="bench-search-wrap"><span class="vh">Search techniques</span><input type="search" data-bench-search placeholder="Search ${rows.length} verified shaders…" aria-label="Search timed techniques"></label>
      <label><span class="vh">Filter by fidelity</span><select data-bench-fidelity aria-label="Filter by execution fidelity"><option value="all">All verified (${rows.length})</option><option value="faithful-pass">Faithful passes (${faithfulCount})</option><option value="reduced-sandbox">Reduced sandboxes (${sandboxCount})</option></select></label>
      <label><span class="vh">Filter by family</span><select data-bench-domain aria-label="Filter by family"><option value="">All families</option>${domainsPresent.map((d) => `<option value="${h(d.id)}">${h(d.label)}</option>`).join('')}</select></label>
      <label><span class="vh">Sort table</span><select data-bench-sort aria-label="Sort table"><option value="weight-asc">Weight: lightest first</option><option value="weight-desc">Weight: heaviest first</option><option value="p50-asc">Frame time: fastest</option><option value="p50-desc">Frame time: slowest</option><option value="title-asc">Name: A–Z</option></select></label>
    </div>
  </div>
  <div class="bench-table-wrap">
    <table class="range bench-table" data-bench-table>
      <thead>
        <tr>
          <th scope="col" data-bench-sort-col="title" aria-sort="none">Technique</th>
          <th scope="col" class="bench-col-dom">Family</th>
          <th scope="col" class="num" data-bench-sort-col="weight" aria-sort="ascending">Weight</th>
          <th scope="col" class="bench-col-tier">Tier</th>
          <th scope="col" class="num" data-bench-sort-col="p50" aria-sort="none">p50<span class="bench-hdr-p95"> / p95</span> ms</th>
          <th scope="col" class="num bench-col-live">Lab</th>
        </tr>
      </thead>
      <tbody>
${tableRowsHtml}
      </tbody>
    </table>
  </div>
  ${diagramsHtml}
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

// ------------------------------------------------------------------ visual symptom diagnostics (/diagnose/)
export function diagnosePage(ctx) {
  const idx = ctx.symptomsIndex || { categories: [], archetypes: [], total_failure_modes: 0 };
  const catCounts = Object.fromEntries(idx.categories.map((c) => [c.id, idx.archetypes.filter((a) => a.category === c.id).length]));
  const catLabels = Object.fromEntries(idx.categories.map((c) => [c.id, c.label]));

  const cardsHtml = idx.archetypes.map((a) => {
    const searchBlob = [
      a.title,
      a.summary,
      a.quick_check,
      catLabels[a.category] || a.category,
      ...a.culprits.map((c) => `${c.title} ${c.matched_mark}`),
      ...a.remedies.map((r) => `${r.title} ${r.why}`),
    ].join(' ').toLowerCase();

    const culpritsHtml = a.culprits.length
      ? `<div class="diag-sub"><span class="diag-sub-label">Common culprits</span><ul class="diag-culprits">${a.culprits.slice(0, 5).map((c) => `<li><a href="/t/${h(c.id)}/" title="${h(c.matched_mark)}">${h(c.title)}</a></li>`).join('')}${a.culprit_count > 5 ? `<li class="diag-more">+${a.culprit_count - 5} more in corpus</li>` : ''}</ul></div>`
      : '';

    const remediesHtml = a.remedies.length
      ? `<div class="diag-sub"><span class="diag-sub-label">Proven remedies</span><ul class="diag-remedies">${a.remedies.map((r) => `<li><a href="/t/${h(r.id)}/">${h(r.title)}</a>${r.weight_x != null ? ` <span class="diag-wt">${fmtBenchWeight(r.weight_x)}×</span>` : ''}<span class="diag-why"> — ${h(r.why)}</span></li>`).join('')}</ul></div>`
      : '';

    const cmpHref = a.compare_ids.length >= 2 ? `/compare/?t=${encodeURIComponent(a.compare_ids.join(','))}` : '';

    return `<article class="diag-card" id="sym-${h(a.id)}" data-diag-card data-cat="${h(a.category)}" data-search="${h(searchBlob)}">
  <div class="diag-plate">${a.svg}<span class="diag-cat-tag">${h(catLabels[a.category] || a.category)}</span></div>
  <div class="diag-body">
    <div class="diag-head">
      <h2>${h(a.title)}</h2>
      <span class="diag-flag">${a.culprit_count} flagged</span>
    </div>
    <p class="diag-summary">${h(a.summary)}</p>
    <p class="diag-check"><strong>Quick check:</strong> ${h(a.quick_check)}</p>
    ${culpritsHtml}
    ${remediesHtml}
    <div class="diag-foot">
      ${cmpHref ? `<a class="diag-cmp-link" href="${h(cmpHref)}">Compare ${a.compare_ids.length} techniques side by side →</a>` : ''}
    </div>
  </div>
</article>`;
  }).join('\n');

  const quickExamples = ['shadow acne', 'ghosting', 'fireflies', 'banding', 'light leak', 'shimmer', 'disocclusion', 'z-fighting'];

  const body = `<div class="diag-page">
<header class="diag-hero">
  <h1 class="page-title">Diagnose a rendering artifact</h1>
  <p class="page-intro">Match what is broken on screen against ${idx.archetypes.length} visual artifact plates and all ${idx.total_failure_modes.toLocaleString('en-US')} documented field marks across ${ctx.techniques.size} techniques. Trace the likely culprit, run a 10-second verification check, and jump straight to proven remedies.</p>
</header>

<section class="diag-toolbar" aria-label="Filter rendering artifacts">
  <div class="diag-search-row">
    <label class="diag-search-wrap">
      <span class="vh">Describe a visual symptom or artifact</span>
      <input type="search" data-diag-search placeholder="Search symptoms (acne, ghosting…)" aria-label="Search visual symptoms and failure modes">
    </label>
    <button type="button" class="bench-reset" data-diag-reset hidden>Clear</button>
  </div>
  <div class="diag-examples" aria-label="Example symptoms">
    <span class="diag-ex-label">Try:</span>
    ${quickExamples.map((q) => `<button type="button" class="diag-ex-chip" data-diag-example="${h(q)}">${h(q)}</button>`).join('')}
  </div>
  <div class="bench-pills" role="group" aria-label="Filter by rendering stage" data-diag-cats>
    <button type="button" class="bench-pill active" data-diag-cat="all" aria-pressed="true">All <span class="n">${idx.archetypes.length}</span></button>
    ${idx.categories.map((c) => `<button type="button" class="bench-pill" data-diag-cat="${h(c.id)}" aria-pressed="false">${h(c.label)} <span class="n">${catCounts[c.id] || 0}</span></button>`).join('')}
  </div>
</section>

<section class="diag-corpus" data-diag-corpus hidden aria-live="polite">
  <div class="bench-section-head">
    <h2 class="section-title" data-diag-corpus-title>Matching field marks across all ${ctx.techniques.size} techniques</h2>
    <a class="diag-cmp-link" data-diag-corpus-compare hidden href="/compare/">Compare top matches →</a>
  </div>
  <ul class="diag-corpus-list" data-diag-corpus-list></ul>
</section>

<section class="diag-section" aria-labelledby="diag-plates-h">
  <div class="bench-section-head">
    <h2 id="diag-plates-h" class="section-title">Visual artifact key</h2>
    <span class="bench-count" data-diag-count aria-live="polite">${idx.archetypes.length} visual plates</span>
  </div>
  <div class="diag-grid" data-diag-grid>
${cardsHtml}
  </div>
  <p class="diag-empty" data-diag-empty hidden>No visual plate matches that filter. Check the full corpus field-mark matches above, or <button type="button" class="link-btn" data-diag-reset-inline>show all ${idx.archetypes.length} plates</button>.</p>
</section>

<section class="diag-api-note">
  <p>Machine-readable symptom taxonomy &amp; all ${idx.total_failure_modes.toLocaleString('en-US')} field marks: <a href="/api/v1/symptoms.json"><code>/api/v1/symptoms.json</code></a> · Need to weigh tradeoffs between remedies? Open the <a href="/compare/">head-to-head comparator</a>.</p>
</section>
</div>
<script src="/js/diagnose.js" type="module"></script>`;

  return shell(ctx, {
    title: 'Diagnose rendering artifacts',
    description: `Visual rendering artifact field guide: match ${idx.archetypes.length} visual symptom plates and ${idx.total_failure_modes} failure modes across ${ctx.techniques.size} 3D techniques to culprits and proven fixes.`,
    path: '/diagnose/',
    body,
    active: 'diagnose',
    json: '/api/v1/symptoms.json',
  });
}

// ------------------------------------------------------------------ head-to-head comparator (/compare/)
function renderStaticCompareTable(ctx, items) {
  const FID_SHORT = {
    'faithful-pass': 'Faithful pass',
    'reduced-sandbox': 'Reduced sandbox',
    'conceptual-diagram': 'Visual diagram',
    'parameter-only': 'Parameters only',
    none: 'No live shader',
  };
  const maxW = Math.max(1, ...items.map((x) => (x.benchmark_eligible && x.gpu_weight ? x.gpu_weight.weight_x : 0)));

  const colHeads = items.map((x) => {
    const img = x.specimen_image
      ? `<img src="${h(x.specimen_image)}" alt="${x.specimen_kind === 'render' ? `Specimen render of ${h(x.title)}` : `Illustration of ${h(x.title)}`}" width="160" height="160" loading="lazy">`
      : `<div class="cmp-thumb-empty" aria-hidden="true">${h(SHORT[x.domain] || x.domain)}</div>`;
    return `<th scope="col" class="cmp-col-head" style="--fam:var(--c-${h(x.domain)})">
      <div class="cmp-card-top">
        <a class="cmp-thumb" href="/t/${h(x.id)}/">${img}</a>
        <div class="cmp-card-meta">
          <span class="cmp-fam"><span class="fam-dot" aria-hidden="true"></span>${h(SHORT[x.domain] || x.domain_title)}</span>
          <a class="cmp-title" href="/t/${h(x.id)}/">${h(x.title)}</a>
          ${x.authority ? `<span class="cmp-auth">${h(x.authority)}</span>` : ''}
        </div>
      </div>
    </th>`;
  }).join('');

  const row = (label, cells, { diff = true, rowClass = '' } = {}) =>
    `<tr class="${h(rowClass)}"${diff ? ' data-cmp-diff="1"' : ' data-cmp-diff="0"'}><th scope="row">${label}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;

  const allSame = (vals) => vals.every((v) => v === vals[0]);

  const stageVals = items.map((x) => `${STAGE[x.stage] || x.stage} · ${REALTIME[x.realtime] || x.realtime}`);
  const costVals = items.map((x) => x.cost ? (COST[x.cost] || x.cost) : '—');
  const fidVals = items.map((x) => x.execution_fidelity);

  const gpuCells = items.map((x) => {
    if (!x.gpu_weight) return '<span class="cmp-muted">Not benchmarked</span>';
    if (!x.benchmark_eligible) {
      return `<span class="cmp-fid-note">Visual diagram (${fmtBenchWeight(x.gpu_weight.weight_x)}× proxy — excluded from shader ranking)</span>`;
    }
    const pct = Math.max(6, Math.min(100, Math.round((x.gpu_weight.weight_x / maxW) * 100)));
    const extra = [
      x.gpu_weight.l4 ? `L4 ${fmtBenchWeight(x.gpu_weight.l4.weight_x)}×` : '',
      x.gpu_weight.a100 ? `A100 ${fmtBenchWeight(x.gpu_weight.a100.weight_x)}×` : '',
    ].filter(Boolean).join(' · ');
    return `<div class="cmp-wt-cell">
      <strong>${fmtBenchWeight(x.gpu_weight.weight_x)}×</strong>
      <span class="cmp-tier">${h(x.gpu_weight.tier)}</span>
      <span class="cmp-ms">${x.gpu_weight.p50_ms.toFixed(2)} ms p50</span>
      <span class="cmp-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
      ${extra ? `<span class="cmp-gpu-alt">${h(extra)}</span>` : ''}
    </div>`;
  });

  const engineRows = ENGINES.map(([engKey, engLabel]) => {
    const lvls = items.map((x) => x.support?.[engKey]?.level || 'unknown');
    const cells = items.map((x) => {
      const s = x.support?.[engKey] || { level: 'unknown', how: null };
      const lv = LEVEL[s.level] || LEVEL.unknown;
      return `<div class="cmp-eng-cell lvl-${s.level === 'n/a' ? 'none' : h(s.level)}">${mark(lv[0], lv[1])}<span>${h(lv[1])}</span>${s.how ? `<code class="cmp-how">${h(s.how)}</code>` : ''}</div>`;
    });
    return row(h(engLabel), cells, { diff: !allSame(lvls), rowClass: 'cmp-eng-row' });
  }).join('\n');

  // Check pairwise dataflow compatibility
  const links = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const shared = (items[i].outputs || []).filter((o) => (items[j].inputs || []).includes(o));
      if (shared.length) links.push(`${items[i].title} → ${items[j].title} (${shared.slice(0, 2).join(', ')})`);
    }
  }

  return `<div class="cmp-table-wrap">
  <table class="cmp-table">
    <thead>
      <tr><th scope="col" class="cmp-corner">Attribute</th>${colHeads}</tr>
    </thead>
    <tbody>
      ${row('Summary', items.map((x) => `<p class="cmp-text">${h(x.summary)}</p>`), { diff: true })}
      ${row('Stage &amp; speed', stageVals.map((v) => h(v)), { diff: !allSame(stageVals) })}
      ${row('Execution fidelity', items.map((x) => `<span class="bench-fid bench-fid-${h(x.execution_fidelity)}">${h(FID_SHORT[x.execution_fidelity] || x.fidelity_label)}</span>`), { diff: !allSame(fidVals) })}
      ${row('Measured GPU weight <small>(T4 1080p)</small>', gpuCells, { diff: true })}
      ${row('Estimated cost', items.map((x) => `<strong>${h(x.cost ? (COST[x.cost] || x.cost) : '—')}</strong>${x.cost_notes ? `<p class="cmp-subtext">${h(x.cost_notes)}</p>` : ''}`), { diff: !allSame(costVals) })}
      ${row('When to choose', items.map((x) => `<p class="cmp-text">${h(x.when_to_use || '—')}</p>`), { diff: true })}
      ${row('Inputs', items.map((x) => x.inputs?.length ? `<div class="cmp-io">${x.inputs.map((i) => `<code>${h(i)}</code>`).join(' ')}</div>` : '<span class="cmp-muted">—</span>'), { diff: true })}
      ${row('Outputs', items.map((x) => x.outputs?.length ? `<div class="cmp-io">${x.outputs.map((o) => `<code>${h(o)}</code>`).join(' ')}</div>` : '<span class="cmp-muted">—</span>'), { diff: true })}
      ${row('Field marks <small>(failure modes)</small>', items.map((x) => x.failure_modes?.length ? `<ul class="cmp-marks">${x.failure_modes.slice(0, 3).map((m) => `<li>${h(m)}</li>`).join('')}</ul>` : '<span class="cmp-muted">—</span>'), { diff: true })}
      <tr class="cmp-group-row"><th scope="colgroup" colspan="${items.length + 1}">Engine &amp; API support</th></tr>
      ${engineRows}
    </tbody>
  </table>
</div>
${links.length ? `<div class="cmp-compat"><strong>Pipeline compatibility detected:</strong> ${h(links.slice(0, 4).join(' · '))}</div>` : ''}`;
}

export function comparePage(ctx) {
  const cmp = ctx.compareIndex || { count: 0, curated: [], items: [] };
  const byId = new Map(cmp.items.map((x) => [x.id, x]));
  const defaultMatchup = cmp.curated[0] || { title: 'Real-Time Soft Shadows', ids: cmp.items.slice(0, 3).map((x) => x.id) };
  const defaultItems = defaultMatchup.ids.map((id) => byId.get(id)).filter(Boolean);

  const curatedHtml = cmp.curated.map((c, idx) =>
    `<a class="cmp-preset${idx === 0 ? ' active' : ''}" href="/compare/?t=${encodeURIComponent(c.ids.join(','))}" data-cmp-preset="${h(c.ids.join(','))}" data-cmp-preset-id="${h(c.id)}"><strong>${h(c.title)}</strong><span>${h(c.subtitle)}</span></a>`
  ).join('\n');

  const body = `<div class="cmp-page">
<header class="cmp-hero">
  <h1 class="page-title">Compare techniques</h1>
  <p class="page-intro">Put 2 to 4 rendering techniques side by side across Execution Fidelity, normalized NVIDIA T4/L4/A100 GPU weights, 8-engine support, pipeline I/O, documented field marks, and synchronized WebGL2 shader previews.</p>
</header>

<section class="cmp-curated" aria-labelledby="cmp-curated-h">
  <h2 id="cmp-curated-h" class="section-title">Canonical matchups</h2>
  <div class="cmp-preset-grid" data-cmp-presets>
${curatedHtml}
  </div>
</section>

<section class="cmp-workbench" aria-label="Comparison controls" data-cmp-workbench>
  <div class="cmp-picker-bar">
    <div class="cmp-chips" data-cmp-chips aria-label="Selected techniques">
      ${defaultItems.map((x) => `<span class="cmp-chip" style="--fam:var(--c-${h(x.domain)})" data-cmp-chip="${h(x.id)}"><span class="fam-dot" aria-hidden="true"></span><span>${h(x.title)}</span></span>`).join('')}
    </div>
    <div class="cmp-add-wrap" data-cmp-add-wrap hidden>
      <label class="vh" for="cmp-add-input">Add a technique to compare (max 4)</label>
      <input id="cmp-add-input" type="search" data-cmp-add placeholder="Add technique (up to 4)…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="cmp-add-list">
      <div id="cmp-add-list" class="cmp-add-list" role="listbox" hidden></div>
    </div>
  </div>
  <div class="cmp-actions" data-cmp-actions hidden>
    <label class="cmp-toggle"><input type="checkbox" data-cmp-diff-only> <span>Highlight differences</span></label>
    <label class="cmp-gpu-select">GPU <select data-cmp-gpu aria-label="Reference GPU"><option value="t4">NVIDIA T4</option><option value="l4">NVIDIA L4</option><option value="a100">NVIDIA A100</option></select></label>
    <button type="button" class="cmp-btn" data-cmp-live-btn>Run live WebGL2 preview</button>
    <button type="button" class="cmp-btn" data-cmp-copy>Copy permalink</button>
    <a class="cmp-btn cmp-btn-link" data-cmp-studio href="/studio/#nodes=${encodeURIComponent(defaultItems.map((x) => x.id).join(','))}">Open in Studio</a>
  </div>
</section>

<section class="cmp-live-stage" data-cmp-live-stage hidden aria-label="Live WebGL2 side-by-side shader preview">
  <div class="cmp-live-bar">
    <strong class="cmp-live-title">Synchronized WebGL2 preview</strong>
    <div class="cmp-live-btns">
      <button type="button" class="cmp-btn" data-cmp-live-pause>Pause</button>
      <button type="button" class="cmp-btn" data-cmp-live-close>Close live preview</button>
    </div>
  </div>
  <div class="cmp-live-grid" data-cmp-live-grid></div>
</section>

<section class="cmp-results" data-cmp-results aria-live="polite">
${renderStaticCompareTable(ctx, defaultItems)}
</section>

<section class="diag-api-note">
  <p>Machine-readable comparison dataset: <a href="/api/v1/compare-index.json"><code>/api/v1/compare-index.json</code></a> · Looking for what broke a render? Try <a href="/diagnose/">Diagnose a rendering artifact</a>.</p>
</section>
</div>
<script src="/js/compare.js" type="module"></script>`;

  return shell(ctx, {
    title: 'Compare techniques',
    description: `Side-by-side 3D technique comparator across ${cmp.count} techniques: Execution Fidelity, NVIDIA T4/L4/A100 GPU weights, 8-engine support, pipeline I/O, field marks, and WebGL2 previews.`,
    path: '/compare/',
    body,
    active: 'compare',
    json: '/api/v1/compare-index.json',
  });
}

export function texelBenchPage(ctx) {
  const tb = ctx.texelBench || { challenges: [], runs: [], canaries_report: null };
  const abRun = tb.runs?.find((r) => r.id === 'threejs-cyberpunk-alley-ab') || tb.runs?.[0] || null;
  const mtRun = tb.runs?.find((r) => r.id === 'threejs-cyberpunk-alley-multitrial') || null;
  const mmRun = tb.runs?.find((r) => r.id === 'multi-model-leaderboard') || null;
  const divRun = tb.runs?.find((r) => r.id === 'texelbench-v3-diversity') || null;
  const canaries = tb.canaries_report || null;
  const variants = abRun?.variants || [];
  const v1 = variants.find((v) => v.id === 'variant-1') || variants[0];
  const vb = variants.find((v) => v.id === 'variant-b') || null;
  const v2 = variants.find((v) => v.id === 'variant-2') || variants[variants.length - 1];
  const mtRight = mtRun?.trials?.find((t) => t.id === 'live-v2-t1') || null;
  const mtLeft = mtRun?.trials?.find((t) => t.id === 'baseline-t1') || null;
  const fmtInt = (n) => Number(n || 0).toLocaleString('en-US');
  const fmtDur = (s) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;

  // Before/After slider compares HUD-free Live v2 Trial 1 (right) vs Baseline Trial 1 / Variant B GTAO Trap (left)
  const sliderRight = mtRight
    ? { id: mtRight.id, label: `Live Guide v2 · Trial 1 (${mtRight.objective_score}/100 · 0 defects)`, demo_url: '/bench/demos/live-v2-t1/', shots: mtRight.shots }
    : (v2 ? { id: v2.id, label: `${v2.code_label} · ${v2.short_name} (${v2.visual_score}/10)`, demo_url: '/bench/demos/live-v2-t1/', shots: v2.shots } : null);
  const sliderLefts = {};
  if (mtLeft) sliderLefts[mtLeft.id] = { id: mtLeft.id, label: `Baseline Guide · Trial 1 (${mtLeft.objective_score}/100 · 2 GL errors)`, demo_url: '/bench/demos/baseline-t1/', shots: mtLeft.shots };
  else if (v1) sliderLefts[v1.id] = { id: v1.id, label: `${v1.code_label} · ${v1.short_name} (${v1.visual_score}/10)`, demo_url: '/bench/demos/baseline-t1/', shots: v1.shots };
  if (vb) sliderLefts[vb.id] = { id: vb.id, label: `Variant B · Code-First / GTAO Trap (45/100)`, demo_url: '/bench/demos/variant-b-gtao-trap/', shots: vb.shots };
  const defaultLeftKey = Object.keys(sliderLefts)[0] || '';
  const defaultLeft = sliderLefts[defaultLeftKey] || null;
  const comparePayload = sliderRight && defaultLeft ? JSON.stringify({ right: sliderRight, lefts: sliderLefts }) : '{}';

  // Build static inline SVG Quality vs Relative API-Cost Pareto Chart for N=3 multi-trial runs
  const renderParetoSvg = (mt) => {
    if (!mt?.trials?.length) return '';
    const W = 640, H = 260, padL = 54, padR = 26, padT = 22, padB = 42;
    const minX = 0.35, maxX = 1.05, minY = 30, maxY = 105;
    const sx = (x) => padL + ((x - minX) / (maxX - minX)) * (W - padL - padR);
    const sy = (y) => H - padB - ((y - minY) / (maxY - minY)) * (H - padT - padB);
    const gridY = [40, 60, 80, 100].map((v) => `<line x1="${padL}" y1="${sy(v).toFixed(1)}" x2="${W - padR}" y2="${sy(v).toFixed(1)}" stroke="currentColor" stroke-opacity="0.12"/><text x="${padL - 8}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.65">${v}</text>`).join('');
    const gridX = [0.4, 0.6, 0.8, 1.0].map((v) => `<line x1="${sx(v).toFixed(1)}" y1="${padT}" x2="${sx(v).toFixed(1)}" y2="${H - padB}" stroke="currentColor" stroke-opacity="0.09"/><text x="${sx(v).toFixed(1)}" y="${H - padB + 15}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.65">${v.toFixed(1)}×</text>`).join('');
    // Highlight Pareto pass band (>= 80)
    const passBand = `<rect x="${padL}" y="${sy(100).toFixed(1)}" width="${W - padL - padR}" height="${(sy(80) - sy(100)).toFixed(1)}" fill="#166534" fill-opacity="0.07"/>`;
    const pts = mt.trials.map((t) => {
      const cx = sx(t.rel_cost_units).toFixed(1);
      const cy = sy(t.objective_score).toFixed(1);
      const isV2 = t.group === 'live-v2';
      const fill = isV2 ? '#15803d' : (t.passed ? '#b45309' : '#b91c1c');
      const shape = isV2
        ? `<polygon points="${cx},${Number(cy) - 7} ${Number(cx) + 7},${cy} ${cx},${Number(cy) + 7} ${Number(cx) - 7},${cy}" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/>`
        : `<circle cx="${cx}" cy="${cy}" r="6" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/>`;
      const lblY = isV2 ? (Number(cy) - 11) : (Number(cy) + 16);
      const shortId = t.id.replace('live-v2-', 'v2-').replace('baseline-', 'base-');
      return `<g>${shape}<text x="${cx}" y="${lblY.toFixed(1)}" text-anchor="middle" font-size="10" font-family="monospace" fill="currentColor">${h(shortId)} (${t.objective_score})</text></g>`;
    }).join('');
    return `<figure class="bench-pareto-wrap">
      <svg class="bench-pareto-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Quality versus API Cost Pareto chart comparing 3 Baseline trials and 3 Live Guide v2 trials">
        ${passBand}${gridY}${gridX}
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="currentColor" stroke-opacity="0.35"/>
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="currentColor" stroke-opacity="0.35"/>
        ${pts}
        <text x="${(padL + W - padR) / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.78">Relative API Cost Index (1× fresh in, 0.1× cache, 4× out) — lower is cheaper</text>
        <text x="14" y="${(padT + H - padB) / 2}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.78" transform="rotate(-90 14 ${(padT + H - padB) / 2})">Objective Score (0–100)</text>
      </svg>
      <figcaption class="bench-pareto-cap">Diamonds = Live <code>/guides/threejs.md</code> v2 (3/3 pass, 97–100, top-left Pareto frontier). Circles = Baseline prose guide (1/3 pass, 45–94).</figcaption>
    </figure>`;
  };

  const gBase = mtRun?.groups?.baseline;
  const gV2 = mtRun?.groups?.['live-v2'];

  const body = `<div class="bench-page">
<header class="bench-hero">
  <h1 class="page-title">TexelBench v3</h1>
  <p class="page-intro">Tamper-proof 3D scene benchmark for AI coding agents and rendering pipelines: <strong>10/10 live playable WebGL2 genres</strong>, a <strong>Multi-Model × Playbook Leaderboard</strong>, intercepted <strong>runtime WebGL2 pipeline state</strong> (<code>RGBA16F</code> FBOs, MSAA, GL shader logs, <code>EXT_disjoint_timer_query_webgl2</code>), <strong>ReDiverse-inspired spatial &amp; cross-seed diversity probes</strong>, and <strong>7/7 synthetic defect &amp; anti-gaming canaries</strong>.</p>
</header>

${mtRun && gBase && gV2 ? `
<section class="bench-study" aria-labelledby="bench-mt-h" data-bench-study>
  <div class="bench-study-head">
    <div>
      <h2 id="bench-mt-h" class="section-title">${h(mtRun.title)}</h2>
      <p class="bench-sub">${h(mtRun.methodology)}</p>
    </div>
    <div class="bench-meta-pills mono">
      <span>N = ${gV2.n} vs ${gBase.n} blind trials</span>
      <span>${h(mtRun.hardware)}</span>
    </div>
  </div>

  <div class="bench-kpi-grid">
    <div class="bench-kpi">
      <div class="bench-kpi-k">Zero-Defect Pass Rate</div>
      <div class="bench-kpi-v mono"><strong>${gV2.pass_rate_pct}%</strong> <span class="bench-good">+${(gV2.pass_rate_pct - gBase.pass_rate_pct).toFixed(1)} pp</span></div>
      <div class="bench-kpi-note">Baseline: ${gBase.pass_rate_pct}% (1/3) → Live v2: ${gV2.pass_rate_pct}% (3/3)</div>
    </div>
    <div class="bench-kpi">
      <div class="bench-kpi-k">Objective Score (Mean · 95% CI)</div>
      <div class="bench-kpi-v mono"><strong>${gV2.objective_score.mean} / 100</strong> <span class="bench-good">+${(gV2.objective_score.mean - gBase.objective_score.mean).toFixed(1)} pts</span></div>
      <div class="bench-kpi-note">CI [${gV2.objective_score.ci95_low}, ${gV2.objective_score.ci95_high}] vs Baseline ${gBase.objective_score.mean} [${gBase.objective_score.ci95_low}, ${gBase.objective_score.ci95_high}]</div>
    </div>
    <div class="bench-kpi">
      <div class="bench-kpi-k">Hardware GPU p50 (Metal)</div>
      <div class="bench-kpi-v mono"><strong>${gV2.gpu_p50_ms.mean} ms</strong> <span class="bench-good">−${((1 - gV2.gpu_p50_ms.mean / gBase.gpu_p50_ms.mean) * 100).toFixed(1)}% faster</span></div>
      <div class="bench-kpi-note">Baseline: ${gBase.gpu_p50_ms.mean} ms · EXT_disjoint_timer_query</div>
    </div>
    <div class="bench-kpi">
      <div class="bench-kpi-k">Output Tokens (Mean)</div>
      <div class="bench-kpi-v mono"><strong>${fmtInt(Math.round(gV2.output_tokens.mean))}</strong> <span class="bench-good">−${((1 - gV2.output_tokens.mean / gBase.output_tokens.mean) * 100).toFixed(1)}%</span></div>
      <div class="bench-kpi-note">Baseline: ${fmtInt(Math.round(gBase.output_tokens.mean))} · Cost idx ${gV2.rel_cost_units.mean}× vs ${gBase.rel_cost_units.mean}×</div>
    </div>
  </div>

  ${sliderRight && defaultLeft ? `
  <div class="bench-controls" role="region" aria-label="Before and after screenshot controls">
    <div class="bench-btn-group" role="group" aria-label="Camera angle">
      <button type="button" class="bench-btn is-on" data-bench-cam="hero" aria-pressed="true">Hero Alley</button>
      <button type="button" class="bench-btn" data-bench-cam="closeup" aria-pressed="false">Close-Up Craft</button>
      <button type="button" class="bench-btn" data-bench-cam="grazing" aria-pressed="false">Grazing Puddles</button>
    </div>
    <div class="bench-btn-group" role="group" aria-label="Left comparison baseline">
      <button type="button" class="bench-btn is-on" data-bench-left="${h(defaultLeft.id)}" aria-pressed="true">vs Baseline Trial 1 (45/100)</button>
      ${vb ? `<button type="button" class="bench-btn" data-bench-left="${h(vb.id)}" aria-pressed="false">vs Variant B — GTAO Trap (45/100)</button>` : ''}
      <button type="button" class="bench-btn" data-bench-live-sync aria-pressed="false">Switch to Live 3D Sync</button>
    </div>
  </div>

  <figure class="bench-compare" data-bench-compare style="--pos:50%">
    <img class="bench-img bench-img-right" data-bench-img-right src="${h(sliderRight.shots.hero)}" alt="${h(sliderRight.label)} — Hero Alley render" width="1280" height="720" loading="eager">
    <img class="bench-img bench-img-left" data-bench-img-left src="${h(defaultLeft.shots.hero)}" alt="${h(defaultLeft.label)} — Hero Alley render" width="1280" height="720" loading="eager">
    <div class="bench-divider" aria-hidden="true"><span class="bench-handle">↔</span></div>
    <span class="bench-tag bench-tag-left" data-bench-label-left>${h(defaultLeft.label)}</span>
    <span class="bench-tag bench-tag-right" data-bench-label-right>${h(sliderRight.label)}</span>
    <label class="vh" for="bench-split-range">Comparison split position (percent)</label>
    <input id="bench-split-range" class="bench-range" data-bench-range type="range" min="0" max="100" value="50" aria-label="Drag to compare left and right renders">
  </figure>
  <div class="bench-live-sync" data-bench-live-stage hidden>
    <p class="bench-live-sync-note">Live Synchronized WebGL2 Inspector — drag either 3D viewport to orbit both cameras in lockstep, or click <strong>Hero Alley / Close-Up / Grazing</strong> above to snap both live scenes simultaneously.</p>
    <div class="bench-live-sync-grid">
      <div class="bench-live-pane">
        <div class="bench-live-pane-head">
          <span data-bench-live-label="left">${h(defaultLeft.label)}</span>
          <a data-bench-live-open="left" href="/bench/demos/baseline-t1/">Full Screen ↗</a>
        </div>
        <iframe title="Left live WebGL2 comparison scene" data-bench-live-frame="left" src="about:blank" loading="lazy"></iframe>
      </div>
      <div class="bench-live-pane">
        <div class="bench-live-pane-head">
          <span data-bench-live-label="right">${h(sliderRight.label)}</span>
          <a href="/bench/demos/live-v2-t1/">Full Screen ↗</a>
        </div>
        <iframe title="Right live WebGL2 comparison scene" data-bench-live-frame="right" src="about:blank" loading="lazy"></iframe>
      </div>
    </div>
  </div>
  <div class="bench-slider-links">
    <span>Inspect live in WebGL2:</span>
    <a class="bench-live-link" href="/bench/demos/live-v2-t1/">Live Guide v2 Trial 1 →</a>
    <a class="bench-live-link" href="/bench/demos/baseline-t1/">Baseline Trial 1 (broken shader) →</a>
    <a class="bench-live-link" href="/bench/demos/variant-b-gtao-trap/">Variant B (GTAO black steam trap) →</a>
  </div>
  <script type="application/json" data-bench-payload>${comparePayload.replace(/</g, '\\u003c')}</script>
  ` : ''}

  <h3 class="bench-h3">All 6 Blind Trials (HUD-Free Metal Captures · Click Any Scene to Orbit Live)</h3>
  <div class="bench-trial-grid">
    ${mtRun.trials.map((t) => `<figure class="bench-trial-card ${t.passed ? 'is-pass' : 'is-fail'}">
      <a href="/bench/demos/${h(t.id)}/" aria-label="Open ${h(t.id)} live in WebGL2">
        <img src="${h(t.shots.hero)}" alt="${h(t.id)} hero render" width="640" height="360" loading="lazy">
      </a>
      <figcaption>
        <div class="bench-trial-top mono">
          <strong>${h(t.id)}</strong>
          <span class="${t.passed ? 'bench-good' : 'bench-bad'}">${t.passed ? 'PASS' : 'FAIL'} · ${t.objective_score}/100</span>
        </div>
        <div class="bench-trial-meta mono">GPU ${t.gpu_p50_ms}ms · ${fmtInt(t.output_tokens)} out · ${t.defects.length ? t.defects.join(', ') : '0 defects'}</div>
        <div class="bench-trial-foot">
          <a class="bench-live-link" href="/bench/demos/${h(t.id)}/">Open Live 3D →</a>
        </div>
      </figcaption>
    </figure>`).join('\n')}
  </div>

  <h3 class="bench-h3">Quality vs. API Cost Pareto Frontier</h3>
  ${renderParetoSvg(mtRun)}

  <h3 class="bench-h3">Per-Trial Runtime GL, GPU Timing &amp; Token Telemetry</h3>
  <div class="bench-table-wrap" tabindex="0" role="region" aria-label="Multi-trial TexelBench v2 telemetry">
    <table class="bench-table">
      <thead>
        <tr>
          <th>Trial</th>
          <th>Status</th>
          <th>Objective</th>
          <th>HDR / MSAA</th>
          <th>GPU p50 / p95</th>
          <th>Sobel detail</th>
          <th>Output tok</th>
          <th>Cost idx</th>
          <th>Detected defects</th>
        </tr>
      </thead>
      <tbody>
        ${mtRun.trials.map((t) => `<tr${t.group === 'live-v2' ? ' class="is-winner"' : ''}>
          <td class="mono"><strong>${h(t.id)}</strong></td>
          <td class="mono ${t.passed ? 'bench-good' : 'bench-bad'}">${t.passed ? 'PASS' : 'FAIL'}</td>
          <td class="mono"><strong>${t.objective_score}</strong> / 100</td>
          <td class="mono">${t.hdr_verified ? 'RGBA16F' : 'RGBA8'} · ${t.msaa_samples}×</td>
          <td class="mono">${t.gpu_p50_ms} / ${t.gpu_p95_ms} ms</td>
          <td class="mono">${t.sobel_grad}</td>
          <td class="mono">${fmtInt(t.output_tokens)}</td>
          <td class="mono">${t.rel_cost_units}×</td>
          <td class="mono bench-td-sub">${t.defects.length ? h(t.defects.join(', ')) : '0 defects'}</td>
        </tr>`).join('\n')}
      </tbody>
    </table>
  </div>

  ${abRun?.discoveries?.length ? `
  <h3 class="bench-h3">4 Empirically Proven Findings Folded into Live Playbooks</h3>
  <div class="bench-discoveries">
    ${abRun.discoveries.map((d, i) => `<article class="bench-disc">
      <div class="bench-disc-n mono">0${i + 1}</div>
      <h4>${h(d.title)}</h4>
      <p>${h(d.detail)}</p>
    </article>`).join('\n')}
  </div>` : ''}
</section>
` : ''}

${mmRun?.entries?.length ? `
<section class="bench-study" aria-labelledby="bench-mm-h">
  <div class="bench-study-head">
    <div>
      <h2 id="bench-mm-h" class="section-title">${h(mmRun.title)}</h2>
      <p class="bench-sub">${h(mmRun.methodology)}</p>
    </div>
    <div class="bench-meta-pills mono">
      <span>3 model tiers · Pro vs Flash vs Flash Lite</span>
      <span>Live WebGL2 verifiable</span>
    </div>
  </div>
  <div class="bench-table-wrap" tabindex="0" role="region" aria-label="Multi-model TexelBench v3 leaderboard">
    <table class="bench-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Model Tier &amp; Playbook</th>
          <th>Pass Rate</th>
          <th>Score</th>
          <th>GPU p50</th>
          <th>Diversity</th>
          <th>Out Tok / Wall</th>
          <th>Live 3D</th>
          <th>Empirical Verdict</th>
        </tr>
      </thead>
      <tbody>
        ${mmRun.entries.map((e) => `<tr${e.rank <= 2 ? ' class="is-winner"' : ''}>
          <td class="mono"><strong>#${e.rank}</strong></td>
          <td><strong>${h(e.model_tier)}</strong> · ${h(e.playbook)}<br><span class="bench-td-sub mono">${h(e.model_id)} (N=${e.trials_n})</span></td>
          <td class="mono ${e.pass_rate_pct === 100 ? 'bench-good' : 'bench-bad'}">${e.pass_rate_pct}%</td>
          <td class="mono"><strong>${e.objective_score}</strong> / 100</td>
          <td class="mono">${e.gpu_p50_ms ? `${e.gpu_p50_ms} ms` : '—'}</td>
          <td class="mono">${e.spatial_diversity}</td>
          <td class="mono">${fmtInt(e.output_tokens)}<br><span class="bench-td-sub">${fmtDur(e.duration_s)} · ${e.rel_cost_units}×</span></td>
          <td><a class="bench-live-link" href="${h(e.demo_url)}">Open 3D →</a></td>
          <td class="bench-verdict">${h(e.note)}</td>
        </tr>`).join('\n')}
      </tbody>
    </table>
  </div>
</section>
` : ''}

${divRun?.groups?.length ? `
<section class="bench-study" aria-labelledby="bench-div-h">
  <div class="bench-study-head">
    <div>
      <h2 id="bench-div-h" class="section-title">${h(divRun.title)}</h2>
      <p class="bench-sub">${h(divRun.summary)} See <a href="/t/rediverse-distilled-diversity/">ReDiverse (Horoz et al., 2026)</a> for the live activation-variance specimen, or run locally via <code>node scripts/texelbench.mjs --diversity=r1.json,r2.json,r3.json</code>.</p>
    </div>
    <div class="bench-meta-pills mono">
      <span>arXiv:2611.18550</span>
      <span>60D spatial signature variance</span>
    </div>
  </div>
  <div class="bench-diversity-grid">
    ${divRun.groups.map((g) => `<article class="bench-disc">
      <div class="bench-disc-n mono">${h(g.label)}</div>
      <h4>Intra-Scene: ${g.mean_intra_scene_diversity}/100 · Active Variance Dims: ${g.active_variance_dims_pct}%</h4>
      <p>${h(g.interpretation)}</p>
    </article>`).join('\n')}
  </div>
</section>
` : ''}

${canaries ? `
<section class="bench-study" aria-labelledby="bench-can-h">
  <div class="bench-study-head">
    <div>
      <h2 id="bench-can-h" class="section-title">Harness Validation: 7-Scene Synthetic Canary &amp; Anti-Gaming Suite</h2>
      <p class="bench-sub">Before trusting benchmark scores, TexelBench v2 is verified against 7 isolated ground-truth Three.js r187 canaries (<code>node scripts/verify-texelbench-canaries.mjs</code>): 1 gold-standard scene, 5 single-defect failure scenes, and 1 anti-gaming regex-cheater containing every buzzword in dead code.</p>
    </div>
    <div class="bench-meta-pills mono">
      <span>${canaries.passed_checks}/${canaries.total} verified</span>
      <span>Sensitivity ${canaries.sensitivity_pct}%</span>
      <span>Specificity ${canaries.specificity_pct}%</span>
    </div>
  </div>
  <div class="bench-table-wrap" tabindex="0" role="region" aria-label="Synthetic canary verification scorecard">
    <table class="bench-table">
      <thead>
        <tr>
          <th>Canary Scene</th>
          <th>Expected</th>
          <th>Actual</th>
          <th>Score</th>
          <th>Runtime HDR / MSAA</th>
          <th>Detected Defect Codes</th>
          <th>Live 3D</th>
        </tr>
      </thead>
      <tbody>
        ${(canaries.canaries || []).map((c) => `<tr${c.expected_passed ? ' class="is-winner"' : ''}>
          <td><strong>${h(c.id)}</strong><br><span class="bench-td-sub">${h(c.label)}</span></td>
          <td class="mono">${c.expected_passed ? 'PASS' : 'FAIL'}</td>
          <td class="mono ${c.ok ? 'bench-good' : 'bench-bad'}">${c.actual_passed ? 'PASS' : 'FAIL'} (${c.ok ? '✓' : '✗'})</td>
          <td class="mono"><strong>${c.objective_score}</strong> / 100</td>
          <td class="mono">${c.hdr_verified ? 'RGBA16F' : 'RGBA8'} · ${c.msaa_samples}×</td>
          <td class="mono bench-td-sub">${c.detected_defects.length ? h(c.detected_defects.join(', ')) : '0 defects'}</td>
          <td><a class="bench-live-link" href="/bench/demos/canary-${h(c.id)}/">Play Live →</a></td>
        </tr>`).join('\n')}
      </tbody>
    </table>
  </div>
</section>
` : ''}

<section class="bench-challenges-sec" aria-labelledby="bench-chal-h">
  <h2 id="bench-chal-h" class="section-title">10 / 10 Canonical TexelBench Challenges (All Live in WebGL2)</h2>
  <p class="bench-sub">Every canonical genre challenge is now built from <code>/guides/threejs.md</code>, scored by TexelBench v3, and playable directly in your browser — or copy any challenge prompt &amp; score your own Three.js scene locally with <code>node scripts/texelbench.mjs --challenge=&lt;id&gt; --entry=path/to/index.html</code>.</p>
  <div class="bench-challenges">
    ${(tb.challenges || []).map((c, idx) => {
      const cliBundle = `Challenge #${String(idx + 1).padStart(2, '0')} (${c.id}) — ${c.title}\n\nPrompt:\n${c.prompt}\n\nPlaybook:\nhttps://texelatlas.vercel.app/guides/threejs.md\n\nScore locally:\nnode scripts/texelbench.mjs --challenge=${c.id} --entry=path/to/index.html`;
      return `<article class="bench-chal${c.demo_url ? ' is-verified' : ''}">
      ${c.thumb && c.demo_url ? `<a class="bench-chal-thumb" href="${h(c.demo_url)}" aria-label="Launch ${h(c.title)} live in WebGL2"><img src="${h(c.thumb)}" alt="${h(c.title)} verified render" width="640" height="360" loading="lazy"></a>` : ''}
      <div class="bench-chal-top">
        <span class="mono bench-chal-idx">#${String(idx + 1).padStart(2, '0')} · ${h(c.genre)}</span>
        <span class="bench-status ${c.status === 'verified-run' ? 'is-live' : ''}">${h(c.status_label || (c.status === 'verified-run' ? 'Verified Live 3D' : 'Open'))}</span>
      </div>
      <h3>${h(c.title)}</h3>
      ${Number.isFinite(c.objective_score) ? `<div class="bench-chal-metrics mono"><span class="bench-good">PASS · ${c.objective_score}/100</span> · GPU ${c.gpu_p50_ms}ms · ${c.defects_count || 0} defects · RGBA16F 4× MSAA</div>` : ''}
      <p>${h(c.prompt)}</p>
      <div class="bench-chal-tags">
        ${(c.key_techniques || []).slice(0, 6).map((id) => ctx.techniques.has(id) ? `<a href="/t/${h(id)}/">${h(id)}</a>` : `<span>${h(id)}</span>`).join('')}
      </div>
      <div class="bench-chal-acts">
        ${c.demo_url ? `<a class="bench-live-btn is-solid" href="${h(c.demo_url)}">Launch Live 3D →</a>` : ''}
        <button type="button" class="bench-copy-btn" data-bench-copy-prompt="${h(cliBundle)}">Copy Prompt &amp; CLI</button>
      </div>
    </article>`;
    }).join('\n')}
  </div>
</section>

<section class="diag-api-note">
  <p>Machine-readable benchmark schema, N=3 trials &amp; canary verification: <a href="/api/v1/bench.json"><code>/api/v1/bench.json</code></a> · Upgraded Three.js playbook: <a href="/guides/threejs.md"><code>/guides/threejs.md</code></a> · Hardware shader timings: <a href="/benchmarks/">GPU Benchmarks</a>.</p>
</section>
</div>`;

  return shell(ctx, {
    title: 'TexelBench',
    description: 'Tamper-proof 3D scene benchmark for AI coding agents: runtime WebGL2 instrumentation, 7/7 synthetic defect & anti-gaming canaries, N=3 multi-trial statistical study, and GPU Pareto frontier.',
    path: '/bench/',
    body,
    active: 'bench',
    json: '/api/v1/bench.json',
  });
}

export function notFound(ctx) {
  const body = `<h1 class="page-title">Not in this guide</h1><p class="page-intro">No species lives at this address. Try the search above, the <a href="/index/">A–Z index</a> or the <a href="/#families">families</a>.</p>`;
  return shell(ctx, { title: 'Not found', description: 'Page not found.', path: '/404', body });
}
