#!/usr/bin/env node
// generate-og.mjs: Auto-generate crisp OpenGraph social preview cards (1200x630 JPG)
// and animated WebGL2 video loops (720x405 H.264 MP4) plus data/_provenance/og-manifest.json.
// Zero temporary frame files on disk: video frames stream directly into ffmpeg stdin.
// Usage:
//   node scripts/generate-og.mjs [--incremental] [--force] [--images-only] [--videos-only] [--only=slug1,slug2]

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { p, readJSON, writeJSON, listJSON, privacyViolations } from './lib/util.mjs';

// ------------------------------------------------------------------ CLI flags
const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const INCREMENTAL = args.includes('--incremental') && !FORCE;
const IMAGES_ONLY = args.includes('--images-only');
const VIDEOS_ONLY = args.includes('--videos-only');
const ONLY_ARG = args.find((a) => a.startsWith('--only='))?.slice(7) || '';
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').map((s) => s.trim()).filter(Boolean)) : null;

const OUT_DIR = p('site/og');
const MANIFEST_PATH = p('data/_provenance/og-manifest.json');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ------------------------------------------------------------------ Design tokens (DESIGN.md)
const FAMILY_COLOR = {
  gi: '#e0a21b',
  visibility: '#3d4148',
  materials: '#a64f25',
  npr: '#b93163',
  geometry: '#257a4f',
  procgen: '#9aae2f',
  volumes: '#4aa3dc',
  simulation: '#0a7468',
  capture: '#6f47b8',
  genai: '#ec7a37',
  post: '#2058a6',
  performance: '#9aa0a6',
};

const FAMILY_SHORT = {
  gi: 'Light & GI',
  visibility: 'Shadows & AO',
  materials: 'Materials',
  npr: 'Stylized',
  geometry: 'Geometry & SDF',
  procgen: 'Procedural',
  volumes: 'Volumes & Sky',
  simulation: 'Simulation',
  capture: 'Capture & Splats',
  genai: 'Generative 3D',
  post: 'Post & Color',
  performance: 'Performance',
};

const STAGE_LABEL = {
  geometry: 'Geometry',
  material: 'Material',
  lighting: 'Lighting',
  visibility: 'Visibility',
  volume: 'Volume',
  post: 'Post',
  simulation: 'Simulation',
  procedural: 'Procedural',
  capture: 'Capture',
  generation: 'Generation',
  performance: 'Performance',
};

const REALTIME_LABEL = {
  realtime: 'Real-time',
  interactive: 'Interactive',
  offline: 'Offline',
};

const FLAGSHIP_TECH_VIDEOS = [
  'radiance-cascades',
  'fft-ocean',
  'hosek-wilkie-sky',
  'froxel-volumetric-fog',
  'guilty-gear-xrd-shading',
  'watercolor-rendering-curtis',
  'greebling',
  'film-emulation',
  'shell-fur-rendering',
  'real-time-glints',
  'jump-flooding-algorithm',
  'toksvig-mipmapping',
];

const FLAGSHIP_CROSS_VIDEOS = [
  'sun-glitter-ocean',
  'variance-aware-toon-bands',
  'cascade-gi-pixel-art',
  'prefiltered-shadows-in-fog',
  'spectral-film-for-renders',
];

const SITE_FALLBACK_MOSAIC = [
  '/specimens/radiance-cascades-live.webp',
  '/specimens/fft-ocean-live.webp',
  '/specimens/guilty-gear-xrd-shading-live.webp',
  '/specimens/froxel-volumetric-fog-live.webp',
];

// ------------------------------------------------------------------ Load corpus (mirrors build.mjs)
const CONFIG = readJSON(p('site.config.json'), {});
const SITE_HOST = (CONFIG.url || 'https://texelatlas.vercel.app').replace(/^https?:\/\//, '').replace(/\/$/, '');
const taxonomy = readJSON(p('data/taxonomy.json'));
const AUTHOR_DISPLAY = readJSON(p('data/author-display.json'), {});

const sources = new Map();
for (const f of listJSON(p('data/sources'))) {
  const s = readJSON(f);
  if (s.authors) s.authors = s.authors.map((a) => AUTHOR_DISPLAY[a] || a);
  sources.set(s.key, s);
}

const techniques = new Map();
for (const f of listJSON(p('data/techniques'))) {
  const t = readJSON(f);
  techniques.set(t.id, t);
}

const ideas = new Map();
for (const f of listJSON(p('data/ideas'))) {
  const i = readJSON(f);
  if (i.status !== 'rejected') ideas.set(i.id, i);
}

const tools = [];
for (const f of listJSON(p('data/tools'))) {
  const tl = readJSON(f);
  if (tl?.id) tools.push(tl);
}
const toolPipelines = (readJSON(p('data/tool-pipelines.json'), { pipelines: [] }).pipelines || []);
const totalToolCats = new Set(tools.map((t) => t.category).filter(Boolean)).size;
const totalPipelines = toolPipelines.length;

const presetProofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
const support = readJSON(p('data/_provenance/support.json'), {});
const submissions = readJSON(p('data/_provenance/submissions.json'), { items: [] });

const domains = taxonomy.domains.map((d) => ({
  ...d,
  techniques: [...techniques.values()]
    .filter((t) => t.domain === d.id)
    .sort((a, b) => a.title.localeCompare(b.title)),
}));

// Exact plate numbering matching scripts/build.mjs
let plateSeq = 0;
const plateNumbers = new Map();
for (const d of domains) {
  for (const t of d.techniques) {
    if ((t.presets || []).some((pr) => presetProofs[pr.id]?.ok)) {
      plateNumbers.set(t.id, ++plateSeq);
    }
  }
}

function authorsShort(a = []) {
  if (!a.length) return '';
  const last = (n) => n.split(/\s+/).slice(-1)[0];
  if (a.length === 1) return last(a[0]);
  if (a.length === 2) return `${last(a[0])} & ${last(a[1])}`;
  return `${last(a[0])} et al.`;
}

function authority(t) {
  const prim = (t.sources || []).find((s) => s.role === 'primary');
  const s = prim && sources.get(prim.key);
  if (!s) return null;
  const who = s.type === 'code' ? s.ids?.repo?.split('/')[0] : authorsShort(s.authors);
  return [who, s.year].filter(Boolean).join(', ');
}

function provenPresetFor(t) {
  for (const pr of t.presets || []) {
    const pf = presetProofs[pr.id];
    if (pf?.ok && pf.image) return { pr, pf };
  }
  return null;
}

function builtinEngineCount(tid) {
  let n = 0;
  for (const eng of Object.values(support || {})) {
    const lv = eng?.cells?.[tid]?.level;
    if (lv === 'builtin' || lv === 'official') n++;
  }
  return n;
}

function cleanText(str = '', maxLen = 190) {
  const s = String(str).replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen - 1);
  const idx = cut.lastIndexOf(' ');
  return (idx > 60 ? cut.slice(0, idx) : cut).replace(/[.,;:\-–—]+$/, '') + '…';
}

