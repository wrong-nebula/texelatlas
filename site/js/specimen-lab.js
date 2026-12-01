// specimen-lab.js: Progressive-enhancement live WebGL2 & WebGPU (WGSL) interactive specimen workbench,
// 3D Specimen Stage (4 geometries, 3 light rigs, drag-to-orbit camera), auto-wired shader sliders,
// and real GPU benchmarking for Texel technique pages. Zero external runtime dependencies.
// Every page remains 100% readable without JavaScript; this activates on click or #live.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function encodeState(obj) {
  try { return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  catch { return ''; }
}
function decodeState(str) {
  try {
    const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    return JSON.parse(decodeURIComponent(escape(atob(pad))));
  } catch { return null; }
}

const IGNORED_CONSTS = new Set([
  'PI', 'TAU', 'TWO_PI', 'HALF_PI', 'INV_PI', 'PI2', 'E', 'PHI', 'SQRT2', 'INV_SQRT2',
  'EPS', 'EPSILON', 'INF', 'INFINITY', 'FAR', 'NEAR', 'MAX_DIST', 'MIN_DIST', 'TMAX', 'TMIN',
  'ZERO', 'ONE', 'TWO', 'DEG2RAD', 'RAD2DEG', 'GAMMA', 'INV_GAMMA', 'MAX_FLOAT',
]);

function inferParamRange(name, type, val) {
  const low = name.toLowerCase();
  const abs = Math.abs(val);
  if (type === 'int') {
    const min = Math.max(1, Math.min(val, Math.floor(val * 0.25)));
    // Keep loop-bound integers safe against GPU TDR timeouts
    const cap = /step|iter|sample|ray|bounce|particle/.test(low)
      ? (val > 200 ? Math.round(val * 1.35) : Math.min(val * 2, val + 32))
      : Math.min(Math.max(val * 2, val + 4), val + 24);
    const max = Math.max(min + 1, cap);
    return { min, max, step: 1 };
  }
  if (/^(roughness|metalness|clearcoat|clearcoatroughness|sheen|transmission|iridescence|anisotropy|alpha|opacity|blend|mix|weight|ks|kd|albedo)$/.test(low)) {
    return { min: 0, max: 1, step: 0.01 };
  }
  if (low === 'ior' || low === 'iridescenceior') {
    return { min: 1.0, max: 2.5, step: 0.01 };
  }
  if (low === 'exposure') {
    return { min: 0.1, max: 4.0, step: 0.05 };
  }
  const min = val < 0 ? Number((val * 2).toPrecision(3)) : 0;
  const max = abs === 0 ? 2 : abs <= 1 ? Math.max(1, Number((abs * 2.5).toPrecision(3))) : Number((abs * 2.5).toPrecision(3));
  const step = Number(((max - min) / 100).toPrecision(2)) || 0.01;
  return { min, max, step };
}

function stripBlockBodies(code) {
  // Keep top-level declarations outside `{ ... }` function bodies to avoid matching local loop vars
  let depth = 0;
  let out = '';
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === '{') { depth++; out += ' '; }
    else if (ch === '}') { depth = Math.max(0, depth - 1); out += ' '; }
    else if (depth === 0) out += ch;
  }
  return out;
}

// Auto-wire tunable scalar parameters from GLSL (`const`, `#define`, `// P`) or WGSL (`const`/`override`) + `pr.params`
export function extractParams(preset) {
  const found = new Map();
  const code = preset?.code || '';
  const isWgsl = preset?.runtime === 'webgpu-wgsl';
  const paramKeysLower = new Set(
    Object.keys(preset?.params || {}).map((k) => k.toLowerCase().replace(/[^a-z0-9]/g, ''))
  );
  const normKey = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

  const addParam = (name, type, raw, syntax = 'const') => {
    if (found.has(name)) return;
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    const { min, max, step } = inferParamRange(name, type, val);
    found.set(name, { name, type, syntax, defaultVal: val, value: val, min, max, step });
  };

  if (isWgsl) {
    for (const m of code.matchAll(/(?:const|override)\s+([A-Za-z_]\w*)\s*:\s*(f32|i32|u32)\s*=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[uif]?\s*;\s*(?:\/\/\s*P\b)?/g)) {
      const [, name, wType, raw] = m;
      const isMarked = /\/\/\s*P\b/.test(m[0]) || paramKeysLower.has(normKey(name));
      if (!isMarked && (IGNORED_CONSTS.has(name.toUpperCase()) || found.size >= 6)) continue;
      addParam(name, wType === 'f32' ? 'float' : 'int', raw, `wgsl-${wType}`);
    }
  } else {
    // Pass 1: Explicit `// P` markers or direct `preset.params` matches (exact or normalized)
    for (const m of code.matchAll(/const\s+(float|int)\s+([A-Za-z_]\w*)\s*=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*;\s*(?:\/\/\s*P\b)?/g)) {
      const [, type, name, raw] = m;
      const exactMatch = preset?.params && Object.prototype.hasOwnProperty.call(preset.params, name);
      const isMarked = /\/\/\s*P\b/.test(m[0]) || exactMatch || paramKeysLower.has(normKey(name));
      if (!isMarked) continue;
      addParam(name, type, raw, 'const');
    }

    // Pass 2: Auto-discover top-level scalar `const` & `#define` declarations (smartly excluding math constants)
    const topLevel = stripBlockBodies(code);
    if (preset?.runtime === 'glsl-fragment' && found.size < 6) {
      for (const m of topLevel.matchAll(/const\s+(float|int)\s+([A-Za-z_]\w*)\s*=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*;/g)) {
        if (found.size >= 6) break;
        const [, type, name, raw] = m;
        if (IGNORED_CONSTS.has(name.toUpperCase()) || name.startsWith('_')) continue;
        addParam(name, type, raw, 'const');
      }
    }
    if (preset?.runtime === 'glsl-fragment' && found.size < 6) {
      for (const m of topLevel.matchAll(/^[ \t]*#define[ \t]+([A-Za-z_]\w*)[ \t]+([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[ \t]*(?:\/\/.*)?$/gm)) {
        if (found.size >= 6) break;
        const [, name, raw] = m;
        if (IGNORED_CONSTS.has(name.toUpperCase()) || name.startsWith('_') || name === 'iChannel0' || name === 'iChannel1') continue;
        const isInt = /^-?\d+$/.test(raw);
        addParam(name, isInt ? 'int' : 'float', raw, 'define');
      }
    }
  }

  // Pass 3: Fallback numeric `preset.params` for synthesized runtimes (capped cleanly at 4-6)
  if (preset && !['glsl-fragment', 'webgpu-wgsl'].includes(preset.runtime) && preset.params) {
    for (const [k, v] of Object.entries(preset.params)) {
      if (found.size >= 5) break;
      if (typeof v === 'number' && Number.isFinite(v)) {
        addParam(k, 'float', v, 'const');
      }
    }
  }
  return [...found.values()];
}

export function patchGlslParams(code, values) {
  let out = code;
  for (const [name, val] of Object.entries(values)) {
    const safeName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reConst = new RegExp(`(const\\s+(float|int)\\s+${safeName}\\s*=\\s*)([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)(\\s*;)`);
    if (reConst.test(out)) {
      out = out.replace(reConst, (_, pre, type, _old, post) => `${pre}${type === 'int' ? Math.round(val) : Number(val).toFixed(4)}${post}`);
      continue;
    }
    const reDef = new RegExp(`(^[ \\t]*#define[ \\t]+${safeName}[ \\t]+)([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)`, 'm');
    if (reDef.test(out)) {
      out = out.replace(reDef, (_, pre, oldRaw) => `${pre}${/^-?\d+$/.test(oldRaw) ? Math.round(val) : Number(val).toFixed(4)}`);
    }
  }
  return out;
}

export function patchWgslParams(code, values) {
  let out = code;
  for (const [name, val] of Object.entries(values)) {
    const safeName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`((?:const|override)\\s+${safeName}\\s*:\\s*(f32|i32|u32)\\s*=\\s*)([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?[uif]?)(\\s*;)`);
    out = out.replace(re, (_, pre, wType, _old, post) => {
      if (wType === 'u32') return `${pre}${Math.max(0, Math.round(val))}u${post}`;
      if (wType === 'i32') return `${pre}${Math.round(val)}i${post}`;
      return `${pre}${Number(val).toFixed(4)}${post}`;
    });
  }
  return out;
}

