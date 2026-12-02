#!/usr/bin/env node
// texelbench.mjs: Reproducible TexelBench 3D scene capture & automated look-dev verifier.
// Usage:
//   node scripts/texelbench.mjs --entry=path/to/index.html [--challenge=cyberpunk-rain-alley] [--out=bench-out]
// Maps /vendor/three/ to local node_modules/three for deterministic offline Three.js r187 runs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { p, readJSON, writeJSON } from './lib/util.mjs';

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const i = a.indexOf('=');
      return i === -1 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
    })
);

if (args.help || args.h || !args.entry) {
  console.log([
    'TexelBench — Automated 3D Scene Rendering & Look-Dev Verifier',
    '',
    'Usage:',
    '  node scripts/texelbench.mjs --entry=<path/to/index.html> [--challenge=<id>] [--out=<dir>]',
    '',
    'Checks:',
    '  - Hardware Metal/WebGL2 multi-angle capture (hero, closeup, grazing at 1280x720)',
    '  - Zero WebGL shader compile errors, JS exceptions, or r187 deprecation warnings',
    '  - 18-point static pipeline audit (HalfFloatType, 4x MSAA, GTAOPass guard, AgX, PMREM, RectAreaLight)',
    '  - Average frame time (ms), draw calls, triangle count, and shader program count',
  ].join('\n'));
  process.exit(args.help || args.h ? 0 : 1);
}

const entryAbs = path.resolve(args.entry);
if (!fs.existsSync(entryAbs)) {
  console.error(`Entry file not found: ${entryAbs}`);
  process.exit(1);
}
const entryDir = path.dirname(entryAbs);
const entryFile = path.basename(entryAbs);
const challengeId = args.challenge || 'custom';
const outDir = path.resolve(args.out || path.join(entryDir, 'texelbench-out'));
fs.mkdirSync(outDir, { recursive: true });

const THREE_DIR = p('node_modules/three');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let fp;
      if (urlPath.startsWith('/vendor/three/')) {
        fp = path.join(THREE_DIR, urlPath.slice('/vendor/three/'.length));
      } else {
        let rel = urlPath.replace(/^\/+/, '');
        if (!rel || rel.endsWith('/')) rel += entryFile;
        fp = path.join(entryDir, rel);
      }
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.statusCode = 404;
        res.end('404 ' + urlPath);
        return;
      }
      res.setHeader('Content-Type', MIME[path.extname(fp)] || 'application/octet-stream');
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function auditCode(html) {
  const has = (re) => re.test(html);
  return {
    bytes: Buffer.byteLength(html, 'utf8'),
    lines: html.split('\n').length,
    agx_or_neutral_tonemapping: has(/AgXToneMapping|NeutralToneMapping/),
    halffloat_rt: has(/HalfFloatType/),
    msaa_samples: has(/samples\s*:\s*[248]/),
    gtao_or_ao_pass: has(/GTAOPass|N8AO|SSAOPass/),
    gtao_transparent_guard: has(/skipGTAO|material\?\.transparent/),
    bloom_pass: has(/UnrealBloomPass|BloomNode/),
    output_pass: has(/OutputPass/),
    pmrem_ibl: has(/PMREMGenerator/),
    rect_area_light: has(/RectAreaLight/),
    physical_material: has(/MeshPhysicalMaterial/),
    clearcoat: has(/clearcoat/),
    anisotropy_mat: has(/anisotropy\s*:/),
    planar_or_ssr: has(/Reflector|SSRPass/),
    shadow_normal_bias: has(/normalBias/),
    procedural_normal_map: has(/normalMap|bumpMap/),
    roughness_map: has(/roughnessMap/),
    uses_deprecated_pcf_soft: has(/PCFSoftShadowMap/),
    uses_brittle_on_before_compile: has(/onBeforeCompile/),
  };
}

async function main() {
  const html = fs.readFileSync(entryAbs, 'utf8');
  const code = auditCode(html);
  const { server, port } = await startServer();
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const errors = [];
  const warnings = [];
  const shots = {};
  let gpu = null;
  let sceneInfo = null;
  let frameStats = null;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      else if (m.type() === 'warning' && /webgl|shader|three|gtao|error/i.test(m.text())) warnings.push(m.text());
    });
    await page.addInitScript(() => {
      const origRAF = window.requestAnimationFrame.bind(window);
      const queued = [];
      window.__RAF_PAUSED__ = false;
      window.__FRAME_COUNT__ = 0;
      window.__FRAME_TIMES__ = [];
      let lastT = performance.now();
      window.requestAnimationFrame = (cb) => {
        const wrapped = (ts) => {
          const now = performance.now();
          window.__FRAME_TIMES__.push(now - lastT);
          lastT = now;
          window.__FRAME_COUNT__++;
          cb(ts);
        };
        if (window.__RAF_PAUSED__) { queued.push(wrapped); return 0; }
        return origRAF(wrapped);
      };
      window.__setRafPaused__ = (paused) => {
        window.__RAF_PAUSED__ = paused;
        if (!paused) while (queued.length) origRAF(queued.shift());
      };
    });

    await page.goto(`http://127.0.0.1:${port}/${entryFile}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('canvas', { timeout: 15000 });
    await page.waitForFunction(() => window.__FRAME_COUNT__ >= 3, null, { timeout: 30000 }).catch(() => {});

    gpu = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const gl = c?.getContext('webgl2') || c?.getContext('webgl');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });

    for (const cam of ['hero', 'closeup', 'grazing']) {
      await page.evaluate((c) => {
        window.__setRafPaused__(false);
        if (typeof window.setCameraPreset === 'function') window.setCameraPreset(c);
        else document.querySelector(`[data-cam="${c}"]`)?.click();
        window.__TARGET_FRAME__ = window.__FRAME_COUNT__ + 3;
      }, cam);
      await page.waitForFunction(() => window.__FRAME_COUNT__ >= window.__TARGET_FRAME__, null, { timeout: 30000 }).catch(() => {});
      await page.evaluate(() => window.__setRafPaused__(true));
      await page.waitForTimeout(80);
      const shotPath = path.join(outDir, `${challengeId}-${cam}.png`);
      await page.screenshot({ path: shotPath, timeout: 60000 });
      shots[cam] = shotPath;
    }

    sceneInfo = await page.evaluate(() => (typeof window.__SCENE_INFO__ === 'function' ? window.__SCENE_INFO__() : null));
    frameStats = await page.evaluate(() => {
      const t = window.__FRAME_TIMES__.slice(2);
      if (!t.length) return null;
      return { frames: window.__FRAME_COUNT__, avg_ms: Number((t.reduce((a, b) => a + b, 0) / t.length).toFixed(1)) };
    });
    await page.close();
  } finally {
    await browser.close();
    server.close();
  }

  const report = {
    challenge_id: challengeId,
    entry: entryAbs,
    captured_at: new Date().toISOString(),
    gpu,
    pass_zero_errors: errors.length === 0,
    errors,
    warnings: warnings.slice(0, 12),
    frameStats,
    sceneInfo,
    code,
    shots,
  };
  writeJSON(path.join(outDir, 'texelbench-report.json'), report);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