function padPlate(n) {
  return String(n).padStart(3, '0');
}

function pickFamilyMosaic(domainId) {
  const d = domains.find((x) => x.id === domainId);
  const candidates = [];
  for (const t of d?.techniques || []) {
    const pp = provenPresetFor(t);
    if (!pp) continue;
    const isLive = /-live$/.test(pp.pr.id) ? 1 : 0;
    const std = pp.pf.stats?.std || 0;
    candidates.push({ image: pp.pf.image, score: isLive * 10 + std });
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked = [];
  const seen = new Set();
  for (const c of candidates) {
    if (seen.has(c.image)) continue;
    seen.add(c.image);
    picked.push(c.image);
    if (picked.length === 4) break;
  }
  for (const fb of SITE_FALLBACK_MOSAIC) {
    if (picked.length === 4) break;
    if (!seen.has(fb)) {
      seen.add(fb);
      picked.push(fb);
    }
  }
  return picked;
}

// Reproduced Arena cross-proofs (deduplicated by idea_id, preferring pareto-leader then reproduced)
const reproducedCrossMap = new Map();
for (const sub of submissions.items || []) {
  if (sub.kind !== 'cross-proof') continue;
  if (sub.status !== 'reproduced' && sub.status !== 'pareto-leader') continue;
  if (!sub.idea_id || !ideas.has(sub.idea_id)) continue;
  const code = sub.preset?.runtime === 'glsl-fragment' ? sub.preset.code : sub.code;
  if (!code) continue;
  const prev = reproducedCrossMap.get(sub.idea_id);
  if (!prev || (sub.status === 'pareto-leader' && prev.status !== 'pareto-leader')) {
    reproducedCrossMap.set(sub.idea_id, { sub, idea: ideas.get(sub.idea_id), code });
  }
}

const totalTechs = techniques.size;
const totalSpecimens = plateNumbers.size;
const totalIdeas = ideas.size;
const totalReproduced = reproducedCrossMap.size;
const totalTools = tools.length;

// ------------------------------------------------------------------ Build job lists
const imageJobs = [];
const videoJobs = [];
const allRoutes = [];

function addRoute(route, slug) {
  allRoutes.push({ route, slug });
}

// 1. Six Hub pages (minimal visual-first specs: full-bleed triptych or live shader + 1 title + 1 quiet line)
const hubSpecs = [
  {
    route: '/',
    slug: 'home',
    accent: '#ffffff',
    title: 'A field guide to 3D techniques',
    subtitle: `${totalTechs} techniques · ${totalSpecimens} live WebGL2 specimens · 8 engines`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/radiance-cascades-live.webp',
        '/specimens/fft-ocean-live.webp',
        '/specimens/froxel-volumetric-fog-live.webp',
      ],
    },
  },
  {
    route: '/studio/',
    slug: 'studio',
    accent: '#ffffff',
    title: 'Cross Studio',
    subtitle: '3-pass WebGL2 FBO shader pipeline · live multiplayer CRDT',
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/watercolor-rendering-curtis-live.webp',
        '/specimens/froxel-volumetric-fog-live.webp',
        '/specimens/hosek-wilkie-sky-live.webp',
      ],
    },
  },
  {
    route: '/ideas/',
    slug: 'ideas',
    accent: '#ffffff',
    title: 'Open Graphics Arena',
    subtitle: `${totalReproduced} / ${totalIdeas} proved & 3-GPU timed WebGL2 crosses`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/cross-2dgs-restir-pt.webp',
        '/specimens/fft-ocean-live.webp',
        '/specimens/real-time-glints-live.webp',
      ],
    },
  },
  {
    route: '/benchmarks/',
    slug: 'benchmarks',
    accent: '#ffffff',
    title: 'GPU Weight Atlas',
    subtitle: `${totalSpecimens} specimens timed across Tesla T4, NVIDIA L4 & A100`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/schwarzschild-null-geodesic-lensing-live.webp',
        '/specimens/radiance-cascades-live.webp',
        '/specimens/fft-ocean-live.webp',
      ],
    },
  },
  {
    route: '/tools/',
    slug: 'tools',
    accent: '#ffffff',
    title: 'Tools & Hosted Runners',
    subtitle: `${totalTools} verified 3D tools · ${totalToolCats} categories · ${totalPipelines} pipelines`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/radiance-cascades-live.webp',
        '/specimens/schwarzschild-null-geodesic-lensing-live.webp',
        '/specimens/guilty-gear-xrd-shading-live.webp',
      ],
    },
  },
  {
    route: '/choose/',
    slug: 'choose',
    accent: '#ffffff',
    title: 'Pick My Stack',
    subtitle: `Rank ${totalTechs} techniques across 8 engines by stage & GPU budget`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/sdf-soft-shadows-spheres-box.webp',
        '/specimens/ggx-gold-polished.webp',
        '/specimens/froxel-volumetric-fog-live.webp',
      ],
    },
  },
  {
    route: '/for-agents/',
    slug: 'for-agents',
    accent: '#ffffff',
    title: 'For Coding Agents',
    subtitle: 'llms.txt · stdio MCP server · 384-d int8 RAG · zero keys',
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/exact-euclidean-distance-transform-specimen.webp',
        '/specimens/clustered-forward-shading-specimen.webp',
        '/specimens/voronoi-island-map-generation-specimen.webp',
      ],
    },
  },
  {
    route: '/sources/',
    slug: 'sources',
    accent: '#ffffff',
    title: 'Verified Sources',
    subtitle: `${sources.size} authority-checked papers, repositories & books`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/voronoi-island-map-generation-specimen.webp',
        '/specimens/froxel-volumetric-fog-live.webp',
        '/specimens/watercolor-rendering-curtis-live.webp',
      ],
    },
  },
  {
    route: '/about/',
    slug: 'about',
    accent: '#ffffff',
    title: 'Method & Provenance',
    subtitle: 'Authority-verified citations · headless EGL GPU benchmarks',
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/sdf-soft-shadows-spheres-box.webp',
        '/specimens/ggx-gold-polished.webp',
        '/specimens/exact-euclidean-distance-transform-specimen.webp',
      ],
    },
  },
  {
    route: '/index/',
    slug: 'index',
    accent: '#ffffff',
    title: 'A–Z Index',
    subtitle: `${totalTechs} techniques across 12 families · ${totalSpecimens} live specimens`,
    plate: {
      kind: 'triptych',
      images: [
        '/specimens/radiance-cascades-live.webp',
        '/specimens/real-time-glints-live.webp',
        '/specimens/shell-fur-rendering-live.webp',
      ],
    },
  },
];

