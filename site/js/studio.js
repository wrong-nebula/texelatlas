// studio.js: Live Multiplayer Cross Studio for Texel (/studio/).
// Deterministic LWW-Register CRDT over BroadcastChannel (instant multi-tab) + optional
// serverless WebRTC DataChannel (cross-device P2P) + Live 2-Pass WebGL2 FBO Chain Compositor
// + side-by-side live WebGL2 multi-specimen preview. Zero external dependencies.
import { synthMaterialGlsl, synthTonemapGlsl } from './specimen-lab.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 8);

const CHAIN_MODES = [
  { id: 'kuwahara', label: 'Edge-Aware Kuwahara over Pass A' },
  { id: 'bayer', label: 'Bayer Ordered Dither over Pass A' },
  { id: 'xdog', label: 'XDoG Ink Contours over Pass A' },
  { id: 'chromatic', label: 'Chromatic / Spectral Split over Pass A' },
  { id: 'cross', label: 'Screen / Multiply / Luminance-Mask Cross (A × B)' },
];
const CHAIN_MODE_IDS = new Set(CHAIN_MODES.map((m) => m.id));

function defaultChainMode(ids = []) {
  const joined = ids.slice(1).join(' ').toLowerCase();
  if (/kuwahara|painterly|bilateral/.test(joined)) return 'kuwahara';
  if (/dither|bayer|halftone|blue-noise/.test(joined)) return 'bayer';
  if (/contour|outline|sobel|xdog|edge|ink|hatch|toon/.test(joined)) return 'xdog';
  if (/chromatic|aberration|dispersion|lens|spectral|bloom/.test(joined)) return 'chromatic';
  return ids.length >= 2 ? 'cross' : 'kuwahara';
}

function parseHash() {
  const h = location.hash.replace(/^#/, '');
  const p = new URLSearchParams(h);
  return {
    room: p.get('room') || `texel-${uid()}`,
    nodes: (p.get('nodes') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4),
    idea: p.get('idea') || '',
    title: p.get('title') || '',
  };
}

function stripGlslHeader(fragBody) {
  return String(fragBody || '').replace(/^\s*#version[^\n]*\n/, '').replace(/^\s*precision[^\n]*\n/gm, '');
}

function compileProgram(gl, vsSrc, fsSrc) {
  const mk = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(log || 'Shader compile error');
    }
    return sh;
  };
  const v = mk(gl.VERTEX_SHADER, vsSrc);
  const f = mk(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(log || 'Program link error');
  }
  return prog;
}

const FULLSCREEN_VS = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}';

function compileGL2(gl, fragBody) {
  const cleaned = stripGlslHeader(fragBody);
  const fs = `#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec3 iResolution;\nuniform float iTime;\nuniform vec4 iMouse;\nout vec4 fragOutColor;\n${cleaned}\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);fragOutColor=vec4(c.rgb,1.0);}`;
  return compileProgram(gl, FULLSCREEN_VS, fs);
}

const CHAIN_PASSB_BODIES = {
  kuwahara: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec2 px = (1.0 / iResolution.xy) * max(0.6, u_scale * 1.6);
  vec3 m[4]; vec3 s[4];
  for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
  const int R = 2;
  float n = float((R + 1) * (R + 1));
  for (int j = -R; j <= 0; j++) {
    for (int i = -R; i <= 0; i++) {
      vec3 c0 = _tx_sampleA(uv + vec2(float(i), float(j)) * px);
      vec3 c1 = _tx_sampleA(uv + vec2(float(-i), float(j)) * px);
      vec3 c2 = _tx_sampleA(uv + vec2(float(i), float(-j)) * px);
      vec3 c3 = _tx_sampleA(uv + vec2(float(-i), float(-j)) * px);
      m[0] += c0; s[0] += c0 * c0;
      m[1] += c1; s[1] += c1 * c1;
      m[2] += c2; s[2] += c2 * c2;
      m[3] += c3; s[3] += c3 * c3;
    }
  }
  vec3 best = rawA;
  float minVar = 1e9;
  for (int k = 0; k < 4; k++) {
    m[k] /= n;
    vec3 v = abs(s[k] / n - m[k] * m[k]);
    float sig = v.r + v.g + v.b;
    if (sig < minVar) { minVar = sig; best = m[k]; }
  }
  return mix(rawA, best, u_strength);
}`,
  bayer: `
