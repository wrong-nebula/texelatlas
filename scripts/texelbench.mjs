#!/usr/bin/env node
// texelbench.mjs (v2): Tamper-proof 3D scene evaluation harness.
// Measures ACTUAL runtime WebGL2 pipeline state (intercepted GL formats, MSAA, shader logs,
// EXT_disjoint_timer_query_webgl2 GPU pass timing) + objective framebuffer pixel/temporal probes
// (NaN/Inf, clipping histogram, Sobel spatial detail / flat-slab collapse, connected-component
// solid-black occluder detection, specular/shadow contrast spread, and inter-frame shimmer).
// Zero source-regexes are used for scoring.
//
// Usage:
//   node scripts/texelbench.mjs --entry=<path/to/index.html> [--challenge=<id>] [--out=<dir>] [--quiet]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { p, writeJSON } from './lib/util.mjs';

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const i = a.indexOf('=');
      return i === -1 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
    })
);

if (args.diversity) {
  const paths = String(args.diversity).split(',').map((s) => path.resolve(s.trim())).filter(Boolean);
  const reports = paths.map((fp) => ({ fp, data: JSON.parse(fs.readFileSync(fp, 'utf8')) }));
  const sigs = reports.map((r) => r.data?.views?.hero?.spatial_signature).filter((s) => Array.isArray(s) && s.length);
  const intraScores = reports.map((r) => Number(r.data?.summary_metrics?.avg_spatial_diversity)).filter((v) => Number.isFinite(v));
  let pairSum = 0;
  let pairN = 0;
  for (let i = 0; i < sigs.length; i++) {
    for (let j = i + 1; j < sigs.length; j++) {
      let sq = 0;
      const len = Math.min(sigs[i].length, sigs[j].length);
      for (let k = 0; k < len; k++) {
        const d = sigs[i][k] - sigs[j][k];
        sq += d * d;
      }
      pairSum += Math.sqrt(sq / Math.max(1, len));
      pairN++;
    }
  }
  const crossSeedRms = pairN ? pairSum / pairN : 0;
  // Compute active variance dimension ratio (ReDiverse-inspired directional variance spread across 60 spatial features)
  let activeDims = 0;
  if (sigs.length >= 2) {
    const dim = sigs[0].length;
    const vars = [];
    for (let k = 0; k < dim; k++) {
      const m = sigs.reduce((a, s) => a + s[k], 0) / sigs.length;
      const v = sigs.reduce((a, s) => a + (s[k] - m) ** 2, 0) / sigs.length;
      vars.push(v);
    }
    const maxV = Math.max(...vars, 1e-9);
    activeDims = vars.filter((v) => v >= maxV * 0.1).length;
  }
  const out = {
    version: 3,
    mode: 'cross-seed-diversity',
    n: reports.length,
    cross_seed_rms: Number(crossSeedRms.toFixed(4)),
    cross_seed_diversity_score: Number(Math.min(100, crossSeedRms * 320).toFixed(1)),
    active_variance_dims_pct: sigs.length >= 2 ? Number(((activeDims / sigs[0].length) * 100).toFixed(1)) : 0,
    mean_intra_scene_diversity: intraScores.length ? Number((intraScores.reduce((a, b) => a + b, 0) / intraScores.length).toFixed(1)) : 0,
  };
  if (args.out) writeJSON(path.resolve(args.out), out);
  if (!args.quiet) console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

if (args.help || args.h || !args.entry) {
  console.log([
    'TexelBench v3 — Runtime WebGL2, Objective Framebuffer & ReDiverse-Inspired Diversity Verifier',
    '',
    'Usage:',
    '  node scripts/texelbench.mjs --entry=<path/to/index.html> [--challenge=<id>] [--out=<dir>] [--quiet]',
    '  node scripts/texelbench.mjs --diversity=<report1.json,report2.json,...> [--out=<file.json>]',
    '',
    'Instrumentation (zero regex scoring):',
    '  - Runtime WebGL2 proxy: actual FBO internal formats (RGBA16F/RGBA32F), MSAA samples, GL shader/program logs, draw calls',
    '  - Hardware GPU timing via EXT_disjoint_timer_query_webgl2 after 10-frame warm-up on deterministic clock',
    '  - HUD-free 1280x720 captures across hero, closeup, grazing + inter-frame jitter stability probe',
    '  - Intra-scene & cross-seed spatial diversity probes (ReDiverse-inspired variance spread across seeds & tiles)',
    '  - Objective defect detectors: shader crash, flat-slab collapse, GTAOPass solid-black blob, missing HDR RT, clipping washout, flat low-contrast plastic',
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
const quiet = Boolean(args.quiet);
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

// Compute deterministic pixel diagnostics from a downsampled 320x180 RGBA buffer
// Runs inside the browser page directly on the live rendered canvas (zero external PNG libs).
function browserPixelProbeScript() {
  return () => {
    const srcCanvas = document.querySelector('canvas');
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return null;

    const W = 320;
    const H = 180;
    const tmp = document.createElement('canvas');
    tmp.width = W;
    tmp.height = H;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H).data;
    const N = W * H;

    const lum = new Float32Array(N);
    const hist = new Uint32Array(256);
    let sumL = 0;
    let sumL2 = 0;
    let crushed = 0;
    let blown = 0;
    let brightSpec = 0;
    let deepShadow = 0;
    let colorful = 0;
    const quantizedColors = new Set();

    for (let i = 0; i < N; i++) {
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      lum[i] = y;
      sumL += y;
      sumL2 += y * y;
      const bin = Math.min(255, Math.max(0, Math.round(y * 255)));
      hist[bin]++;
      if (bin <= 4) crushed++;
      if (bin >= 250) blown++;
      if (y >= 0.78) brightSpec++;
      if (y <= 0.14) deepShadow++;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC - minC >= 20) colorful++;
      if ((i & 3) === 0) quantizedColors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }

    const percentile = (q) => {
      const target = Math.floor(N * q);
      let acc = 0;
      for (let b = 0; b < 256; b++) {
        acc += hist[b];
        if (acc >= target) return Number((b / 255).toFixed(4));
      }
      return 1;
    };

    const meanL = sumL / N;
    const stdL = Math.sqrt(Math.max(0, sumL2 / N - meanL * meanL));
    const p05 = percentile(0.05);
    const p50 = percentile(0.50);
    const p95 = percentile(0.95);
    const p99 = percentile(0.99);

    // Sobel gradient magnitude per pixel
    const grad = new Float32Array(N);
    let sumGrad = 0;
    let edgePixels = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        const gx =
          -lum[idx - W - 1] + lum[idx - W + 1]
          - 2 * lum[idx - 1] + 2 * lum[idx + 1]
          - lum[idx + W - 1] + lum[idx + W + 1];
        const gy =
          -lum[idx - W - 1] - 2 * lum[idx - W] - lum[idx - W + 1]
          + lum[idx + W - 1] + 2 * lum[idx + W] + lum[idx + W + 1];
        const mag = Math.sqrt(gx * gx + gy * gy);
        grad[idx] = mag;
        sumGrad += mag;
        if (mag > 0.08) edgePixels++;
      }
    }
    const meanGrad = sumGrad / ((W - 2) * (H - 2));
    const edgePct = (edgePixels / ((W - 2) * (H - 2))) * 100;

    // 4x3 spatial tile check + TexelBench v3 intra-scene spatial diversity descriptor (ReDiverse-inspired mode-collapse detector)
    let flatTiles = 0;
    let worstFlatTileGrad = 999;
    const tilesX = 4;
    const tilesY = 3;
    const tw = Math.floor(W / tilesX);
    const th = Math.floor(H / tilesY);
    const tileVecs = [];
    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        let tg = 0;
        let tc = 0;
        let tMean = 0;
        let tM2 = 0;
        let tR = 0;
        let tG = 0;
        let tB = 0;
        for (let py = ty * th + 1; py < (ty + 1) * th - 1; py++) {
          for (let px = tx * tw + 1; px < (tx + 1) * tw - 1; px++) {
            const idx = py * W + px;
            tg += grad[idx];
            tMean += lum[idx];
            tM2 += lum[idx] * lum[idx];
            tR += data[idx * 4] / 255;
            tG += data[idx * 4 + 1] / 255;
            tB += data[idx * 4 + 2] / 255;
            tc++;
          }
        }
        const denom = Math.max(1, tc);
        const avgG = tg / denom;
        const avgL = tMean / denom;
        const tStd = Math.sqrt(Math.max(0, tM2 / denom - avgL * avgL));
        tileVecs.push([tR / denom, tG / denom, tB / denom, tStd * 2.5, Math.min(1, avgG * 2.0)]);
        if (avgG < worstFlatTileGrad) worstFlatTileGrad = avgG;
        // Flat bright/midtone untextured slab (excludes subtle dark sky gradients)
        if (avgG < 0.014 && tStd < 0.018 && avgL > 0.12) flatTiles++;
      }
    }
    // Pairwise L2 + cosine variance across the 12 spatial tiles (0 = uniform copy-paste / mode collapse, 100 = rich varied composition)
    let pairDistSum = 0;
    let pairCount = 0;
    for (let i = 0; i < tileVecs.length; i++) {
      for (let j = i + 1; j < tileVecs.length; j++) {
        let sq = 0;
        for (let k = 0; k < tileVecs[i].length; k++) {
          const d = tileVecs[i][k] - tileVecs[j][k];
          sq += d * d;
        }
        pairDistSum += Math.sqrt(sq);
        pairCount++;
      }
    }
    const spatialDiversityScore = Number(Math.min(100, (pairDistSum / Math.max(1, pairCount)) * 165).toFixed(1));
    const spatialSignature = tileVecs.flat().map((v) => Number(v.toFixed(3)));

    // Connected-component + center-area solid-dark occluder detector (catches GTAOPass transparent billboard black boxes!)
    // Uses luma < 0.18 AND Sobel gradient < 0.022 so FogExp2/AgX-lifted dark charcoal slabs are caught even when rain streaks bisect them.
    const visited = new Uint8Array(N);
    const isDarkFlat = new Uint8Array(N);
    let darkFlatCenterPixels = 0;
    const centerTotal = Math.round(W * 0.7) * Math.round(H * 0.64);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        const r = data[idx * 4];
        const g = data[idx * 4 + 1];
        const b = data[idx * 4 + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum[idx] < 0.18 && grad[idx] < 0.022 && chroma < 28) {
          isDarkFlat[idx] = 1;
          if (x >= W * 0.15 && x <= W * 0.85 && y >= H * 0.18 && y <= H * 0.82) darkFlatCenterPixels++;
        }
      }
    }
    let maxBlackBlob = 0;
    let maxBlackBlobCenterOverlap = 0;
    const queue = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      if (!isDarkFlat[i] || visited[i]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = i;
      visited[i] = 1;
      let count = 0;
      let centerHits = 0;
      while (head < tail) {
        const cur = queue[head++];
        count++;
        const cx = cur % W;
        const cy = (cur - cx) / W;
        if (cx >= W * 0.15 && cx <= W * 0.85 && cy >= H * 0.18 && cy <= H * 0.82) centerHits++;
        const nb = [cur - 1, cur + 1, cur - W, cur + W];
        for (let k = 0; k < 4; k++) {
          const ni = nb[k];
          if (ni >= 0 && ni < N && isDarkFlat[ni] && !visited[ni]) {
            visited[ni] = 1;
            queue[tail++] = ni;
          }
        }
      }
      if (count > maxBlackBlob) {
        maxBlackBlob = count;
        maxBlackBlobCenterOverlap = centerHits;
      }
    }

    return {
      width: srcCanvas.width,
      height: srcCanvas.height,
      mean_luma: Number(meanL.toFixed(4)),
      std_luma: Number(stdL.toFixed(4)),
      p05,
      p50,
      p95,
      p99,
      dynamic_range: Number((p95 - p05).toFixed(4)),
      crushed_black_pct: Number(((crushed / N) * 100).toFixed(2)),
      blown_white_pct: Number(((blown / N) * 100).toFixed(2)),
      bright_spec_pct: Number(((brightSpec / N) * 100).toFixed(2)),
      deep_shadow_pct: Number(((deepShadow / N) * 100).toFixed(2)),
      colorful_pct: Number(((colorful / N) * 100).toFixed(2)),
      unique_colors_q12: quantizedColors.size,
      mean_sobel_grad: Number(meanGrad.toFixed(4)),
      edge_density_pct: Number(edgePct.toFixed(2)),
      flat_midtone_tiles: flatTiles,
      worst_tile_grad: Number(worstFlatTileGrad.toFixed(4)),
      max_solid_black_blob_pct: Number(((maxBlackBlob / N) * 100).toFixed(2)),
      max_black_blob_center_pct: Number(((maxBlackBlobCenterOverlap / Math.max(1, centerTotal)) * 100).toFixed(2)),
      dark_flat_center_pct: Number(((darkFlatCenterPixels / Math.max(1, centerTotal)) * 100).toFixed(2)),
      spatial_diversity_score: spatialDiversityScore,
      spatial_signature: spatialSignature,
      _lumSample: Array.from(lum.subarray(0, N)).filter((_, i) => (i & 7) === 0).map((v) => Math.round(v * 255)),
    };
  };
}