for (const hub of hubSpecs) {
  addRoute(hub.route, hub.slug);
  imageJobs.push({ route: hub.route, slug: hub.slug, file: path.join(OUT_DIR, `${hub.slug}.jpg`), spec: hub });
}

// 2. All 12 Families
domains.forEach((d) => {
  const slug = `f-${d.id}`;
  const route = `/f/${d.id}/`;
  const renderedCount = d.techniques.filter((t) => provenPresetFor(t)).length;
  const famSpec = {
    route,
    slug,
    accent: FAMILY_COLOR[d.id] || '#ffffff',
    title: d.title,
    subtitle: renderedCount > 0
      ? `${d.techniques.length} techniques · ${renderedCount} live specimens`
      : `${d.techniques.length} verified techniques · 8 engines`,
    plate: {
      kind: 'triptych',
      images: pickFamilyMosaic(d.id).slice(0, 3),
    },
  };
  addRoute(route, slug);
  imageJobs.push({ route, slug, file: path.join(OUT_DIR, `${slug}.jpg`), spec: famSpec });
});

function panoramicCrossShader(ideaId, code) {
  if (ideaId === 'sun-glitter-ocean') {
    return String(code)
      .replace('bool useLeadr = uv.x > 0.0;', 'bool useLeadr = true;')
      .replace('vec2 suv = vec2(useLeadr ? uv.x - 0.25 : uv.x + 0.25, uv.y);', 'vec2 suv = uv;')
      .replace('if (abs(uv.x) < 0.003) col = vec3(0.95, 0.92, 0.86);', '// unified panoramic OG frame')
      // Realistic ocean wave steepness (prevents 65-deg normal tilts that caused marbled Fresnel contour bands)
      .replace(
        'float resWeight = exp(-pow(footprint * 2.1 / max(wLen, 0.02), 2.0));',
        'float resWeight = exp(-pow(footprint * 5.2 / max(wLen, 0.02), 2.0));',
      )
      .replace(
        'vec2 dSlope = dir * (amp * freq * cos(ph));',
        'vec2 dSlope = dir * (amp * freq * 0.34 * cos(ph));',
      )
      // Proper horizon footprint filtering (eliminates sub-pixel dark horizon stipple)
      .replace(
        'float fp = clamp(tHit / (iResolution.y * max(-rd.y, 0.035)) * 1.65, 0.015, 34.0);',
        'float fp = clamp(tHit / (iResolution.y * max(-rd.y, 0.006)) * 2.6, 0.03, 72.0);',
      )
      .replace(
        'fp = clamp(tHit / (iResolution.y * max(-rd.y, 0.035)) * 1.65, 0.015, 34.0);',
        'fp = clamp(tHit / (iResolution.y * max(-rd.y, 0.006)) * 2.6, 0.03, 72.0);',
      )
      // Dampen grazing ray-heightfield iteration overshoot near horizon
      .replace(
        'tHit = clamp((h - ro.y) / rd.y, 0.5, 260.0);',
        'float hDamp = h * 0.45 * smoothstep(95.0, 12.0, tHit); tHit = clamp((hDamp - ro.y) / rd.y, 0.8, 260.0);',
      )
      // Smooth sky reflection & deep pelagic water without harsh orange/blue cliff
      .replace(
        'vec3 reflSky = evalSky(R, sunDir) * 0.42;',
        'vec3 reflSky = mix(vec3(0.05, 0.11, 0.24), evalSky(normalize(vec3(R.x, max(R.y, 0.10), R.z)), sunDir), 0.58) * 0.55;',
      )
      .replace(
        'vec3 deepWater = vec3(0.003, 0.016, 0.042);',
        'vec3 deepWater = vec3(0.006, 0.025, 0.062);',
      )
      .replace(
        'vec3 sss = vec3(0.008, 0.13, 0.16) * pow(crest, 2.2) * pow(max(dot(V, -sunDir + N * 0.45), 0.0), 3.0) * 1.25;',
        'vec3 sss = vec3(0.004, 0.045, 0.080) * pow(crest, 2.6) * pow(max(dot(V, -sunDir + N * 0.35), 0.0), 3.5) * 0.45;',
      )
      .replace(
        'return glintSum * smoothstep(260.0, 6.0, dist);',
        'return glintSum * smoothstep(95.0, 10.0, dist) * smoothstep(2.0, 7.5, dist);',
      )
      .replace(
        'float foamMask = smoothstep(0.72, 1.15, slopeMag + hash21(floor(wp * 4.0)) * 0.16) * smoothstep(85.0, 10.0, tHit);',
        'float foamMask = smoothstep(0.55, 0.95, slopeMag) * smoothstep(40.0, 12.0, tHit) * 0.20;',
      );
  }
  return code;
}