// Pure-WebGL2 offline-capable 3D Specimen Stage shader generator for three-material presets.
// Supports 4 interactive SDF look-dev geometries (Sphere, Shaderball, Torus Knot, Bevel Cube),
// 3 lighting environments (Studio, Outdoor, Warm Key), drag-to-orbit camera (uStageCam),
// and physically-based GGX + anisotropy + clearcoat + sheen + thin-film iridescence + transmission.
export function synthMaterialGlsl(params = {}) {
  const hex = (c, fb) => {
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)) return fb;
    return `vec3(${(parseInt(c.slice(1, 3), 16) / 255).toFixed(3)},${(parseInt(c.slice(3, 5), 16) / 255).toFixed(3)},${(parseInt(c.slice(5, 7), 16) / 255).toFixed(3)})`;
  };
  const col = hex(params.color, 'vec3(0.75,0.72,0.68)');
  const sheenCol = hex(params.sheenColor, 'vec3(0.92,0.86,0.88)');
  const rough = Number(params.roughness ?? 0.35).toFixed(4);
  const metal = Number(params.metalness ?? 0.0).toFixed(4);
  const coat = Number(params.clearcoat ?? 0.0).toFixed(4);
  const sheen = Number(params.sheen ?? 0.0).toFixed(4);
  const trans = Number(params.transmission ?? 0.0).toFixed(4);
  const ior = Number(params.ior ?? 1.5).toFixed(4);
  const aniso = Number(params.anisotropy ?? 0.0).toFixed(4);
  const irid = Number(params.iridescence ?? 0.0).toFixed(4);
  const has = (k) => params[k] !== undefined && Number(params[k]) > 0;
  return `
const float roughness = ${rough}; // P
const float metalness = ${metal}; // P
const float clearcoat = ${coat};${has('clearcoat') ? ' // P' : ''}
const float sheen = ${sheen};${has('sheen') ? ' // P' : ''}
const float transmission = ${trans};${has('transmission') ? ' // P' : ''}
const float ior = ${ior};${has('ior') || has('transmission') || has('iridescence') ? ' // P' : ''}
const float anisotropy = ${aniso};${has('anisotropy') ? ' // P' : ''}
const float iridescence = ${irid};${has('iridescence') ? ' // P' : ''}

mat2 _stRot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float _sdSphere(vec3 p, float r){ return length(p) - r; }
float _sdTorus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }
float _sdRoundBox(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }

// 0: Reference Sphere, 1: Look-Dev Shaderball, 2: Twisted Torus, 3: Chamfered Cube
float _stageMap(vec3 p, int shape){
  if(shape == 1){
    float outer = _sdSphere(p, 0.80);
    float cavity = _sdSphere(p - vec3(0.0, 0.14, 0.50), 0.56);
    float shell = max(outer, -cavity);
    float core = _sdSphere(p - vec3(0.0, -0.02, 0.05), 0.44);
    float ring = _sdTorus(p - vec3(0.0, -0.62, 0.0), vec2(0.50, 0.08));
    return min(min(shell, core), ring);
  }
  if(shape == 2){
    vec3 q = p;
    float ang = atan(q.z, q.x);
    vec2 r = vec2(length(q.xz) - 0.56, q.y);
    r = _stRot(ang * 1.5) * r;
    float d1 = length(r - vec2(0.14, 0.0)) - 0.14;
    float d2 = length(r + vec2(0.14, 0.0)) - 0.14;
    return min(d1, d2) * 0.78;
  }
  if(shape == 3){
    return _sdRoundBox(p, vec3(0.50), 0.14);
  }
  return _sdSphere(p, 0.78);
}

vec3 _stageNormal(vec3 p, int shape){
  vec2 e = vec2(0.0015, -0.0015);
  return normalize(
    e.xyy * _stageMap(p + e.xyy, shape) +
    e.yyx * _stageMap(p + e.yyx, shape) +
    e.yxy * _stageMap(p + e.yxy, shape) +
    e.xxx * _stageMap(p + e.xxx, shape)
  );
}

float _stageAO(vec3 p, vec3 n, int shape){
  float ao = 0.0, w = 1.0;
  for(int i = 1; i <= 4; i++){
    float h = 0.04 + 0.12 * float(i);
    ao += (h - _stageMap(p + n * h, shape)) * w;
    w *= 0.65;
  }
  return clamp(1.0 - 2.2 * ao, 0.18, 1.0);
}

vec3 _stageEnv(vec3 d, int envId){
  float y = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  if(envId == 1){
    // Outdoor Rayleigh daylight dome + sun disk
    vec3 sky = mix(vec3(0.68, 0.78, 0.90), vec3(0.18, 0.44, 0.85), pow(max(d.y, 0.0), 0.65));
    vec3 grd = mix(vec3(0.28, 0.27, 0.25), vec3(0.45, 0.46, 0.44), clamp(-d.y * 2.0, 0.0, 1.0));
    vec3 sunD = normalize(vec3(0.55, 0.62, 0.56));
    float sun = pow(max(dot(d, sunD), 0.0), 96.0) * 5.5 + pow(max(dot(d, sunD), 0.0), 12.0) * 0.65;
    return (d.y > 0.0 ? sky : grd) + vec3(1.0, 0.92, 0.78) * sun;
  }
  if(envId == 2){
    // Dramatic warm key + cool rim studio
    vec3 keyD = normalize(vec3(0.75, 0.55, 0.36));
    vec3 rimD = normalize(vec3(-0.78, 0.35, -0.52));
    vec3 base = mix(vec3(0.08, 0.085, 0.10), vec3(0.22, 0.20, 0.19), y);
    base += vec3(3.4, 2.25, 1.35) * smoothstep(0.86, 0.97, dot(d, keyD));
    base += vec3(0.75, 1.15, 1.85) * smoothstep(0.82, 0.96, dot(d, rimD));
    return base;
  }
  // Neutral architectural dual-softbox studio cyclorama
  vec3 box1 = vec3(2.8, 2.75, 2.65) * smoothstep(0.80, 0.95, dot(d, normalize(vec3(0.58, 0.72, 0.38))));
  vec3 box2 = vec3(1.45, 1.55, 1.75) * smoothstep(0.78, 0.94, dot(d, normalize(vec3(-0.72, 0.45, 0.52))));
  vec3 strip = vec3(0.95) * smoothstep(0.90, 0.99, abs(d.y));
  return mix(vec3(0.20, 0.21, 0.22), vec3(0.76, 0.78, 0.80), pow(y, 1.25)) + box1 + box2 + strip * 0.4;
}

vec3 _stageBg(vec2 uv, vec3 ro, vec3 rd, int envId){
  // Subtle studio ground plane with soft pedestal shadow
  if(rd.y < -0.001){
    float tf = (-0.82 - ro.y) / rd.y;
    if(tf > 0.0 && tf < 18.0){
      vec3 fp = ro + rd * tf;
      vec2 g = floor(fp.xz * 2.5);
      float chk = mod(g.x + g.y, 2.0);
      float distFade = exp(-0.07 * dot(fp.xz, fp.xz));
      float pedShadow = 1.0 - 0.58 * exp(-1.9 * dot(fp.xz, fp.xz));
      vec3 floorCol = envId == 2
        ? mix(vec3(0.14, 0.145, 0.16), vec3(0.20, 0.20, 0.22), chk)
        : mix(vec3(0.72, 0.73, 0.71), vec3(0.83, 0.84, 0.82), chk);
      vec3 horizon = envId == 2 ? vec3(0.11, 0.115, 0.13) : (envId == 1 ? vec3(0.68, 0.77, 0.86) : vec3(0.86, 0.87, 0.85));
      return mix(horizon, floorCol * pedShadow, distFade);
    }
  }
  return envId == 2
    ? mix(vec3(0.11, 0.115, 0.13), vec3(0.19, 0.18, 0.17), clamp(uv.y + 0.5, 0.0, 1.0))
    : (envId == 1 ? _stageEnv(rd, 1) * 0.85 : mix(vec3(0.86, 0.87, 0.85), vec3(0.74, 0.76, 0.78), clamp(uv.y + 0.4, 0.0, 1.0)));
}

float D_GGX_Aniso(vec3 n, vec3 h, vec3 t, vec3 b, float ax, float ay){
  float nh = max(dot(n, h), 0.0);
  float th = dot(t, h) / ax;
  float bh = dot(b, h) / ay;
  float d = th * th + bh * bh + nh * nh;
  return 1.0 / (3.14159 * ax * ay * d * d + 1e-5);
}
vec3 F_Schlick(float u, vec3 f0){ return f0 + (1.0 - f0) * pow(clamp(1.0 - u, 0.0, 1.0), 5.0); }
vec3 _iridSpectrum(float nv){
  float ph = 6.28318 * (1.25 * sqrt(max(1.0 - (1.0 - nv * nv) / 1.69, 0.01)));
  return 0.5 + 0.5 * cos(ph + vec3(0.0, 2.094, 4.188));
}
vec3 _agxTone(vec3 x){ x = max(x, 0.0); return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); }

void mainImage(out vec4 fragColor, in vec2 fragCoord){
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
  int shape = int(floor(uStageMeta.x + 0.5));
  int envId = int(floor(uStageMeta.y + 0.5));
  float yaw = uStageCam.x + (uStageMeta.z > 0.5 ? 0.0 : iTime * 0.22);
  float pitch = clamp(uStageCam.y, -1.05, 1.15);
  float dist = uStageCam.z > 0.1 ? uStageCam.z : 3.25;

  vec3 ro = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)) * dist;
  vec3 target = vec3(0.0, -0.22, 0.0);
  vec3 fwd = normalize(target - ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * 1.45 + right * uv.x + up * uv.y);

  // Raymarch 3D specimen SDF
  float t = 0.0;
  bool hit = false;
  for(int i = 0; i < 64; i++){
    float d = _stageMap(ro + rd * t, shape);
    if(d < 0.0012){ hit = true; break; }
    t += d;
    if(t > 7.0) break;
  }

  vec3 bg = _stageBg(uv, ro, rd, envId);
  if(!hit){
    fragColor = vec4(pow(clamp(_agxTone(bg), 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n = _stageNormal(p, shape);
  vec3 v = -rd;
  float ao = _stageAO(p, n, shape);
  vec3 base = ${col};
  vec3 tanUp = abs(n.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 T = normalize(cross(tanUp, n));
  vec3 B = cross(n, T);

  float a = max(0.04, roughness * roughness);
  float aspect = sqrt(max(0.05, 1.0 - 0.85 * anisotropy));
  float ax = max(0.025, a / aspect);
  float ay = max(0.025, a * aspect);

  vec3 l = envId == 2
    ? normalize(vec3(0.75, 0.55, 0.36))
    : (envId == 1 ? normalize(vec3(0.55, 0.62, 0.56)) : normalize(vec3(0.58, 0.72, 0.38)));
  vec3 lCol = envId == 2 ? vec3(2.8, 1.9, 1.2) : (envId == 1 ? vec3(2.6, 2.45, 2.15) : vec3(2.4, 2.38, 2.35));

  vec3 hv = normalize(l + v);
  float nl = max(dot(n, l), 0.0);
  float nv = max(dot(n, v), 0.001);
  float vh = max(dot(v, hv), 0.0);
  float f0s = pow((ior - 1.0) / (ior + 1.0), 2.0);
  vec3 f0 = mix(vec3(f0s), base, metalness);
  if(iridescence > 0.01) f0 = mix(f0, _iridSpectrum(nv), iridescence * 0.78);

  vec3 F = F_Schlick(vh, f0);
  float D = D_GGX_Aniso(n, hv, T, B, ax, ay);
  float G = 1.0 / (4.0 * max(nl * nv, 0.05));
  vec3 spec = D * F * G * nl * lCol;
  vec3 diff = (1.0 - F) * (1.0 - metalness) * base / 3.14159 * nl * lCol;

  vec3 rdir = reflect(-v, n);
  vec3 iblSpec = _stageEnv(rdir, envId) * F_Schlick(nv, f0) * mix(1.0, 0.22, roughness) * ao;
  vec3 iblDiff = _stageEnv(n, envId) * (1.0 - metalness) * base * 0.38 * ao;
  vec3 col = diff + spec + iblDiff + iblSpec;

  if(clearcoat > 0.01){
    float Dc = D_GGX_Aniso(n, hv, T, B, 0.055, 0.055);
    col += clearcoat * (Dc * F_Schlick(vh, vec3(0.04)) * nl * 0.55 + _stageEnv(rdir, envId) * F_Schlick(nv, vec3(0.04)) * 0.55 * ao);
  }
  if(sheen > 0.01){
    col += sheen * pow(1.0 - nv, 2.6) * ${sheenCol} * (0.45 + 0.55 * nl) * 0.95;
  }
  if(transmission > 0.01){
    vec3 refr = refract(-v, n, 1.0 / max(ior, 1.01));
    vec3 tr = _stageBg(uv + refr.xy * 0.35, p, normalize(mix(rd, refr, 0.85)), envId) * mix(vec3(1.0), base, 0.35);
    col = mix(col, tr + iblSpec + spec * 0.5, transmission);
  }
  fragColor = vec4(pow(clamp(_agxTone(col), 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;
}

export function synthTonemapGlsl(params = {}) {
  const mode = { AgX: 0, ACESFilmic: 1, Neutral: 2, Reinhard: 3, Cineon: 4, Linear: 5 }[params.toneMapping] ?? 0;
  const exp = Number(params.exposure ?? 1.0).toFixed(4);
  return `