float _tx_bayer2(vec2 a) {
  a = floor(a);
  return fract(dot(a, vec2(0.5, a.y * 0.75)));
}
float _tx_bayer8(vec2 p) {
  vec2 f = mod(floor(p), 8.0);
  float b2 = _tx_bayer2(f);
  float b4 = _tx_bayer2(floor(f * 0.5));
  float b8 = _tx_bayer2(floor(f * 0.25));
  return (b8 * 0.25 + b4) * 0.25 + b2;
}
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  float cell = max(1.0, floor(1.0 + u_scale * 2.0 + 0.5));
  vec2 gridUv = (floor(gl_FragCoord.xy / cell) + 0.5) * cell / iResolution.xy;
  vec3 src = _tx_sampleA(gridUv);
  float thr = _tx_bayer8(gl_FragCoord.xy / cell) - 0.5;
  float levels = mix(6.0, 2.0, clamp(u_strength, 0.0, 1.0));
  vec3 q = floor(src * levels + 0.5 + thr) / levels;
  return mix(rawA, clamp(q, 0.0, 1.0), u_strength);
}`,
  xdog: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec2 px = (1.0 / iResolution.xy) * max(0.45, u_scale);
  float c0 = _tx_luma(rawA);
  float g1 = c0 * 0.25;
  float g2 = c0 * 0.20;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      vec2 o = vec2(float(i), float(j));
      float w = (i == 0 || j == 0) ? 0.125 : 0.0625;
      g1 += _tx_luma(_tx_sampleA(uv + o * px)) * w;
      g2 += _tx_luma(_tx_sampleA(uv + o * px * 2.2)) * (w * 1.06667);
    }
  }
  float dog = g1 - 0.98 * g2;
  float eps = -0.012;
  float ink = dog >= eps ? 1.0 : 1.0 + tanh(32.0 * (dog - eps));
  ink = clamp(ink, 0.0, 1.0);
  vec3 paper = vec3(0.955, 0.950, 0.935);
  vec3 tinted = mix(rawA, mix(paper, rawA, 0.45), 0.35 * u_strength);
  vec3 inked = mix(vec3(0.07, 0.075, 0.085), tinted, ink);
  return mix(rawA, inked, u_strength);
}`,
  chromatic: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec2 center = iMouse.z > 0.5 ? (iMouse.xy / iResolution.xy) : vec2(0.5);
  vec2 dir = uv - center;
  float dist = length(dir);
  vec2 shift = dir * (0.024 * u_scale * (0.4 + dist * 1.6));
  vec3 c0 = _tx_sampleA(uv + shift * 1.00);
  vec3 c1 = _tx_sampleA(uv + shift * 0.45);
  vec3 c2 = _tx_sampleA(uv);
  vec3 c3 = _tx_sampleA(uv - shift * 0.45);
  vec3 c4 = _tx_sampleA(uv - shift * 1.00);
  vec3 spec = vec3(
    c0.r * 0.55 + c1.r * 0.35 + c2.r * 0.10,
    c1.g * 0.25 + c2.g * 0.50 + c3.g * 0.25,
    c2.b * 0.10 + c3.b * 0.35 + c4.b * 0.55
  );
  float vig = 1.0 - 0.18 * clamp(dist * dist * 1.4, 0.0, 1.0);
  return mix(rawA, spec * vig, u_strength);
}`,
  cross: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec3 rawB = u_hasB > 0.5
    ? _tx_sampleB(uv)
    : _tx_sampleA(vec2(1.0 - uv.x, uv.y) + 0.015 * vec2(sin(uv.y * 12.0 + iTime), cos(uv.x * 12.0)));
  float lA = _tx_luma(rawA);
  float lB = _tx_luma(rawB);
  vec3 mult = rawA * mix(vec3(1.0), rawB * 1.35, 0.85);
  vec3 scrn = 1.0 - (1.0 - rawA) * (1.0 - rawB);
  float mask = smoothstep(0.18, 0.82, clamp(lA * 0.6 + lB * 0.4, 0.0, 1.0));
  vec3 lumaCross = mix(mult, scrn, mask);
  float regime = clamp((u_scale - 0.25) / 2.75, 0.0, 1.0);
  vec3 modeCol = regime < 0.5
    ? mix(mult, lumaCross, regime * 2.0)
    : mix(lumaCross, scrn, (regime - 0.5) * 2.0);
  return mix(rawA, modeCol, u_strength);
}`,
};

