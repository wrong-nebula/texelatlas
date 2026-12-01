// studio.js: Live Multiplayer Cross Studio for Texel (/studio/).
// Deterministic LWW-Register CRDT over BroadcastChannel (instant multi-tab) + optional
// serverless WebRTC DataChannel (cross-device P2P) + Live N-Pass (3-Pass) WebGL2 FBO Chain Compositor
// + Buffer Inspector + Curated Starters + side-by-side live WebGL2 multi-specimen preview. Zero external dependencies.
import { synthMaterialGlsl, synthTonemapGlsl, extractParams, patchGlslParams } from './specimen-lab.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 8);

const CHAIN_MODES = [
  { id: 'technique-chain', label: 'True Multi-Pass (Technique FBO Chain)' },
  { id: 'kuwahara', label: 'Edge-Aware Kuwahara' },
  { id: 'bayer', label: 'Bayer Ordered Dither' },
  { id: 'xdog', label: 'XDoG Ink Contours' },
  { id: 'chromatic', label: 'Chromatic / Spectral Split' },
  { id: 'cross', label: 'Luminance-Mask Cross (A × B)' },
];
const CHAIN_MODE_IDS = new Set(CHAIN_MODES.map((m) => m.id));

const PASS3_MODES = [
  { id: 'none', label: 'None (2-pass)' },
  { id: 'xdog', label: 'XDoG Ink Contours' },
  { id: 'bayer', label: 'Bayer Ordered Dither' },
  { id: 'kuwahara', label: 'Edge-Aware Kuwahara' },
  { id: 'chromatic', label: 'Chromatic / Spectral Split' },
  { id: 'agx', label: 'AgX Filmic Tonemap' },
  { id: 'bloom', label: 'Dual-Filter Bloom' },
];
const PASS3_MODE_IDS = new Set(PASS3_MODES.map((m) => m.id));

const INSPECT_MODES = [
  { id: 'final', label: 'Final Output' },
  { id: 'pass1', label: 'Pass 1 (FBO 0)' },
  { id: 'pass2', label: 'Pass 2 (FBO 1)' },
  { id: 'pass3', label: 'Pass 3 (FBO 2)' },
  { id: 'luma', label: 'Luminance' },
  { id: 'sobel', label: 'Sobel Edges' },
];
const INSPECT_MODE_IDS = new Set(INSPECT_MODES.map((m) => m.id));

const STARTERS = [
  {
    id: 'radiance-dither',
    label: 'Radiance × Dither',
    nodes: ['radiance-cascades', 'ordered-dithering-bayer'],
    chainMode: 'bayer',
    pass3Mode: 'none',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'Radiance Cascades × Bayer Dither',
  },
  {
    id: 'ggx-kuwahara-agx',
    label: 'GGX → Kuwahara → AgX',
    nodes: ['ggx-trowbridge-reitz', 'kuwahara-filter', 'agx-tonemapping'],
    chainMode: 'technique-chain',
    pass3Mode: 'none',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'GGX BRDF → Kuwahara → AgX Tonemap (3-Pass FBO)',
  },
  {
    id: 'ocean-spectral',
    label: 'Ocean × Spectral Film',
    nodes: ['fft-ocean', 'film-emulation'],
    chainMode: 'chromatic',
    pass3Mode: 'none',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'FFT Ocean × Spectral Film',
  },
  {
    id: 'toksvig-toon',
    label: 'Toksvig × Toon Ink',
    nodes: ['toksvig-mipmapping', 'toon-shading'],
    chainMode: 'xdog',
    pass3Mode: 'kuwahara',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'Toksvig × XDoG Ink × Kuwahara',
  },
  {
    id: 'sky-fog',
    label: 'Sky × Volumetric Fog',
    nodes: ['hosek-wilkie-sky', 'froxel-volumetric-fog'],
    chainMode: 'cross',
    pass3Mode: 'chromatic',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'Hosek Sky × Volumetric Fog × Spectral',
  },
  {
    id: 'greebling-paint',
    label: 'Greebling × Paint',
    nodes: ['greebling', 'watercolor-rendering-curtis'],
    chainMode: 'kuwahara',
    pass3Mode: 'xdog',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'Greebling × Kuwahara × Ink',
  },
  {
    id: 'glints-fur',
    label: 'Glints × Fur Cross',
    nodes: ['real-time-glints', 'shell-fur-rendering'],
    chainMode: 'cross',
    pass3Mode: 'none',
    chainStrength: 0.85,
    chainScale: 1.0,
    title: 'Real-Time Glints × Shell Fur',
  },
];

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
  const fs = `#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec3 iResolution;\nuniform float iTime;\nuniform vec4 iMouse;\nuniform vec4 uStageCam;\nuniform vec4 uStageMeta;\nout vec4 fragOutColor;\n${cleaned}\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);fragOutColor=vec4(c.rgb,1.0);}`;
  return compileProgram(gl, FULLSCREEN_VS, fs);
}

function resolveTechniquePassOp(techId = '') {
  const s = String(techId).toLowerCase();
  if (/kuwahara|painterly|watercolor|bilateral/.test(s)) return 'kuwahara';
  if (/bayer|dither|halftone|blue-noise|obra-dinn/.test(s)) return 'bayer';
  if (/xdog|contour|outline|sobel|edge|ink|hatch|toon|cel/.test(s)) return 'xdog';
  if (/chromatic|aberration|dispersion|spectral|film-emulation|ntsc/.test(s)) return 'chromatic';
  if (/agx/.test(s)) return 'agx';
  if (/aces|reinhard|hable|filmic|pbr-neutral|tonemap/.test(s)) return 'aces';
  if (/bloom|flare|glare/.test(s)) return 'bloom';
  if (/posteriz|oklab-palette|pixel-art/.test(s)) return 'posterize';
  return 'cross';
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
  agx: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec3 lin = pow(max(rawA, vec3(0.0)), vec3(2.2)) * max(0.25, u_scale * 1.35);
  mat3 inset = mat3(
    0.842479, 0.042328, 0.042376,
    0.078434, 0.878469, 0.078434,
    0.079224, 0.079166, 0.879143
  );
  vec3 x = max(inset * lin, vec3(1e-5));
  vec3 lv = clamp((log2(x) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 mapped = lv * lv * (3.0 - 2.0 * lv);
  mapped = pow(clamp(mapped, 0.0, 1.0), vec3(1.08));
  return mix(rawA, mapped, u_strength);
}`,
  aces: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec3 x = pow(max(rawA, vec3(0.0)), vec3(2.2)) * max(0.25, u_scale * 1.45);
  vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  mapped = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
  return mix(rawA, mapped, u_strength);
}`,
  bloom: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  vec2 px = (1.0 / iResolution.xy) * max(1.0, u_scale * 3.5);
  vec3 glow = vec3(0.0);
  float wsum = 0.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      float w = exp(-0.35 * float(i * i + j * j));
      vec3 c = _tx_sampleA(uv + vec2(float(i), float(j)) * px);
      float br = max(0.0, _tx_luma(c) - 0.55);
      glow += c * br * w;
      wsum += w;
    }
  }
  vec3 outCol = rawA + (glow / max(wsum, 0.001)) * (1.8 * u_strength);
  return clamp(outCol, 0.0, 1.0);
}`,
  posterize: `