const float exposure = ${exp}; // P
vec3 tm(vec3 x){
  x=max(x*exposure,0.);
  int m=${mode};
  if(m==1) return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
  if(m==2){ float s=min(min(x.r,x.g),x.b); float o=s<0.08?s-6.25*s*s:0.04; x-=o; float pk=max(max(x.r,x.g),x.b); if(pk<0.8)return x; float d=0.2; float np=1.-d*d/(pk+d-0.8); x*=np/pk; float g=1.-1./(0.15*(pk-np)+1.); return mix(x,vec3(np),g); }
  if(m==3) return x/(1.+x);
  if(m==4){ vec3 c=max(vec3(0.),x-0.004); return (c*(6.2*c+.5))/(c*(6.2*c+1.7)+0.06); }
  if(m==5) return clamp(x,0.,1.);
  // AgX-like inset sigmoid
  vec3 v=log2(max(x,1e-5)); v=clamp((v+12.47393)/16.5,0.,1.);
  return v*v*(3.-2.*v);
}
void mainImage(out vec4 fragColor,in vec2 fragCoord){
  vec2 uv=(fragCoord-.5*iResolution.xy)/iResolution.y;
  vec3 col=vec3(0.06,0.065,0.075);
  vec3 hues[5]; hues[0]=vec3(1.,.23,.12); hues[1]=vec3(1.,.76,.12); hues[2]=vec3(.18,.82,.42); hues[3]=vec3(.12,.54,1.); hues[4]=vec3(.69,.30,1.);
  for(int i=0;i<5;i++){
    vec2 c=vec2((float(i)-2.)*0.32,0.08);
    vec2 d=uv-c; float r2=dot(d,d);
    if(r2<0.019){
      vec3 n=normalize(vec3(d,sqrt(0.019-r2)));
      float l=max(dot(n,normalize(vec3(.4,.6,.7))),0.12);
      float intensity=pow(2.,float(i)-0.5);
      col=hues[i]*(l*0.7+intensity);
    }
  }
  if(uv.y < -0.22 && uv.y > -0.36 && abs(uv.x) < 0.72){
    float ev = mix(-3.0, 5.0, (uv.x + 0.72) / 1.44);
    col = vec3(pow(2.0, ev));
  }
  fragColor=vec4(pow(clamp(tm(col),0.,1.),vec3(1./2.2)),1.);
}`;
}

function compileGL2(gl, fragBody) {
  const vs = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}';
  const cleaned = fragBody.replace(/^\s*#version[^\n]*\n/, '').replace(/^\s*precision[^\n]*\n/gm, '');
  const fs = `#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec3 iResolution;\nuniform float iTime;\nuniform vec4 iMouse;\nuniform float uSplit;\nuniform vec4 uStageCam;\nuniform vec4 uStageMeta;\nout vec4 fragOutColor;\n${cleaned}\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);fragOutColor=vec4(c.rgb,1.0);}`;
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
  const v = mk(gl.VERTEX_SHADER, vs);
  const f = mk(gl.FRAGMENT_SHADER, fs);
  const prog = gl.createProgram();
  gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(log || 'Program link error');
  }
  return prog;
}