function shortCrossSubtitle(parentTechs, fallbackIds, maxLen = 72) {
  const full = parentTechs.map((t) => t.title).join(' × ') || (fallbackIds || []).join(' × ');
  if (full.length <= maxLen) return full;
  // Prefer concise aliases or trimmed parent titles so subtitles NEVER truncate with an ellipsis
  const compact = parentTechs.map((t) => {
    const shortAlias = (t.aliases || []).find((a) => a.length >= 3 && a.length <= 24);
    if (t.title.length > 26 && shortAlias) return shortAlias;
    return t.title.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  }).join(' × ');
  return compact.length <= maxLen ? compact : compact.slice(0, maxLen).replace(/\s+[^\s]*$/, '');
}

// 3. All Reproduced Arena Crosses (hardware EGL specimen plate when proven, else WebGL2 shader)
for (const [ideaId, entry] of [...reproducedCrossMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const { sub, idea, code } = entry;
  const slug = `idea-${ideaId}`;
  const route = `/ideas/${ideaId}/`;
  const parentTechs = (idea.techniques || []).map((id) => techniques.get(id)).filter(Boolean);
  const famId = parentTechs[0]?.domain || 'gi';
  const pfImg = sub.preset?.id ? presetProofs[sub.preset.id]?.image : null;
  const crossSpec = {
    route,
    slug,
    accent: FAMILY_COLOR[famId] || '#ffffff',
    title: idea.title,
    subtitle: shortCrossSubtitle(parentTechs, idea.techniques),
    plate: pfImg
      ? { kind: 'image', image: pfImg }
      : { kind: 'shader', code: panoramicCrossShader(ideaId, code), time: 1.5 },
  };
  addRoute(route, slug);
  imageJobs.push({ route, slug, file: path.join(OUT_DIR, `${slug}.jpg`), spec: crossSpec });
}

// 4. All Rendered-Specimen Techniques (full-bleed plate + whisper-quiet single-line attribution)
for (const d of domains) {
  for (const t of d.techniques) {
    const pp = provenPresetFor(t);
    if (!pp) continue;
    const slug = `t-${t.id}`;
    const route = `/t/${t.id}/`;
    const auth = authority(t);
    const famName = FAMILY_SHORT[t.domain] || d.title;
    const metaParts = [auth || (t.year_introduced ? String(t.year_introduced) : null), famName].filter(Boolean);
    const techSpec = {
      route,
      slug,
      accent: FAMILY_COLOR[t.domain] || '#ffffff',
      title: t.title,
      subtitle: metaParts.join(' · '),
      plate: {
        kind: 'image',
        image: pp.pf.image,
      },
    };
    addRoute(route, slug);
    imageJobs.push({ route, slug, file: path.join(OUT_DIR, `${slug}.jpg`), spec: techSpec });
  }
}

// ------------------------------------------------------------------ Build 20 Flagship Video Jobs (100% Full-Bleed WebGL2)
function shaderForTech(tid) {
  const t = techniques.get(tid);
  if (!t) throw new Error(`Missing video technique: ${tid}`);
  const pr = (t.presets || []).find((x) => x.runtime === 'glsl-fragment' && x.code);
  if (!pr) throw new Error(`No GLSL preset for video technique: ${tid}`);
  let code = pr.code;
  if (tid === 'toksvig-mipmapping' && !/\biTime\b/.test(code)) {
    code = code.replace(
      'vec3 l = normalize(vec3(-0.4, 0.5, 0.8));',
      'vec3 l = normalize(vec3(-0.35 + 0.42 * sin(iTime * 1.8), 0.48 + 0.16 * cos(iTime * 1.4), 0.8));',
    );
  }
  return { t, pr, code };
}

// 1) Home video (/)
{
  const { code } = shaderForTech('radiance-cascades');
  videoJobs.push({
    route: '/',
    slug: 'home',
    file: path.join(OUT_DIR, 'home.mp4'),
    spec: {
      accent: FAMILY_COLOR.gi,
      title: 'A field guide to 3D techniques',
      subtitle: `${totalTechs} techniques · ${totalSpecimens} live WebGL2 shaders`,
      plate: { kind: 'shader', code },
    },
  });
}

// 2) Studio video (/studio/) — real full-bleed 2-pass WebGL2 FBO chain (Radiance Cascades → Film Halation & Grade)
{
  const { code: passACode } = shaderForTech('radiance-cascades');
  videoJobs.push({
    route: '/studio/',
    slug: 'studio',
    file: path.join(OUT_DIR, 'studio.mp4'),
    spec: {
      accent: '#ffffff',
      title: 'Cross Studio',
      subtitle: 'Radiance Cascades → Film Halation · Live WebGL2 FBO Pipeline',
      plate: { kind: 'chain', passACode, mode: 'film' },
    },
  });
}

// 3) Ideas video (/ideas/) — live full-bleed panoramic cross-sun-glitter-ocean shader
{
  const cross = reproducedCrossMap.get('sun-glitter-ocean');
  if (!cross) throw new Error('Missing reproduced cross: sun-glitter-ocean');
  videoJobs.push({
    route: '/ideas/',
    slug: 'ideas',
    file: path.join(OUT_DIR, 'ideas.mp4'),
    spec: {
      accent: FAMILY_COLOR.simulation,
      title: 'Open Graphics Arena',
      subtitle: `${totalReproduced} verified WebGL2 cross-proofs`,
      plate: { kind: 'shader', code: panoramicCrossShader('sun-glitter-ocean', cross.code) },
    },
  });
}

// 4) 12 signature technique videos
for (const tid of FLAGSHIP_TECH_VIDEOS) {
  const { t, code } = shaderForTech(tid);
  const auth = authority(t);
  const famName = FAMILY_SHORT[t.domain] || t.domain;
  videoJobs.push({
    route: `/t/${t.id}/`,
    slug: `t-${t.id}`,
    file: path.join(OUT_DIR, `t-${t.id}.mp4`),
    spec: {
      accent: FAMILY_COLOR[t.domain] || '#ffffff',
      title: t.title,
      subtitle: [auth || (t.year_introduced ? String(t.year_introduced) : null), famName].filter(Boolean).join(' · '),
      plate: { kind: 'shader', code },
    },
  });
}

// 5) 5 reproduced Arena cross videos
for (const cid of FLAGSHIP_CROSS_VIDEOS) {
  const cross = reproducedCrossMap.get(cid);
  if (!cross) throw new Error(`Missing reproduced cross for video: ${cid}`);
  const { idea, code } = cross;
  const parentTechs = (idea.techniques || []).map((id) => techniques.get(id)).filter(Boolean);
  const famId = parentTechs[0]?.domain || 'gi';
  videoJobs.push({
    route: `/ideas/${cid}/`,
    slug: `idea-${cid}`,
    file: path.join(OUT_DIR, `idea-${cid}.mp4`),
    spec: {
      accent: FAMILY_COLOR[famId] || '#ffffff',
      title: idea.title,
      subtitle: shortCrossSubtitle(parentTechs, idea.techniques, 62),
      plate: { kind: 'shader', code: panoramicCrossShader(cid, code) },
    },
  });
}

// ------------------------------------------------------------------ Card Host HTML (served in-memory, visual-first minimal craft)
const CARD_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
@font-face { font-family: "Archivo"; src: url("/fonts/archivo.woff2") format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; font-display: block; }
@font-face { font-family: "JetBrains Mono"; src: url("/fonts/jetbrains-mono.woff2") format("woff2"); font-weight: 100 800; font-display: block; }

:root {
  --accent: #ffffff;
  --sans: "Archivo", ui-sans-serif, system-ui, sans-serif;
  --mono: "JetBrains Mono", ui-monospace, monospace;
}

* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 1200px; height: 630px; overflow: hidden;
  background: #0b0c0e; color: #ffffff;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.stage {
  position: relative;
  width: 1200px; height: 630px;
  overflow: hidden;
  background: #0b0c0e;
}