function scoreEvaluation({ glProbe, errors, warnings, views, temporalDiffRms }) {
  const defects = [];
  const viewList = Object.values(views).filter(Boolean);
  const hero = views.hero || viewList[0];

  const totalShaderErrors = (glProbe?.shaderErrors?.length || 0) + (glProbe?.programErrors?.length || 0);
  if (totalShaderErrors > 0) {
    defects.push({
      code: 'gl_shader_compile_error',
      severity: 'critical',
      detail: `${totalShaderErrors} WebGL2 shader/program compilation failure(s) intercepted at runtime`,
    });
  }
  if (errors.length > 0 && totalShaderErrors === 0) {
    defects.push({
      code: 'runtime_js_error',
      severity: 'critical',
      detail: `${errors.length} runtime console/page error(s): ${errors[0].slice(0, 140)}`,
    });
  }
  if (!glProbe?.hasHdrRenderTarget) {
    defects.push({
      code: 'missing_hdr_render_target',
      severity: 'major',
      detail: 'No RGBA16F / HALF_FLOAT / RGBA32F render target allocated via WebGL2 (default RGBA8 clips HDR bloom & causes banding)',
    });
  }

  // Blank or collapsed render check
  const avgStd = viewList.reduce((s, v) => s + v.std_luma, 0) / Math.max(1, viewList.length);
  const avgGrad = viewList.reduce((s, v) => s + v.mean_sobel_grad, 0) / Math.max(1, viewList.length);
  const avgDynRange = viewList.reduce((s, v) => s + v.dynamic_range, 0) / Math.max(1, viewList.length);
  const maxBlown = Math.max(...viewList.map((v) => v.blown_white_pct), 0);
  const maxBlackBlob = Math.max(...viewList.map((v) => v.max_solid_black_blob_pct), 0);
  const maxBlackCenter = Math.max(...viewList.map((v) => v.max_black_blob_center_pct), 0);
  const maxDarkFlatCenter = Math.max(...viewList.map((v) => v.dark_flat_center_pct || 0), 0);
  const maxFlatTiles = Math.max(...viewList.map((v) => v.flat_midtone_tiles), 0);
  const maxBrightSpec = Math.max(...viewList.map((v) => v.bright_spec_pct), 0);
  const minColorful = Math.min(...viewList.map((v) => v.colorful_pct), 100);
  const maxUniqueColors = Math.max(...viewList.map((v) => v.unique_colors_q12), 0);

  if (avgStd < 0.035 || maxUniqueColors < 18) {
    defects.push({
      code: 'blank_or_degenerate_frame',
      severity: 'critical',
      detail: `Degenerate render (avg luma std=${avgStd.toFixed(3)}, unique quantized colors=${maxUniqueColors})`,
    });
  }
  if (maxBlackBlob >= 8.0 || (maxBlackBlob >= 3.0 && maxBlackCenter >= 6.0) || maxDarkFlatCenter >= 18.0) {
    defects.push({
      code: 'gtao_black_occluder_blob',
      severity: 'critical',
      detail: `Solid dark unshaded occlusion anomaly in viewport (largest blob=${maxBlackBlob.toFixed(1)}%, center dark-flat=${maxDarkFlatCenter.toFixed(1)}%) — classic unexcluded transparent mesh/sprite in GTAOPass`,
    });
  }
  if (maxFlatTiles >= 2 && avgGrad < 0.21) {
    defects.push({
      code: 'flat_slab_collapse',
      severity: 'major',
      detail: `${maxFlatTiles}/12 spatial tiles collapsed into flat untextured midtone slabs (avg Sobel gradient=${avgGrad.toFixed(3)})`,
    });
  }
  if (maxBlown >= 22.0) {
    defects.push({
      code: 'highlight_clipping_washout',
      severity: 'major',
      detail: `${maxBlown.toFixed(1)}% of viewport clipped to pure white (>=250/255) — over-exposed or low-threshold bloom/double-tonemapping washout`,
    });
  }
  if (avgDynRange < 0.28 || (maxBrightSpec < 0.25 && avgStd < 0.11 && minColorful < 15)) {
    defects.push({
      code: 'flat_low_contrast_plastic',
      severity: 'major',
      detail: `Collapsed dynamic range / uniform matte lighting (dynamic_range=${avgDynRange.toFixed(3)}, bright_spec=${maxBrightSpec.toFixed(2)}%, std=${avgStd.toFixed(3)})`,
    });
  }
  const hasDeprecatedPcf = warnings.some((w) => /PCFSoftShadowMap/i.test(w));
  if (hasDeprecatedPcf) {
    defects.push({
      code: 'r187_deprecated_api',
      severity: 'minor',
      detail: 'Uses removed THREE.PCFSoftShadowMap warning in Three.js r187 (use THREE.PCFShadowMap + shadow.radius)',
    });
  }

  // Deterministic 100-point objective rubric (zero regex!)
  // 1. Runtime Integrity & GL State (35 pts)
  let score = 0;
  if (totalShaderErrors === 0 && errors.length === 0) score += 20;
  if (glProbe?.hasHdrRenderTarget) score += 10;
  if ((glProbe?.maxMsaaSamples || 0) >= 2 || glProbe?.contextAntialias) score += 5;

  // 2. Dynamic Range, Contrast & Highlight Discipline (25 pts)
  score += Math.min(10, Math.round((Math.min(avgDynRange, 0.72) / 0.72) * 10));
  score += Math.min(8, Math.round((Math.min(avgStd, 0.20) / 0.20) * 8));
  if (maxBlown < 12) score += 4;
  else if (maxBlown < 22) score += 2;
  if (maxBrightSpec >= 0.4 && maxBlown < 22) score += 3;

  // 3. Spatial Detail, Material Richness & Zero Structural Anomalies (30 pts)
  score += Math.min(12, Math.round((Math.min(avgGrad, 0.18) / 0.18) * 12));
  score += Math.min(8, Math.round((Math.min(maxUniqueColors, 260) / 260) * 8));
  if (maxFlatTiles <= 1) score += 5;
  else if (maxFlatTiles <= 3) score += 2;
  if (maxBlackBlob < 3 && maxDarkFlatCenter < 12) score += 5;

  // 4. Temporal Stability & Clean API Hygiene (10 pts)
  if (temporalDiffRms !== null && temporalDiffRms < 0.08) score += 7;
  else if (temporalDiffRms !== null && temporalDiffRms < 0.16) score += 4;
  if (!hasDeprecatedPcf) score += 3;

  // Hard caps on critical defects so broken renders can NEVER score high
  const hasCritical = defects.some((d) => d.severity === 'critical');
  const hasMajor = defects.some((d) => d.severity === 'major');
  if (hasCritical) score = Math.min(score, 45);
  else if (hasMajor) score = Math.min(score, 68);

  return {
    objective_score: Math.max(0, Math.min(100, score)),
    passed: !hasCritical && !hasMajor,
    defect_count: defects.length,
    critical_or_major_defects: defects.filter((d) => d.severity !== 'minor').length,
    defects,
    summary_metrics: {
      avg_luma_std: Number(avgStd.toFixed(4)),
      avg_dynamic_range: Number(avgDynRange.toFixed(4)),
      avg_sobel_grad: Number(avgGrad.toFixed(4)),
      avg_spatial_diversity: Number((viewList.reduce((s, v) => s + (v.spatial_diversity_score || 0), 0) / Math.max(1, viewList.length)).toFixed(1)),
      max_blown_white_pct: Number(maxBlown.toFixed(2)),
      max_solid_black_blob_pct: Number(maxBlackBlob.toFixed(2)),
      max_flat_midtone_tiles: maxFlatTiles,
      max_bright_spec_pct: Number(maxBrightSpec.toFixed(2)),
      max_unique_colors_q12: maxUniqueColors,
      temporal_diff_rms: temporalDiffRms,
    },
  };
}

