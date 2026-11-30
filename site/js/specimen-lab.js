// specimen-lab.js: Progressive-enhancement live WebGL2 interactive specimen workbench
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

// Parse tunable scalar parameters from GLSL (`const float NAME=0.8; // P` or `pr.params`)
function extractParams(preset) {
  const found = new Map();
  const code = preset.code || '';
  for (const m of code.matchAll(/const\s+(float|int)\s+([A-Za-z_]\w*)\s*=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*;\s*(?:\/\/\s*P\b)?/g)) {
    const [, type, name, raw] = m;
    const isMarked = /\/\/\s*P\b/.test(m[0]) || (preset.params && Object.prototype.hasOwnProperty.call(preset.params, name));
    if (!isMarked) continue;
    const val = Number(raw);
    if (!Number.isFinite(val)) continue;
    const abs = Math.abs(val);
    const min = type === 'int' ? Math.max(1, Math.floor(val * 0.25)) : (val < 0 ? val * 2 : 0);
    const max = type === 'int' ? Math.max(val * 2, val + 4) : (abs === 0 ? 2 : abs <= 1 ? Math.max(1, abs * 2.5) : abs * 2.5);
    const step = type === 'int' ? 1 : Number(((max - min) / 100).toPrecision(2));
    found.set(name, { name, type, defaultVal: val, value: val, min, max, step });
  }
  if (preset.runtime !== 'glsl-fragment' && preset.params) {
    for (const [k, v] of Object.entries(preset.params)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const min = v < 0 ? v * 2 : 0;
        const max = k === 'ior' ? 2.5 : k === 'exposure' ? 4 : (v <= 1 ? 1 : v * 2.5);
        found.set(k, { name: k, type: 'float', defaultVal: v, value: v, min, max, step: Number(((max - min) / 100).toPrecision(2)) || 0.01 });
      }
    }
  }
  return [...found.values()];
}

function patchGlslParams(code, values) {
  let out = code;
  for (const [name, val] of Object.entries(values)) {
    const re = new RegExp(`(const\\s+(float|int)\\s+${name}\\s*=\\s*)([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)(\\s*;)`);
    out = out.replace(re, (_, pre, type, _old, post) => `${pre}${type === 'int' ? Math.round(val) : Number(val).toFixed(4)}${post}`);
  }
  return out;
}