.artwork {
  position: absolute;
  inset: 0;
  width: 100%; height: 100%;
}

.plate-img {
  width: 100%; height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
}

.plate-triptych {
  width: 100%; height: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  background: #0b0c0e;
}

.plate-triptych img {
  width: 100%; height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
}

.plate-canvas {
  width: 100%; height: 100%;
  display: block;
}

/* Smooth multi-stop optical scrim — zero harsh bars, artwork stays dominant */
.scrim-top {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    ellipse 38% 28% at 0% 0%,
    rgba(8, 9, 11, 0.78) 0%,
    rgba(8, 9, 11, 0.44) 48%,
    rgba(8, 9, 11, 0) 100%
  );
}

.scrim-bottom {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 36% 24% at 100% 100%, rgba(8, 9, 11, 0.68) 0%, rgba(8, 9, 11, 0) 100%),
    linear-gradient(
      to top,
      rgba(8, 9, 11, 0.92) 0%,
      rgba(8, 9, 11, 0.64) 24%,
      rgba(8, 9, 11, 0.22) 48%,
      rgba(8, 9, 11, 0.0) 70%
    );
}

/* Hairline optical rim so cards sit crisply inside light or dark social feeds */
.rim {
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.10);
}

.chrome {
  position: absolute;
  inset: 0;
  padding: 40px 48px 42px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  align-self: flex-start;
}

.brand-dot {
  width: 8px; height: 8px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.28), 0 1px 8px rgba(0, 0, 0, 0.55);
  flex: none;
}

.brand-name {
  font-family: var(--sans);
  font-weight: 660;
  font-stretch: 92%;
  font-size: 18px;
  letter-spacing: -0.02em;
  color: #ffffff;
  text-shadow: 0 1px 12px rgba(0, 0, 0, 0.55);
}

.bottom {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 36px;
}

.copy {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 870px;
  min-width: 0;
}

.title {
  font-family: var(--sans);
  font-weight: 660;
  font-stretch: 94%;
  font-size: 54px;
  line-height: 1.04;
  letter-spacing: -0.03em;
  color: #ffffff;
  text-wrap: balance;
  text-shadow: 0 2px 22px rgba(0, 0, 0, 0.44);
}

.subtitle {
  font-family: var(--sans);
  font-weight: 440;
  font-size: 18px;
  line-height: 1.32;
  letter-spacing: -0.005em;
  color: rgba(255, 255, 255, 0.84);
  text-shadow: 0 1px 12px rgba(0, 0, 0, 0.52);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.subtitle:empty { display: none; }

.host {
  font-family: var(--mono);
  font-weight: 480;
  font-size: 13.5px;
  letter-spacing: 0.01em;
  color: rgba(255, 255, 255, 0.82);
  text-shadow: 0 1px 12px rgba(0, 0, 0, 0.58);
  white-space: nowrap;
  flex: none;
  padding-bottom: 3px;
}

.hidden { display: none !important; }

/* ---------------- Video mode (720 x 404 full-bleed 16:9 H.264) ---------------- */
html.video-mode, body.video-mode, body.video-mode .stage {
  width: 720px; height: 404px;
}
body.video-mode .chrome {
  padding: 22px 28px 24px;
}
body.video-mode .brand {
  gap: 7px;
}
body.video-mode .brand-dot {
  width: 6px; height: 6px;
}
body.video-mode .brand-name {
  font-size: 12.5px;
}
body.video-mode .bottom {
  gap: 20px;
}
body.video-mode .copy {
  gap: 5px;
  max-width: 520px;
}
body.video-mode .title {
  font-size: 32px;
  line-height: 1.05;
}
body.video-mode .subtitle {
  font-size: 12.5px;
}
body.video-mode .host {
  font-size: 9.5px;
  padding-bottom: 2px;
}
</style>
</head>
<body>
<div class="stage">
  <div class="artwork">
    <img class="plate-img hidden" id="singleImg" alt="">
    <div class="plate-triptych hidden" id="triptych">
      <img id="t0" alt=""><img id="t1" alt=""><img id="t2" alt="">
    </div>
    <canvas class="plate-canvas hidden" id="glCanvas" width="1200" height="630"></canvas>
  </div>
  <div class="scrim-top"></div>
  <div class="scrim-bottom"></div>
  <div class="rim"></div>
  <div class="chrome">
    <div class="brand">
      <span class="brand-dot"></span>
      <span class="brand-name">Texel</span>
    </div>
    <div class="bottom">
      <div class="copy">
        <h1 class="title" id="title"></h1>
        <p class="subtitle" id="subtitle"></p>
      </div>
      <span class="host" id="host">${SITE_HOST}</span>
    </div>
  </div>
</div>

<script>
const isVideo = new URLSearchParams(location.search).get('mode') === 'video';
if (isVideo) {
  document.documentElement.classList.add('video-mode');
  document.body.classList.add('video-mode');
}

const el = (id) => document.getElementById(id);
const glCanvas = el('glCanvas');
const CANVAS_W = isVideo ? 720 : 1200;
const CANVAS_H = isVideo ? 404 : 630;
glCanvas.width = CANVAS_W;
glCanvas.height = CANVAS_H;

let gl = null;
let state = { progA: null, progB: null, fbo: null, tex: null, kind: null, fixedSplit: null };

function ensureGL() {
  if (!gl) {
    gl = glCanvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: true });
    if (!gl) throw new Error('WebGL2 unavailable');
  }
  return gl;
}