vec3 _tx_chainPass(vec2 uv, vec3 rawA) {
  float bands = max(2.0, floor(mix(12.0, 3.0, clamp(u_strength, 0.0, 1.0)) + 0.5));
  vec3 q = floor(rawA * bands + 0.5) / bands;
  return mix(rawA, clamp(q, 0.0, 1.0), u_strength);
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
uniform sampler2D u_baseA;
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
    if (uv.x < u_split) outCol = texture(u_baseA, clamp(uv, 0.001, 0.999)).rgb;
    if (dx < 1.25) outCol = vec3(1.0);
  }
  fragOutColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}`;
  return compileProgram(gl, FULLSCREEN_VS, fs);
}

function compileInspectPass(gl) {
  const fs = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform sampler2D u_tex;
uniform int u_mode;
out vec4 fragOutColor;
float _tx_luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 _tx_sample(vec2 uv){ return texture(u_tex, clamp(uv, 0.001, 0.999)).rgb; }
void main(){
  vec2 uv = gl_FragCoord.xy / iResolution.xy;
  vec3 c = _tx_sample(uv);
  if (u_mode == 1) {
    float l = _tx_luma(c);
    fragOutColor = vec4(vec3(l), 1.0);
    return;
  }
  if (u_mode == 2) {
    vec2 px = 1.0 / iResolution.xy;
    float tl = _tx_luma(_tx_sample(uv + vec2(-px.x,  px.y)));
    float tc = _tx_luma(_tx_sample(uv + vec2(  0.0,  px.y)));
    float tr = _tx_luma(_tx_sample(uv + vec2( px.x,  px.y)));
    float ml = _tx_luma(_tx_sample(uv + vec2(-px.x,   0.0)));
    float mr = _tx_luma(_tx_sample(uv + vec2( px.x,   0.0)));
    float bl = _tx_luma(_tx_sample(uv + vec2(-px.x, -px.y)));
    float bc = _tx_luma(_tx_sample(uv + vec2(  0.0, -px.y)));
    float br = _tx_luma(_tx_sample(uv + vec2( px.x, -px.y)));
    float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
    float mag = clamp(length(vec2(gx, gy)) * 2.2, 0.0, 1.0);
    fragOutColor = vec4(vec3(mag), 1.0);
    return;
  }
  fragOutColor = vec4(clamp(c, 0.0, 1.0), 1.0);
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

const PASS3_EXPORT_FINISH = {
  bayer: `
float _tx_p3_b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float _tx_p3_b8(vec2 p){ vec2 f = mod(floor(p), 8.0); return (_tx_p3_b2(floor(f * 0.25)) * 0.25 + _tx_p3_b2(floor(f * 0.5))) * 0.25 + _tx_p3_b2(f); }
vec3 _tx_finishPass(vec2 uv, vec3 rawA, vec3 p2){
  float cell = max(1.0, floor(1.0 + CHAIN_SCALE * 2.0 + 0.5));
  float thr = _tx_p3_b8(gl_FragCoord.xy / cell) - 0.5;
  float levels = mix(6.0, 2.0, clamp(CHAIN_STRENGTH, 0.0, 1.0));
  vec3 q = floor(p2 * levels + 0.5 + thr) / levels;
  return mix(p2, clamp(q, 0.0, 1.0), CHAIN_STRENGTH * 0.85);
}`,
  xdog: `
vec3 _tx_finishPass(vec2 uv, vec3 rawA, vec3 p2){
  vec2 px = (1.0 / iResolution.xy) * max(0.5, CHAIN_SCALE);
  float c0 = _tx_luma(rawA);
  float gx = _tx_luma(_tx_sampleA(uv + vec2(px.x, 0.0))) - _tx_luma(_tx_sampleA(uv - vec2(px.x, 0.0)));
  float gy = _tx_luma(_tx_sampleA(uv + vec2(0.0, px.y))) - _tx_luma(_tx_sampleA(uv - vec2(0.0, px.y)));
  float edge = smoothstep(0.06, 0.22, length(vec2(gx, gy)) + abs(c0 - _tx_luma(p2)) * 0.35);
  return mix(p2, vec3(0.07, 0.075, 0.085), edge * CHAIN_STRENGTH);
}`,
  kuwahara: `
vec3 _tx_finishPass(vec2 uv, vec3 rawA, vec3 p2){
  vec2 px = (1.0 / iResolution.xy) * max(0.8, CHAIN_SCALE * 1.4);
  vec3 a0 = _tx_sampleA(uv + vec2(px.x, px.y));
  vec3 a1 = _tx_sampleA(uv + vec2(-px.x, px.y));
  vec3 a2 = _tx_sampleA(uv + vec2(px.x, -px.y));
  vec3 a3 = _tx_sampleA(uv + vec2(-px.x, -px.y));
  vec3 smoothCol = (a0 + a1 + a2 + a3 + p2 * 2.0) / 6.0;
  return mix(p2, smoothCol, CHAIN_STRENGTH * 0.65);
}`,
  chromatic: `