// Pure-WebGL2 offline-capable shader generator for three-material & three-tonemap presets
export function synthMaterialGlsl(params = {}) {
  const hex = (c, fb) => {
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)) return fb;
    return `vec3(${(parseInt(c.slice(1, 3), 16) / 255).toFixed(3)},${(parseInt(c.slice(3, 5), 16) / 255).toFixed(3)},${(parseInt(c.slice(5, 7), 16) / 255).toFixed(3)})`;
  };
  const col = hex(params.color, 'vec3(0.75,0.72,0.68)');
  const rough = Number(params.roughness ?? 0.35).toFixed(4);
  const metal = Number(params.metalness ?? 0.0).toFixed(4);
  const coat = Number(params.clearcoat ?? 0.0).toFixed(4);
  const sheen = Number(params.sheen ?? 0.0).toFixed(4);
  const trans = Number(params.transmission ?? 0.0).toFixed(4);
  const ior = Number(params.ior ?? 1.5).toFixed(4);
  return `
const float roughness = ${rough}; // P
const float metalness = ${metal}; // P
const float clearcoat = ${coat}; // P
const float sheen = ${sheen}; // P
const float transmission = ${trans}; // P
const float ior = ${ior}; // P
vec3 checker(vec2 uv){ vec2 c=floor(uv*8.); return mix(vec3(.55,.56,.53),vec3(.79,.80,.78),mod(c.x+c.y,2.)); }
vec3 env(vec3 d){ float y=d.y*.5+.5; return mix(vec3(.22,.23,.25),vec3(.92,.95,1.),pow(y,1.4))+vec3(2.4,2.2,1.9)*pow(max(dot(d,normalize(vec3(.5,.7,.5))),0.),32.); }
float D_GGX(float nh,float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d+1e-5); }
vec3 F_Schlick(float u,vec3 f0){ return f0+(1.-f0)*pow(clamp(1.-u,0.,1.),5.); }
vec3 agx(vec3 x){ x=max(x,0.); return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); }
void mainImage(out vec4 fragColor,in vec2 fragCoord){
  vec2 uv=(fragCoord-.5*iResolution.xy)/iResolution.y;
  vec3 ro=vec3(0.,0.15,2.7), rd=normalize(vec3(uv,-1.4));
  float b=dot(ro,rd), c=dot(ro,ro)-0.78*0.78, h=b*b-c;
  vec3 bg=checker(uv*1.5+0.5);
  if(h<0.){ fragColor=vec4(pow(agx(bg),vec3(1./2.2)),1.); return; }
  float t=-b-sqrt(h); vec3 p=ro+rd*t; vec3 n=normalize(p); vec3 v=-rd;
  vec3 base=${col};
  float a=max(0.04, roughness*roughness);
  vec3 l=normalize(vec3(cos(iTime*0.35)*0.8,0.85,0.65));
  vec3 hv=normalize(l+v); float nl=max(dot(n,l),0.), nv=max(dot(n,v),0.001), nh=max(dot(n,hv),0.), vh=max(dot(v,hv),0.);
  float f0s=pow((ior-1.)/(ior+1.),2.);
  vec3 f0=mix(vec3(f0s),base,metalness);
  vec3 F=F_Schlick(vh,f0);
  float D=D_GGX(nh,a);
  float G=1./(4.*max(nl*nv,0.05));
  vec3 spec=D*F*G*nl*2.6;
  vec3 diff=(1.-F)*(1.-metalness)*base/3.14159*nl*2.2;
  vec3 rdir=reflect(-v,n);
  vec3 iblSpec=env(rdir)*F_Schlick(nv,f0)*mix(1.,0.25,roughness);
  vec3 iblDiff=env(n)*(1.-metalness)*base*0.35;
  vec3 col=diff+spec+iblDiff+iblSpec;
  if(clearcoat>0.01){ float Dc=D_GGX(nh,0.06); col+=clearcoat*vec3(Dc*F_Schlick(vh,vec3(0.04)).x*nl*0.6 + env(rdir)*F_Schlick(nv,vec3(0.04))*0.5); }
  if(sheen>0.01){ col+=sheen*pow(1.-nv,3.)*mix(vec3(1.),base,0.5)*0.8; }
  if(transmission>0.01){ vec3 refr=refract(-v,n,1./max(ior,1.01)); vec3 tr=checker((p.xy+refr.xy*0.5)*1.5+0.5)*mix(vec3(1.),base,0.45); col=mix(col,tr+iblSpec,transmission); }
  fragColor=vec4(pow(clamp(agx(col),0.,1.),vec3(1./2.2)),1.);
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
  // AgX-like sigmoid
  vec3 v=log2(max(x,1e-5)); v=clamp((v+12.47393)/16.5,0.,1.);
  return v*v*(3.-2.*v);
}
void mainImage(out vec4 fragColor,in vec2 fragCoord){
  vec2 uv=(fragCoord-.5*iResolution.xy)/iResolution.y;
  vec3 col=vec3(0.06,0.065,0.075);
  vec3 hues[5]; hues[0]=vec3(1.,.23,.12); hues[1]=vec3(1.,.76,.12); hues[2]=vec3(.18,.82,.42); hues[3]=vec3(.12,.54,1.); hues[4]=vec3(.69,.30,1.);
  for(int i=0;i<5;i++){
    vec2 c=vec2((float(i)-2.)*0.32,0.);
    vec2 d=uv-c; float r2=dot(d,d);
    if(r2<0.019){
      vec3 n=normalize(vec3(d,sqrt(0.019-r2)));
      float l=max(dot(n,normalize(vec3(.4,.6,.7))),0.12);
      float intensity=pow(2.,float(i)-0.5);
      col=hues[i]*(l*0.7+intensity);
    }
  }
  fragColor=vec4(pow(clamp(tm(col),0.,1.),vec3(1./2.2)),1.);
}`;
}