function compileChainPassB(gl, modeId) {
  const body = CHAIN_PASSB_BODIES[modeId] || CHAIN_PASSB_BODIES.kuwahara;
  const fs = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform vec4 iMouse;
uniform sampler2D u_passA;
uniform sampler2D u_passB;
uniform float u_strength;
uniform float u_scale;
uniform float u_split;
uniform float u_abEnabled;
uniform float u_hasB;
#define iChannel0 u_passA
#define iChannel1 u_passB
out vec4 fragOutColor;
float _tx_luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 _tx_sampleA(vec2 uv){ return texture(u_passA, clamp(uv, 0.001, 0.999)).rgb; }
vec3 _tx_sampleB(vec2 uv){ return texture(u_passB, clamp(uv, 0.001, 0.999)).rgb; }
${body}
void main(){
  vec2 uv = gl_FragCoord.xy / iResolution.xy;
  vec3 rawA = _tx_sampleA(uv);
  vec3 outCol = _tx_chainPass(uv, rawA);
  if (u_abEnabled > 0.5) {
    float dx = abs(uv.x - u_split) * iResolution.x;
    if (uv.x < u_split) outCol = rawA;
    if (dx < 1.25) outCol = vec3(1.0);
  }
  fragOutColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}`;
  return compileProgram(gl, FULLSCREEN_VS, fs);
}

function createFBO(gl, w = 512, h = 512) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { fbo, tex, w, h };
}

function resolvePreset(tech) {
  if (!tech) return null;
  const presets = tech.presets || [];
  const pr = presets.find((p) => p.runtime === 'glsl-fragment' && p.code)
    || presets.find((p) => (p.runtime === 'three-material' || p.runtime === 'three-tonemap') && p.params);
  if (!pr) return null;
  const code = pr.runtime === 'glsl-fragment'
    ? pr.code
    : pr.runtime === 'three-material'
      ? synthMaterialGlsl(pr.params)
      : synthTonemapGlsl(pr.params);
  return { pr, code };
}

function buildExportableGlsl(passACode, modeId, strength, scale) {
  const cleanedA = stripGlslHeader(passACode).replace(/\bvoid\s+mainImage\s*\(/, 'void _tx_passA(');
  const body = CHAIN_PASSB_BODIES[modeId] || CHAIN_PASSB_BODIES.kuwahara;
  return `// Exported from Texel Cross Studio (2-pass FBO chain folded into single-pass GLSL ES 3.00)
const float CHAIN_STRENGTH = ${Number(strength).toFixed(4)}; // P
const float CHAIN_SCALE = ${Number(scale).toFixed(4)}; // P
${cleanedA}
float _tx_luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 _tx_sampleA(vec2 uv){ vec4 o = vec4(0.0); _tx_passA(o, clamp(uv, 0.001, 0.999) * iResolution.xy); return clamp(o.rgb, 0.0, 1.0); }
vec3 _tx_sampleB(vec2 uv){ return _tx_sampleA(vec2(1.0 - uv.x, uv.y)); }
#define u_strength CHAIN_STRENGTH
#define u_scale CHAIN_SCALE
#define u_hasB 0.0
${body}
#undef u_strength
#undef u_scale
#undef u_hasB
void mainImage(out vec4 fragColor, in vec2 fragCoord){
  vec2 uv = fragCoord / iResolution.xy;
  vec3 rawA = _tx_sampleA(uv);
  fragColor = vec4(clamp(_tx_chainPass(uv, rawA), 0.0, 1.0), 1.0);
}`;
}

// Lightweight LWW-Register Map CRDT with Lamport clocks
class StudioCRDT {
  constructor(peerId, initial = {}) {
    this.peerId = peerId;
    this.clock = 1;
    this.regs = {};
    for (const [k, v] of Object.entries(initial)) {
      this.regs[k] = { val: v, ts: 0, peer: '' };
    }
  }
  get(k) { return this.regs[k]?.val; }
  set(k, val) {
    this.clock += 1;
    this.regs[k] = { val, ts: this.clock, peer: this.peerId };
    return { key: k, reg: this.regs[k] };
  }
  snapshot() { return { clock: this.clock, regs: this.regs }; }
  mergeSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return false;
    let changed = false;
    if (typeof snap.clock === 'number' && snap.clock > this.clock) this.clock = snap.clock;
    for (const [k, incoming] of Object.entries(snap.regs || {})) {
      if (this.mergeRegister(k, incoming)) changed = true;
    }
    return changed;
  }
  mergeRegister(k, incoming) {
    if (!incoming || typeof incoming.ts !== 'number') return false;
    if (incoming.ts > this.clock) this.clock = incoming.ts;
    const cur = this.regs[k];
    const wins = !cur || incoming.ts > cur.ts || (incoming.ts === cur.ts && String(incoming.peer) > String(cur.peer));
    if (wins) {
      this.regs[k] = incoming;
      return true;
    }
    return false;
  }
}

export async function initStudio() {
  const root = document.querySelector('[data-studio]');
  if (!root) return;

  const init = parseHash();
  const peerId = `peer-${uid()}`;
  const roomId = init.room;

  const [chooseRes, ideasRes] = await Promise.all([
    fetch('/api/v1/choose.json').then((r) => r.json()),
    fetch('/api/v1/ideas.json').then((r) => r.json()),
  ]);
  const rows = chooseRes.rows || [];
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const ideas = ideasRes || [];

  // If ?idea=... or #idea=..., seed nodes from that cross
  let seedNodes = init.nodes.filter((id) => byId[id]);
  let seedTitle = init.title || '';
  if (init.idea) {
    const found = ideas.find((i) => i.id === init.idea);
    if (found) {
      if (!seedNodes.length) seedNodes = found.techniques.filter((id) => byId[id]);
      if (!seedTitle) seedTitle = found.title;
    }
  }
  if (!seedNodes.length) seedNodes = ['toksvig-mipmapping', 'toon-shading'].filter((id) => byId[id]);

  const crdt = new StudioCRDT(peerId, {
    nodes: seedNodes,
    title: seedTitle || 'Untitled cross',
    notes: '',
    mix: 0.5,
    chainMode: defaultChainMode(seedNodes),
    chainStrength: 0.85,
    chainScale: 1.0,
  });

  // Multiplayer transport: BroadcastChannel + optional WebRTC DataChannel
  const peers = new Map([[peerId, Date.now()]]);
  let bc = null;
  let rtcPc = null;
  let rtcDc = null;

  const sendMsg = (msg) => {
    if (bc) try { bc.postMessage(msg); } catch {}
    if (rtcDc && rtcDc.readyState === 'open') try { rtcDc.send(JSON.stringify(msg)); } catch {}
  };

  const broadcastUpdate = (upd) => sendMsg({ type: 'op', peer: peerId, ...upd });
  const broadcastState = () => sendMsg({ type: 'sync', peer: peerId, snap: crdt.snapshot() });

  // DOM handles
  const roomEl = root.querySelector('[data-room-id]');
  const peerBadge = root.querySelector('[data-peer-status]');
  const titleInput = root.querySelector('[data-studio-title]');
  const notesInput = root.querySelector('[data-studio-notes]');
  const picker = root.querySelector('[data-studio-picker]');
  const addBtn = root.querySelector('[data-studio-add]');
  const optimizeBtn = root.querySelector('[data-studio-optimize]');
  const nodeList = root.querySelector('[data-studio-nodes]');
  const graphEl = root.querySelector('[data-studio-graph]');
  const verdictEl = root.querySelector('[data-studio-verdict]');
  const chainWrap = root.querySelector('[data-studio-chain]');
  const previewWrap = root.querySelector('[data-studio-preview]');
  const mixInput = root.querySelector('[data-studio-mix]');
  const mixOut = root.querySelector('[data-studio-mix-out]');
  const exportBtn = root.querySelector('[data-studio-export]');
  const shareBtn = root.querySelector('[data-studio-share]');
  const exportOut = root.querySelector('[data-studio-export-out]');

  // Populate picker with all 401 species, highlighting live-shader ones
  picker.innerHTML = `<option value="">Add a technique…</option>` + rows
    .slice()
    .sort((a, b) => (b.presets_rendered - a.presets_rendered) || a.title.localeCompare(b.title))
    .map((r) => `<option value="${esc(r.id)}">${esc(r.title)}${r.presets_rendered ? ' · live' : ''} (${esc(r.stage)})</option>`)
    .join('');

  if (roomEl) roomEl.textContent = roomId;

  const updateUrlHash = () => {
    const p = new URLSearchParams();
    p.set('room', roomId);
    const ns = crdt.get('nodes') || [];
    if (ns.length) p.set('nodes', ns.join(','));
    if (init.idea) p.set('idea', init.idea);
    history.replaceState(null, '', `#${p.toString()}`);
  };

  const updatePeerBadge = () => {
    const now = Date.now();
    for (const [k, ts] of peers) if (k !== peerId && now - ts > 8000) peers.delete(k);
    const n = peers.size;
    if (peerBadge) {
      peerBadge.innerHTML = `<span class="dot${n > 1 ? ' active' : ''}" aria-hidden="true"></span>${n === 1 ? 'Solo · syncs across tabs' : `${n} connected`}`;
      peerBadge.dataset.peerCount = String(n);
    }
  };

  // Compute optimal dataflow permutation
  function optimizeOrder(ids) {
    const ts = ids.map((id) => byId[id]).filter(Boolean);
    if (ts.length < 2) return ids;
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
    let best = null;
    for (const order of perms(ts)) {
      const score = order.slice(1).filter((t, i) => (order[i].outputs || []).some((o) => (t.inputs || []).includes(o))).length;
      if (!best || score > best.score) best = { ids: order.map((t) => t.id), score };
    }
    return best.ids;
  }

  // Live WebGL2 multi-specimen + 2-Pass FBO chain compositor state
  const techCache = new Map();
  let activeCanvases = [];
  let latestLive = [];
  let previewRaf = 0;
  let previewTimer = 0;
  let previewSyncTimer = 0;
  let chainState = null;

  async function fetchTech(id) {
    if (techCache.has(id)) return techCache.get(id);
    const data = await fetch(`/api/v1/t/${id}.json`).then((r) => r.json());
    techCache.set(id, data);
    return data;
  }

  function destroyChain() {
    if (!chainState) return;
    const { gl, progA, progB, progModes, fboA, fboB, vao } = chainState;
    if (gl) {
      try {
        if (progA) gl.deleteProgram(progA);
        if (progB) gl.deleteProgram(progB);
        if (progModes) {
          for (const p of Object.values(progModes)) gl.deleteProgram(p);
        }
        if (fboA) { gl.deleteFramebuffer(fboA.fbo); gl.deleteTexture(fboA.tex); }
        if (fboB) { gl.deleteFramebuffer(fboB.fbo); gl.deleteTexture(fboB.tex); }
        if (vao) gl.deleteVertexArray(vao);
      } catch {}
    }
    chainState = null;
  }

  function destroyPreviewCanvases() {
    for (const item of activeCanvases) {
      try {
        if (item.prog) item.gl.deleteProgram(item.prog);
        if (item.vao) item.gl.deleteVertexArray(item.vao);
      } catch {}
    }
    activeCanvases = [];
  }

  function syncChainHudFromCrdt() {
    if (!chainState) return;
    const mode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const strength = Number(crdt.get('chainStrength') ?? 0.85);
    const scale = Number(crdt.get('chainScale') ?? 1.0);
    if (chainState.modeSel && chainState.modeSel.value !== mode) chainState.modeSel.value = mode;
    if (chainState.strInput) chainState.strInput.value = String(strength);
    if (chainState.strOut) chainState.strOut.textContent = strength.toFixed(2);
    if (chainState.scaleInput) chainState.scaleInput.value = String(scale);
    if (chainState.scaleOut) chainState.scaleOut.textContent = scale.toFixed(2);
  }

  function exportCrossProofJson() {
    const ids = crdt.get('nodes') || [];
    const match = ideas.find((i) => ids.length >= 2 && ids.every((id) => i.techniques.includes(id)));
    const slug = (crdt.get('title') || ids.join('-')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'custom-cross';
    const modeId = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const modeLabel = CHAIN_MODES.find((m) => m.id === modeId)?.label || modeId;
    const strength = Number(crdt.get('chainStrength') ?? 0.85);
    const scale = Number(crdt.get('chainScale') ?? 1.0);
    const passA = latestLive[0] || null;
    const passB = latestLive[1] || null;
    const defaultSummary = passA
      ? `Live 2-pass WebGL2 FBO chain combining ${ids.join(' × ')} via ${modeLabel} (strength ${strength.toFixed(2)}, scale ${scale.toFixed(2)}).`
      : `Live Studio experiment combining ${ids.join(' × ')}.`;
    const sub = {
      id: `cross-${slug}`,
      kind: 'cross-proof',
      contributor: { handle: 'your-github-handle', type: 'human' },
      submitted_at: new Date().toISOString().slice(0, 10),
      idea_id: match?.id || init.idea || '<matching-idea-id>',
      status: 'claimed',
      summary: (crdt.get('notes') || defaultSummary).slice(0, 280),
      demo_url: location.href,
      license: 'MIT',
      pipeline: ids,
    };
    if (passA) {
      sub.chain = {
        mode: modeId,
        mode_label: modeLabel,
        pass_a: passA.t.id,
        pass_b: passB ? passB.t.id : null,
        strength: Number(strength.toFixed(3)),
        scale: Number(scale.toFixed(3)),
        fbo_resolution: '512x512',
      };
      sub.preset = {
        id: `cross-${slug}`,
        title: `${(crdt.get('title') || ids.join(' × ')).slice(0, 64)} (${modeId})`,
        runtime: 'glsl-fragment',
        license_note: 'Generated in Texel Studio 2-pass FBO chain composer (MIT).',
        code: buildExportableGlsl(passA.code, modeId, strength, scale),
      };
    }
    const subText = JSON.stringify(sub, null, 2);
    const prUrl = `https://github.com/wrong-nebula/texelatlas/new/main?filename=${encodeURIComponent(`data/submissions/${sub.id}.json`)}&value=${encodeURIComponent(subText)}`;
    exportOut.hidden = false;
    exportOut.innerHTML = `<p class="studio-export-cap">Save as <code>data/submissions/${esc(sub.id)}.json</code> and run <code>node scripts/verify-submission.mjs --prove</code>, or <a href="${prUrl}" target="_blank" rel="noopener">Submit PR on GitHub →</a>:</p><div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code>${esc(subText)}</code></pre></div>`;
    return sub;
  }

  function mountChainCompositor(ids, live) {
    destroyChain();
    if (!chainWrap) return;
    if (ids.length < 2 || !live.length) {
      chainWrap.hidden = true;
      chainWrap.innerHTML = '';
      return;
    }

    const passA = live[0];
    const passB = live[1] || null;
    const curMode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : defaultChainMode(ids);
    const curStrength = Number(crdt.get('chainStrength') ?? 0.85);
    const curScale = Number(crdt.get('chainScale') ?? 1.0);

    chainWrap.hidden = false;
    chainWrap.innerHTML = `
      <div class="studio-chain-head">
        <h2 class="section-title">Live 2-pass FBO chain</h2>
        <span class="studio-chain-pass">Pass A: ${esc(passA.t.title)}${passB ? ` → Pass B: ${esc(passB.t.title)}` : ' → Pass B: Post chain'}</span>
      </div>
      <div class="studio-chain">
        <div class="lab-stage studio-chain-stage">
          <canvas width="512" height="512" data-chain-canvas aria-label="Live 2-pass WebGL2 FBO chain composite"></canvas>
          <div class="lab-hud lab-hud-top">
            <span class="lab-live-tag"><span class="dot" aria-hidden="true"></span>2-Pass FBO</span>
            <div class="lab-hud-acts">
              <span class="studio-chain-ms" data-chain-ms>—</span>
              <button type="button" class="lab-hud-btn" data-chain-pause aria-pressed="false">Pause</button>
              <button type="button" class="lab-hud-btn" data-chain-ab aria-pressed="false">A/B</button>
              <button type="button" class="lab-hud-btn" data-chain-hud-toggle aria-expanded="true">Hide</button>
            </div>
          </div>
          <div class="lab-hud lab-hud-bottom lab-panel" data-chain-panel>
            <label class="studio-chain-mode">
              <span>Chain Mode (Pass B sampling u_passA)</span>
              <select class="studio-chain-select" data-chain-mode aria-label="Chain mode">
                ${CHAIN_MODES.map((m) => `<option value="${esc(m.id)}"${m.id === curMode ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}
              </select>
            </label>
            <div class="lab-split-ctl" data-chain-split-ctl hidden>
              <label><span>Pass A / Chain wipe<output data-chain-split-out>50%</output></span><input class="tx-range" type="range" min="0" max="100" value="50" data-chain-split></label>
            </div>
            <div class="lab-sliders cols-2">
              <label><span>Blend / Strength<output data-chain-str-out>${curStrength.toFixed(2)}</output></span><input class="tx-range" type="range" min="0" max="1" step="0.01" value="${curStrength}" data-chain-strength></label>
              <label><span>Scale / Radius<output data-chain-scale-out>${curScale.toFixed(2)}</output></span><input class="tx-range" type="range" min="0.25" max="3" step="0.05" value="${curScale}" data-chain-scale></label>
            </div>
            <div class="lab-hud-foot">
              <button type="button" class="lab-hud-btn" data-chain-reset>Reset</button>
              <button type="button" class="lab-hud-btn" data-chain-export>Export Cross-Proof JSON</button>
            </div>
          </div>
        </div>
      </div>`;

    const cv = chainWrap.querySelector('[data-chain-canvas]');
    const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) {
      cv.replaceWith(Object.assign(document.createElement('p'), { className: 'lab-err', textContent: 'WebGL2 is unavailable in this browser.' }));
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    let progA = null;
    const progModes = {};
    try {
      progA = compileGL2(gl, passA.code);
      progModes[curMode] = compileChainPassB(gl, curMode);
    } catch (e) {
      gl.deleteVertexArray(vao);
      if (progA) gl.deleteProgram(progA);
      cv.replaceWith(Object.assign(document.createElement('p'), { className: 'lab-err', textContent: `2-pass chain compile error: ${e.message}` }));
      return;
    }

    const fboA = createFBO(gl, 512, 512);

    const modeSel = chainWrap.querySelector('[data-chain-mode]');
    const strInput = chainWrap.querySelector('[data-chain-strength]');
    const strOut = chainWrap.querySelector('[data-chain-str-out]');
    const scaleInput = chainWrap.querySelector('[data-chain-scale]');
    const scaleOut = chainWrap.querySelector('[data-chain-scale-out]');
    const splitCtl = chainWrap.querySelector('[data-chain-split-ctl]');
    const splitInput = chainWrap.querySelector('[data-chain-split]');
    const splitOut = chainWrap.querySelector('[data-chain-split-out]');
    const pauseBtn = chainWrap.querySelector('[data-chain-pause]');
    const abBtn = chainWrap.querySelector('[data-chain-ab]');
    const hudToggleBtn = chainWrap.querySelector('[data-chain-hud-toggle]');
    const panel = chainWrap.querySelector('[data-chain-panel]');
    const msEl = chainWrap.querySelector('[data-chain-ms]');

    chainState = {
      gl,
      cv,
      vao,
      progA,
      progB: null,
      passBCode: passB ? passB.code : null,
      passBTried: false,
      progModes,
      fboA,
      fboB: null,
      paused: false,
      abEnabled: false,
      split: 0.5,
      mouse: [0, 0, 0, 0],
      tNow: 1.5,
      modeSel,
      strInput,
      strOut,
      scaleInput,
      scaleOut,
      msEl,
      frameCount: 0,
      accumMs: 0,
    };

    const ensurePassB = () => {
      if (chainState.passBTried || !chainState.passBCode) return Boolean(chainState.progB && chainState.fboB);
      chainState.passBTried = true;
      try {
        chainState.progB = compileGL2(gl, chainState.passBCode);
        chainState.fboB = createFBO(gl, 512, 512);
        return true;
      } catch {
        chainState.progB = null;
        return false;
      }
    };
    chainState.ensurePassB = ensurePassB;

    const getModeProg = (m) => {
      if (!chainState.progModes[m]) {
        chainState.progModes[m] = compileChainPassB(gl, m);
      }
      return chainState.progModes[m];
    };
    chainState.getModeProg = getModeProg;

    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect();
      chainState.mouse[0] = ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width;
      chainState.mouse[1] = (1 - (e.clientY - r.top) / Math.max(1, r.height)) * cv.height;
    });
    cv.addEventListener('pointerdown', () => { chainState.mouse[2] = 1; });
    cv.addEventListener('pointerup', () => { chainState.mouse[2] = 0; });

    modeSel.addEventListener('change', () => {
      const m = CHAIN_MODE_IDS.has(modeSel.value) ? modeSel.value : 'kuwahara';
      broadcastUpdate(crdt.set('chainMode', m));
      renderChainFrame(0);
    });
    strInput.addEventListener('input', () => {
      const v = Number(strInput.value);
      strOut.textContent = v.toFixed(2);
      broadcastUpdate(crdt.set('chainStrength', v));
      renderChainFrame(0);
    });
    scaleInput.addEventListener('input', () => {
      const v = Number(scaleInput.value);
      scaleOut.textContent = v.toFixed(2);
      broadcastUpdate(crdt.set('chainScale', v));
      renderChainFrame(0);
    });
    splitInput.addEventListener('input', () => {
      chainState.split = Number(splitInput.value) / 100;
      splitOut.textContent = `${splitInput.value}%`;
      renderChainFrame(0);
    });

    pauseBtn.addEventListener('click', () => {
      chainState.paused = !chainState.paused;
      pauseBtn.textContent = chainState.paused ? 'Play' : 'Pause';
      pauseBtn.setAttribute('aria-pressed', String(chainState.paused));
    });

    const setHudOpen = (open) => {
      panel.hidden = !open;
      hudToggleBtn.setAttribute('aria-expanded', String(open));
      hudToggleBtn.textContent = open ? 'Hide' : 'Controls';
    };
    hudToggleBtn.addEventListener('click', () => setHudOpen(panel.hidden));

    abBtn.addEventListener('click', () => {
      chainState.abEnabled = !chainState.abEnabled;
      splitCtl.hidden = !chainState.abEnabled;
      abBtn.setAttribute('aria-pressed', String(chainState.abEnabled));
      if (chainState.abEnabled) setHudOpen(true);
      renderChainFrame(0);
    });

    chainWrap.querySelector('[data-chain-reset]')?.addEventListener('click', () => {
      const defMode = defaultChainMode(crdt.get('nodes') || []);
      broadcastUpdate(crdt.set('chainMode', defMode));
      broadcastUpdate(crdt.set('chainStrength', 0.85));
      broadcastUpdate(crdt.set('chainScale', 1.0));
      chainState.split = 0.5;
      splitInput.value = '50';
      splitOut.textContent = '50%';
      syncChainHudFromCrdt();
      renderChainFrame(0);
    });

    chainWrap.querySelector('[data-chain-export]')?.addEventListener('click', () => {
      exportCrossProofJson();
      exportOut?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function renderChainFrame(dt) {
    if (!chainState) return;
    const st = chainState;
    const { gl, cv, vao, progA, fboA } = st;
    if (!st.paused) st.tNow += dt;
    const t = st.tNow;
    const mode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const strength = Number(crdt.get('chainStrength') ?? 0.85);
    const scale = Number(crdt.get('chainScale') ?? 1.0);
    const tStart = performance.now();

    gl.bindVertexArray(vao);

    // Pass A -> offscreen 512x512 RGBA8 FBO (texA)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboA.fbo);
    gl.viewport(0, 0, fboA.w, fboA.h);
    gl.useProgram(progA);
    gl.uniform3f(gl.getUniformLocation(progA, 'iResolution'), fboA.w, fboA.h, 1);
    gl.uniform1f(gl.getUniformLocation(progA, 'iTime'), t);
    gl.uniform4f(gl.getUniformLocation(progA, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Optional Pass B source -> offscreen 512x512 RGBA8 FBO (texB) when needed for cross mode
    const useB = mode === 'cross' && st.ensurePassB();
    if (useB) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, st.fboB.fbo);
      gl.viewport(0, 0, st.fboB.w, st.fboB.h);
      gl.useProgram(st.progB);
      gl.uniform3f(gl.getUniformLocation(st.progB, 'iResolution'), st.fboB.w, st.fboB.h, 1);
      gl.uniform1f(gl.getUniformLocation(st.progB, 'iTime'), t);
      gl.uniform4f(gl.getUniformLocation(st.progB, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Final Pass B chain composite -> screen canvas
    let progPassB;
    try { progPassB = st.getModeProg(mode); } catch { progPassB = st.getModeProg('kuwahara'); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.useProgram(progPassB);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
    gl.uniform1i(gl.getUniformLocation(progPassB, 'u_passA'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, useB ? st.fboB.tex : fboA.tex);
    gl.uniform1i(gl.getUniformLocation(progPassB, 'u_passB'), 1);
    gl.uniform3f(gl.getUniformLocation(progPassB, 'iResolution'), cv.width, cv.height, 1);
    gl.uniform1f(gl.getUniformLocation(progPassB, 'iTime'), t);
    gl.uniform4f(gl.getUniformLocation(progPassB, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
    gl.uniform1f(gl.getUniformLocation(progPassB, 'u_strength'), strength);
    gl.uniform1f(gl.getUniformLocation(progPassB, 'u_scale'), scale);
    gl.uniform1f(gl.getUniformLocation(progPassB, 'u_split'), st.split);
    gl.uniform1f(gl.getUniformLocation(progPassB, 'u_abEnabled'), st.abEnabled ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(progPassB, 'u_hasB'), useB ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Unbind textures cleanly after draw
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);

    st.accumMs += performance.now() - tStart;
    st.frameCount++;
    if (st.msEl && st.frameCount % 15 === 0) {
      st.msEl.textContent = `${(st.accumMs / 15).toFixed(1)} ms`;
      st.accumMs = 0;
    }
  }

  let lastPreviewKey = '';
  let previewSeq = 0;
  async function syncPreview() {
    const ids = crdt.get('nodes') || [];
    const key = ids.join(',');
    if (key === lastPreviewKey) return;
    lastPreviewKey = key;
    const seq = ++previewSeq;

    cancelAnimationFrame(previewRaf);
    clearTimeout(previewTimer);
    destroyPreviewCanvases();
    destroyChain();
    if (!previewWrap) return;

    const techs = await Promise.all(ids.map((id) => fetchTech(id).catch(() => null)));
    if (seq !== previewSeq) return; // superseded by newer node list

    const live = [];
    for (const t of techs) {
      if (!t) continue;
      const resolved = resolvePreset(t);
      if (resolved) live.push({ t, pr: resolved.pr, code: resolved.code });
    }
    latestLive = live;

    mountChainCompositor(ids, live);

    if (!live.length) {
      previewWrap.innerHTML = `<p class="studio-empty">No WebGL2 fragment preset in this selection yet. Pick a technique marked <code>· live</code> to preview side by side.</p>`;
      return;
    }

    previewWrap.innerHTML = `<div class="studio-viewports">${live.map(({ t }, idx) => `
      <div class="studio-vp">
        <canvas width="256" height="256" data-vp="${idx}" aria-label="Live WebGL2 specimen for ${esc(t.title)}"></canvas>
        <div class="studio-vp-cap"><strong title="${esc(t.title)}">${esc(t.title)}</strong></div>
      </div>`).join('')}
      ${live.length >= 2 ? `<div class="studio-vp composite"><canvas width="256" height="256" data-vp-comp aria-label="Live A/B split composite"></canvas><div class="studio-vp-cap"><strong>A/B split</strong><span class="mono" data-comp-ms>—</span></div></div>` : ''}
    </div>`;

    const compiled = [];
    for (let i = 0; i < live.length; i++) {
      const cv = previewWrap.querySelector(`[data-vp="${i}"]`);
      const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true });
      if (!gl) continue;
      try {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const prog = compileGL2(gl, live[i].code);
        compiled.push({ gl, cv, prog, vao });
      } catch (e) {
        cv.replaceWith(Object.assign(document.createElement('p'), { className: 'lab-err', textContent: `Shader error: ${e.message}` }));
      }
    }
    const compCv = previewWrap.querySelector('[data-vp-comp]');
    const compCtx = compCv ? compCv.getContext('2d') : null;
    const compMsEl = previewWrap.querySelector('[data-comp-ms]');
    activeCanvases = compiled;

    const scheduleNext = (frameMs) => {
      if (seq !== previewSeq) return;
      if (frameMs > 35) {
        previewTimer = setTimeout(() => {
          if (seq === previewSeq) previewRaf = requestAnimationFrame(loop);
        }, Math.min(180, Math.round(frameMs * 1.2)));
      } else {
        previewRaf = requestAnimationFrame(loop);
      }
    };

    let t0 = performance.now();
    let lastNow = t0;
    let frameCount = 0;
    let accumMs = 0;
    const loop = (now) => {
      if (seq !== previewSeq) return;
      if (document.hidden) { lastNow = now; previewRaf = requestAnimationFrame(loop); return; }
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      const t = 1.5 + (now - t0) / 1000;
      const totalStart = performance.now();

      // Render 2-pass FBO chain composite
      renderChainFrame(dt);

      // Render side-by-side parent specimens + A/B split
      const fStart = performance.now();
      for (const item of activeCanvases) {
        const { gl, cv, prog, vao } = item;
        gl.bindVertexArray(vao);
        gl.useProgram(prog);
        gl.viewport(0, 0, cv.width, cv.height);
        gl.uniform3f(gl.getUniformLocation(prog, 'iResolution'), cv.width, cv.height, 1);
        gl.uniform1f(gl.getUniformLocation(prog, 'iTime'), t);
        gl.uniform4f(gl.getUniformLocation(prog, 'iMouse'), 0, 0, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (compCtx && activeCanvases.length >= 2) {
        const mix = Number(crdt.get('mix') ?? 0.5);
        const w = compCv.width, h = compCv.height;
        const cut = Math.round(w * mix);
        compCtx.clearRect(0, 0, w, h);
        compCtx.drawImage(activeCanvases[0].cv, 0, 0, w, h);
        compCtx.save();
        compCtx.beginPath();
        compCtx.rect(cut, 0, w - cut, h);
        compCtx.clip();
        compCtx.drawImage(activeCanvases[1].cv, 0, 0, w, h);
        compCtx.restore();
        compCtx.fillStyle = '#ffffff';
        compCtx.fillRect(Math.max(0, cut - 1), 0, 2, h);
      }
      accumMs += performance.now() - fStart;
      frameCount++;
      if (compMsEl && frameCount % 15 === 0) {
        compMsEl.textContent = `${(accumMs / 15).toFixed(1)} ms`;
        accumMs = 0;
      }
      scheduleNext(performance.now() - totalStart);
    };
    previewRaf = requestAnimationFrame(loop);
  }

  function render() {
    const ids = crdt.get('nodes') || [];
    const ts = ids.map((id) => byId[id]).filter(Boolean);
    if (titleInput && document.activeElement !== titleInput) titleInput.value = crdt.get('title') || '';
    if (notesInput && document.activeElement !== notesInput) notesInput.value = crdt.get('notes') || '';
    const mixVal = Number(crdt.get('mix') ?? 0.5);
    if (mixInput) mixInput.value = String(Math.round(mixVal * 100));
    if (mixOut) mixOut.textContent = `${Math.round(mixVal * 100)}%`;
    syncChainHudFromCrdt();

    nodeList.innerHTML = ts.map((t, i) => `
      <li class="studio-node">
        <div class="info">
          <a href="/t/${t.id}/"><strong>${esc(t.title)}</strong></a>
          <span class="meta">${esc(t.stage)} · ${esc(t.realtime)}${t.presets_rendered ? ' · live' : ''}</span>
        </div>
        <div class="acts">
          <button type="button" class="lab-btn" data-move="-1" data-idx="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button type="button" class="lab-btn" data-move="1" data-idx="${i}" ${i === ts.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
          <button type="button" class="lab-btn" data-remove="${i}" aria-label="Remove">×</button>
        </div>
      </li>`).join('') || '<li class="studio-empty">Add 2–4 techniques.</li>';

    // Dataflow SVG
    const edges = ts.slice(1).map((t, i) => (ts[i].outputs || []).filter((o) => (t.inputs || []).includes(o)));
    const connected = edges.filter((e) => e.length).length;
    const W = 640, bh = 66, gap = 52, H = Math.max(86, ts.length * bh + Math.max(0, ts.length - 1) * gap + 20);
    let svg = `<svg class="flow" viewBox="0 0 ${W} ${H}" role="img" aria-label="Collaborative pipeline dataflow">`;
    ts.forEach((t, i) => {
      const y = 10 + i * (bh + gap);
      if (i > 0) {
        const e = edges[i - 1], y0 = y - gap;
        svg += `<line class="edge ${e.length ? 'ok' : 'no'}" style="--len:${gap}" x1="${W / 2}" y1="${y0}" x2="${W / 2}" y2="${y}"/><text x="${W / 2 + 12}" y="${y - gap / 2 + 5}" font-family="JetBrains Mono, monospace" font-size="13" fill="${e.length ? '#15171a' : '#6e747b'}">${e.length ? esc(e.join(', ')) : 'adapter / composite needed'}</text>`;
      }
      svg += `<rect x="1" y="${y}" width="${W - 2}" height="${bh}" fill="#fff" stroke="#15171a"/><text x="16" y="${y + 28}" font-family="Archivo, sans-serif" font-weight="700" font-size="18" fill="#15171a">${esc(t.title)}</text><text x="16" y="${y + 50}" font-family="JetBrains Mono, monospace" font-size="12" fill="#565c63">in: ${esc((t.inputs || []).join(', ') || '—')} · out: ${esc((t.outputs || []).join(', ') || '—')}</text>`;
    });
    svg += '</svg>';
    graphEl.innerHTML = svg;

    const matching = ideas.filter((i) => ids.length >= 2 && (ids.every((id) => i.techniques.includes(id)) || i.techniques.every((id) => ids.includes(id))));
    const statusText = ts.length < 2
      ? 'Add at least two techniques.'
      : connected === ts.length - 1
        ? `Connected (${connected}/${ts.length - 1} ${connected === 1 ? 'edge' : 'edges'}).`
        : connected > 0
          ? `Partial connection (${connected}/${ts.length - 1} edges). Try Auto-order.`
          : 'No direct buffer match — requires an adapter pass.';
    verdictEl.innerHTML = `<p class="studio-verdict-main">${esc(statusText)}</p>${matching.length ? `<p class="studio-verdict-match">Matches cross: ${matching.map((m) => `<a href="/ideas/${m.id}/">${esc(m.title)}</a>`).join(', ')}</p>` : ''}`;

    updateUrlHash();
    clearTimeout(previewSyncTimer);
    previewSyncTimer = setTimeout(() => { syncPreview(); }, lastPreviewKey ? 50 : 0);
  }

  // Incoming multiplayer messages
  function handleIncoming(msg) {
    if (!msg || msg.peer === peerId) return;
    peers.set(msg.peer, Date.now());
    updatePeerBadge();
    if (msg.type === 'hello') {
      broadcastState();
    } else if (msg.type === 'sync') {
      if (crdt.mergeSnapshot(msg.snap)) render();
    } else if (msg.type === 'op') {
      if (crdt.mergeRegister(msg.key, msg.reg)) render();
    }
  }

  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(`texel-studio:${roomId}`);
    bc.onmessage = (e) => handleIncoming(e.data);
    sendMsg({ type: 'hello', peer: peerId });
    setInterval(() => { sendMsg({ type: 'ping', peer: peerId }); updatePeerBadge(); }, 2500);
  }

  // UI mutations
  addBtn?.addEventListener('click', () => {
    const id = picker.value;
    if (!id || !byId[id]) return;
    const cur = [...(crdt.get('nodes') || [])];
    if (cur.includes(id) || cur.length >= 4) return;
    cur.push(id);
    broadcastUpdate(crdt.set('nodes', cur));
    picker.value = '';
    render();
  });

  optimizeBtn?.addEventListener('click', () => {
    const opt = optimizeOrder(crdt.get('nodes') || []);
    broadcastUpdate(crdt.set('nodes', opt));
    render();
  });

  nodeList?.addEventListener('click', (e) => {
    const mv = e.target.closest('[data-move]');
    if (mv) {
      const idx = Number(mv.dataset.idx), d = Number(mv.dataset.move);
      const cur = [...(crdt.get('nodes') || [])];
      const target = idx + d;
      if (target >= 0 && target < cur.length) {
        [cur[idx], cur[target]] = [cur[target], cur[idx]];
        broadcastUpdate(crdt.set('nodes', cur));
        render();
      }
      return;
    }
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      const idx = Number(rm.dataset.remove);
      const cur = [...(crdt.get('nodes') || [])];
      cur.splice(idx, 1);
      broadcastUpdate(crdt.set('nodes', cur));
      render();
    }
  });

  titleInput?.addEventListener('input', () => {
    broadcastUpdate(crdt.set('title', titleInput.value));
  });
  notesInput?.addEventListener('input', () => {
    broadcastUpdate(crdt.set('notes', notesInput.value));
  });
  mixInput?.addEventListener('input', () => {
    const val = Number(mixInput.value) / 100;
    broadcastUpdate(crdt.set('mix', val));
    if (mixOut) mixOut.textContent = `${mixInput.value}%`;
  });

  shareBtn?.addEventListener('click', async () => {
    updateUrlHash();
    try { await navigator.clipboard.writeText(location.href); shareBtn.textContent = 'Copied'; setTimeout(() => (shareBtn.textContent = 'Copy link'), 1400); }
    catch { shareBtn.textContent = 'URL updated'; }
  });

  exportBtn?.addEventListener('click', () => {
    exportCrossProofJson();
  });

  // Serverless WebRTC DataChannel handshake (for cross-machine P2P without a relay server)
  const rtcOfferBtn = root.querySelector('[data-rtc-offer]');
  const rtcAcceptBtn = root.querySelector('[data-rtc-accept]');
  const rtcOut = root.querySelector('[data-rtc-out]');
  const rtcIn = root.querySelector('[data-rtc-in]');

  const wireDc = (dc) => {
    rtcDc = dc;
    dc.onopen = () => { sendMsg({ type: 'hello', peer: peerId }); updatePeerBadge(); };
    dc.onmessage = (e) => { try { handleIncoming(JSON.parse(e.data)); } catch {} };
  };

  rtcOfferBtn?.addEventListener('click', async () => {
    rtcPc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    wireDc(rtcPc.createDataChannel('texel-crdt'));
    const offer = await rtcPc.createOffer();
    await rtcPc.setLocalDescription(offer);
    await new Promise((r) => {
      if (rtcPc.iceGatheringState === 'complete') return r();
      rtcPc.onicegatheringstatechange = () => { if (rtcPc.iceGatheringState === 'complete') r(); };
      setTimeout(r, 1200);
    });
    if (rtcOut) rtcOut.value = btoa(JSON.stringify(rtcPc.localDescription));
  });

  rtcAcceptBtn?.addEventListener('click', async () => {
    if (!rtcIn?.value.trim()) return;
    const desc = JSON.parse(atob(rtcIn.value.trim()));
    if (desc.type === 'offer') {
      rtcPc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      rtcPc.ondatachannel = (e) => wireDc(e.channel);
      await rtcPc.setRemoteDescription(desc);
      const ans = await rtcPc.createAnswer();
      await rtcPc.setLocalDescription(ans);
      await new Promise((r) => {
        if (rtcPc.iceGatheringState === 'complete') return r();
        rtcPc.onicegatheringstatechange = () => { if (rtcPc.iceGatheringState === 'complete') r(); };
        setTimeout(r, 1200);
      });
      if (rtcOut) rtcOut.value = btoa(JSON.stringify(rtcPc.localDescription));
    } else if (desc.type === 'answer' && rtcPc) {
      await rtcPc.setRemoteDescription(desc);
    }
  });

  updatePeerBadge();
  render();
}