function wrapWgslShader(body) {
  const hasVertex = /@vertex\b/.test(body);
  const hasUniforms = /struct\s+Uniforms\b/.test(body);
  const header = `${hasUniforms ? '' : `struct Uniforms {
  resolution: vec2f,
  time: f32,
  pad: f32,
  mouse: vec4f,
};
@group(0) @binding(0) var<uniform> u: Uniforms;
`}${hasVertex ? '' : `
@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> @builtin(position) vec4f {
  let x = f32((vid << 1u) & 2u) * 2.0 - 1.0;
  let y = f32(vid & 2u) * 2.0 - 1.0;
  return vec4f(x, y, 0.0, 1.0);
}
`}`;
  return `${header}\n${body}`;
}

async function createWebGpuRunner(canvas, baseWgsl) {
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    return { ok: false, reason: 'WebGPU (navigator.gpu) is not enabled in this browser.' };
  }
  let adapter;
  try { adapter = await navigator.gpu.requestAdapter(); } catch { adapter = null; }
  if (!adapter) {
    return { ok: false, reason: 'No WebGPU GPU adapter is available on this device.' };
  }
  let device;
  try { device = await adapter.requestDevice(); } catch (e) {
    return { ok: false, reason: `WebGPU device unavailable: ${e?.message || e}` };
  }
  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    return { ok: false, reason: 'Unable to acquire WebGPU canvas context.' };
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: 'opaque' });

  const uBuf = device.createBuffer({
    size: 32,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bgl = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }],
  });
  const bindGroup = device.createBindGroup({
    layout: bgl,
    entries: [{ binding: 0, resource: { buffer: uBuf } }],
  });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });

  let pipeline = null;
  let adapterName = 'WebGPU Adapter';
  try {
    const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : null);
    if (info) adapterName = [info.vendor, info.architecture || info.device || info.description].filter(Boolean).join(' ') || adapterName;
  } catch {}

  const compile = async (wgslSrc) => {
    const wrapped = wrapWgslShader(wgslSrc);
    const mod = device.createShaderModule({ code: wrapped });
    if (mod.getCompilationInfo) {
      const ci = await mod.getCompilationInfo();
      const err = (ci.messages || []).find((m) => m.type === 'error');
      if (err) throw new Error(`WGSL line ${err.lineNum}: ${err.message}`);
    }
    const nextPipe = device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: { module: mod, entryPoint: 'vs_main' },
      fragment: { module: mod, entryPoint: 'fs_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });
    pipeline = nextPipe;
  };

  try {
    await compile(baseWgsl);
  } catch (e) {
    try { uBuf.destroy(); device.destroy(); } catch {}
    return { ok: false, reason: `WebGPU pipeline error: ${e?.message || e}` };
  }

  const drawFrame = (t, mouse) => {
    if (!pipeline) return;
    const data = new Float32Array([canvas.width, canvas.height, t, 0, mouse[0], mouse[1], mouse[2], mouse[3]]);
    device.queue.writeBuffer(uBuf, 0, data);
    const enc = device.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [{
        view: ctx.getCurrentTexture().createView(),
        clearValue: { r: 0.08, g: 0.08, b: 0.09, a: 1 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3, 1, 0, 0);
    pass.end();
    device.queue.submit([enc.finish()]);
  };

  const benchmark = async (mouse) => {
    const samples = [];
    drawFrame(1.5, mouse);
    await device.queue.onSubmittedWorkDone();
    for (let i = 0; i < 24; i++) {
      const t0 = performance.now();
      drawFrame(1.5 + i * 0.016, mouse);
      await device.queue.onSubmittedWorkDone();
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const p50 = samples[Math.floor(samples.length * 0.5)] || 0.05;
    const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] || p50;
    return {
      gpu: adapterName,
      resolution: `${canvas.width}x${canvas.height}`,
      p50_ms: Number(p50.toFixed(3)),
      p95_ms: Number(p95.toFixed(3)),
      fps_est: Math.round(1000 / Math.max(p50, 0.01)),
      frames: samples.length,
      method: 'webgpu-queue-sync',
    };
  };

  return {
    ok: true,
    compile,
    drawFrame,
    benchmark,
    destroy: () => { try { uBuf.destroy(); device.destroy(); } catch {} },
  };
}

function getGpuAdapter(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext) return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || 'WebGL2 GPU';
  return gl.getParameter(gl.RENDERER) || 'WebGL2 GPU';
}

async function runBenchmark(gl, drawFrame, width, height) {
  const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  drawFrame(1.5); drawFrame(1.516);
  gl.finish();
  const c0 = performance.now();
  drawFrame(1.532);
  gl.finish();
  const calMs = performance.now() - c0;
  const FRAMES = calMs > 20 ? 12 : 36;

  const samples = [];
  let method = 'webgl2-finish-calibrated';

  if (timerExt) {
    const queries = [];
    for (let i = 0; i < FRAMES; i++) {
      const q = gl.createQuery();
      gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
      drawFrame(1.5 + i * 0.016);
      gl.endQuery(timerExt.TIME_ELAPSED_EXT);
      queries.push(q);
    }
    gl.flush();
    const deadline = performance.now() + 800;
    while (performance.now() < deadline) {
      if (gl.getQueryParameter(queries[queries.length - 1], gl.QUERY_RESULT_AVAILABLE)) break;
      await new Promise((r) => setTimeout(r, 8));
    }
    const disjoint = gl.getParameter(timerExt.GPU_DISJOINT_EXT);
    if (!disjoint) {
      for (const q of queries) {
        if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
          const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
          if (ns > 0) samples.push(ns / 1e6);
        }
        gl.deleteQuery(q);
      }
      if (samples.length >= 10) method = 'webgl2-timer-query';
    } else {
      for (const q of queries) gl.deleteQuery(q);
    }
  }

  if (samples.length < 10) {
    samples.length = 0;
    const BATCH = calMs > 12 ? 1 : 4;
    const deadline = performance.now() + 2500;
    for (let i = 0; i < FRAMES; i++) {
      const t0 = performance.now();
      for (let b = 0; b < BATCH; b++) drawFrame(1.5 + (i * BATCH + b) * 0.016);
      gl.finish();
      samples.push((performance.now() - t0) / BATCH);
      if (samples.length >= 10 && performance.now() > deadline) break;
    }
  }

  samples.sort((a, b) => a - b);
  const p50 = samples[Math.floor(samples.length * 0.5)] || 0.01;
  const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] || p50;
  return {
    gpu: getGpuAdapter(gl),
    resolution: `${width}x${height}`,
    p50_ms: Number(p50.toFixed(3)),
    p95_ms: Number(p95.toFixed(3)),
    fps_est: Math.round(1000 / Math.max(p50, 0.01)),
    frames: samples.length,
    method,
  };
}