function compileGL2(gl, fragBody) {
  const vs = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}';
  const cleaned = fragBody.replace(/^\s*#version[^\n]*\n/, '').replace(/^\s*precision[^\n]*\n/gm, '');
  const fs = `#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec3 iResolution;\nuniform float iTime;\nuniform vec4 iMouse;\nuniform float uSplit;\nout vec4 fragOutColor;\n${cleaned}\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);fragOutColor=vec4(c.rgb,1.0);}`;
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

function getGpuAdapter(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext) return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || 'WebGL2 GPU';
  return gl.getParameter(gl.RENDERER) || 'WebGL2 GPU';
}

async function runBenchmark(gl, drawFrame, width, height) {
  const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  // Calibrate on 2 warmup + 1 timed frame so slow/software GPUs never freeze the browser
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

function mountPlate(plate, allowAutoLaunch) {
  if (plate.dataset.labReady) return;
  const techId = plate.dataset.technique || '';
  const presetId = plate.dataset.preset || '';
  const submissionId = plate.dataset.submission || '';
  const ideaId = plate.dataset.idea || '';
  const nodesAttr = plate.dataset.nodes || '';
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

  // Add subtle field-guide toolbar directly inside the specimen plate
  const bar = document.createElement('div');
  bar.className = 'lab-bar';
  const renderBar = () => {
    bar.innerHTML = `<button type="button" class="lab-btn solid" data-lab-start>Run live</button><a class="lab-btn" href="${esc(studioHref)}">Open in Studio</a>`;
    bar.querySelector('[data-lab-start]').addEventListener('click', () => launch());
  };
  renderBar();
  plate.appendChild(bar);

  let active = false;
  let raf = 0;

  async function launch(initialValues = null, { fromHash = false } = {}) {
    if (active) return;
    active = true;
    const startBtn = bar.querySelector('[data-lab-start]');
    if (startBtn) { startBtn.textContent = 'Starting…'; startBtn.disabled = true; }

    let subjectTitle = '';
    let preset = null;
    let resolvedIdeaId = ideaId;
    try {
      if (isSubmission) {
        const arena = await fetchArena();
        const proof = (arena.proofs || []).find((p) => p.id === submissionId);
        if (!proof) throw new Error('Submission not found');
        resolvedIdeaId = resolvedIdeaId || proof.idea_id || '';
        preset = proof.preset && proof.preset.code
          ? { runtime: 'glsl-fragment', ...proof.preset }
          : (proof.code ? { id: proof.id, title: proof.title || proof.id, runtime: proof.runtime || 'glsl-fragment', code: proof.code } : null);
        subjectTitle = preset?.title || proof.idea_id || proof.id;
      } else {
        const tech = await (await fetch(`/api/v1/t/${techId}.json`)).json();
        subjectTitle = tech.title;
        preset = (tech.presets || []).find((p) => p.id === presetId) || (tech.presets || []).find((p) => ['glsl-fragment', 'three-material', 'three-tonemap'].includes(p.runtime));
      }
    } catch {
      if (startBtn) { startBtn.textContent = 'Run live'; startBtn.disabled = false; }
      active = false;
      return;
    }
    if (!preset) {
      if (startBtn) { startBtn.textContent = 'Run live'; startBtn.disabled = false; }
      active = false;
      return;
    }

    const baseCode = preset.runtime === 'glsl-fragment'
      ? preset.code
      : preset.runtime === 'three-material'
        ? synthMaterialGlsl(preset.params)
        : synthTonemapGlsl(preset.params);

    const paramDefs = extractParams({ ...preset, code: baseCode });
    const values = Object.fromEntries(paramDefs.map((d) => [d.name, initialValues?.[d.name] ?? d.defaultVal]));

    const img = plate.querySelector('img');
    const stage = document.createElement('div');
    stage.className = 'lab-stage';
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 512;
    canvas.setAttribute('aria-label', `Live WebGL2 specimen for ${subjectTitle}`);
    stage.appendChild(canvas);

    // Split comparison wipe overlay (default static specimen on left, live shader on right)
    const splitWrap = document.createElement('div');
    splitWrap.className = 'lab-split';
    splitWrap.hidden = true;
    const refImg = document.createElement('img');
    if (img) refImg.src = img.src;
    refImg.alt = '';
    splitWrap.appendChild(refImg);
    stage.appendChild(splitWrap);

    plate.classList.add('is-live');
    if (img) {
      img.hidden = true;
      img.after(stage);
    } else {
      plate.prepend(stage);
    }

    const syncCanvasSize = () => {
      const w = stage.clientWidth || 512;
      const h = stage.clientHeight || 512;
      const nextW = 512;
      const nextH = Math.max(256, Math.min(768, Math.round(512 * (h / Math.max(1, w)))));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
    };
    syncCanvasSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
    if (ro) ro.observe(stage);

    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) {
      stage.innerHTML = '<p class="lab-err">WebGL2 is unavailable in this browser.</p>';
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    let prog = null;
    let paused = false;
    let tNow = 1.5;
    let lastTs = performance.now();
    let mouse = [0, 0, 0, 0];

    const buildProg = (vals = values) => {
      const code = patchGlslParams(baseCode, vals);
      const next = compileGL2(gl, code);
      if (prog) gl.deleteProgram(prog);
      prog = next;
    };

    const drawFrame = (t) => {
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform3f(gl.getUniformLocation(prog, 'iResolution'), canvas.width, canvas.height, 1);
      gl.uniform1f(gl.getUniformLocation(prog, 'iTime'), t);
      gl.uniform4f(gl.getUniformLocation(prog, 'iMouse'), mouse[0], mouse[1], mouse[2], mouse[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    try {
      if (!img && initialValues && paramDefs.length) {
        const defaults = Object.fromEntries(paramDefs.map((d) => [d.name, d.defaultVal]));
        buildProg(defaults);
        drawFrame(1.5);
        try { refImg.src = canvas.toDataURL('image/png'); } catch {}
      }
      buildProg(values);
      if (!img && !refImg.src) {
        drawFrame(1.5);
        try { refImg.src = canvas.toDataURL('image/png'); } catch {}
      }
    } catch (e) {
      stage.innerHTML = `<p class="lab-err">Shader compile error: ${esc(e.message)}</p>`;
      return;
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
    raf = requestAnimationFrame(tick);

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse[0] = ((e.clientX - r.left) / r.width) * canvas.width;
      mouse[1] = (1 - (e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('pointerdown', () => { mouse[2] = 1; });
    canvas.addEventListener('pointerup', () => { mouse[2] = 0; });

    // Semi-transparent optical-instrument HUD overlaid directly on the live viewer
    const hudTop = document.createElement('div');
    hudTop.className = 'lab-hud lab-hud-top';
    hudTop.innerHTML = `
      <span class="lab-live-tag"><span class="dot" aria-hidden="true"></span>Live</span>
      <div class="lab-hud-acts">
        <button type="button" class="lab-hud-btn" data-pause aria-pressed="false">Pause</button>
        <button type="button" class="lab-hud-btn" data-split aria-pressed="false">A/B</button>
        <button type="button" class="lab-hud-btn" data-bench>Bench</button>
        <button type="button" class="lab-hud-btn" data-hud-toggle aria-expanded="true">Hide</button>
        <button type="button" class="lab-hud-btn" data-stop aria-label="Close live viewer">×</button>
      </div>
    `;

    const panel = document.createElement('div');
    panel.className = 'lab-hud lab-hud-bottom lab-panel';
    panel.innerHTML = `
      <div class="lab-split-ctl" hidden><label><span>A/B split<output data-split-out>50%</output></span><input class="tx-range" type="range" min="0" max="100" value="50" data-split-range></label></div>
      ${paramDefs.length ? `<div class="lab-sliders${paramDefs.length >= 2 ? ' cols-2' : ''}">${paramDefs.map((d) => `<label><span>${esc(d.name)}<output data-out="${esc(d.name)}">${Number(values[d.name]).toFixed(d.type === 'int' ? 0 : 3)}</output></span><input class="tx-range" type="range" data-param="${esc(d.name)}" min="${d.min}" max="${d.max}" step="${d.step}" value="${values[d.name]}"></label>`).join('')}</div>` : '<p class="lab-note">Drag over canvas to interact.</p>'}
      <div class="lab-bench-out" data-bench-out aria-live="polite"></div>
      <div class="lab-hud-foot">
        <button type="button" class="lab-hud-btn" data-share>Share</button>
        <button type="button" class="lab-hud-btn" data-copy-glsl>Copy GLSL</button>
        ${paramDefs.length ? '<button type="button" class="lab-hud-btn" data-reset>Reset</button>' : ''}
        <a class="lab-hud-btn" href="${esc(studioHref)}">Studio →</a>
      </div>
    `;

    stage.appendChild(hudTop);
    stage.appendChild(panel);
    bar.hidden = true;

    // Ensure the live viewer + HUD are fully visible in the viewport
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
      const encoded = encodeState(values);
      if (encoded) history.replaceState(null, '', `#live&preset=${encoded}`);
    };

    panel.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-param]');
      if (inp) {
        const k = inp.dataset.param;
        const def = paramDefs.find((d) => d.name === k);
        values[k] = Number(inp.value);
        const out = panel.querySelector(`[data-out="${k}"]`);
        if (out) out.textContent = def?.type === 'int' ? String(Math.round(values[k])) : values[k].toFixed(3);
        try { buildProg(); drawFrame(tNow); syncHash(); } catch {}
      }
      const sp = e.target.closest('[data-split-range]');
      if (sp) {
        splitWrap.style.clipPath = `inset(0 ${100 - Number(sp.value)}% 0 0)`;
        const so = panel.querySelector('[data-split-out]');
        if (so) so.textContent = `${sp.value}%`;
      }
    });

    hudTop.querySelector('[data-pause]').addEventListener('click', (e) => {
      paused = !paused;
      e.target.textContent = paused ? 'Play' : 'Pause';
      e.target.setAttribute('aria-pressed', String(paused));
    });

    hudTop.querySelector('[data-split]').addEventListener('click', (e) => {
      const show = splitWrap.hidden;
      splitWrap.hidden = !show;
      panel.querySelector('.lab-split-ctl').hidden = !show;
      if (show) {
        splitWrap.style.clipPath = 'inset(0 50% 0 0)';
        setHudOpen(true);
      }
      e.target.setAttribute('aria-pressed', String(show));
    });

    panel.querySelector('[data-reset]')?.addEventListener('click', () => {
      for (const d of paramDefs) {
        values[d.name] = d.defaultVal;
        const inp = panel.querySelector(`[data-param="${d.name}"]`);
        const out = panel.querySelector(`[data-out="${d.name}"]`);
        if (inp) inp.value = d.defaultVal;
        if (out) out.textContent = d.type === 'int' ? String(Math.round(d.defaultVal)) : d.defaultVal.toFixed(3);
      }
      buildProg(); drawFrame(tNow);
      history.replaceState(null, '', '#live');
    });

    panel.querySelector('[data-share]').addEventListener('click', async (e) => {
      syncHash();
      try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = 'Share'), 1400); }
      catch { e.target.textContent = 'URL updated'; }
    });

    panel.querySelector('[data-copy-glsl]').addEventListener('click', async (e) => {
      const tuned = patchGlslParams(baseCode, values);
      try { await navigator.clipboard.writeText(tuned); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = 'Copy GLSL'), 1400); }
      catch { e.target.textContent = 'Copy failed'; }
    });

    hudTop.querySelector('[data-bench]').addEventListener('click', async (e) => {
      const outEl = panel.querySelector('[data-bench-out]');
      setHudOpen(true);
      e.target.disabled = true;
      e.target.textContent = '…';
      cancelAnimationFrame(raf);
      const res = await runBenchmark(gl, drawFrame, canvas.width, canvas.height);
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

    hudTop.querySelector('[data-stop]').addEventListener('click', () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      if (prog) gl.deleteProgram(prog);
      if (vao) gl.deleteVertexArray(vao);
      stage.remove();
      plate.classList.remove('is-live');
      if (img) img.hidden = false;
      bar.hidden = false;
      active = false;
      renderBar();
    });
  }

  // Auto-launch if URL hash carries #live or #preset=...
  if (allowAutoLaunch && (location.hash.includes('live') || location.hash.includes('preset='))) {
    const m = location.hash.match(/preset=([A-Za-z0-9_-]+)/);
    launch(m ? decodeState(m[1]) : null, { fromHash: true });
  }
}

export function initSpecimenLab() {
  const plates = [...document.querySelectorAll('figure.plate[data-technique], figure.plate[data-submission]')];
  if (!plates.length) return;
  plates.forEach((plate, idx) => mountPlate(plate, idx === 0));
}