vec3 _tx_finishPass(vec2 uv, vec3 rawA, vec3 p2){
  vec2 dir = uv - vec2(0.5);
  float dist = length(dir);
  vec2 shift = dir * (0.018 * CHAIN_SCALE * (0.4 + dist * 1.6));
  vec3 hi = _tx_sampleA(uv + shift);
  vec3 lo = _tx_sampleA(uv - shift);
  vec3 spec = vec3(mix(p2.r, hi.r, 0.55), p2.g, mix(p2.b, lo.b, 0.55));
  float vig = 1.0 - 0.16 * clamp(dist * dist * 1.4, 0.0, 1.0);
  return mix(p2, spec * vig, CHAIN_STRENGTH);
}`,
};

function buildExportableGlsl(passACode, modeId, pass3Mode, strength, scale) {
  const cleanedA = stripGlslHeader(passACode).replace(/\bvoid\s+mainImage\s*\(/, 'void _tx_passA(');
  const body = CHAIN_PASSB_BODIES[modeId] || CHAIN_PASSB_BODIES.kuwahara;
  const finishBody = pass3Mode && pass3Mode !== 'none' ? (PASS3_EXPORT_FINISH[pass3Mode] || '') : '';
  const passCount = finishBody ? 3 : 2;
  return `// Exported from Texel Cross Studio (${passCount}-pass FBO chain folded into single-pass GLSL ES 3.00)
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
${finishBody}
void mainImage(out vec4 fragColor, in vec2 fragCoord){
  vec2 uv = fragCoord / iResolution.xy;
  vec3 rawA = _tx_sampleA(uv);
  vec3 col = clamp(_tx_chainPass(uv, rawA), 0.0, 1.0);${finishBody ? '\n  col = clamp(_tx_finishPass(uv, rawA, col), 0.0, 1.0);' : ''}
  fragColor = vec4(col, 1.0);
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
  if (!seedNodes.length) {
    seedNodes = ['radiance-cascades', 'ordered-dithering-bayer'].filter((id) => byId[id]);
    if (!seedTitle) seedTitle = 'Radiance Cascades × Bayer Dither';
  }

  const crdt = new StudioCRDT(peerId, {
    nodes: seedNodes,
    title: seedTitle || 'Untitled cross',
    notes: '',
    mix: 0.5,
    chainMode: defaultChainMode(seedNodes),
    pass3Mode: 'none',
    inspectMode: 'final',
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
  let budgetEl = root.querySelector('[data-studio-budget]');
  if (!budgetEl && verdictEl?.parentElement) {
    budgetEl = document.createElement('div');
    budgetEl.className = 'studio-budget';
    budgetEl.dataset.studioBudget = '';
    budgetEl.hidden = true;
    budgetEl.setAttribute('aria-live', 'polite');
    verdictEl.insertAdjacentElement('afterend', budgetEl);
  }
  const chainWrap = root.querySelector('[data-studio-chain]');
  const previewWrap = root.querySelector('[data-studio-preview]');
  const mixInput = root.querySelector('[data-studio-mix]');
  const mixOut = root.querySelector('[data-studio-mix-out]');
  const exportBtn = root.querySelector('[data-studio-export]');
  const shareBtn = root.querySelector('[data-studio-share]');
  const exportOut = root.querySelector('[data-studio-export-out]');

  // Dynamically mount curated one-click starter chains strip above .studio-grid
  let startersBar = root.querySelector('.studio-starters');
  if (!startersBar) {
    const gridEl = root.querySelector('.studio-grid');
    startersBar = document.createElement('div');
    startersBar.className = 'studio-starters';
    startersBar.setAttribute('role', 'group');
    startersBar.setAttribute('aria-label', 'Curated starter chains');
    startersBar.innerHTML = `<span class="studio-starters-label">Starters</span>${STARTERS.map((s) =>
      `<button type="button" class="studio-starter-btn" data-starter-id="${esc(s.id)}" aria-pressed="false" title="${esc(s.title)}">${esc(s.label)}</button>`
    ).join('')}`;
    if (gridEl) root.insertBefore(startersBar, gridEl);
    else root.prepend(startersBar);
  }

  function syncStarterActive() {
    if (!startersBar) return;
    const curNodes = crdt.get('nodes') || [];
    const curMode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const curPass3 = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
    for (const btn of startersBar.querySelectorAll('.studio-starter-btn')) {
      const s = STARTERS.find((item) => item.id === btn.dataset.starterId);
      const isMatch = Boolean(
        s
        && curNodes.length === s.nodes.length
        && s.nodes.every((id, idx) => curNodes[idx] === id)
        && curMode === s.chainMode
        && curPass3 === s.pass3Mode
      );
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    }
  }

  startersBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-starter-id]');
    if (!btn) return;
    const starter = STARTERS.find((s) => s.id === btn.dataset.starterId);
    if (!starter) return;
    const validNodes = starter.nodes.filter((id) => byId[id]);
    if (!validNodes.length) return;
    broadcastUpdate(crdt.set('nodes', validNodes));
    broadcastUpdate(crdt.set('title', starter.title));
    broadcastUpdate(crdt.set('chainMode', starter.chainMode));
    broadcastUpdate(crdt.set('pass3Mode', starter.pass3Mode));
    broadcastUpdate(crdt.set('inspectMode', 'final'));
    broadcastUpdate(crdt.set('chainStrength', starter.chainStrength));
    broadcastUpdate(crdt.set('chainScale', starter.chainScale));
    if (chainState) {
      chainState.pass2Enabled = true;
      chainState.pass3Enabled = starter.pass3Mode !== 'none';
      chainState.lastSyncedPass3Mode = starter.pass3Mode;
    }
    render();
    if (chainState) renderChainFrame(0);
  });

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

  // Live WebGL2 multi-specimen + N-Pass (3-Pass) FBO chain compositor state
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
    const { gl, progA, progB, progInspect, progModes, extraProgs, fboA, fboB, fboMid, fboFinal, extraFbos, vao } = chainState;
    if (gl) {
      try {
        if (progA) gl.deleteProgram(progA);
        if (progB) gl.deleteProgram(progB);
        if (progInspect) gl.deleteProgram(progInspect);
        if (progModes) {
          for (const p of Object.values(progModes)) gl.deleteProgram(p);
        }
        if (extraProgs) {
          for (const p of Object.values(extraProgs)) gl.deleteProgram(p);
        }
        if (fboA) { gl.deleteFramebuffer(fboA.fbo); gl.deleteTexture(fboA.tex); }
        if (fboB) { gl.deleteFramebuffer(fboB.fbo); gl.deleteTexture(fboB.tex); }
        if (fboMid) { gl.deleteFramebuffer(fboMid.fbo); gl.deleteTexture(fboMid.tex); }
        if (fboFinal) { gl.deleteFramebuffer(fboFinal.fbo); gl.deleteTexture(fboFinal.tex); }
        if (extraFbos) {
          for (const f of extraFbos) { gl.deleteFramebuffer(f.fbo); gl.deleteTexture(f.tex); }
        }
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

  function updateChainMetaUi() {
    if (!chainState) return;
    const mode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const pass3Mode = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
    const isTechChain = mode === 'technique-chain';
    const techPasses = chainState.techPasses || [];
    const p2On = chainState.pass2Enabled;
    const p3On = isTechChain ? (techPasses.length >= 3 && chainState.pass3Enabled) : (chainState.pass3Enabled && pass3Mode !== 'none');
    const activeCount = isTechChain
      ? (1 + (techPasses.length >= 2 && p2On ? 1 : 0) + (techPasses.length >= 3 && p3On ? 1 : 0) + Math.max(0, techPasses.length - 3))
      : (1 + (p2On ? 1 : 0) + (p3On ? 1 : 0));

    if (chainState.badgeEl) {
      chainState.badgeEl.innerHTML = `<span class="dot" aria-hidden="true"></span>${activeCount}-Pass FBO`;
    }
    if (chainState.passDescEl) {
      if (isTechChain && techPasses.length >= 2) {
        const parts = techPasses.map((tp, idx) => {
          if (idx === 0) return `P1: ${tp.title}`;
          if (idx === 1 && !p2On) return `P2: bypassed`;
          if (idx === 2 && !p3On) return `P3: bypassed`;
          return `P${idx + 1}: ${tp.title} (${tp.op})`;
        });
        chainState.passDescEl.textContent = parts.join(' → ');
      } else {
        const p1Label = `Pass 1: ${chainState.passATitle}`;
        const p2Label = p2On ? ` → Pass 2: ${mode}` : ' → Pass 2: bypassed';
        const p3Label = p3On ? ` → Pass 3: ${pass3Mode}` : (pass3Mode !== 'none' ? ` → Pass 3: bypassed` : '');
        chainState.passDescEl.textContent = `${p1Label}${p2Label}${p3Label}`;
      }
    }
    if (chainState.pass1Pill) chainState.pass1Pill.setAttribute('aria-pressed', 'true');
    if (chainState.pass2Pill) chainState.pass2Pill.setAttribute('aria-pressed', String(p2On));
    if (chainState.pass3Pill) chainState.pass3Pill.setAttribute('aria-pressed', String(p3On));
  }

  function syncChainHudFromCrdt() {
    if (!chainState) return;
    const mode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const pass3Mode = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
    const inspectMode = INSPECT_MODE_IDS.has(crdt.get('inspectMode')) ? crdt.get('inspectMode') : 'final';
    const strength = Number(crdt.get('chainStrength') ?? 0.85);
    const scale = Number(crdt.get('chainScale') ?? 1.0);

    if (chainState.lastSyncedPass3Mode !== pass3Mode) {
      chainState.lastSyncedPass3Mode = pass3Mode;
      chainState.pass3Enabled = pass3Mode !== 'none';
    }
    if (chainState.modeSel && chainState.modeSel.value !== mode) chainState.modeSel.value = mode;
    if (chainState.pass3Sel && chainState.pass3Sel.value !== pass3Mode) chainState.pass3Sel.value = pass3Mode;
    if (chainState.inspectSel && chainState.inspectSel.value !== inspectMode) chainState.inspectSel.value = inspectMode;
    if (chainState.strInput) chainState.strInput.value = String(strength);
    if (chainState.strOut) chainState.strOut.textContent = strength.toFixed(2);
    if (chainState.scaleInput) chainState.scaleInput.value = String(scale);
    if (chainState.scaleOut) chainState.scaleOut.textContent = scale.toFixed(2);
    updateChainMetaUi();
  }

  function exportCrossProofJson() {
    const ids = crdt.get('nodes') || [];
    const match = ideas.find((i) => ids.length >= 2 && ids.every((id) => i.techniques.includes(id)));
    const slug = (crdt.get('title') || ids.join('-')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'custom-cross';
    const modeId = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const modeLabel = CHAIN_MODES.find((m) => m.id === modeId)?.label || modeId;
    const pass3Mode = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
    const pass3Label = PASS3_MODES.find((m) => m.id === pass3Mode)?.label || pass3Mode;
    const inspectMode = INSPECT_MODE_IDS.has(crdt.get('inspectMode')) ? crdt.get('inspectMode') : 'final';
    const pass2Enabled = chainState ? chainState.pass2Enabled : true;
    const pass3Enabled = chainState ? (chainState.pass3Enabled && pass3Mode !== 'none') : (pass3Mode !== 'none');
    const passCount = 1 + (pass2Enabled ? 1 : 0) + (pass3Enabled ? 1 : 0);
    const strength = Number(crdt.get('chainStrength') ?? 0.85);
    const scale = Number(crdt.get('chainScale') ?? 1.0);
    const passA = latestLive[0] || null;
    const passB = latestLive[1] || null;
    const passDesc = pass3Enabled ? `${modeLabel} → ${pass3Label}` : modeLabel;
    const defaultSummary = passA
      ? `Live ${passCount}-pass WebGL2 FBO chain combining ${ids.join(' × ')} via ${passDesc} (strength ${strength.toFixed(2)}, scale ${scale.toFixed(2)}).`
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
        passes: passCount,
        mode: modeId,
        mode_label: modeLabel,
        pass3_mode: pass3Mode,
        pass3_label: pass3Label,
        pass2_enabled: pass2Enabled,
        pass3_enabled: pass3Enabled,
        inspect_mode: inspectMode,
        pass_a: passA.t.id,
        pass_b: passB ? passB.t.id : null,
        strength: Number(strength.toFixed(3)),
        scale: Number(scale.toFixed(3)),
        fbo_resolution: '512x512',
      };
      const modeTag = pass3Enabled ? `${modeId}+${pass3Mode}` : modeId;
      sub.preset = {
        id: `cross-${slug}`,
        title: `${(crdt.get('title') || ids.join(' × ')).slice(0, 60)} (${modeTag})`,
        runtime: 'glsl-fragment',
        license_note: `Generated in Texel Studio ${passCount}-pass FBO chain composer (MIT).`,
        code: buildExportableGlsl(passA.code, modeId, pass3Enabled ? pass3Mode : 'none', strength, scale),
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
    const curPass3 = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
    const curInspect = INSPECT_MODE_IDS.has(crdt.get('inspectMode')) ? crdt.get('inspectMode') : 'final';
    const curStrength = Number(crdt.get('chainStrength') ?? 0.85);
    const curScale = Number(crdt.get('chainScale') ?? 1.0);
    const techPasses = live.map((item, idx) => ({
      id: item.t.id,
      title: item.t.title,
      code: item.code,
      op: idx === 0 ? 'base' : resolveTechniquePassOp(item.t.id),
    }));
    const initPass3On = curMode === 'technique-chain' ? techPasses.length >= 3 : curPass3 !== 'none';
    const p1Defs = extractParams({ ...passA.pr, code: passA.code }).slice(0, 3);
    const p1Values = Object.fromEntries(p1Defs.map((d) => [d.name, d.defaultVal]));

    chainWrap.hidden = false;
    chainWrap.innerHTML = `
      <div class="studio-chain-head">
        <h2 class="section-title">Live N-pass FBO chain</h2>
        <span class="studio-chain-pass" data-chain-pass-desc>Pass 1: ${esc(passA.t.title)} → Pass 2: ${esc(curMode)}${initPass3On ? ` → Pass 3: ${esc(curPass3)}` : ''}</span>
      </div>
      <div class="studio-chain">
        <div class="lab-stage studio-chain-stage">
          <canvas width="512" height="512" data-chain-canvas aria-label="Live multi-pass WebGL2 FBO chain composite"></canvas>
          <div class="lab-hud lab-hud-top studio-chain-top">
            <div class="studio-chain-top-row">
              <span class="lab-live-tag" data-chain-badge><span class="dot" aria-hidden="true"></span>${initPass3On ? '3-Pass' : '2-Pass'} FBO</span>
              <div class="studio-pass-pills" role="group" aria-label="Pipeline pass toggles">
                <button type="button" class="studio-pass-pill" data-pass-toggle="1" data-pass-locked="true" aria-pressed="true" title="Pass 1: Base shader (texA)">Pass 1</button>
                <button type="button" class="studio-pass-pill" data-pass-toggle="2" aria-pressed="true" title="Bypass or enable Pass 2 (texMid)">Pass 2</button>
                <button type="button" class="studio-pass-pill" data-pass-toggle="3" aria-pressed="${initPass3On ? 'true' : 'false'}" title="Bypass or enable Pass 3 (finishing pass)">Pass 3</button>
              </div>
              <div class="lab-hud-acts">
                <button type="button" class="lab-hud-btn" data-chain-pause aria-pressed="false">Pause</button>
                <button type="button" class="lab-hud-btn" data-chain-ab aria-pressed="false">A/B</button>
                <button type="button" class="lab-hud-btn" data-chain-hud-toggle aria-expanded="true">Hide</button>
              </div>
            </div>
            <div class="studio-timing" data-chain-ms>P1 — · P2 — · P3 —</div>
          </div>
          <div class="lab-hud lab-hud-bottom lab-panel" data-chain-panel>
            <div class="studio-chain-selects">
              <label class="studio-chain-mode">
                <span>Pass 2 (Primary Chain)</span>
                <select class="studio-chain-select" data-chain-mode aria-label="Pass 2 chain mode">
                  ${CHAIN_MODES.map((m) => `<option value="${esc(m.id)}"${m.id === curMode ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}
                </select>
              </label>
              <label class="studio-chain-mode">
                <span>Pass 3 (Finishing)</span>
                <select class="studio-chain-select" data-chain-pass3 aria-label="Pass 3 finishing mode">
                  ${PASS3_MODES.map((m) => `<option value="${esc(m.id)}"${m.id === curPass3 ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}
                </select>
              </label>
            </div>
            <label class="studio-chain-inspect-row">
              <span>Inspect</span>
              <select class="studio-chain-select" data-chain-inspect aria-label="Buffer inspector">
                ${INSPECT_MODES.map((m) => `<option value="${esc(m.id)}"${m.id === curInspect ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}
              </select>
            </label>
            <div class="lab-split-ctl" data-chain-split-ctl hidden>
              <label><span>Pass 1 / Chain wipe<output data-chain-split-out>50%</output></span><input class="tx-range" type="range" min="0" max="100" value="50" data-chain-split></label>
            </div>
            <div class="lab-sliders cols-2">
              <label><span>Blend / Strength<output data-chain-str-out>${curStrength.toFixed(2)}</output></span><input class="tx-range" type="range" min="0" max="1" step="0.01" value="${curStrength}" data-chain-strength></label>
              <label><span>Scale / Radius<output data-chain-scale-out>${curScale.toFixed(2)}</output></span><input class="tx-range" type="range" min="0.25" max="3" step="0.05" value="${curScale}" data-chain-scale></label>
            </div>
            ${p1Defs.length ? `<div class="studio-p1-sliders" data-chain-p1-sliders><span class="studio-p1-kicker">Pass 1 (${esc(passA.t.title)})</span><div class="lab-sliders${p1Defs.length >= 2 ? ' cols-2' : ''}">${p1Defs.map((d) => `<label><span>${esc(d.name)}<output data-p1-out="${esc(d.name)}">${Number(p1Values[d.name]).toFixed(d.type === 'int' ? 0 : 3)}</output></span><input class="tx-range" type="range" data-p1-param="${esc(d.name)}" min="${d.min}" max="${d.max}" step="${d.step}" value="${p1Values[d.name]}"></label>`).join('')}</div></div>` : ''}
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
    let progInspect = null;
    const progModes = {};
    try {
      progA = compileGL2(gl, passA.code);
      const initOp = curMode === 'technique-chain' ? (techPasses[1]?.op || 'kuwahara') : curMode;
      progModes[initOp] = compileChainPassB(gl, initOp);
      if (curMode === 'technique-chain') {
        for (let k = 1; k < techPasses.length; k++) {
          const op = techPasses[k].op;
          if (!progModes[op]) progModes[op] = compileChainPassB(gl, op);
        }
      } else if (initPass3On && !progModes[curPass3]) {
        progModes[curPass3] = compileChainPassB(gl, curPass3);
      }
      progInspect = compileInspectPass(gl);
    } catch (e) {
      gl.deleteVertexArray(vao);
      if (progA) gl.deleteProgram(progA);
      if (progInspect) gl.deleteProgram(progInspect);
      for (const p of Object.values(progModes)) gl.deleteProgram(p);
      cv.replaceWith(Object.assign(document.createElement('p'), { className: 'lab-err', textContent: `N-pass chain compile error: ${e.message}` }));
      return;
    }

    const fboA = createFBO(gl, 512, 512);
    const fboMid = createFBO(gl, 512, 512);

    const modeSel = chainWrap.querySelector('[data-chain-mode]');
    const pass3Sel = chainWrap.querySelector('[data-chain-pass3]');
    const inspectSel = chainWrap.querySelector('[data-chain-inspect]');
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
    const badgeEl = chainWrap.querySelector('[data-chain-badge]');
    const passDescEl = chainWrap.querySelector('[data-chain-pass-desc]');
    const pass1Pill = chainWrap.querySelector('[data-pass-toggle="1"]');
    const pass2Pill = chainWrap.querySelector('[data-pass-toggle="2"]');
    const pass3Pill = chainWrap.querySelector('[data-pass-toggle="3"]');

    chainState = {
      gl,
      cv,
      vao,
      progA,
      progB: null,
      progInspect,
      passATitle: passA.t.title,
      passACode: passA.code,
      passBCode: passB ? passB.code : null,
      passBTried: false,
      techPasses,
      p1Defs,
      p1Values,
      progModes,
      extraProgs: {},
      fboA,
      fboB: null,
      fboMid,
      fboFinal: null,
      extraFbos: [],
      paused: false,
      abEnabled: false,
      pass2Enabled: true,
      pass3Enabled: initPass3On,
      lastSyncedPass3Mode: curPass3,
      split: 0.5,
      mouse: [0, 0, 0, 0],
      tNow: 1.5,
      modeSel,
      pass3Sel,
      inspectSel,
      strInput,
      strOut,
      scaleInput,
      scaleOut,
      msEl,
      badgeEl,
      passDescEl,
      pass1Pill,
      pass2Pill,
      pass3Pill,
      frameCount: 0,
      emaP1: null,
      emaP2: null,
      emaP3: null,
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

    const ensureFboFinal = () => {
      if (!chainState.fboFinal) {
        chainState.fboFinal = createFBO(gl, 512, 512);
      }
      return chainState.fboFinal;
    };
    chainState.ensureFboFinal = ensureFboFinal;

    const getModeProg = (m) => {
      const key = CHAIN_PASSB_BODIES[m] ? m : 'kuwahara';
      if (!chainState.progModes[key]) {
        chainState.progModes[key] = compileChainPassB(gl, key);
      }
      return chainState.progModes[key];
    };
    chainState.getModeProg = getModeProg;

    const getExtraFbo = (idx) => {
      while (chainState.extraFbos.length <= idx) {
        chainState.extraFbos.push(createFBO(gl, 512, 512));
      }
      return chainState.extraFbos[idx];
    };
    chainState.getExtraFbo = getExtraFbo;

    const getTechShaderProg = (idx) => {
      const tp = chainState.techPasses[idx];
      if (!tp || !tp.code) return null;
      if (chainState.extraProgs[idx] !== undefined) return chainState.extraProgs[idx];
      try {
        chainState.extraProgs[idx] = compileGL2(gl, tp.code);
      } catch {
        chainState.extraProgs[idx] = null;
      }
      return chainState.extraProgs[idx];
    };
    chainState.getTechShaderProg = getTechShaderProg;

    // Auto-wired Pass 1 shader sliders -> live recompile Pass 1 and cascade through FBOs
    const p1Wrap = chainWrap.querySelector('[data-chain-p1-sliders]');
    p1Wrap?.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-p1-param]');
      if (!inp || !chainState) return;
      const k = inp.dataset.p1Param;
      const def = chainState.p1Defs.find((d) => d.name === k);
      chainState.p1Values[k] = Number(inp.value);
      const out = p1Wrap.querySelector(`[data-p1-out="${k}"]`);
      if (out) out.textContent = def?.type === 'int' ? String(Math.round(chainState.p1Values[k])) : chainState.p1Values[k].toFixed(3);
      try {
        const nextProg = compileGL2(gl, patchGlslParams(chainState.passACode, chainState.p1Values));
        if (chainState.progA) gl.deleteProgram(chainState.progA);
        chainState.progA = nextProg;
        renderChainFrame(0);
      } catch {}
    });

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
      updateChainMetaUi();
      syncStarterActive();
      renderChainFrame(0);
    });
    pass3Sel.addEventListener('change', () => {
      const m = PASS3_MODE_IDS.has(pass3Sel.value) ? pass3Sel.value : 'none';
      chainState.lastSyncedPass3Mode = m;
      chainState.pass3Enabled = m !== 'none';
      broadcastUpdate(crdt.set('pass3Mode', m));
      updateChainMetaUi();
      syncStarterActive();
      renderChainFrame(0);
    });
    inspectSel.addEventListener('change', () => {
      const m = INSPECT_MODE_IDS.has(inspectSel.value) ? inspectSel.value : 'final';
      broadcastUpdate(crdt.set('inspectMode', m));
      renderChainFrame(0);
    });

    pass2Pill?.addEventListener('click', () => {
      chainState.pass2Enabled = !chainState.pass2Enabled;
      updateChainMetaUi();
      renderChainFrame(0);
    });
    pass3Pill?.addEventListener('click', () => {
      const curM = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
      if (curM === 'technique-chain') {
        chainState.pass3Enabled = !chainState.pass3Enabled;
        updateChainMetaUi();
        renderChainFrame(0);
        return;
      }
      const curP3 = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
      if (curP3 === 'none') {
        const curP2 = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
        const autoP3 = curP2 === 'xdog' ? 'kuwahara' : 'xdog';
        chainState.lastSyncedPass3Mode = autoP3;
        chainState.pass3Enabled = true;
        if (pass3Sel) pass3Sel.value = autoP3;
        broadcastUpdate(crdt.set('pass3Mode', autoP3));
      } else {
        chainState.pass3Enabled = !chainState.pass3Enabled;
      }
      updateChainMetaUi();
      syncStarterActive();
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
      broadcastUpdate(crdt.set('pass3Mode', 'none'));
      broadcastUpdate(crdt.set('inspectMode', 'final'));
      broadcastUpdate(crdt.set('chainStrength', 0.85));
      broadcastUpdate(crdt.set('chainScale', 1.0));
      chainState.pass2Enabled = true;
      chainState.pass3Enabled = false;
      chainState.lastSyncedPass3Mode = 'none';
      chainState.split = 0.5;
      splitInput.value = '50';
      splitOut.textContent = '50%';
      syncChainHudFromCrdt();
      syncStarterActive();
      renderChainFrame(0);
    });

    chainWrap.querySelector('[data-chain-export]')?.addEventListener('click', () => {
      exportCrossProofJson();
      exportOut?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    updateChainMetaUi();
  }

  function renderChainFrame(dt) {
    if (!chainState) return;
    const st = chainState;
    const { gl, cv, vao, progA, progInspect, fboA, fboMid } = st;
    if (!st.paused) st.tNow += dt;
    const t = st.tNow;
    const mode = CHAIN_MODE_IDS.has(crdt.get('chainMode')) ? crdt.get('chainMode') : 'kuwahara';
    const pass3Mode = PASS3_MODE_IDS.has(crdt.get('pass3Mode')) ? crdt.get('pass3Mode') : 'none';
    const inspectMode = INSPECT_MODE_IDS.has(crdt.get('inspectMode')) ? crdt.get('inspectMode') : 'final';
    const strength = Number(crdt.get('chainStrength') ?? 0.85);
    const scale = Number(crdt.get('chainScale') ?? 1.0);
    const p2Active = st.pass2Enabled;
    const p3Active = st.pass3Enabled && pass3Mode !== 'none';

    gl.bindVertexArray(vao);

    // Ensure no stale FBO textures are bound before Pass 1 writes fboA
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // Pass 1 (Base Shader) -> offscreen 512x512 RGBA8 FBO (texA)
    const t0 = performance.now();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboA.fbo);
    gl.viewport(0, 0, fboA.w, fboA.h);
    gl.useProgram(progA);
    gl.uniform3f(gl.getUniformLocation(progA, 'iResolution'), fboA.w, fboA.h, 1);
    gl.uniform1f(gl.getUniformLocation(progA, 'iTime'), t);
    gl.uniform4f(gl.getUniformLocation(progA, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
    const locCamA = gl.getUniformLocation(progA, 'uStageCam');
    if (locCamA) gl.uniform4f(locCamA, 0.35, 0.22, 2.65, 0);
    const locMetaA = gl.getUniformLocation(progA, 'uStageMeta');
    if (locMetaA) gl.uniform4f(locMetaA, 0, 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const dtP1 = performance.now() - t0;

    let renderedToScreen = false;
    let dtP2 = 0;
    let dtP3 = 0;
    let pass2Tex = fboA.tex;
    let pass3Tex = fboA.tex;
    let latestTex = fboA.tex;

    if (mode === 'technique-chain') {
      // True N-Pass Technique Ping-Pong FBO Pipeline: live[0] -> live[1] -> ... -> live[N-1]
      const techPasses = st.techPasses || [];
      const activeIdxs = [];
      for (let k = 1; k < techPasses.length; k++) {
        if (k === 1 && !p2Active) continue;
        if (k === 2 && !st.pass3Enabled) continue;
        activeIdxs.push(k);
      }
      let prevTex = fboA.tex;
      for (let s = 0; s < activeIdxs.length; s++) {
        const k = activeIdxs[s];
        const tp = techPasses[k];
        const isLast = s === activeIdxs.length - 1;
        const toScreen = isLast && inspectMode === 'final';
        const tk0 = performance.now();

        let auxTex = fboA.tex;
        let hasAux = false;
        if (tp.op === 'cross') {
          const tpProg = st.getTechShaderProg(k);
          if (tpProg) {
            const auxFbo = st.getExtraFbo(3);
            gl.bindFramebuffer(gl.FRAMEBUFFER, auxFbo.fbo);
            gl.viewport(0, 0, auxFbo.w, auxFbo.h);
            gl.useProgram(tpProg);
            gl.uniform3f(gl.getUniformLocation(tpProg, 'iResolution'), auxFbo.w, auxFbo.h, 1);
            gl.uniform1f(gl.getUniformLocation(tpProg, 'iTime'), t);
            gl.uniform4f(gl.getUniformLocation(tpProg, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
            const locC = gl.getUniformLocation(tpProg, 'uStageCam');
            if (locC) gl.uniform4f(locC, 0.35, 0.22, 2.65, 0);
            const locM = gl.getUniformLocation(tpProg, 'uStageMeta');
            if (locM) gl.uniform4f(locM, 0, 0, 0, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            auxTex = auxFbo.tex;
            hasAux = true;
          }
        }

        const dstFbo = toScreen ? null : (k === 1 ? fboMid : st.getExtraFbo(k - 2));
        const progStep = st.getModeProg(tp.op);
        gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo ? dstFbo.fbo : null);
        const outW = dstFbo ? dstFbo.w : cv.width;
        const outH = dstFbo ? dstFbo.h : cv.height;
        gl.viewport(0, 0, outW, outH);
        gl.useProgram(progStep);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, prevTex);
        gl.uniform1i(gl.getUniformLocation(progStep, 'u_passA'), 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, auxTex);
        gl.uniform1i(gl.getUniformLocation(progStep, 'u_passB'), 1);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
        gl.uniform1i(gl.getUniformLocation(progStep, 'u_baseA'), 2);
        gl.uniform3f(gl.getUniformLocation(progStep, 'iResolution'), outW, outH, 1);
        gl.uniform1f(gl.getUniformLocation(progStep, 'iTime'), t);
        gl.uniform4f(gl.getUniformLocation(progStep, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
        gl.uniform1f(gl.getUniformLocation(progStep, 'u_strength'), strength);
        gl.uniform1f(gl.getUniformLocation(progStep, 'u_scale'), scale);
        gl.uniform1f(gl.getUniformLocation(progStep, 'u_split'), st.split);
        gl.uniform1f(gl.getUniformLocation(progStep, 'u_abEnabled'), (toScreen && st.abEnabled) ? 1.0 : 0.0);
        gl.uniform1f(gl.getUniformLocation(progStep, 'u_hasB'), hasAux ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);

        const stepMs = performance.now() - tk0;
        if (k === 1) dtP2 = stepMs;
        else if (k === 2) dtP3 = stepMs;

        if (dstFbo) {
          prevTex = dstFbo.tex;
          if (k === 1) pass2Tex = dstFbo.tex;
          if (k === 2) pass3Tex = dstFbo.tex;
          latestTex = dstFbo.tex;
        }
        if (toScreen) renderedToScreen = true;
      }
    } else {
    // Pass 2 (Primary Chain Stage) -> fboMid (texMid) or directly to screen
    if (p2Active) {
      const t1 = performance.now();
      const useB = mode === 'cross' && st.ensurePassB();
      if (useB) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, st.fboB.fbo);
        gl.viewport(0, 0, st.fboB.w, st.fboB.h);
        gl.useProgram(st.progB);
        gl.uniform3f(gl.getUniformLocation(st.progB, 'iResolution'), st.fboB.w, st.fboB.h, 1);
        gl.uniform1f(gl.getUniformLocation(st.progB, 'iTime'), t);
        gl.uniform4f(gl.getUniformLocation(st.progB, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
        const locCB = gl.getUniformLocation(st.progB, 'uStageCam');
        if (locCB) gl.uniform4f(locCB, 0.35, 0.22, 2.65, 0);
        const locMB = gl.getUniformLocation(st.progB, 'uStageMeta');
        if (locMB) gl.uniform4f(locMB, 0, 0, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      const pass2ToScreen = !p3Active && inspectMode === 'final';
      let progPass2;
      try { progPass2 = st.getModeProg(mode); } catch { progPass2 = st.getModeProg('kuwahara'); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, pass2ToScreen ? null : fboMid.fbo);
      const outW = pass2ToScreen ? cv.width : fboMid.w;
      const outH = pass2ToScreen ? cv.height : fboMid.h;
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(progPass2);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
      gl.uniform1i(gl.getUniformLocation(progPass2, 'u_passA'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, useB ? st.fboB.tex : fboA.tex);
      gl.uniform1i(gl.getUniformLocation(progPass2, 'u_passB'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
      gl.uniform1i(gl.getUniformLocation(progPass2, 'u_baseA'), 2);
      gl.uniform3f(gl.getUniformLocation(progPass2, 'iResolution'), outW, outH, 1);
      gl.uniform1f(gl.getUniformLocation(progPass2, 'iTime'), t);
      gl.uniform4f(gl.getUniformLocation(progPass2, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
      gl.uniform1f(gl.getUniformLocation(progPass2, 'u_strength'), strength);
      gl.uniform1f(gl.getUniformLocation(progPass2, 'u_scale'), scale);
      gl.uniform1f(gl.getUniformLocation(progPass2, 'u_split'), st.split);
      gl.uniform1f(gl.getUniformLocation(progPass2, 'u_abEnabled'), (pass2ToScreen && st.abEnabled) ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(progPass2, 'u_hasB'), useB ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);

      dtP2 = performance.now() - t1;
      pass2Tex = fboMid.tex;
      latestTex = fboMid.tex;
      renderedToScreen = pass2ToScreen;
    }

    // Pass 3 (Optional Finishing Pass) -> reads texMid (or texA if P2 bypassed) -> screen or fboFinal
    if (p3Active) {
      const t2 = performance.now();
      const srcTex = p2Active ? fboMid.tex : fboA.tex;
      const pass3ToScreen = inspectMode === 'final';
      const fboOut = pass3ToScreen ? null : st.ensureFboFinal();
      let progPass3;
      try { progPass3 = st.getModeProg(pass3Mode); } catch { progPass3 = st.getModeProg('kuwahara'); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, pass3ToScreen ? null : fboOut.fbo);
      const outW = pass3ToScreen ? cv.width : fboOut.w;
      const outH = pass3ToScreen ? cv.height : fboOut.h;
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(progPass3);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(gl.getUniformLocation(progPass3, 'u_passA'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
      gl.uniform1i(gl.getUniformLocation(progPass3, 'u_passB'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, fboA.tex);
      gl.uniform1i(gl.getUniformLocation(progPass3, 'u_baseA'), 2);
      gl.uniform3f(gl.getUniformLocation(progPass3, 'iResolution'), outW, outH, 1);
      gl.uniform1f(gl.getUniformLocation(progPass3, 'iTime'), t);
      gl.uniform4f(gl.getUniformLocation(progPass3, 'iMouse'), st.mouse[0], st.mouse[1], st.mouse[2], st.mouse[3]);
      gl.uniform1f(gl.getUniformLocation(progPass3, 'u_strength'), strength);
      gl.uniform1f(gl.getUniformLocation(progPass3, 'u_scale'), scale);
      gl.uniform1f(gl.getUniformLocation(progPass3, 'u_split'), st.split);
      gl.uniform1f(gl.getUniformLocation(progPass3, 'u_abEnabled'), (pass3ToScreen && st.abEnabled) ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(progPass3, 'u_hasB'), 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);

      dtP3 = performance.now() - t2;
      if (fboOut) { pass3Tex = fboOut.tex; latestTex = fboOut.tex; }
      renderedToScreen = pass3ToScreen;
    }
    }

    // Buffer Inspector or Passthrough (when inspecting intermediate buffers or all downstream passes bypassed)
    if (!renderedToScreen) {
      let inspectTex = fboA.tex;
      let uMode = 0;
      if (inspectMode === 'pass1') {
        inspectTex = fboA.tex;
        uMode = 0;
      } else if (inspectMode === 'pass2') {
        inspectTex = pass2Tex || fboA.tex;
        uMode = 0;
      } else if (inspectMode === 'pass3') {
        inspectTex = pass3Tex || pass2Tex || fboA.tex;
        uMode = 0;
      } else if (inspectMode === 'luma') {
        inspectTex = latestTex;
        uMode = 1;
      } else if (inspectMode === 'sobel') {
        inspectTex = latestTex;
        uMode = 2;
      } else {
        inspectTex = fboA.tex;
        uMode = 0;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(progInspect);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, inspectTex);
      gl.uniform1i(gl.getUniformLocation(progInspect, 'u_tex'), 0);
      gl.uniform3f(gl.getUniformLocation(progInspect, 'iResolution'), cv.width, cv.height, 1);
      gl.uniform1i(gl.getUniformLocation(progInspect, 'u_mode'), uMode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }

    // Smooth per-pass EMA timing readout (calm cadence, immediate first reading)
    const alpha = 0.16;
    const p3Shown = mode === 'technique-chain' ? ((st.techPasses?.length || 0) >= 3 && st.pass3Enabled) : p3Active;
    st.emaP1 = st.emaP1 === null ? dtP1 : (st.emaP1 * (1 - alpha) + dtP1 * alpha);
    if (p2Active) st.emaP2 = st.emaP2 === null ? dtP2 : (st.emaP2 * (1 - alpha) + dtP2 * alpha);
    if (p3Shown) st.emaP3 = st.emaP3 === null ? dtP3 : (st.emaP3 * (1 - alpha) + dtP3 * alpha);
    st.frameCount++;
    if (st.msEl && (st.frameCount === 1 || st.frameCount % 12 === 0)) {
      const s1 = `P1 ${st.emaP1.toFixed(1)}ms`;
      const s2 = p2Active ? `P2 ${(st.emaP2 ?? 0).toFixed(1)}ms` : 'P2 off';
      const s3 = p3Shown ? `P3 ${(st.emaP3 ?? 0).toFixed(1)}ms` : 'P3 off';
      st.msEl.textContent = `${s1} · ${s2} · ${s3}`;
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

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let previewVisible = true;
    const visibleMap = new Map();
    let previewObserver = null;
    if (typeof IntersectionObserver === 'function') {
      previewObserver = new IntersectionObserver((entries) => {
        for (const e of entries) visibleMap.set(e.target, e.isIntersecting);
        const wasVisible = previewVisible;
        previewVisible = [...visibleMap.values()].some(Boolean);
        if (previewVisible && !wasVisible && seq === previewSeq && !previewRaf && !reducedMotion) {
          lastNow = performance.now();
          previewRaf = requestAnimationFrame(loop);
        }
      }, { rootMargin: '80px' });
      if (previewWrap) { visibleMap.set(previewWrap, true); previewObserver.observe(previewWrap); }
      if (chainWrap) { visibleMap.set(chainWrap, true); previewObserver.observe(chainWrap); }
    }

    const scheduleNext = (frameMs) => {
      if (seq !== previewSeq) { previewObserver?.disconnect(); return; }
      if (reducedMotion || document.hidden || !previewVisible) { previewRaf = 0; return; }
      // Pace smoothly on software renderers (SwiftShader/mobile) so the main thread stays responsive
      const delay = frameMs > 24 ? Math.min(350, Math.round(frameMs * 2.2)) : 0;
      if (delay > 0) {
        previewRaf = 0;
        previewTimer = setTimeout(() => {
          if (seq === previewSeq && !document.hidden && previewVisible) previewRaf = requestAnimationFrame(loop);
        }, delay);
      } else {
        previewRaf = requestAnimationFrame(loop);
      }
    };

    const onVisChange = () => {
      if (seq !== previewSeq) {
        document.removeEventListener('visibilitychange', onVisChange);
        return;
      }
      if (!document.hidden && previewVisible && !reducedMotion && !previewRaf) {
        lastNow = performance.now();
        previewRaf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    let t0 = performance.now();
    let lastNow = t0;
    let frameCount = 0;
    let accumMs = 0;
    const loop = (now) => {
      if (seq !== previewSeq) {
        previewObserver?.disconnect();
        document.removeEventListener('visibilitychange', onVisChange);
        return;
      }
      if (document.hidden || !previewVisible) { previewRaf = 0; return; }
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
        const locC = gl.getUniformLocation(prog, 'uStageCam');
        if (locC) gl.uniform4f(locC, 0.35, 0.22, 2.65, 0);
        const locM = gl.getUniformLocation(prog, 'uStageMeta');
        if (locM) gl.uniform4f(locM, 0, 0, 0, 0);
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
      // After initial paint, yield if reduced-motion or slow headless renderer has painted 2 crisp frames
      if (reducedMotion && frameCount >= 1) { previewRaf = 0; return; }
      scheduleNext(performance.now() - totalStart);
    };
    previewRaf = requestAnimationFrame(loop);
  }

  const fmtGw = (v) => (v >= 100 ? v.toFixed(1) : v.toFixed(2));
  const fmtMs = (v) => (v < 1 ? v.toFixed(3) : v.toFixed(2));

  function renderGpuBudget(ts) {
    if (!budgetEl) return;
    const weighted = ts.filter((t) => t?.gpu_weight && Number.isFinite(Number(t.gpu_weight.weight_x)) && Number.isFinite(Number(t.gpu_weight.p50_ms)));
    if (!weighted.length) {
      budgetEl.hidden = true;
      budgetEl.innerHTML = '';
      return;
    }

    const totalWeight = weighted.reduce((acc, t) => acc + Number(t.gpu_weight.weight_x), 0);
    const totalMs = weighted.reduce((acc, t) => acc + Number(t.gpu_weight.p50_ms), 0);
    const pct60 = Math.round((totalMs / 16.6) * 100);
    const pct120 = Math.round((totalMs / 8.3) * 100);
    const ok60 = totalMs <= 16.6;
    const ok120 = totalMs <= 8.3;
    const missing = ts.length - weighted.length;

    const passLabels = ['Pass A', 'Pass B', 'Pass C', 'Pass D'];
    const passItems = ts.map((t, idx) => {
      const gw = t?.gpu_weight;
      const lbl = passLabels[idx] || `Pass ${idx + 1}`;
      if (gw && Number.isFinite(Number(gw.weight_x))) {
        return `<div class="studio-budget-pass"><span class="k">${lbl}</span><span class="n" title="${esc(t.title)}">${esc(t.title)}</span><span class="v mono"><strong>${fmtGw(Number(gw.weight_x))}×</strong> · ${fmtMs(Number(gw.p50_ms))} ms</span></div>`;
      }
      return `<div class="studio-budget-pass is-unmeasured"><span class="k">${lbl}</span><span class="n" title="${esc(t.title)}">${esc(t.title)}</span><span class="v mono">unmeasured</span></div>`;
    }).join('');

    budgetEl.hidden = false;
    budgetEl.innerHTML = `
      <div class="studio-budget-head">
        <span class="studio-budget-title">Est. 1080p T4 GPU budget${missing ? ` (${weighted.length}/${ts.length} timed)` : ''}</span>
        <span class="studio-budget-total mono"><strong>${fmtGw(totalWeight)}×</strong> baseline · <strong>${fmtMs(totalMs)} ms</strong></span>
      </div>
      <div class="studio-budget-passes">${passItems}</div>
      <div class="studio-budget-fps">
        <span class="studio-fps-pill ${ok120 ? 'is-ok' : 'is-over'}">120 fps (8.3 ms): ${ok120 ? `fits · ${pct120}%` : `over · ${pct120}%`}</span>
        <span class="studio-fps-pill ${ok60 ? 'is-ok' : 'is-over'}">60 fps (16.6 ms): ${ok60 ? `fits · ${pct60}%` : `over · ${pct60}%`}</span>
        <a class="studio-budget-link" href="/benchmarks/">GPU Weight Atlas →</a>
      </div>`;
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
    syncStarterActive();
    if (chainState) renderChainFrame(0);

    nodeList.innerHTML = ts.map((t, i) => `
      <li class="studio-node">
        <div class="info">
          <a href="/t/${t.id}/"><strong>${esc(t.title)}</strong></a>
          <span class="meta">${esc(t.stage)} · ${esc(t.realtime)}${t.presets_rendered ? ' · live' : ''}${t.gpu_weight ? ` · ${fmtGw(Number(t.gpu_weight.weight_x))}× (${fmtMs(Number(t.gpu_weight.p50_ms))} ms)` : ''}</span>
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
    renderGpuBudget(ts);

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