function clearGLResources() {
  if (!gl) return;
  if (state.progA) { gl.deleteProgram(state.progA); state.progA = null; }
  if (state.progB) { gl.deleteProgram(state.progB); state.progB = null; }
  if (state.fbo) { gl.deleteFramebuffer(state.fbo); state.fbo = null; }
  if (state.tex) { gl.deleteTexture(state.tex); state.tex = null; }
  state.kind = null;
  state.fixedSplit = null;
}

const FULLSCREEN_VS = '#version 300 es\\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}';

function stripHeader(src) {
  return String(src || '').replace(/^\\s*#version[^\\n]*\\n/, '').replace(/^\\s*precision[^\\n]*\\n/gm, '');
}

function compileProgram(glCtx, fsSrc) {
  const mk = (type, src) => {
    const sh = glCtx.createShader(type);
    glCtx.shaderSource(sh, src);
    glCtx.compileShader(sh);
    if (!glCtx.getShaderParameter(sh, glCtx.COMPILE_STATUS)) {
      const log = glCtx.getShaderInfoLog(sh);
      glCtx.deleteShader(sh);
      throw new Error('Shader compile: ' + log);
    }
    return sh;
  };
  const v = mk(glCtx.VERTEX_SHADER, FULLSCREEN_VS);
  const f = mk(glCtx.FRAGMENT_SHADER, fsSrc);
  const prog = glCtx.createProgram();
  glCtx.attachShader(prog, v);
  glCtx.attachShader(prog, f);
  glCtx.linkProgram(prog);
  glCtx.deleteShader(v);
  glCtx.deleteShader(f);
  if (!glCtx.getProgramParameter(prog, glCtx.LINK_STATUS)) {
    const log = glCtx.getProgramInfoLog(prog);
    glCtx.deleteProgram(prog);
    throw new Error('Program link: ' + log);
  }
  return prog;
}

function compileSingleShader(glCtx, code) {
  const fs = '#version 300 es\\nprecision highp float;\\nprecision highp int;\\nuniform vec3 iResolution;\\nuniform float iTime;\\nuniform vec4 iMouse;\\nuniform float uSplit;\\nout vec4 fragOutColor;\\n'
    + stripHeader(code)
    + '\\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);fragOutColor=vec4(c.rgb,1.0);}';
  return compileProgram(glCtx, fs);
}

const XDOG_PASSB_FS = \`#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform sampler2D u_passA;
uniform float u_split;
out vec4 fragOutColor;
vec3 sampleA(vec2 uv){ return texture(u_passA, clamp(uv, 0.001, 0.999)).rgb; }
void main(){
  vec2 uv = gl_FragCoord.xy / iResolution.xy;
  vec3 rawA = sampleA(uv);
  // Pass B: Kodak-inspired warm red halation bloom + print S-curve contrast grade
  vec2 px = 1.0 / iResolution.xy;
  vec3 halo = vec3(0.0);
  float wSum = 0.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 o = vec2(float(i), float(j));
      float w = exp(-dot(o, o) * 0.28);
      vec3 s = sampleA(uv + o * px * 3.5);
      float hi = smoothstep(0.45, 1.0, dot(s, vec3(0.299, 0.587, 0.114)));
      halo += s * hi * w;
      wSum += w;
    }
  }
  halo /= max(wSum, 1e-4);
  vec3 graded = rawA + halo * vec3(0.75, 0.22, 0.08) * 0.85;
  graded = clamp(graded * vec3(1.06, 0.98, 0.92), 0.0, 1.0);
  graded = smoothstep(vec3(-0.02), vec3(1.02), graded);
  vec3 outCol = uv.x < u_split ? rawA : graded;
  float dx = abs(uv.x - u_split) * iResolution.x;
  if (dx < 1.25) outCol = vec3(0.96);
  fragOutColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}\`;

function setupShader(plate) {
  const glCtx = ensureGL();
  clearGLResources();
  if (plate.kind === 'chain') {
    state.progA = compileSingleShader(glCtx, plate.passACode);
    state.progB = compileProgram(glCtx, XDOG_PASSB_FS);
    const tex = glCtx.createTexture();
    glCtx.bindTexture(glCtx.TEXTURE_2D, tex);
    glCtx.texImage2D(glCtx.TEXTURE_2D, 0, glCtx.RGBA8, CANVAS_W, CANVAS_H, 0, glCtx.RGBA, glCtx.UNSIGNED_BYTE, null);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MIN_FILTER, glCtx.LINEAR);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MAG_FILTER, glCtx.LINEAR);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_S, glCtx.CLAMP_TO_EDGE);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_T, glCtx.CLAMP_TO_EDGE);
    const fbo = glCtx.createFramebuffer();
    glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, fbo);
    glCtx.framebufferTexture2D(glCtx.FRAMEBUFFER, glCtx.COLOR_ATTACHMENT0, glCtx.TEXTURE_2D, tex, 0);
    glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, null);
    glCtx.bindTexture(glCtx.TEXTURE_2D, null);
    state.fbo = fbo;
    state.tex = tex;
    state.kind = 'chain';
    state.fixedSplit = typeof plate.split === 'number' ? plate.split : null;
  } else {
    state.progA = compileSingleShader(glCtx, plate.code);
    state.kind = 'shader';
  }
}

function drawGLFrame(t) {
  const glCtx = ensureGL();
  if (state.kind === 'chain') {
    glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, state.fbo);
    glCtx.viewport(0, 0, CANVAS_W, CANVAS_H);
    glCtx.useProgram(state.progA);
    glCtx.uniform3f(glCtx.getUniformLocation(state.progA, 'iResolution'), CANVAS_W, CANVAS_H, 1);
    glCtx.uniform1f(glCtx.getUniformLocation(state.progA, 'iTime'), t);
    glCtx.uniform4f(glCtx.getUniformLocation(state.progA, 'iMouse'), 0, 0, 0, 0);
    glCtx.drawArrays(glCtx.TRIANGLES, 0, 3);

    glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, null);
    glCtx.viewport(0, 0, CANVAS_W, CANVAS_H);
    glCtx.useProgram(state.progB);
    glCtx.activeTexture(glCtx.TEXTURE0);
    glCtx.bindTexture(glCtx.TEXTURE_2D, state.tex);
    glCtx.uniform1i(glCtx.getUniformLocation(state.progB, 'u_passA'), 0);
    glCtx.uniform3f(glCtx.getUniformLocation(state.progB, 'iResolution'), CANVAS_W, CANVAS_H, 1);
    glCtx.uniform1f(glCtx.getUniformLocation(state.progB, 'iTime'), t);
    const split = state.fixedSplit !== null ? state.fixedSplit : (0.5 + 0.34 * Math.sin((t - 0.5) * 2.51327));
    glCtx.uniform1f(glCtx.getUniformLocation(state.progB, 'u_split'), split);
    glCtx.drawArrays(glCtx.TRIANGLES, 0, 3);
    glCtx.finish();
  } else if (state.kind === 'shader') {
    glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, null);
    glCtx.viewport(0, 0, CANVAS_W, CANVAS_H);
    glCtx.useProgram(state.progA);
    glCtx.uniform3f(glCtx.getUniformLocation(state.progA, 'iResolution'), CANVAS_W, CANVAS_H, 1);
    glCtx.uniform1f(glCtx.getUniformLocation(state.progA, 'iTime'), t);
    glCtx.uniform4f(glCtx.getUniformLocation(state.progA, 'iMouse'), 0, 0, 0, 0);
    const sp = glCtx.getUniformLocation(state.progA, 'uSplit');
    if (sp) glCtx.uniform1f(sp, 0.5);
    glCtx.drawArrays(glCtx.TRIANGLES, 0, 3);
    glCtx.finish();
  }
}

function loadImg(imgEl, src) {
  return new Promise((resolve, reject) => {
    const abs = new URL(src, location.href).href;
    if (imgEl.src === abs && imgEl.complete && imgEl.naturalWidth > 0) {
      return resolve();
    }
    imgEl.onload = () => (imgEl.decode ? imgEl.decode().then(resolve, resolve) : resolve());
    imgEl.onerror = () => reject(new Error('Image failed: ' + src));
    imgEl.src = src;
  });
}

function titleFontSize(titleStr) {
  const n = (titleStr || '').length;
  if (isVideo) {
    if (n <= 24) return 32;
    if (n <= 38) return 28;
    return 24;
  }
  if (n <= 26) return 54;
  if (n <= 40) return 46;
  return 40;
}

function applyEditorial(spec) {
  document.documentElement.style.setProperty('--accent', spec.accent || '#ffffff');
  const titleEl = el('title');
  titleEl.textContent = spec.title || '';
  titleEl.style.fontSize = titleFontSize(spec.title) + 'px';
  el('subtitle').textContent = spec.subtitle || '';
}

window.renderCard = async (spec) => {
  applyEditorial(spec);
  const single = el('singleImg');
  const trip = el('triptych');
  single.classList.add('hidden');
  trip.classList.add('hidden');
  glCanvas.classList.add('hidden');

  if (spec.plate.kind === 'image') {
    single.classList.remove('hidden');
    await loadImg(single, spec.plate.image);
  } else if (spec.plate.kind === 'triptych') {
    trip.classList.remove('hidden');
    await Promise.all(spec.plate.images.slice(0, 3).map((src, i) => loadImg(el('t' + i), src)));
  } else if (spec.plate.kind === 'shader' || spec.plate.kind === 'chain') {
    glCanvas.classList.remove('hidden');
    setupShader(spec.plate);
    drawGLFrame(spec.plate.time ?? 1.5);
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};

window.initVideoCard = async (spec) => {
  applyEditorial(spec);
  el('singleImg').classList.add('hidden');
  el('triptych').classList.add('hidden');
  glCanvas.classList.remove('hidden');
  setupShader(spec.plate);
  drawGLFrame(0.5);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};

window.renderVideoFrame = async (t) => {
  drawGLFrame(t);
  await new Promise((r) => requestAnimationFrame(r));
};

window.waitFonts = async () => {
  await Promise.all([
    document.fonts.load('660 52px "Archivo"'),
    document.fonts.load('440 19px "Archivo"'),
    document.fonts.load('450 13px "JetBrains Mono"'),
  ]);
  await document.fonts.ready;
};
</script>
</body>
</html>`;

// ------------------------------------------------------------------ In-memory asset server
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startOgServer() {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (pathname === '/card.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(CARD_HTML);
    }
    if (pathname.startsWith('/fonts/') || pathname.startsWith('/specimens/')) {
      const target = path.join(p('site'), pathname);
      if (target.startsWith(p('site')) && fs.existsSync(target) && fs.statSync(target).isFile()) {
        res.writeHead(200, { 'content-type': MIME[path.extname(target)] || 'application/octet-stream' });
        return fs.createReadStream(target).pipe(res);
      }
    }
    res.writeHead(404);
    res.end('not found');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

// ------------------------------------------------------------------ Streamed JPEG optimization (PNG buffer -> optimal Huffman JPG, zero temp files)
function encodeCrispJpeg(pngBuffer, outPath, qScale = '8') {
  const res = spawnSync('ffmpeg', [
    '-y',
    '-loglevel', 'error',
    '-f', 'png_pipe',
    '-i', 'pipe:0',
    '-pix_fmt', 'yuvj420p',
    '-q:v', qScale,
    '-huffman', 'optimal',
    '-f', 'mjpeg',
    outPath,
  ], { input: pngBuffer, maxBuffer: 8 * 1024 * 1024 });
  if (res.status !== 0) {
    throw new Error(`ffmpeg jpeg encode failed (${res.status}): ${res.stderr?.toString() || ''}`);
  }
}

// ------------------------------------------------------------------ Streamed ffmpeg MP4 encoding
async function encodeVideoLoop(page, job) {
  const FRAMES = 50;
  const T_START = 0.5;
  const T_END = 3.0;
  const outPath = job.file;

  await page.evaluate((spec) => window.initVideoCard(spec), job.spec);

  const ff = spawn('ffmpeg', [
    '-y',
    '-loglevel', 'error',
    '-f', 'image2pipe',
    '-framerate', '20',
    '-vcodec', 'mjpeg',
    '-i', '-',
    '-vf', 'format=yuv420p',
    '-c:v', 'libx264',
    '-profile:v', 'main',
    '-pix_fmt', 'yuv420p',
    '-color_range', 'tv',
    '-movflags', '+faststart',
    '-crf', '26',
    '-maxrate', '520k',
    '-bufsize', '1040k',
    '-preset', 'medium',
    outPath,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });

  let stderr = '';
  ff.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  try {
    for (let i = 0; i < FRAMES; i++) {
      const t = T_START + (i / (FRAMES - 1)) * (T_END - T_START);
      await page.evaluate((tm) => window.renderVideoFrame(tm), t);
      const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) {
        await once(ff.stdin, 'drain');
      }
    }
    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code !== 0) {
      throw new Error(`ffmpeg exited ${code}: ${stderr.trim()}`);
    }
  } catch (err) {
    try { ff.kill('SIGKILL'); } catch { /* ignore */ }
    if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    throw err;
  }
}