async function main() {
  const { server, port } = await startServer();
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const errors = [];
  const warnings = [];
  const shots = {};
  const views = {};
  let glProbe = null;
  let gpu = null;
  let sceneInfo = null;
  let gpuTiming = null;
  let temporalDiffRms = null;

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      else if (m.type() === 'warning' && /webgl|shader|three|gtao|error|deprecated|removed/i.test(m.text())) warnings.push(m.text());
    });

    // Inject Runtime WebGL2 Instrumentation + Deterministic Clock + GPU Timer Queries
    await page.addInitScript(() => {
      // Deterministic PRNG for repeatable procedural textures & particles
      let seed = 133742;
      Math.random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const HDR_FORMATS = new Set([
        0x881A, // RGBA16F
        0x8814, // RGBA32F
        0x881B, // RGB16F
        0x8815, // RGB32F
        0x8C3A, // R11F_G11F_B10F
        0x140B, // HALF_FLOAT
        0x1406, // FLOAT
      ]);

      const probe = {
        contextType: null,
        contextAntialias: false,
        hasHdrRenderTarget: false,
        hdrFormatsSeen: [],
        maxMsaaSamples: 0,
        shaderErrors: [],
        programErrors: [],
        drawCallsThisFrame: 0,
        lastFrameDrawCalls: 0,
        totalShadersCompiled: 0,
        totalProgramsLinked: 0,
        gpuQuerySupported: false,
        gpuFrameMs: [],
      };
      window.__GL_PROBE__ = probe;

      let activeGl = null;
      let timerExt = null;
      const pendingQueries = [];
      let currentQuery = null;

      const origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, attrs) {
        const mergedAttrs = (type === 'webgl2' || type === 'webgl')
          ? { ...(attrs || {}), preserveDrawingBuffer: true }
          : attrs;
        const ctx = origGetContext.call(this, type, mergedAttrs);
        if (ctx && (type === 'webgl2' || type === 'webgl') && !ctx.__TEXELBENCH_WRAPPED__) {
          ctx.__TEXELBENCH_WRAPPED__ = true;
          activeGl = ctx;
          probe.contextType = type;
          probe.contextAntialias = Boolean(ctx.getContextAttributes?.()?.antialias);
          if (type === 'webgl2') {
            timerExt = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
            probe.gpuQuerySupported = Boolean(timerExt);
          }

          const origCompile = ctx.compileShader.bind(ctx);
          ctx.compileShader = (sh) => {
            origCompile(sh);
            probe.totalShadersCompiled++;
            if (!ctx.getShaderParameter(sh, ctx.COMPILE_STATUS)) {
              probe.shaderErrors.push(String(ctx.getShaderInfoLog(sh) || 'compile failed').slice(0, 400));
            }
          };

          const origLink = ctx.linkProgram.bind(ctx);
          ctx.linkProgram = (prog) => {
            origLink(prog);
            probe.totalProgramsLinked++;
            if (!ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
              probe.programErrors.push(String(ctx.getProgramInfoLog(prog) || 'link failed').slice(0, 400));
            }
          };

          const checkFmt = (internalFormat, typeArg, w = 0, h = 0, isRenderTarget = true) => {
            if (!isRenderTarget || Number(w) < 256 || Number(h) < 256) return;
            if (HDR_FORMATS.has(internalFormat) || HDR_FORMATS.has(typeArg)) {
              probe.hasHdrRenderTarget = true;
              const hex = '0x' + Number(internalFormat || typeArg).toString(16);
              if (!probe.hdrFormatsSeen.includes(hex)) probe.hdrFormatsSeen.push(hex);
            }
          };

          const origTexImage2D = ctx.texImage2D.bind(ctx);
          ctx.texImage2D = function (...a) {
            // Render-target allocation passes pixels === null (ignores 64x64 LTC lookup DataTextures!)
            if (a.length >= 9) checkFmt(a[2], a[7], a[3], a[4], a[8] === null || a[8] === undefined);
            return origTexImage2D(...a);
          };

          if (ctx.texStorage2D) {
            const origTexStorage = ctx.texStorage2D.bind(ctx);
            ctx.texStorage2D = function (...a) {
              checkFmt(a[2], 0, a[3], a[4], true);
              return origTexStorage(...a);
            };
          }
          if (ctx.renderbufferStorage) {
            const origRb = ctx.renderbufferStorage.bind(ctx);
            ctx.renderbufferStorage = function (...a) {
              checkFmt(a[1], 0, a[2], a[3], true);
              return origRb(...a);
            };
          }
          if (ctx.renderbufferStorageMultisample) {
            const origRbMs = ctx.renderbufferStorageMultisample.bind(ctx);
            ctx.renderbufferStorageMultisample = function (...a) {
              if (Number(a[1]) > probe.maxMsaaSamples) probe.maxMsaaSamples = Number(a[1]);
              checkFmt(a[2], 0, a[3], a[4], true);
              return origRbMs(...a);
            };
          }

          for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
            if (typeof ctx[fn] === 'function') {
              const orig = ctx[fn].bind(ctx);
              ctx[fn] = function (...a) {
                probe.drawCallsThisFrame++;
                return orig(...a);
              };
            }
          }
        }
        return ctx;
      };

      // Controlled rAF loop with warm-up + GPU timer query harvest
      const origRAF = window.requestAnimationFrame.bind(window);
      const queued = [];
      window.__RAF_PAUSED__ = false;
      window.__FRAME_COUNT__ = 0;
      window.__WALL_TIMES__ = [];
      let lastT = performance.now();

      window.requestAnimationFrame = (cb) => {
        const wrapped = (ts) => {
          const now = performance.now();
          window.__WALL_TIMES__.push(now - lastT);
          lastT = now;
          window.__FRAME_COUNT__++;

          // Poll completed GPU timer queries
          if (activeGl && timerExt && pendingQueries.length) {
            const disjoint = activeGl.getParameter(timerExt.GPU_DISJOINT_EXT);
            while (pendingQueries.length) {
              const q = pendingQueries[0];
              if (!activeGl.getQueryParameter(q, activeGl.QUERY_RESULT_AVAILABLE)) break;
              pendingQueries.shift();
              if (!disjoint) {
                const ns = activeGl.getQueryParameter(q, activeGl.QUERY_RESULT);
                if (Number.isFinite(ns) && ns > 0) probe.gpuFrameMs.push(ns / 1e6);
              }
              activeGl.deleteQuery(q);
            }
          }

          probe.drawCallsThisFrame = 0;
          const measureGpu = activeGl && timerExt && window.__FRAME_COUNT__ > 10 && window.__FRAME_COUNT__ <= 26 && !currentQuery;
          if (measureGpu) {
            currentQuery = activeGl.createQuery();
            activeGl.beginQuery(timerExt.TIME_ELAPSED_EXT, currentQuery);
          }
          try {
            cb(ts);
          } finally {
            probe.lastFrameDrawCalls = probe.drawCallsThisFrame;
            if (measureGpu && currentQuery) {
              activeGl.endQuery(timerExt.TIME_ELAPSED_EXT);
              pendingQueries.push(currentQuery);
              currentQuery = null;
            }
          }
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

    // Hide any HUD / floating camera preset bars without ever hiding a container that wraps the canvas
    await page.evaluate(() => {
      const c = document.querySelector('canvas');
      for (const el of document.body.children) {
        if (el !== c && !el.contains(c)) el.style.setProperty('display', 'none', 'important');
      }
      for (const btn of document.querySelectorAll('button, [data-cam]')) {
        if (btn.parentElement && btn.parentElement !== document.body && !btn.parentElement.contains(c)) {
          btn.parentElement.style.setProperty('display', 'none', 'important');
        }
        btn.style.setProperty('display', 'none', 'important');
      }
    });

    // Warm up 12 frames to flush shader compiles and collect GPU timer samples
    await page.waitForFunction(() => window.__FRAME_COUNT__ >= 12, null, { timeout: 45000 }).catch(() => {});

    gpu = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const gl = c?.getContext('webgl2') || c?.getContext('webgl');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });

    const probeFn = browserPixelProbeScript();
    let heroLumA = null;
    let heroLumB = null;

    for (const cam of ['hero', 'closeup', 'grazing']) {
      await page.evaluate((c) => {
        window.__setRafPaused__(false);
        if (typeof window.setCameraPreset === 'function') window.setCameraPreset(c);
        else document.querySelector(`[data-cam="${c}"]`)?.click();
        window.__TARGET_FRAME__ = window.__FRAME_COUNT__ + 3;
      }, cam);
      await page.waitForFunction(() => window.__FRAME_COUNT__ >= window.__TARGET_FRAME__, null, { timeout: 30000 }).catch(() => {});
      await page.evaluate(() => window.__setRafPaused__(true));
      await page.waitForTimeout(60);

      const pix = await page.evaluate(probeFn);
      if (cam === 'hero' && pix?._lumSample) heroLumA = pix._lumSample;
      if (pix) delete pix._lumSample;
      views[cam] = pix;

      const shotPath = path.join(outDir, `${challengeId}-${cam}.png`);
      await page.screenshot({ path: shotPath, timeout: 60000 });
      shots[cam] = shotPath;

      // Temporal shimmer probe: advance 2 frames on hero and measure normalized RMS pixel delta
      if (cam === 'hero' && heroLumA) {
        await page.evaluate(() => {
          window.__setRafPaused__(false);
          window.__TARGET_FRAME__ = window.__FRAME_COUNT__ + 2;
        });
        await page.waitForFunction(() => window.__FRAME_COUNT__ >= window.__TARGET_FRAME__, null, { timeout: 20000 }).catch(() => {});
        await page.evaluate(() => window.__setRafPaused__(true));
        const pix2 = await page.evaluate(probeFn);
        heroLumB = pix2?._lumSample || null;
        if (heroLumB && heroLumB.length === heroLumA.length) {
          let sq = 0;
          for (let i = 0; i < heroLumA.length; i++) {
            const d = (heroLumB[i] - heroLumA[i]) / 255;
            sq += d * d;
          }
          temporalDiffRms = Number(Math.sqrt(sq / heroLumA.length).toFixed(4));
        }
      }
    }

    glProbe = await page.evaluate(() => window.__GL_PROBE__);
    sceneInfo = await page.evaluate(() => (typeof window.__SCENE_INFO__ === 'function' ? window.__SCENE_INFO__() : null));
    const wallTimes = await page.evaluate(() => window.__WALL_TIMES__.slice(5));
    const sorted = (arr) => arr.slice().sort((a, b) => a - b);
    const pct = (arr, q) => (arr.length ? Number(arr[Math.min(arr.length - 1, Math.floor(arr.length * q))].toFixed(2)) : null);
    const gSorted = sorted(glProbe?.gpuFrameMs || []);
    const wSorted = sorted(wallTimes || []);
    gpuTiming = {
      gpu_timer_supported: Boolean(glProbe?.gpuQuerySupported),
      gpu_samples: gSorted.length,
      gpu_p50_ms: pct(gSorted, 0.5),
      gpu_p95_ms: pct(gSorted, 0.95),
      wall_p50_ms: pct(wSorted, 0.5),
      wall_p95_ms: pct(wSorted, 0.95),
    };
    await page.close();
  } finally {
    await browser.close();
    server.close();
  }

  const evaluation = scoreEvaluation({ glProbe, errors, warnings, views, temporalDiffRms });
  const report = {
    version: 3,
    challenge_id: challengeId,
    entry: entryAbs,
    captured_at: new Date().toISOString(),
    gpu,
    passed: evaluation.passed,
    objective_score: evaluation.objective_score,
    defects: evaluation.defects,
    summary_metrics: evaluation.summary_metrics,
    runtime_gl: {
      context_type: glProbe?.contextType || null,
      antialias: glProbe?.contextAntialias || false,
      has_hdr_render_target: Boolean(glProbe?.hasHdrRenderTarget),
      hdr_formats_seen: glProbe?.hdrFormatsSeen || [],
      max_msaa_samples: glProbe?.maxMsaaSamples || 0,
      shader_errors: glProbe?.shaderErrors || [],
      program_errors: glProbe?.programErrors || [],
      last_frame_gl_draw_calls: glProbe?.lastFrameDrawCalls || 0,
      shaders_compiled: glProbe?.totalShadersCompiled || 0,
      programs_linked: glProbe?.totalProgramsLinked || 0,
    },
    timing: gpuTiming,
    sceneInfo,
    errors,
    warnings: warnings.slice(0, 10),
    views,
    shots,
  };
  writeJSON(path.join(outDir, 'texelbench-report.json'), report);
  if (!quiet) console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