let arenaCacheP = null;
const fetchArena = () => (arenaCacheP ||= fetch('/api/v1/arena.json').then((r) => r.json()));

const STAGE_SHAPES = [
  { id: 0, label: 'Sphere' },
  { id: 1, label: 'Shaderball' },
  { id: 2, label: 'Torus' },
  { id: 3, label: 'Cube' },
];
const STAGE_ENVS = [
  { id: 0, label: 'Studio' },
  { id: 1, label: 'Outdoor' },
  { id: 2, label: 'Warm' },
];

function mountPlate(plate, allowAutoLaunch) {
  if (plate.dataset.labReady) return;
  const techId = plate.dataset.technique || '';
  const presetId = plate.dataset.preset || '';
  const submissionId = plate.dataset.submission || '';
  const ideaId = plate.dataset.idea || '';
  const nodesAttr = plate.dataset.nodes || '';
  const hasWgslAttr = plate.dataset.hasWgsl === '1';
  const isSubmission = Boolean(submissionId);
  if (!isSubmission && (!techId || !presetId)) return;
  plate.dataset.labReady = '1';

  const studioHref = isSubmission
    ? (ideaId && nodesAttr
        ? `/studio/#idea=${encodeURIComponent(ideaId)}&nodes=${encodeURIComponent(nodesAttr)}`
        : nodesAttr
          ? `/studio/#nodes=${encodeURIComponent(nodesAttr)}`
          : ideaId
            ? `/studio/#idea=${encodeURIComponent(ideaId)}`
            : '/studio/')
    : `/studio/#nodes=${encodeURIComponent(techId)}`;

  const bar = document.createElement('div');
  bar.className = 'lab-bar';
  const renderBar = () => {
    bar.innerHTML = `<button type="button" class="lab-btn solid" data-lab-start>Run live</button>${hasWgslAttr ? '<button type="button" class="lab-btn" data-lab-start-wgsl>WGSL</button>' : ''}<a class="lab-btn" href="${esc(studioHref)}">Open in Studio</a>`;
    bar.querySelector('[data-lab-start]').addEventListener('click', () => launch());
    bar.querySelector('[data-lab-start-wgsl]')?.addEventListener('click', () => launch(null, { preferredRuntime: 'webgpu-wgsl' }));
  };
  renderBar();
  plate.appendChild(bar);

  let active = false;
  let raf = 0;

  async function launch(initialValues = null, { fromHash = false, preferredRuntime = null } = {}) {
    if (active) return;
    active = true;
    const startBtn = bar.querySelector('[data-lab-start]');
    if (startBtn) { startBtn.textContent = 'Starting…'; startBtn.disabled = true; }

    let subjectTitle = '';
    let glslPreset = null;
    let wgslPreset = null;
    let resolvedIdeaId = ideaId;
    try {
      if (isSubmission) {
        const arena = await fetchArena();
        const proof = (arena.proofs || []).find((p) => p.id === submissionId);
        if (!proof) throw new Error('Submission not found');
        resolvedIdeaId = resolvedIdeaId || proof.idea_id || '';
        glslPreset = proof.preset && proof.preset.code
          ? { runtime: 'glsl-fragment', ...proof.preset }
          : (proof.code ? { id: proof.id, title: proof.title || proof.id, runtime: proof.runtime || 'glsl-fragment', code: proof.code } : null);
        subjectTitle = glslPreset?.title || proof.idea_id || proof.id;
      } else {
        const tech = await (await fetch(`/api/v1/t/${techId}.json`)).json();
        subjectTitle = tech.title;
        const presets = tech.presets || [];
        glslPreset = presets.find((p) => p.id === presetId && p.runtime !== 'webgpu-wgsl')
          || presets.find((p) => ['glsl-fragment', 'three-material', 'three-tonemap'].includes(p.runtime))
          || null;
        wgslPreset = presets.find((p) => p.runtime === 'webgpu-wgsl' && p.code) || null;
      }
    } catch {
      if (startBtn) { startBtn.textContent = 'Run live'; startBtn.disabled = false; }
      active = false;
      return;
    }

    let activeRuntime = (preferredRuntime === 'webgpu-wgsl' && wgslPreset)
      ? 'webgpu-wgsl'
      : (glslPreset ? glslPreset.runtime : (wgslPreset ? 'webgpu-wgsl' : null));

    if (!activeRuntime) {
      if (startBtn) { startBtn.textContent = 'Run live'; startBtn.disabled = false; }
      active = false;
      return;
    }

    const img = plate.querySelector('img');
    const stage = document.createElement('div');
    stage.className = 'lab-stage';
    plate.classList.add('is-live');
    if (img) {
      img.hidden = true;
      img.after(stage);
    } else {
      plate.prepend(stage);
    }
    bar.hidden = true;

    let currentCleanup = null;
    let ro = null;

    const closeViewer = () => {
      cancelAnimationFrame(raf);
      if (currentCleanup) { currentCleanup(); currentCleanup = null; }
      if (ro) { ro.disconnect(); ro = null; }
      stage.remove();
      plate.classList.remove('is-live');
      if (img) img.hidden = false;
      bar.hidden = false;
      active = false;
      renderBar();
    };

    async function bootRuntime(runtimeMode, seedValues = null) {
      cancelAnimationFrame(raf);
      if (currentCleanup) { currentCleanup(); currentCleanup = null; }
      if (ro) { ro.disconnect(); ro = null; }
      stage.innerHTML = '';
      activeRuntime = runtimeMode;

      const isWgsl = runtimeMode === 'webgpu-wgsl' && Boolean(wgslPreset);
      const preset = isWgsl ? wgslPreset : glslPreset;
      const is3DStage = !isWgsl && preset.runtime === 'three-material';

      const baseCode = isWgsl
        ? preset.code
        : preset.runtime === 'glsl-fragment'
          ? preset.code
          : preset.runtime === 'three-material'
            ? synthMaterialGlsl(preset.params)
            : synthTonemapGlsl(preset.params);

      const paramDefs = extractParams({ ...preset, code: baseCode });
      const values = Object.fromEntries(paramDefs.map((d) => [d.name, seedValues?.[d.name] ?? d.defaultVal]));

      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 512;
      canvas.setAttribute('aria-label', `Live ${isWgsl ? 'WebGPU WGSL' : 'WebGL2'} specimen for ${subjectTitle}`);
      stage.appendChild(canvas);

      const splitWrap = document.createElement('div');
      splitWrap.className = 'lab-split';
      splitWrap.hidden = true;
      const refImg = document.createElement('img');
      if (img) refImg.src = img.src;
      refImg.alt = '';
      splitWrap.appendChild(refImg);
      stage.appendChild(splitWrap);

      const syncCanvasSize = () => {
        const w = canvas.clientWidth || stage.clientWidth || 512;
        const h = canvas.clientHeight || w;
        const nextW = 512;
        const nextH = Math.max(256, Math.min(768, Math.round(512 * (h / Math.max(1, w)))));
        if (canvas.width !== nextW || canvas.height !== nextH) {
          canvas.width = nextW;
          canvas.height = nextH;
        }
      };
      syncCanvasSize();
      ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
      if (ro) ro.observe(stage);

      let paused = false;
      let tNow = 1.5;
      let lastTs = performance.now();
      let mouse = [0, 0, 0, 0];

      // 3D Specimen Stage orbit & look-dev rig state
      let stageShape = Number(seedValues?.__shape ?? 0);
      let stageEnv = Number(seedValues?.__env ?? 0);
      let camYaw = Number(seedValues?.__yaw ?? 0.35);
      let camPitch = Number(seedValues?.__pitch ?? 0.22);
      let camUserDragged = false;
      let dragging = false;
      let dragPrev = [0, 0];

      let wgslRunner = null;
      let wgslFallbackNote = null;
      let gl = null;
      let vao = null;
      let prog = null;

      if (isWgsl) {
        const res = await createWebGpuRunner(canvas, patchWgslParams(baseCode, values));
        if (res.ok) {
          wgslRunner = res;
        } else {
          wgslFallbackNote = res.reason;
        }
      }

      const compileActive = async (vals = values) => {
        if (wgslRunner) {
          await wgslRunner.compile(patchWgslParams(baseCode, vals));
          return;
        }
        if (!gl) return;
        const code = patchGlslParams(baseCode, vals);
        const next = compileGL2(gl, code);
        if (prog) gl.deleteProgram(prog);
        prog = next;
      };

      const drawFrame = (t) => {
        if (wgslRunner) {
          wgslRunner.drawFrame(t, mouse);
          return;
        }
        if (!gl || !prog) return;
        gl.useProgram(prog);
        gl.bindVertexArray(vao);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform3f(gl.getUniformLocation(prog, 'iResolution'), canvas.width, canvas.height, 1);
        gl.uniform1f(gl.getUniformLocation(prog, 'iTime'), t);
        gl.uniform4f(gl.getUniformLocation(prog, 'iMouse'), mouse[0], mouse[1], mouse[2], mouse[3]);
        const locCam = gl.getUniformLocation(prog, 'uStageCam');
        if (locCam) gl.uniform4f(locCam, camYaw, camPitch, 3.25, 0);
        const locMeta = gl.getUniformLocation(prog, 'uStageMeta');
        if (locMeta) gl.uniform4f(locMeta, stageShape, stageEnv, camUserDragged ? 1 : 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      if (!isWgsl) {
        gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
        if (!gl) {
          stage.innerHTML = '<p class="lab-err">WebGL2 is unavailable in this browser.</p>';
          return;
        }
        vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        try {
          if (!img && seedValues && paramDefs.length) {
            const defaults = Object.fromEntries(paramDefs.map((d) => [d.name, d.defaultVal]));
            await compileActive(defaults);
            drawFrame(1.5);
            try { refImg.src = canvas.toDataURL('image/png'); } catch {}
          }
          await compileActive(values);
          if (!img && !refImg.src) {
            drawFrame(1.5);
            try { refImg.src = canvas.toDataURL('image/png'); } catch {}
          }
        } catch (e) {
          stage.innerHTML = `<p class="lab-err">Shader compile error: ${esc(e.message)}</p>`;
          return;
        }
      } else if (wgslFallbackNote) {
        // Show crisp WGSL fallback banner (and static plate image behind it) when browser lacks WebGPU
        canvas.hidden = true;
        const fb = document.createElement('div');
        fb.className = 'lab-wgsl-fallback';
        fb.setAttribute('data-wgsl-fallback', '1');
        fb.innerHTML = `
          <div class="lab-wgsl-fb-card">
            <span class="lab-wgsl-pill">WebGPU · WGSL</span>
            <p class="lab-wgsl-fb-msg">${esc(wgslFallbackNote)}</p>
            <p class="lab-wgsl-fb-sub">Tune parameters below and copy the patched WGSL module, or switch back to WebGL2.</p>
            <pre class="lab-wgsl-preview" tabindex="0" role="region" aria-label="WGSL shader source preview"><code data-wgsl-code-preview>${esc(patchWgslParams(baseCode, values).slice(0, 520))}${baseCode.length > 520 ? '\n…' : ''}</code></pre>
          </div>
        `;
        stage.appendChild(fb);
      }

      const tick = (now) => {
        const dt = Math.min(0.1, (now - lastTs) / 1000);
        lastTs = now;
        if (!document.hidden) {
          if (!paused) tNow += dt;
          drawFrame(tNow);
        }
        raf = requestAnimationFrame(tick);
      };
      if (!wgslFallbackNote) {
        raf = requestAnimationFrame(tick);
      }

      canvas.addEventListener('pointerdown', (e) => {
        mouse[2] = 1;
        dragging = true;
        dragPrev = [e.clientX, e.clientY];
        if (is3DStage) {
          camUserDragged = true;
          canvas.setPointerCapture?.(e.pointerId);
        }
      });
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        mouse[0] = ((e.clientX - r.left) / r.width) * canvas.width;
        mouse[1] = (1 - (e.clientY - r.top) / r.height) * canvas.height;
        if (is3DStage && dragging) {
          camYaw += (e.clientX - dragPrev[0]) * 0.012;
          camPitch = Math.max(-1.05, Math.min(1.15, camPitch + (e.clientY - dragPrev[1]) * 0.01));
          dragPrev = [e.clientX, e.clientY];
          drawFrame(tNow);
        }
      });
      canvas.addEventListener('pointerup', () => { mouse[2] = 0; dragging = false; });
      canvas.addEventListener('pointercancel', () => { mouse[2] = 0; dragging = false; });
      if (is3DStage) {
        canvas.addEventListener('dblclick', () => {
          camYaw = 0.35; camPitch = 0.22; camUserDragged = false;
          drawFrame(tNow);
        });
      }

      const runtimeSwitchHtml = (glslPreset && wgslPreset)
        ? `<span class="lab-rt-switch" role="group" aria-label="Shader runtime"><button type="button" class="lab-hud-btn${!isWgsl ? ' is-on' : ''}" data-lab-runtime="webgl2" aria-pressed="${!isWgsl}">WebGL2</button><button type="button" class="lab-hud-btn${isWgsl ? ' is-on' : ''}" data-lab-runtime="webgpu" aria-pressed="${isWgsl}">WebGPU</button></span>`
        : '';

      const hudTop = document.createElement('div');
      hudTop.className = 'lab-hud lab-hud-top';
      hudTop.innerHTML = `
        <span class="lab-live-tag"><span class="dot" aria-hidden="true"></span>${isWgsl ? (wgslRunner ? 'WebGPU' : 'WGSL') : (is3DStage ? '3D Stage' : 'Live')}</span>
        <div class="lab-hud-acts">
          ${runtimeSwitchHtml}
          <button type="button" class="lab-hud-btn" data-pause aria-pressed="false">Pause</button>
          ${!isWgsl ? '<button type="button" class="lab-hud-btn" data-split aria-pressed="false">A/B</button>' : ''}
          ${!wgslFallbackNote ? '<button type="button" class="lab-hud-btn" data-bench>Bench</button>' : ''}
          <button type="button" class="lab-hud-btn" data-hud-toggle aria-expanded="true">Hide</button>
          <button type="button" class="lab-hud-btn" data-stop aria-label="Close live viewer">×</button>
        </div>
      `;

      const stageControlsHtml = is3DStage ? `
        <div class="lab-stage-bar" data-3d-stage-bar>
          <div class="lab-stage-grp" role="group" aria-label="3D specimen geometry">
            ${STAGE_SHAPES.map((s) => `<button type="button" class="lab-hud-btn${s.id === stageShape ? ' is-on' : ''}" data-stage-shape="${s.id}" aria-pressed="${s.id === stageShape}">${esc(s.label)}</button>`).join('')}
          </div>
          <div class="lab-stage-grp" role="group" aria-label="Studio lighting environment">
            ${STAGE_ENVS.map((en) => `<button type="button" class="lab-hud-btn${en.id === stageEnv ? ' is-on' : ''}" data-stage-env="${en.id}" aria-pressed="${en.id === stageEnv}">${esc(en.label)}</button>`).join('')}
          </div>
        </div>
      ` : '';

      const panel = document.createElement('div');
      panel.className = 'lab-hud lab-hud-bottom lab-panel';
      panel.innerHTML = `
        ${stageControlsHtml}
        <div class="lab-split-ctl" hidden><label><span>A/B split<output data-split-out>50%</output></span><input class="tx-range" type="range" min="0" max="100" value="50" data-split-range></label></div>
        ${paramDefs.length ? `<div class="lab-sliders${paramDefs.length >= 2 ? ' cols-2' : ''}">${paramDefs.map((d) => `<label><span>${esc(d.name)}<output data-out="${esc(d.name)}">${Number(values[d.name]).toFixed(d.type === 'int' ? 0 : 3)}</output></span><input class="tx-range" type="range" data-param="${esc(d.name)}" min="${d.min}" max="${d.max}" step="${d.step}" value="${values[d.name]}"></label>`).join('')}</div>` : '<p class="lab-note">Drag over canvas to interact.</p>'}
        <div class="lab-bench-out" data-bench-out aria-live="polite"></div>
        <div class="lab-hud-foot">
          <button type="button" class="lab-hud-btn" data-share>Share</button>
          <button type="button" class="lab-hud-btn" data-copy-glsl>${isWgsl ? 'Copy WGSL' : 'Copy GLSL'}</button>
          ${paramDefs.length ? '<button type="button" class="lab-hud-btn" data-reset>Reset</button>' : ''}
          <a class="lab-hud-btn" href="${esc(studioHref)}">Studio →</a>
        </div>
      `;

      stage.appendChild(hudTop);
      stage.appendChild(panel);

      const r = stage.getBoundingClientRect();
      if (r.top < 20 || r.bottom > window.innerHeight - 20) {
        stage.scrollIntoView({ behavior: fromHash ? 'instant' : 'smooth', block: 'center' });
      }

      const hudToggleBtn = hudTop.querySelector('[data-hud-toggle]');
      const setHudOpen = (open) => {
        panel.hidden = !open;
        hudToggleBtn.setAttribute('aria-expanded', String(open));
        hudToggleBtn.textContent = open ? 'Hide' : 'Controls';
      };
      hudToggleBtn.addEventListener('click', () => setHudOpen(panel.hidden));

      const syncHash = () => {
        const state = is3DStage ? { ...values, __shape: stageShape, __env: stageEnv } : values;
        const encoded = encodeState(state);
        if (encoded) history.replaceState(null, '', `#live&preset=${encoded}`);
      };

      for (const b of hudTop.querySelectorAll('[data-lab-runtime]')) {
        b.addEventListener('click', () => {
          const targetRt = b.dataset.labRuntime === 'webgpu' ? 'webgpu-wgsl' : (glslPreset?.runtime || 'glsl-fragment');
          if ((targetRt === 'webgpu-wgsl') !== isWgsl) bootRuntime(targetRt, null);
        });
      }

      for (const b of panel.querySelectorAll('[data-stage-shape]')) {
        b.addEventListener('click', () => {
          stageShape = Number(b.dataset.stageShape);
          for (const sib of panel.querySelectorAll('[data-stage-shape]')) {
            const on = Number(sib.dataset.stageShape) === stageShape;
            sib.classList.toggle('is-on', on);
            sib.setAttribute('aria-pressed', String(on));
          }
          drawFrame(tNow);
          syncHash();
        });
      }
      for (const b of panel.querySelectorAll('[data-stage-env]')) {
        b.addEventListener('click', () => {
          stageEnv = Number(b.dataset.stageEnv);
          for (const sib of panel.querySelectorAll('[data-stage-env]')) {
            const on = Number(sib.dataset.stageEnv) === stageEnv;
            sib.classList.toggle('is-on', on);
            sib.setAttribute('aria-pressed', String(on));
          }
          drawFrame(tNow);
          syncHash();
        });
      }

      panel.addEventListener('input', async (e) => {
        const inp = e.target.closest('[data-param]');
        if (inp) {
          const k = inp.dataset.param;
          const def = paramDefs.find((d) => d.name === k);
          values[k] = Number(inp.value);
          const out = panel.querySelector(`[data-out="${k}"]`);
          if (out) out.textContent = def?.type === 'int' ? String(Math.round(values[k])) : values[k].toFixed(3);
          if (wgslFallbackNote) {
            const pre = stage.querySelector('[data-wgsl-code-preview]');
            if (pre) {
              const patched = patchWgslParams(baseCode, values);
              pre.textContent = patched.slice(0, 520) + (patched.length > 520 ? '\n…' : '');
            }
            syncHash();
          } else {
            try { await compileActive(); drawFrame(tNow); syncHash(); } catch {}
          }
        }
        const sp = e.target.closest('[data-split-range]');
        if (sp) {
          splitWrap.style.clipPath = `inset(0 ${100 - Number(sp.value)}% 0 0)`;
          const so = panel.querySelector('[data-split-out]');
          if (so) so.textContent = `${sp.value}%`;
        }
      });

      hudTop.querySelector('[data-pause]')?.addEventListener('click', (e) => {
        paused = !paused;
        e.target.textContent = paused ? 'Play' : 'Pause';
        e.target.setAttribute('aria-pressed', String(paused));
      });

      hudTop.querySelector('[data-split]')?.addEventListener('click', (e) => {
        const show = splitWrap.hidden;
        splitWrap.hidden = !show;
        panel.querySelector('.lab-split-ctl').hidden = !show;
        if (show) {
          splitWrap.style.clipPath = 'inset(0 50% 0 0)';
          setHudOpen(true);
        }
        e.target.setAttribute('aria-pressed', String(show));
      });

      panel.querySelector('[data-reset]')?.addEventListener('click', async () => {
        for (const d of paramDefs) {
          values[d.name] = d.defaultVal;
          const inp = panel.querySelector(`[data-param="${d.name}"]`);
          const out = panel.querySelector(`[data-out="${d.name}"]`);
          if (inp) inp.value = d.defaultVal;
          if (out) out.textContent = d.type === 'int' ? String(Math.round(d.defaultVal)) : d.defaultVal.toFixed(3);
        }
        if (is3DStage) {
          stageShape = 0; stageEnv = 0; camYaw = 0.35; camPitch = 0.22; camUserDragged = false;
          for (const sib of panel.querySelectorAll('[data-stage-shape]')) {
            const on = Number(sib.dataset.stageShape) === 0;
            sib.classList.toggle('is-on', on); sib.setAttribute('aria-pressed', String(on));
          }
          for (const sib of panel.querySelectorAll('[data-stage-env]')) {
            const on = Number(sib.dataset.stageEnv) === 0;
            sib.classList.toggle('is-on', on); sib.setAttribute('aria-pressed', String(on));
          }
        }
        if (!wgslFallbackNote) { await compileActive(); drawFrame(tNow); }
        history.replaceState(null, '', '#live');
      });

      panel.querySelector('[data-share]')?.addEventListener('click', async (e) => {
        syncHash();
        try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = 'Share'), 1400); }
        catch { e.target.textContent = 'URL updated'; }
      });

      panel.querySelector('[data-copy-glsl]')?.addEventListener('click', async (e) => {
        const tuned = isWgsl ? patchWgslParams(baseCode, values) : patchGlslParams(baseCode, values);
        const origLabel = isWgsl ? 'Copy WGSL' : 'Copy GLSL';
        try { await navigator.clipboard.writeText(tuned); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = origLabel), 1400); }
        catch { e.target.textContent = 'Copy failed'; }
      });

      hudTop.querySelector('[data-bench]')?.addEventListener('click', async (e) => {
        const outEl = panel.querySelector('[data-bench-out]');
        setHudOpen(true);
        e.target.disabled = true;
        e.target.textContent = '…';
        cancelAnimationFrame(raf);
        const res = wgslRunner
          ? await wgslRunner.benchmark(mouse)
          : await runBenchmark(gl, drawFrame, canvas.width, canvas.height);
        const subJson = isSubmission
          ? {
              id: `bench-${submissionId}-${Date.now().toString(36)}`,
              kind: 'benchmark',
              contributor: { handle: 'browser-visitor', type: 'human' },
              submitted_at: new Date().toISOString().slice(0, 10),
              idea_id: resolvedIdeaId || submissionId,
              submission_id: submissionId,
              preset_id: preset.id || submissionId,
              hardware: { gpu: res.gpu, resolution: res.resolution },
              measurement: { p50_ms: res.p50_ms, p95_ms: res.p95_ms, frames: res.frames, method: res.method },
            }
          : {
              id: `bench-${techId}-${Date.now().toString(36)}`,
              kind: 'benchmark',
              contributor: { handle: 'browser-visitor', type: 'human' },
              submitted_at: new Date().toISOString().slice(0, 10),
              technique_id: techId,
              preset_id: preset.id,
              hardware: { gpu: res.gpu, resolution: res.resolution },
              measurement: { p50_ms: res.p50_ms, p95_ms: res.p95_ms, frames: res.frames, method: res.method },
            };
        const prUrl = `https://github.com/wrong-nebula/texelatlas/new/main?filename=${encodeURIComponent(`data/submissions/${subJson.id}.json`)}&value=${encodeURIComponent(JSON.stringify(subJson, null, 2))}`;
        outEl.innerHTML = `<div class="bench-card"><div class="bench-head"><span><strong>${res.p50_ms} ms</strong> p50 · ${res.p95_ms} ms p95 · ~${res.fps_est} fps</span><span class="bench-acts"><button type="button" class="lab-hud-btn" data-copy-bench>Copy JSON</button><a class="lab-hud-btn" href="${prUrl}" target="_blank" rel="noopener">Submit PR →</a></span></div><span class="mono">${esc(res.gpu)} · ${res.resolution}</span></div>`;
        outEl.querySelector('[data-copy-bench]').addEventListener('click', async (ev) => {
          try { await navigator.clipboard.writeText(JSON.stringify(subJson, null, 2)); ev.target.textContent = 'Copied'; setTimeout(() => (ev.target.textContent = 'Copy JSON'), 1400); } catch {}
        });
        e.target.disabled = false;
        e.target.textContent = 'Bench';
        lastTs = performance.now();
        raf = requestAnimationFrame(tick);
      });

      hudTop.querySelector('[data-stop]')?.addEventListener('click', closeViewer);

      currentCleanup = () => {
        if (wgslRunner) { wgslRunner.destroy(); wgslRunner = null; }
        if (gl) {
          if (prog) gl.deleteProgram(prog);
          if (vao) gl.deleteVertexArray(vao);
        }
      };
    }

    await bootRuntime(activeRuntime, initialValues);
  }

  if (allowAutoLaunch && (location.hash.includes('live') || location.hash.includes('preset=') || location.hash.includes('wgsl'))) {
    const m = location.hash.match(/preset=([A-Za-z0-9_-]+)/);
    const wantWgsl = location.hash.includes('wgsl');
    launch(m ? decodeState(m[1]) : null, { fromHash: true, preferredRuntime: wantWgsl ? 'webgpu-wgsl' : null });
  }
}

export function initSpecimenLab() {
  const plates = [...document.querySelectorAll('figure.plate[data-technique], figure.plate[data-submission]')];
  if (!plates.length) return;
  plates.forEach((plate, idx) => mountPlate(plate, idx === 0));
}