// ------------------------------------------------------------------ Write manifest
function writeManifest() {
  const manifest = {};
  for (const { route, slug } of allRoutes) {
    const jpgPath = path.join(OUT_DIR, `${slug}.jpg`);
    const mp4Path = path.join(OUT_DIR, `${slug}.mp4`);
    const hasJpg = fs.existsSync(jpgPath) && fs.statSync(jpgPath).size > 0;
    const hasMp4 = fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 0;
    if (!hasJpg && !hasMp4) continue;
    const entry = {};
    if (hasJpg) {
      entry.image = `/og/${slug}.jpg`;
      entry.imageWidth = 1200;
      entry.imageHeight = 630;
    }
    if (hasMp4) {
      entry.video = `/og/${slug}.mp4`;
      entry.videoWidth = 720;
      entry.videoHeight = 404;
    }
    manifest[route] = entry;
  }
  const serialized = JSON.stringify(manifest, null, 2);
  const violations = privacyViolations(serialized);
  if (violations.length) {
    throw new Error(`Privacy violation in og-manifest.json: ${violations.join(', ')}`);
  }
  writeJSON(MANIFEST_PATH, manifest);
  return Object.keys(manifest).length;
}

// ------------------------------------------------------------------ Main
async function main() {
  const t0 = Date.now();
  const filterJob = (j) => {
    if (ONLY_SET && !ONLY_SET.has(j.slug)) return false;
    if (INCREMENTAL && fs.existsSync(j.file) && fs.statSync(j.file).size > 0) return false;
    return true;
  };

  const todoImages = VIDEOS_ONLY ? [] : imageJobs.filter(filterJob);
  const todoVideos = IMAGES_ONLY ? [] : videoJobs.filter(filterJob);

  console.log(`Texel OG generator · images: ${todoImages.length}/${imageJobs.length} · videos: ${todoVideos.length}/${videoJobs.length}${INCREMENTAL ? ' (incremental)' : ''}`);

  if (todoImages.length || todoVideos.length) {
    const { server, port } = await startOgServer();
    const browser = await chromium.launch({
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });

    try {
      // 1. Static 1200x630 JPG cards
      if (todoImages.length) {
        const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
        page.on('pageerror', (e) => console.error('pageerror(img):', e.message));
        await page.goto(`http://127.0.0.1:${port}/card.html?mode=image`, { waitUntil: 'load' });
        await page.evaluate(() => window.waitFonts());

        let done = 0;
        let totalBytes = 0;
        for (const job of todoImages) {
          await page.evaluate((spec) => window.renderCard(spec), job.spec);
          const pngBuf = await page.screenshot({ type: 'png' });
          encodeCrispJpeg(pngBuf, job.file, '8');
          const sz = fs.statSync(job.file).size;
          totalBytes += sz;
          done++;
          if (done % 25 === 0 || done === todoImages.length) {
            console.log(`  [img] ${done}/${todoImages.length} · latest: ${job.slug}.jpg (${(sz / 1024).toFixed(1)} KB) · cumulative ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
          }
        }
        await page.close();
      }

      // 2. Animated 720x404 MP4 loops (zero temp files on disk)
      if (todoVideos.length) {
        const page = await browser.newPage({ viewport: { width: 720, height: 404 }, deviceScaleFactor: 1 });
        page.on('pageerror', (e) => console.error('pageerror(vid):', e.message));
        await page.goto(`http://127.0.0.1:${port}/card.html?mode=video`, { waitUntil: 'load' });
        await page.evaluate(() => window.waitFonts());

        let done = 0;
        let totalBytes = 0;
        for (const job of todoVideos) {
          const vt0 = Date.now();
          await encodeVideoLoop(page, job);
          const sz = fs.statSync(job.file).size;
          totalBytes += sz;
          done++;
          console.log(`  [vid] ${done}/${todoVideos.length} · ${job.slug}.mp4 (${(sz / 1024).toFixed(1)} KB, ${((Date.now() - vt0) / 1000).toFixed(1)}s)`);
        }
        console.log(`  [vid] total video bytes: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
        await page.close();
      }
    } finally {
      await browser.close();
      server.close();
    }
  }

  const routeCount = writeManifest();
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`Done in ${elapsed}s · manifest routes: ${routeCount} -> ${path.relative(p(), MANIFEST_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
