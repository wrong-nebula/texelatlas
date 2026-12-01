#!/usr/bin/env node
// prove-presets.mjs: render every web-executable preset in headless Chromium and keep only those that
// compile and produce a non-blank, non-flat frame. The capture becomes the preset's specimen image.
// Usage: node scripts/prove-presets.mjs [--only=<presetId>]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { p, readJSON, writeJSON, listJSON } from './lib/util.mjs';
import { classifyPresetFidelity } from './lib/fidelity.mjs';
import { startServer } from './serve.mjs';

const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const FILE = process.argv.find((a) => a.startsWith('--file='))?.slice(7); // test presets from an enrich file: { techniqueId: [preset] }
const DRY = process.argv.includes('--dry'); // report only: no images, no proof log
const PORT = DRY ? 4300 + Math.floor(Math.random() * 600) : 4199;
const OUT_IMG = p('site/specimens');
const NOW = new Date().toISOString();
fs.mkdirSync(OUT_IMG, { recursive: true });

const HARNESS = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}canvas{display:block}</style>
<canvas id="c" width="512" height="512"></canvas>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
const canvas = document.getElementById('c');
function stats(gl, w, h) {
  const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let s = 0, s2 = 0, n = w * h; const uniq = new Set();
  for (let i = 0; i < px.length; i += 4) { const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; s += l; s2 += l * l; if (i % 64 === 0) uniq.add((px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | (px[i + 2] >> 3)); }
  const mean = s / n; return { mean, std: Math.sqrt(Math.max(0, s2 / n - mean * mean)), unique: uniq.size, px };
}
window.runGLSL = (code) => {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  const vs = '#version 300 es\\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}';
  const body = code.replace(/^\\s*#version[^\\n]*\\n/, '').replace(/^\\s*precision[^\\n]*\\n/gm, '');
  const fs = '#version 300 es\\nprecision highp float;\\nprecision highp int;\\nuniform vec3 iResolution;uniform float iTime;uniform vec4 iMouse;uniform int uNanProbe;out vec4 fragOutColor;\\n' + body + '\\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);if(uNanProbe==1){bool bad=any(isnan(c.rgb))||any(isinf(c.rgb));fragOutColor=bad?vec4(1.0,0.0,1.0,1.0):vec4(0.0,0.0,0.0,1.0);return;}fragOutColor=vec4(c.rgb,1.0);}';
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('compile: ' + gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog));
  gl.useProgram(prog); gl.viewport(0, 0, 512, 512);
  gl.uniform3f(gl.getUniformLocation(prog, 'iResolution'), 512, 512, 1);
  gl.uniform4f(gl.getUniformLocation(prog, 'iMouse'), 0, 0, 0, 0);
  const uTime = gl.getUniformLocation(prog, 'iTime');
  const uNan = gl.getUniformLocation(prog, 'uNanProbe');
  // NaN / Inf sentinel probe across 3 time points
  let nanPixels = 0;
  gl.uniform1i(uNan, 1);
  for (const tProbe of [0.0, 1.5, 4.0]) {
    gl.uniform1f(uTime, tProbe);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
    const probePx = new Uint8Array(512 * 512 * 4);
    gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, probePx);
    for (let i = 0; i < probePx.length; i += 16) if (probePx[i] > 128 && probePx[i + 2] > 128) nanPixels++;
  }
  gl.uniform1i(uNan, 0);
  const frameStats = {};
  const snapshots = {};
  for (const tVal of [0.0, 4.0, 1.5]) {
    gl.uniform1f(uTime, tVal);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
    const st = stats(gl, 512, 512);
    frameStats[String(tVal)] = { mean: st.mean, std: st.std, unique: st.unique };
    snapshots[String(tVal)] = st.px;
  }
  // Compare t=0.0 vs t=4.0 to detect animated shaders; final canvas holds t=1.5 for screenshot capture
  let diffSum = 0;
  const p0 = snapshots['0'], p4 = snapshots['4'];
  for (let i = 0; i < p0.length; i += 64) diffSum += Math.abs(p0[i] - p4[i]) + Math.abs(p0[i + 1] - p4[i + 1]) + Math.abs(p0[i + 2] - p4[i + 2]);
  const animDelta = diffSum / ((p0.length / 64) * 3 * 255);
  const ref = frameStats['1.5'];
  return { mean: ref.mean, std: ref.std, unique: ref.unique, nan_pixels: nanPixels, animated: animDelta > 0.002, anim_delta: +animDelta.toFixed(4), frames: frameStats };
};
window.runThree = async (kind, params) => {
  const THREE = await import('three');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); r.setSize(512, 512, false);
  const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100); cam.position.set(0, 0.35, 4.2); cam.lookAt(0, 0, 0);
  const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  // backdrop: checker so transmission / reflections read
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { cx.fillStyle = (x + y) % 2 ? '#c9cbc6' : '#8d9089'; cx.fillRect(x * 8, y * 8, 8, 8); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: tex })); back.position.z = -3; scene.add(back);
  if (kind === 'three-material') {
    const P = { ...params }; for (const k of ['color', 'sheenColor', 'attenuationColor', 'specularColor', 'emissive']) if (typeof P[k] === 'string') P[k] = new THREE.Color(P[k]);
    const m = new THREE.MeshPhysicalMaterial(P);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), m));
    r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1;
  } else if (kind === 'three-tonemap') {
    const map = { AgX: THREE.AgXToneMapping, Neutral: THREE.NeutralToneMapping, ACESFilmic: THREE.ACESFilmicToneMapping, Reinhard: THREE.ReinhardToneMapping, Cineon: THREE.CineonToneMapping, Linear: THREE.LinearToneMapping };
    if (!(params.toneMapping in map)) throw new Error('unknown toneMapping ' + params.toneMapping);
    r.toneMapping = map[params.toneMapping]; r.toneMappingExposure = params.exposure ?? 1;
    const hues = [0xff3b1f, 0xffc21f, 0x2fd16b, 0x1f8bff, 0xb04cff];
    hues.forEach((h, i) => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.36, 64, 48), new THREE.MeshStandardMaterial({ color: h, emissive: h, emissiveIntensity: Math.pow(2, i - 1), roughness: 0.4 })); s.position.set((i - 2) * 0.82, 0, 0); scene.add(s); });
    const l = new THREE.PointLight(0xffffff, 60); l.position.set(2, 3, 3); scene.add(l);
  } else throw new Error('unknown kind ' + kind);
  r.render(scene, cam);
  return stats(r.getContext(), 512, 512);
};
window.ready = true;
</script>`;

async function main() {
  const presets = [];
  const techMap = new Map();
  for (const f of listJSON(p('data/techniques'))) {
    const t = readJSON(f);
    techMap.set(t.id, t);
  }
  if (FILE) {
    for (const [tid, ps] of Object.entries(readJSON(path.resolve(FILE)))) for (const pr of ps) if (['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime)) presets.push({ technique: tid, _tech: techMap.get(tid) || { id: tid }, ...pr });
  } else for (const t of techMap.values()) {
    for (const pr of t.presets || []) if (['glsl-fragment', 'three-material', 'three-tonemap'].includes(pr.runtime)) presets.push({ technique: t.id, _tech: t, ...pr });
  }
  const onlySet = ONLY ? new Set(ONLY.split(',').map((s) => s.trim()).filter(Boolean)) : null;
  const todo = onlySet ? presets.filter((x) => onlySet.has(x.id)) : presets;
  fs.writeFileSync(p('data/_build/harness.html'), HARNESS);
  const server = await startServer(p(), PORT);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ver = browser.version();
  const proofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
  let ok = 0, bad = 0;
  for (const pr of todo) {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${PORT}/data/_build/harness.html`);
    await page.waitForFunction('window.ready === true', null, { timeout: 15000 });
    let res, err = null;
    try {
      res = pr.runtime === 'glsl-fragment'
        ? await page.evaluate((c) => window.runGLSL(c), pr.code || '')
        : await page.evaluate(([k, prm]) => window.runThree(k, prm), [pr.runtime, pr.params || {}]);
    } catch (e) { err = String(e.message || e).split('\n').slice(0, 6).join(' ').slice(0, 600); }
    const hasNan = Boolean(res && res.nan_pixels > 0);
    const flat = res && (res.std < 0.012 || res.unique < 2);
    const blank = res && (res.mean < 0.004 || res.mean > 0.996);
    const pass = !err && res && !hasNan && !flat && !blank && Number.isFinite(res.mean);
    const fidelity = classifyPresetFidelity(pr._tech, pr);
    const img = `/specimens/${pr.id}.webp`;
    if (pass && !DRY) {
      const png = p('data/_build', `${pr.id}.png`);
      await page.locator('#c').screenshot({ path: png });
      execFileSync('cwebp', ['-quiet', '-q', '82', png, '-o', path.join(OUT_IMG, `${pr.id}.webp`)]);
      // provenance travels inside the raster (Impeccable embed-prompt; skipped silently when the skill isn't installed)
      const embed = path.join(process.env.HOME || '', '.claude/skills/impeccable/scripts/impeccable');
      if (fs.existsSync(embed)) {
        const origin = `Origin: rendered (not generated) by Texel scripts/prove-presets.mjs from preset "${pr.id}" (${pr.runtime}, fidelity=${fidelity.execution_fidelity}) of technique "${pr.technique}", Chromium ${ver} headless, WebGL2 via ANGLE/SwiftShader, 512×512, iTime∈{0.0,1.5,4.0}, ${NOW.slice(0, 10)}. Preset code/params attribution: ${pr.license_note || 'written for this index'}.`;
        try { execFileSync(embed, ['embed-prompt', path.join(OUT_IMG, `${pr.id}.webp`), '--prompt', origin]); } catch { /* provenance scan will flag it */ }
      }
    }
    if (pass) ok++; else bad++;
    if (!DRY) proofs[pr.id] = {
      ok: pass, technique: pr.technique, runtime: pr.runtime, checked_at: NOW,
      execution_fidelity: fidelity.execution_fidelity,
      benchmark_eligible: fidelity.benchmark_eligible,
      renderer: `Chromium ${ver} headless, WebGL2 via ANGLE/SwiftShader, 512×512, iTime∈{0.0,1.5,4.0}`,
      stats: res ? {
        mean: +res.mean.toFixed(4),
        std: +res.std.toFixed(4),
        unique_colors: res.unique,
        ...(typeof res.nan_pixels === 'number' ? { nan_pixels: res.nan_pixels } : {}),
        ...(typeof res.animated === 'boolean' ? { animated: res.animated, anim_delta: res.anim_delta } : {}),
      } : null,
      image: pass ? img : null,
      reason: pass ? null : err || (hasNan ? `NaN/Inf pixels detected (${res.nan_pixels})` : blank ? 'blank frame' : flat ? 'flat frame (no variation)' : 'unknown') + (errors.length ? ` · ${errors[0].slice(0, 200)}` : ''),
    };
    const reason = err || (hasNan ? `NaN/Inf (${res.nan_pixels})` : blank ? 'blank frame' : flat ? 'flat frame (no variation)' : '');
    console.log(`${pass ? '✓' : '✕'} ${pr.technique}/${pr.id.padEnd(36)} ${pr.runtime.padEnd(14)} ${fidelity.execution_fidelity.padEnd(20)} ${pass ? `std ${res.std.toFixed(3)}` : reason.slice(0, 140)}`);
    await page.close();
  }
  await browser.close(); server.close();
  if (!DRY) writeJSON(p('data/_provenance/preset-proofs.json'), proofs);
  console.log(`\n${ok} rendered, ${bad} failed (of ${todo.length})`);
  if (bad > 0) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
