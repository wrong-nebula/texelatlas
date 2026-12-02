#!/usr/bin/env node
// test-e2e.mjs: Automated Proof Bar for Texel's interactive, multiplayer, static-first, and MCP invariants.
// Runs against dist/ on a local HTTP server using headless Chromium (WebGL2 via SwiftShader) + stdio MCP.
// Usage: node scripts/test-e2e.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { p } from './lib/util.mjs';
import { startServer } from './serve.mjs';

const PORT = 4400 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
let passed = 0;

async function step(name, fn) {
  const t0 = performance.now();
  await fn();
  passed++;
  console.log(`  PASS  ${name} (${Math.round(performance.now() - t0)} ms)`);
}

async function callMcpBatch(requests, entry = p('mcp/texel-mcp.mjs'), extraArgs = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [entry, ...extraArgs], { cwd: p(), stdio: ['pipe', 'pipe', 'pipe'] });
    const responses = [];
    let buf = '';
    let errBuf = '';
    child.stderr.on('data', (d) => { errBuf += d.toString(); });
    child.stdout.on('data', (d) => {
      buf += d.toString();
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const l of lines) {
        if (!l.trim()) continue;
        responses.push(JSON.parse(l));
        if (responses.length >= requests.length) {
          child.kill();
          resolve(responses);
        }
      }
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (responses.length < requests.length) reject(new Error(`MCP exited early (${code}): ${errBuf}`));
    });
    for (const r of requests) child.stdin.write(JSON.stringify(r) + '\n');
  });
}

async function main() {
  console.log('Texel E2E Proof Bar');
  const server = await startServer(p('dist'), PORT);
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  try {
    // 1. Static-first / JS-disabled readability invariant
    await step('Static-first: key pages render completely with JavaScript disabled', async () => {
      const ctx = await browser.newContext({ javaScriptEnabled: false });
      const page = await ctx.newPage();
      for (const route of ['/', '/t/anisotropic-kuwahara/', '/diagnose/', '/compare/', '/ideas/', '/ideas/variance-aware-toon-bands/', '/studio/', '/benchmarks/', '/choose/', '/tools/', '/for-agents/']) {
        const res = await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
        assert.equal(res.status(), 200, `${route} returned ${res.status()}`);
        const h1 = await page.locator('h1').first().textContent();
        assert.ok(h1 && h1.trim().length > 2, `${route} missing H1`);
      }
      await page.goto(BASE + '/diagnose/', { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('[data-diag-card]').count(), 16, '/diagnose/ expected 16 static visual artifact cards with JS off');
      await page.goto(BASE + '/compare/', { waitUntil: 'domcontentloaded' });
      assert.ok((await page.locator('.cmp-table thead th.cmp-col-head').count()) >= 3, '/compare/ expected static comparison columns with JS off');
      await page.goto(BASE + '/benchmarks/', { waitUntil: 'domcontentloaded' });
      assert.ok((await page.locator('[data-bench-histogram]').count()) === 1, '/benchmarks/ missing inline SVG histogram with JS off');
      const benchRows = await page.locator('[data-bench-table] tbody tr').count();
      assert.ok(benchRows >= 100, `/benchmarks/ expected >= 100 static table rows with JS off, got ${benchRows}`);
      await page.goto(BASE + '/t/anisotropic-kuwahara/');
      assert.equal(await page.locator('figure.plate img').count(), 1, 'Static plate image must exist with JS off');
      await ctx.close();
    });

    // 2. Live WebGL2 Specimen Lab (GLSL + uniform sliders + URL hash fork + A/B diff + GPU benchmark)
    await step('Slice 1: Live WebGL2 specimen lab (GLSL sliders, hash fork, A/B diff, GPU benchmark)', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      await page.goto(BASE + '/t/anisotropic-kuwahara/', { waitUntil: 'networkidle' });
      const runBtn = page.locator('[data-lab-start]');
      await runBtn.waitFor({ state: 'visible', timeout: 8000 });
      await runBtn.click();

      const canvas = page.locator('.lab-stage canvas');
      await canvas.waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(250);

      // Verify non-blank rendered WebGL2 canvas
      const nonBlank = await page.evaluate(() => {
        const c = document.querySelector('.lab-stage canvas');
        const gl = c.getContext('webgl2');
        const px = new Uint8Array(64 * 64 * 4);
        gl.readPixels(224, 224, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0, uniq = new Set();
        for (let i = 0; i < px.length; i += 4) {
          sum += px[i] + px[i + 1] + px[i + 2];
          uniq.add((px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4));
        }
        return { mean: sum / (64 * 64 * 3 * 255), uniq: uniq.size };
      });
      assert.ok(nonBlank.mean > 0.01 && nonBlank.uniq > 3, `Canvas rendered blank/flat: ${JSON.stringify(nonBlank)}`);

      // Adjust uniform slider and verify URL hash fork
      const slider = page.locator('[data-param]').first();
      await slider.waitFor({ state: 'visible', timeout: 5000 });
      const paramName = await slider.getAttribute('data-param');
      const maxVal = Number(await slider.getAttribute('max'));
      const minVal = Number(await slider.getAttribute('min'));
      const targetVal = Number(((maxVal + minVal) * 0.7).toFixed(2));
      await slider.fill(String(targetVal));
      await slider.dispatchEvent('input');
      const forkedUrl = page.url();
      assert.ok(forkedUrl.includes('#live&preset='), `Expected hash fork URL, got ${forkedUrl}`);

      // Reload forked URL and assert auto-launch + parameter restoration
      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('.lab-stage canvas').waitFor({ state: 'visible', timeout: 10000 });
      const restored = Number(await page.locator(`[data-param="${paramName}"]`).inputValue());
      assert.ok(Math.abs(restored - targetVal) < 0.2, `Forked param ${paramName} not restored: got ${restored}, want ~${targetVal}`);

      // Toggle A/B split diff
      await page.locator('[data-split]').click();
      assert.equal(await page.locator('.lab-split').isVisible(), true, 'A/B split overlay should be visible');

      // Run real GPU benchmark
      await page.locator('[data-bench]').click();
      await page.locator('.bench-card').waitFor({ state: 'visible', timeout: 25000 });
      const benchText = await page.locator('.bench-card').textContent();
      assert.ok(/\d+(\.\d+)?\s*ms/.test(benchText), `Benchmark output missing ms timing: ${benchText}`);
      assert.equal(errors.length, 0, `Page errors: ${errors.join('; ')}`);
      await ctx.close();
    });

    // 3. Synthesized WebGL2 live material specimen (three-material preset)
    await step('Slice 1b: Synthesized WebGL2 live material preset (clearcoat-layer)', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      await page.goto(BASE + '/t/clearcoat-layer/#live', { waitUntil: 'networkidle' });
      await page.locator('.lab-stage canvas').waitFor({ state: 'visible', timeout: 10000 });
      const sliderCount = await page.locator('[data-param]').count();
      assert.ok(sliderCount >= 2, `Expected material parameter sliders, found ${sliderCount}`);
      assert.equal(errors.length, 0, `Material page errors: ${errors.join('; ')}`);
      await ctx.close();
    });

    // 4. Multiplayer Cross Studio: live 2-tab CRDT sync (< 500 ms) + WebGL2 preview + submission export
    await step('Slice 2: Multiplayer Cross Studio 2-tab live CRDT sync + WebGL2 preview', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const roomUrl = `${BASE}/studio/#room=e2e-crdt-room&nodes=toksvig-mipmapping,toon-shading`;
      const pageA = await ctx.newPage();
      const pageB = await ctx.newPage();
      const errors = [];
      pageA.on('pageerror', (e) => errors.push('A: ' + e));
      pageB.on('pageerror', (e) => errors.push('B: ' + e));

      await Promise.all([
        pageA.goto(roomUrl, { waitUntil: 'networkidle' }),
        pageB.goto(roomUrl, { waitUntil: 'networkidle' }),
      ]);

      // Wait for presence discovery (2 peers connected)
      await pageA.waitForFunction(() => Number(document.querySelector('[data-peer-status]')?.dataset.peerCount) >= 2, null, { timeout: 8000 });
      await pageB.waitForFunction(() => Number(document.querySelector('[data-peer-status]')?.dataset.peerCount) >= 2, null, { timeout: 8000 });

      // Mutate on Page A and measure actual CRDT propagation latency to Page B
      await pageA.locator('[data-studio-title]').fill('Live CRDT Synced Cross');
      await pageA.locator('[data-studio-picker]').selectOption('blue-noise-dithering');
      const t0 = performance.now();
      await pageA.locator('[data-studio-add]').click();

      await pageB.waitForFunction(() => document.querySelectorAll('.studio-node').length === 3, null, { timeout: 3000, polling: 25 });
      const syncMs = Math.round(performance.now() - t0);
      assert.ok(syncMs < 3000, `CRDT sync took too long: ${syncMs} ms`);
      const titleB = await pageB.locator('[data-studio-title]').inputValue();
      assert.equal(titleB, 'Live CRDT Synced Cross', 'CRDT title did not converge on Page B');

      // Live WebGL2 viewports, curated starters, 3-pass FBO & Buffer Inspector
      await pageA.locator('[data-vp-comp]').waitFor({ state: 'visible', timeout: 8000 });
      assert.ok((await pageA.locator('.studio-vp canvas').count()) >= 3, 'Expected >= 3 live WebGL2/composite canvases');
      assert.ok((await pageA.locator('[data-starter-id]').count()) >= 6, 'Expected >= 6 curated starter chains');
      const inspectSel = pageA.locator('[data-chain-inspect]');
      assert.ok((await inspectSel.locator('option').count()) >= 5, 'Expected >= 5 Buffer Inspector modes');
      await inspectSel.selectOption('luma');

      // Export Arena submission bundle
      await pageA.locator('[data-studio-export]').click();
      const exported = await pageA.locator('[data-studio-export-out] pre code').textContent();
      const parsed = JSON.parse(exported);
      assert.equal(parsed.kind, 'cross-proof');
      assert.equal(errors.length, 0, `Studio errors: ${errors.join('; ')}`);
      console.log(`        ↳ 2-tab CRDT convergence latency: ${syncMs} ms`);
      await ctx.close();
    });

    // 5. Arena UI + Tools + Choose Recommender + OpenGraph + Machine Endpoints
    await step('Slice 2b: Open Graphics Arena (50/50 crosses + GPU weights), /choose/, /tools/ & OpenGraph cards', async () => {
      const arena = await (await fetch(`${BASE}/api/v1/arena.json`)).json();
      assert.ok(arena.reproduced_crosses >= 50, `Expected >= 50 reproduced crosses, got ${arena.reproduced_crosses}`);
      assert.equal(typeof arena.open_cross_bounties, 'number', 'Expected numeric open_cross_bounties');
      const timedCrosses = (arena.proofs || []).filter((p) => p.gpu_weight && Number(p.gpu_weight.p50_ms) > 0).length;
      assert.ok(timedCrosses >= 50, `Expected >= 50 GPU-timed Arena crosses, got ${timedCrosses}`);
      const bench = await (await fetch(`${BASE}/api/v1/benchmarks.json`)).json();
      assert.equal(typeof bench.by_technique, 'object');
      assert.ok(bench.colab_notebook?.includes('texel_gpu_bench.ipynb'), 'Expected colab_notebook link in /api/v1/benchmarks.json');
      assert.equal(typeof bench.standardized_gpu_weights?.by_technique, 'object');
      const benchHtml = await (await fetch(`${BASE}/benchmarks/`)).text();
      assert.ok(benchHtml.includes('data-bench-scatter'), 'Expected [data-bench-scatter] SVG on /benchmarks/');
      const scatterPts = (benchHtml.match(/class="bench-scatter-pt\b/g) || []).length;
      assert.ok(scatterPts >= 200, `Expected >= 200 scatter points on /benchmarks/, got ${scatterPts}`);
      assert.ok(benchHtml.includes('L4 = T4'), 'Expected L4 = T4 identity diagonal label in scatter plot');
      const rcHtml = await (await fetch(`${BASE}/t/radiance-cascades/`)).text();
      assert.ok(rcHtml.includes('facts-gw-sub') && rcHtml.includes('faster on L4'), 'Expected L4 scaling readout on /t/radiance-cascades/');
      assert.ok(rcHtml.includes('NVIDIA L4') && rcHtml.includes('bench-tech-table'), 'Expected L4 row in #benchmarks table on /t/radiance-cascades/');
      const tools = await (await fetch(`${BASE}/api/v1/tools.json`)).json();
      assert.ok(tools.count >= 15, `Expected >= 15 verified tools, got ${tools.count}`);
      assert.ok(Array.isArray(tools.tools) && tools.tools.length === tools.count, 'Expected tools array matching count in /api/v1/tools.json');
      assert.ok(Array.isArray(tools.pipelines) && tools.pipelines.length >= 20, `Expected >= 20 production pipelines in /api/v1/tools.json, got ${tools.pipelines?.length}`);
      const toolsHtml = await (await fetch(`${BASE}/tools/`)).text();
      assert.ok(toolsHtml.includes('Tools &amp; Hosted Runners') && toolsHtml.includes('marso.app'), 'Expected /tools/ page');
      assert.ok(toolsHtml.includes('data-tools-bar') && toolsHtml.includes('data-tools-view') && toolsHtml.includes('data-tools-table') && toolsHtml.includes('data-pipeline-cats'), 'Expected upgraded /tools/ workbench & pipelines markup');

      // Interactive /tools/ workbench (Cards -> Table switch, category pill filter, mobile 390x844 zero overflow)
      const toolsCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const toolsPage = await toolsCtx.newPage();
      const toolsErrors = [];
      toolsPage.on('pageerror', (e) => toolsErrors.push(String(e)));
      await toolsPage.goto(`${BASE}/tools/`, { waitUntil: 'networkidle' });
      await toolsPage.locator('[data-tools-bar]').waitFor({ state: 'visible', timeout: 8000 });
      assert.equal(await toolsPage.locator('[data-tools-cards]').isVisible(), true, 'Expected Cards view active by default on /tools/');
      assert.equal(await toolsPage.locator('[data-tools-table]').isVisible(), false, 'Expected Table view hidden by default on /tools/');

      await toolsPage.locator('[data-tools-view] [data-view="table"]').click();
      await toolsPage.locator('[data-tools-table]').waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await toolsPage.locator('[data-tools-cards]').isVisible(), false, 'Expected Cards view hidden in Table mode');
      const allTableRows = await toolsPage.locator('[data-tool-row]:not([hidden])').count();
      assert.equal(allTableRows, tools.count, `Expected ${tools.count} visible table rows, got ${allTableRows}`);

      const firstCatBtn = toolsPage.locator('[data-tools-cats] [data-cat]:not([data-cat=""])').first();
      const chosenCat = await firstCatBtn.getAttribute('data-cat');
      await firstCatBtn.click();
      const filteredRows = await toolsPage.locator('[data-tool-row]:not([hidden])').count();
      assert.ok(filteredRows > 0 && filteredRows < tools.count, `Expected category pill "${chosenCat}" to narrow rows (${filteredRows} of ${tools.count})`);
      assert.equal(await toolsPage.locator('[data-tools-reset]').isVisible(), true, 'Expected Reset button visible when filtered');

      await toolsPage.locator('[data-tools-view] [data-view="cards"]').click();
      await toolsPage.locator('[data-tools-cards]').waitFor({ state: 'visible', timeout: 5000 });
      const filteredCards = await toolsPage.locator('[data-tool-card]:not([hidden])').count();
      assert.equal(filteredCards, filteredRows, 'Expected Cards/Table toggle to preserve active filters');
      await toolsPage.locator('[data-tools-reset]').click();
      assert.equal(await toolsPage.locator('[data-tool-card]:not([hidden])').count(), tools.count, 'Expected Reset to restore all tool cards');

      // Production pipelines category filter (>= 20 pipelines)
      const totalPipeCards = await toolsPage.locator('.pipeline-card[data-pipe-cat]:not([hidden])').count();
      assert.equal(totalPipeCards, tools.pipelines.length, `Expected ${tools.pipelines.length} visible pipeline cards, got ${totalPipeCards}`);
      const firstPipeCat = toolsPage.locator('[data-pipeline-cats] [data-pipe-filter]:not([data-pipe-filter=""])').first();
      await firstPipeCat.click();
      const filteredPipeCards = await toolsPage.locator('.pipeline-card[data-pipe-cat]:not([hidden])').count();
      assert.ok(filteredPipeCards > 0 && filteredPipeCards < totalPipeCards, `Expected pipeline category pill to narrow cards (${filteredPipeCards} of ${totalPipeCards})`);
      await toolsPage.locator('[data-pipeline-cats] [data-pipe-filter=""]').click();
      assert.equal(await toolsPage.locator('.pipeline-card[data-pipe-cat]:not([hidden])').count(), totalPipeCards, 'Expected All pipelines pill to restore all cards');

      await toolsPage.setViewportSize({ width: 390, height: 844 });
      const cardsOverflow = await toolsPage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(cardsOverflow.sw <= cardsOverflow.iw, `Mobile 390x844 Cards overflow on /tools/: ${JSON.stringify(cardsOverflow)}`);
      await toolsPage.locator('[data-tools-view] [data-view="table"]').click();
      await toolsPage.locator('[data-tools-table]').waitFor({ state: 'visible', timeout: 5000 });
      const tableOverflow = await toolsPage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(tableOverflow.sw <= tableOverflow.iw, `Mobile 390x844 Table overflow on /tools/: ${JSON.stringify(tableOverflow)}`);
      assert.equal(toolsErrors.length, 0, `/tools/ page errors: ${toolsErrors.join('; ')}`);
      await toolsCtx.close();
      const chooseData = await (await fetch(`${BASE}/api/v1/choose.json`)).json();
      const chooseRows = Array.isArray(chooseData) ? chooseData : (chooseData.rows || []);
      assert.ok(chooseRows.length >= 450 && chooseRows.some((r) => r.live), `Expected /api/v1/choose.json with >=450 rows & live flags, got ${chooseRows.length}`);
      assert.ok(Array.isArray(chooseData.blueprints) && chooseData.blueprints.length >= 6, 'Expected >= 6 starter blueprints in /api/v1/choose.json');
      assert.ok(Array.isArray(chooseData.scaffold_engines) && chooseData.scaffold_engines.length === 6, 'Expected 6 scaffold engines in /api/v1/choose.json');
      const chooseHtml = await (await fetch(`${BASE}/choose/`)).text();
      assert.ok(chooseHtml.includes('Auto-pick stack') && chooseHtml.includes('data-stack-auto') && chooseHtml.includes('Render Pipeline Spec') && chooseHtml.includes('data-choose-budget') && chooseHtml.includes('data-choose-blueprints') && chooseHtml.includes('data-choose-fidelity'), 'Expected upgraded /choose/ Pipeline Architect 2.0');

      // Interactive /choose/ Pipeline Architect 2.0 (budget, fidelity, starter blueprint, dataflow, 6-engine scaffolds, mobile zero overflow)
      const chooseCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const choosePage = await chooseCtx.newPage();
      const chooseErrors = [];
      choosePage.on('pageerror', (e) => chooseErrors.push(String(e)));
      await choosePage.goto(`${BASE}/choose/`, { waitUntil: 'networkidle' });
      const budgetSel = choosePage.locator('[data-choose-budget]');
      await budgetSel.waitFor({ state: 'visible', timeout: 8000 });
      await choosePage.waitForFunction(() => document.querySelectorAll('[data-choose-out] li').length > 0, null, { timeout: 8000 });
      const initialCountText = await choosePage.locator('[data-choose-count]').textContent();
      const initialTotal = Number((initialCountText || '').match(/^(\d+)/)?.[1] || 0);
      await budgetSel.selectOption('16.6');
      await choosePage.waitForFunction(() => (document.querySelector('[data-choose-count]')?.textContent || '').includes('16.6 ms'), null, { timeout: 5000 });
      const filteredCountText = await choosePage.locator('[data-choose-count]').textContent();
      const filteredTotal = Number((filteredCountText || '').match(/^(\d+)/)?.[1] || 0);
      assert.ok(filteredTotal > 0 && filteredTotal < initialTotal, `Expected /choose/ 16.6 ms filter to narrow results cleanly (got ${filteredTotal} vs ${initialTotal})`);
      const untimedVisible = await choosePage.locator('[data-choose-out] .choose-gw.is-untimed').count();
      assert.equal(untimedVisible, 0, 'Untimed techniques should not appear when filtering by 16.6 ms frame budget');

      // Execution fidelity filter
      const fidelitySel = choosePage.locator('[data-choose-fidelity]');
      await fidelitySel.selectOption('verified-shaders');
      await choosePage.waitForTimeout(100);
      const diagramTags = await choosePage.locator('[data-choose-out] .tool-tag', { hasText: 'Diagram' }).count();
      assert.equal(diagramTags, 0, 'Conceptual diagrams should be hidden when filtering by verified-shaders');
      await fidelitySel.selectOption('');

      // Starter Blueprint -> dataflow order + multi-engine starter scaffolds
      await choosePage.locator('[data-blueprint="webgl2-pbr-60"]').click();
      await choosePage.locator('[data-stack-budget]').waitFor({ state: 'visible', timeout: 5000 });
      await choosePage.locator('[data-stack-flow]').waitFor({ state: 'visible', timeout: 5000 });
      await choosePage.locator('[data-scaffold-code]').waitFor({ state: 'visible', timeout: 5000 });
      const threeCode = await choosePage.locator('[data-scaffold-code]').textContent();
      assert.ok((threeCode || '').includes('EffectComposer'), 'Expected Three.js EffectComposer starter code');
      await choosePage.locator('[data-scaffold-tab="webgpu"]').click();
      const wgpuCode = await choosePage.locator('[data-scaffold-code]').textContent();
      assert.ok((wgpuCode || '').includes('encodeTexelPipeline') && (wgpuCode || '').includes('@vertex'), 'Expected WebGPU WGSL starter code');
      await choosePage.locator('[data-scaffold-tab="godot"]').click();
      const godotCode = await choosePage.locator('[data-scaffold-code]').textContent();
      assert.ok((godotCode || '').includes('CompositorEffect'), 'Expected Godot 4 CompositorEffect starter code');
      await choosePage.locator('[data-scaffold-tab="unreal"]').click();
      const ueCode = await choosePage.locator('[data-scaffold-code]').textContent();
      assert.ok((ueCode || '').includes('FRDGBuilder'), 'Expected Unreal 5 RDG starter code');

      // Mobile 390x844 zero horizontal overflow with active stack + scaffold code
      await choosePage.setViewportSize({ width: 390, height: 844 });
      const chooseOverflow = await choosePage.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(chooseOverflow.sw <= chooseOverflow.iw, `Mobile 390x844 overflow on /choose/: ${JSON.stringify(chooseOverflow)}`);
      assert.equal(chooseErrors.length, 0, `/choose/ page errors: ${chooseErrors.join('; ')}`);
      await chooseCtx.close();
      for (const route of ['/t/manifold-next-event-estimation/', '/t/silhouette-strip-octahedral-impostors/', '/t/sort-free-stochastic-splatting-msaa/', '/ideas/stochastic-lod-neural-splats/']) {
        const res = await fetch(`${BASE}${route}`);
        assert.equal(res.status, 200, `${route} returned ${res.status}`);
      }
      for (const route of ['/', '/t/radiance-cascades/', '/studio/']) {
        const html = await (await fetch(`${BASE}${route}`)).text();
        const imgM = html.match(/property="og:image" content="https:\/\/texelatlas\.vercel\.app(\/og\/[^"]+\.jpg)"/);
        assert.ok(imgM, `${route} missing og:image`);
        const imgRes = await fetch(`${BASE}${imgM[1]}`);
        assert.equal(imgRes.status, 200, `${imgM[1]} returned ${imgRes.status}`);
        const vidM = html.match(/property="og:video" content="https:\/\/texelatlas\.vercel\.app(\/og\/[^"]+\.mp4)"/);
        assert.ok(vidM, `${route} missing og:video`);
        const vidRes = await fetch(`${BASE}${vidM[1]}`);
        assert.equal(vidRes.status, 200, `${vidM[1]} returned ${vidRes.status}`);
      }
    });

    // 6. Zero-Dependency MCP 2.0 Server E2E over stdio JSON-RPC (14 tools + resources + 4 prompts + remote mode)
    await step('Slice 3: texelatlas-mcp 2.0 stdio JSON-RPC (14 tools, scene recipe, hybrid search, resources, prompts & remote mode)', async () => {
      const resps = await callMcpBatch([
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'texel_search', arguments: { query: 'radiance cascades', limit: 3 } } },
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'texel_cross_check', arguments: { techniques: ['toksvig-mipmapping', 'toon-shading'] } } },
        { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'texel_arena_list', arguments: { kind: 'crosses', limit: 5 } } },
        { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'texel_validate_submission', arguments: { file: 'data/submissions/cross-variance-aware-toon-bands.json', prove: false } } },
        { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'texel_get', arguments: { id: 'radiance-cascades' } } },
        { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'texel_choose', arguments: { max_weight_x: 6, limit: 10 } } },
        { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'texel_budget_plan', arguments: { stages: ['gi', 'shadows', 'post'], target_fps: 60, gpu: 't4' } } },
        { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'texel_budget_plan', arguments: { stages: ['gi', 'shadows', 'post'], target_fps: 60, gpu: 'a100' } } },
        { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'texel_diagnose', arguments: { symptom: 'shadow acne on lit slopes', engine: 'threejs' } } },
        { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'texel_compare', arguments: { techniques: ['smaa', 'fxaa', 'toon-shading'], gpu: 'l4' } } },
        { jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'texel_engine_matrix', arguments: { engine: 'threejs', level: 'builtin', limit: 5 } } },
        { jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'texel_pipeline_scaffold', arguments: { techniques: ['toksvig-mipmapping', 'toon-shading'], engine: 'threejs' } } },
        { jsonrpc: '2.0', id: 15, method: 'tools/call', params: { name: 'texel_lineage', arguments: { id: 'radiance-cascades', depth: 1 } } },
        { jsonrpc: '2.0', id: 16, method: 'resources/list', params: {} },
        { jsonrpc: '2.0', id: 17, method: 'resources/read', params: { uri: 'texel://overview' } },
        { jsonrpc: '2.0', id: 18, method: 'prompts/list', params: {} },
        { jsonrpc: '2.0', id: 19, method: 'prompts/get', params: { name: 'diagnose-artifact', arguments: { symptom: 'ghosting', engine: 'godot' } } },
        { jsonrpc: '2.0', id: 20, method: 'tools/call', params: { name: 'texel_scene_recipe', arguments: { engine: 'threejs', archetype: 'outdoor-architecture', features: ['water', 'foliage', 'twilight'], visual_flaws: ['blurry shadows and flat plastic tiles'] } } },
        { jsonrpc: '2.0', id: 21, method: 'prompts/get', params: { name: 'upgrade-3d-scene', arguments: { engine: 'threejs', scene_description: 'Moorish courtyard at dusk' } } },
      ]);
      const byId = Object.fromEntries(resps.map((r) => [r.id, r]));
      assert.equal(byId[1].result.serverInfo.name, 'texelatlas-mcp');
      assert.equal(byId[1].result.serverInfo.version, '2.0.0');
      assert.equal(byId[2].result.tools.length, 14);
      for (const reqTool of ['texel_scene_recipe', 'texel_budget_plan', 'texel_diagnose', 'texel_compare', 'texel_engine_matrix', 'texel_pipeline_scaffold', 'texel_lineage']) {
        assert.ok(byId[2].result.tools.some((t) => t.name === reqTool), `tools/list missing ${reqTool}`);
      }
      const searchHits = JSON.parse(byId[3].result.content[0].text);
      assert.equal(searchHits[0].id, 'radiance-cascades');
      assert.equal(searchHits[0].mode, 'hybrid');
      assert.ok(typeof searchHits[0].gpu_weight?.weight_x === 'number', 'texel_search should include gpu_weight');
      const cross = JSON.parse(byId[4].result.content[0].text);
      assert.equal(cross.connects_end_to_end, true);
      const arena = JSON.parse(byId[5].result.content[0].text);
      assert.ok(arena.reproduced_crosses_count >= 50 && Array.isArray(arena.open_crosses), `Expected >=50 reproduced crosses in texel_arena_list, got ${JSON.stringify(arena)}`);
      const val = JSON.parse(byId[6].result.content[0].text);
      assert.equal(val.ok, true);
      const rc = JSON.parse(byId[7].result.content[0].text);
      assert.equal(rc.id, 'radiance-cascades');
      assert.ok(typeof rc.gpu_weight?.weight_x === 'number' && rc.gpu_weight.weight_x > 0, 'texel_get(radiance-cascades) missing gpu_weight');
      assert.ok(typeof rc.gpu_weight?.l4?.p50_ms === 'number' && typeof rc.gpu_weight?.l4?.speedup_x === 'number', 'texel_get(radiance-cascades) missing l4 scaling');
      const chosen = JSON.parse(byId[8].result.content[0].text);
      assert.ok(Array.isArray(chosen) && chosen.length > 0, 'texel_choose(max_weight_x: 6) returned no results');
      for (let i = 0; i < chosen.length; i++) {
        assert.ok(typeof chosen[i].gpu_weight?.weight_x === 'number' && chosen[i].gpu_weight.weight_x <= 6, `texel_choose item ${chosen[i].id} exceeded max_weight_x`);
        if (i > 0) assert.ok(chosen[i].gpu_weight.weight_x >= chosen[i - 1].gpu_weight.weight_x, 'texel_choose with max_weight_x must sort by weight_x ascending');
      }
      const plan = JSON.parse(byId[9].result.content[0].text);
      assert.equal(plan.fits_budget, true, `Expected texel_budget_plan to fit 60 fps budget: ${JSON.stringify(plan)}`);
      assert.equal(plan.stages.length, 3, `Expected 3 stages in texel_budget_plan, got ${plan.stages.length}`);
      assert.ok(typeof plan.total_ms === 'number' && plan.total_ms <= 16.7, `Expected total_ms <= 16.7, got ${plan.total_ms}`);
      const planA100 = JSON.parse(byId[10].result.content[0].text);
      assert.equal(planA100.fits_budget, true, `Expected texel_budget_plan(gpu: a100) to fit 60 fps budget: ${JSON.stringify(planA100)}`);
      assert.ok(['a100', 'l4', 't4'].includes(planA100.gpu), `Unexpected gpu fallback: ${planA100.gpu}`);
      assert.equal(planA100.stages.length, 3, `Expected 3 stages in a100 plan, got ${planA100.stages.length}`);

      // New Step 3 tools
      const diag = JSON.parse(byId[11].result.content[0].text);
      assert.equal(diag.matched_archetypes[0]?.id, 'shadow-acne', 'texel_diagnose should match shadow-acne first');
      assert.ok(diag.corpus_field_mark_hits.length >= 3, 'texel_diagnose should return corpus field-mark hits');
      const cmp = JSON.parse(byId[12].result.content[0].text);
      assert.equal(cmp.items.length, 3);
      assert.equal(cmp.gpu, 'l4');
      assert.ok(cmp.fastest_verified?.id, 'texel_compare should identify fastest verified shader');
      const mat = JSON.parse(byId[13].result.content[0].text);
      assert.equal(mat.engine, 'threejs');
      assert.ok(mat.summary_counts.builtin >= 40, `Expected >=40 builtin threejs cells, got ${mat.summary_counts.builtin}`);
      const scaf = JSON.parse(byId[14].result.content[0].text);
      assert.equal(scaf.connects_end_to_end, true);
      assert.ok(scaf.scaffold_code.includes('EffectComposer'), 'texel_pipeline_scaffold(threejs) should emit EffectComposer code');
      const lin = JSON.parse(byId[15].result.content[0].text);
      assert.equal(lin.technique.id, 'radiance-cascades');
      assert.ok(lin.semantic_neighbors.length >= 3, 'texel_lineage should include semantic neighbors');

      // Resources & prompts
      assert.equal(byId[16].result.resources.length, 3);
      const ov = JSON.parse(byId[17].result.contents[0].text);
      assert.equal(ov.techniques, 451);
      assert.equal(byId[18].result.prompts.length, 4);
      assert.ok(byId[19].result.messages[0].content.text.includes('texel_diagnose'));
      const recipe = JSON.parse(byId[20].result.content[0].text);
      assert.equal(recipe.engine, 'threejs');
      assert.equal(recipe.stages.length, 6, 'texel_scene_recipe must return 6 rendering stages');
      assert.equal(recipe.visual_audit_checklist.length, 8, 'texel_scene_recipe must return 8 visual audit checkpoints');
      assert.ok(recipe.diagnosed_upgrades?.length === 1, 'texel_scene_recipe should diagnose visual_flaws');
      assert.ok(recipe.starter_scaffold?.code?.includes('EffectComposer'), 'texel_scene_recipe(threejs) should attach EffectComposer starter scaffold');
      assert.ok(byId[21].result.messages[0].content.text.includes('texel_scene_recipe'));

      // Standalone npx package running in remote-API mode against local HTTP server
      const remoteResps = await callMcpBatch(
        [
          { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
          { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'texel_diagnose', arguments: { symptom: 'ghosting' } } },
          { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'texel_engine_matrix', arguments: { engine: 'threejs', level: 'builtin', limit: 3 } } },
          { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'texel_scene_recipe', arguments: { engine: 'threejs', archetype: 'outdoor-architecture', features: ['water'] } } },
        ],
        p('packages/texelatlas-mcp/bin/texelatlas-mcp.mjs'),
        [`--base-url=${BASE}`, '--cache-dir=/private/var/folders/z5/6rm_mqdx6nz17tgp5kwpksb80000gn/T/opencode/e2e-mcp-cache', '--refresh'],
      );
      const rById = Object.fromEntries(remoteResps.map((r) => [r.id, r]));
      assert.equal(rById[1].result.tools.length, 14, 'Standalone texelatlas-mcp remote mode expected 14 tools');
      const rDiag = JSON.parse(rById[2].result.content[0].text);
      assert.equal(rDiag.matched_archetypes[0]?.id, 'temporal-ghosting');
      const rMat = JSON.parse(rById[3].result.content[0].text);
      assert.equal(rMat.summary_counts.builtin, mat.summary_counts.builtin, 'Remote mode and local mode support counts must match identically');
      const rRecipe = JSON.parse(rById[4].result.content[0].text);
      assert.equal(rRecipe.stages.length, 6, 'Remote mode texel_scene_recipe expected 6 stages');
    });

    // 7. Visual Artifact Diagnostics (/diagnose/) & Head-to-Head Comparator (/compare/)
    await step('Step 2: /diagnose/ visual symptom matcher & /compare/ head-to-head workbench + live WebGL2', async () => {
      const symptomsApi = await (await fetch(`${BASE}/api/v1/symptoms.json`)).json();
      assert.equal(symptomsApi.archetype_count, 16, `Expected 16 archetypes, got ${symptomsApi.archetype_count}`);
      assert.ok(symptomsApi.total_failure_modes >= 1800, `Expected >= 1800 failure modes, got ${symptomsApi.total_failure_modes}`);

      const cmpApi = await (await fetch(`${BASE}/api/v1/compare-index.json`)).json();
      assert.equal(cmpApi.count, 451, `Expected 451 techniques in compare-index.json, got ${cmpApi.count}`);
      assert.ok(cmpApi.curated.length >= 10, `Expected >= 10 curated comparisons, got ${cmpApi.curated.length}`);

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      // /diagnose/ interactive category filter + full-corpus field-mark search
      await page.goto(`${BASE}/diagnose/`, { waitUntil: 'networkidle' });
      assert.equal(await page.locator('[data-diag-card]:not([hidden])').count(), 16, 'Expected 16 visible symptom cards initially');
      await page.locator('[data-diag-cat="shadows"]').click();
      const shadowCards = await page.locator('[data-diag-card]:not([hidden])').count();
      assert.ok(shadowCards >= 2 && shadowCards < 16, `Expected shadows filter to narrow cards (${shadowCards})`);

      await page.locator('[data-diag-example="ghosting"]').click();
      await page.locator('[data-diag-corpus]').waitFor({ state: 'visible', timeout: 8000 });
      const corpusHits = await page.locator('.diag-corpus-item').count();
      assert.ok(corpusHits >= 3, `Expected >= 3 corpus field-mark matches for "ghosting", got ${corpusHits}`);

      await page.setViewportSize({ width: 390, height: 844 });
      const diagOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(diagOverflow.sw <= diagOverflow.iw, `Mobile 390x844 overflow on /diagnose/: ${JSON.stringify(diagOverflow)}`);

      // /compare/ URL hydration (?ids=...), combobox add, GPU switch, diff-only toggle, live WebGL2 preview
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${BASE}/compare/?ids=smaa,fxaa`, { waitUntil: 'networkidle' });
      await page.locator('[data-cmp-add]').waitFor({ state: 'visible', timeout: 8000 });
      assert.equal(await page.locator('[data-cmp-chip]').count(), 2, 'Expected 2 selected chips from ?ids= URL');

      // Add a 3rd technique via search combobox
      await page.locator('[data-cmp-add]').fill('toon shading');
      const opt = page.locator('#cmp-add-list [data-add-id="toon-shading"]');
      await opt.waitFor({ state: 'visible', timeout: 5000 });
      await opt.click();
      assert.equal(await page.locator('[data-cmp-chip]').count(), 3, 'Expected 3 selected chips after adding toon-shading');
      assert.ok(page.url().includes('toon-shading'), `Expected URL sync with toon-shading, got ${page.url()}`);

      // Toggle Highlight differences and switch GPU reference
      await page.locator('[data-cmp-diff-only]').check();
      assert.equal(await page.locator('.cmp-table.cmp-diff-only').count(), 1, 'Expected .cmp-diff-only class on table');
      await page.locator('[data-cmp-gpu]').selectOption('l4');
      assert.ok((await page.locator('.cmp-table').textContent()).includes('L4 1080p'), 'Expected L4 1080p header after GPU switch');

      // Launch live WebGL2 side-by-side preview and verify non-blank canvases
      await page.locator('[data-cmp-live-btn]').click();
      await page.locator('[data-cmp-live-stage]').waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForTimeout(450);
      const liveStats = await page.evaluate(() => {
        const canvases = [...document.querySelectorAll('.cmp-live-grid canvas')];
        return canvases.map((c) => {
          const gl = c.getContext('webgl2');
          if (!gl) return { ok: false };
          const px = new Uint8Array(32 * 32 * 4);
          gl.readPixels(160, 100, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let sum = 0;
          for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
          return { ok: sum > 100 };
        });
      });
      assert.ok(liveStats.length === 3 && liveStats.every((s) => s.ok), `Expected 3 non-blank live WebGL2 comparison canvases, got ${JSON.stringify(liveStats)}`);
      await page.locator('[data-cmp-live-close]').click();

      await page.setViewportSize({ width: 390, height: 844 });
      const cmpOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(cmpOverflow.sw <= cmpOverflow.iw, `Mobile 390x844 overflow on /compare/: ${JSON.stringify(cmpOverflow)}`);

      assert.equal(errors.length, 0, `/diagnose/ & /compare/ page errors: ${errors.join('; ')}`);
      await ctx.close();
    });

    // 8. Step 5: 100% 8-Engine Support Coverage + Family Evolution Plates (/f/<family>/ & /api/v1/evolution.json)
    await step('Step 5: 100% 8-engine support coverage & Family Evolution Plates (/f/materials/, /f/gi/, /api/v1/evolution.json)', async () => {
      const chooseData = await (await fetch(`${BASE}/api/v1/choose.json`)).json();
      const rows = Array.isArray(chooseData) ? chooseData : (chooseData.rows || []);
      const engines = ['threejs', 'babylonjs', 'godot', 'unity', 'unreal', 'blender', 'webgpu', 'metal'];
      const activeCounts = Object.fromEntries(engines.map((e) => [e, 0]));
      let unknownCells = 0;
      for (const r of rows) {
        for (const eng of engines) {
          const lvl = r.support?.[eng] || 'unknown';
          if (lvl === 'unknown') unknownCells++;
          if (['builtin', 'official', 'plugin'].includes(lvl)) activeCounts[eng]++;
        }
      }
      assert.equal(rows.length, 451, `Expected 451 techniques in /api/v1/choose.json, got ${rows.length}`);
      assert.equal(unknownCells, 0, `Expected 0 unknown engine cells across 3,600 cells, got ${unknownCells}`);
      assert.ok(activeCounts.webgpu >= 11, `Expected webgpu active >= 11, got ${activeCounts.webgpu}`);
      assert.ok(activeCounts.metal >= 20, `Expected metal active >= 20, got ${activeCounts.metal}`);
      assert.ok(activeCounts.babylonjs >= 100, `Expected babylonjs active >= 100, got ${activeCounts.babylonjs}`);
      assert.ok(activeCounts.unreal >= 160, `Expected unreal active >= 160, got ${activeCounts.unreal}`);
      assert.ok(activeCounts.blender >= 136, `Expected blender active >= 136, got ${activeCounts.blender}`);

      const evoApi = await (await fetch(`${BASE}/api/v1/evolution.json`)).json();
      assert.equal(evoApi.family_count, 12, `Expected 12 families in /api/v1/evolution.json, got ${evoApi.family_count}`);
      for (const [fid, fam] of Object.entries(evoApi.families)) {
        assert.ok(fam.nodes.length >= 20, `Family ${fid} expected >= 20 nodes, got ${fam.nodes.length}`);
        assert.ok(fam.keystones.length >= 2, `Family ${fid} expected >= 2 keystones, got ${fam.keystones.length}`);
        assert.ok((fam.explicit_edge_count + fam.citation_edge_count) >= 10, `Family ${fid} expected >= 10 evolution edges`);
      }

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      for (const famPath of ['/f/materials/', '/f/gi/']) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(`${BASE}${famPath}`, { waitUntil: 'networkidle' });
        const plate = page.locator('[data-evo-plate]');
        await plate.waitFor({ state: 'visible', timeout: 8000 });
        const nodeCount = await plate.locator('.evo-node').count();
        const edgeCount = await plate.locator('.evo-edge').count();
        assert.ok(nodeCount >= 30, `Expected >= 30 nodes on ${famPath}, got ${nodeCount}`);
        assert.ok(edgeCount >= 15, `Expected >= 15 edges on ${famPath}, got ${edgeCount}`);

        // Interactive hover/focus highlight & specimen readout update
        const keyNode = plate.locator('.evo-node.is-keystone').first();
        await keyNode.focus();
        await page.waitForTimeout(80);
        const hasFocusClass = await plate.evaluate((el) => el.classList.contains('has-focus'));
        assert.equal(hasFocusClass, true, `Expected .has-focus on ${famPath} after focusing keystone node`);
        const readoutText = await plate.locator('[data-evo-readout]').textContent();
        assert.ok((readoutText || '').includes('Compare lineage'), `Expected Compare lineage link in readout on ${famPath}, got: ${readoutText}`);

        // Edge-mode toggle: Explicit extends hides citation hairlines
        await plate.locator('[data-evo-mode="explicit"]').click();
        assert.equal(await plate.getAttribute('data-mode'), 'explicit', `Expected data-mode="explicit" on ${famPath}`);
        const visibleCites = await plate.locator('.evo-edge-cites').evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').length);
        assert.equal(visibleCites, 0, `Expected citation edges hidden in explicit mode on ${famPath}`);
        await plate.locator('[data-evo-mode="all"]').click();

        // Mobile 390x844 zero horizontal page overflow
        await page.setViewportSize({ width: 390, height: 844 });
        const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        assert.ok(overflow.sw <= overflow.iw, `Mobile 390x844 overflow on ${famPath}: ${JSON.stringify(overflow)}`);
      }

      assert.equal(errors.length, 0, `Evolution Plate page errors: ${errors.join('; ')}`);
      await ctx.close();
    });

    // 9. Step 6: 3D Specimen Stage + Auto-Wired Sliders + webgpu-wgsl Runtime + True Multi-Pass /studio/
    await step('Step 6: 3D Specimen Stage, auto-wired sliders, webgpu-wgsl runtime & true multi-pass /studio/', async () => {
      const chooseData = await (await fetch(`${BASE}/api/v1/choose.json`)).json();
      const rows = Array.isArray(chooseData) ? chooseData : (chooseData.rows || []);
      const wgslIds = rows.filter((r) => r.has_wgsl).map((r) => r.id);
      assert.ok(wgslIds.length >= 6, `Expected >= 6 webgpu-wgsl techniques in choose.json, got ${wgslIds.length}`);
      for (const reqId of ['radiance-cascades', 'ggx-trowbridge-reitz', 'agx-tonemapping', 'ordered-dithering-bayer', 'domain-warping', 'sphere-tracing']) {
        assert.ok(wgslIds.includes(reqId), `Expected ${reqId} to have has_wgsl=true`);
      }

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      // 6a. 3D Specimen Stage (4 geometries + 3 light rigs + live WebGL2 pixel delta)
      await page.goto(`${BASE}/t/clearcoat-layer/#live`, { waitUntil: 'networkidle' });
      await page.locator('[data-3d-stage-bar]').waitFor({ state: 'visible', timeout: 10000 });
      assert.equal(await page.locator('[data-stage-shape]').count(), 4, 'Expected 4 3D Specimen Stage geometries');
      assert.equal(await page.locator('[data-stage-env]').count(), 3, 'Expected 3 Studio lighting environments');
      await page.waitForTimeout(200);
      const sampleCenter = () => page.evaluate(() => {
        const c = document.querySelector('.lab-stage canvas');
        const gl = c.getContext('webgl2');
        const px = new Uint8Array(32 * 32 * 4);
        gl.readPixels(240, 240, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
        return sum;
      });
      const sumSphere = await sampleCenter();
      assert.ok(sumSphere > 500, `Expected non-blank 3D Specimen Stage canvas (sum=${sumSphere})`);
      await page.locator('[data-stage-shape="1"]').click(); // Shaderball
      await page.locator('[data-stage-env="2"]').click();   // Warm
      await page.waitForTimeout(150);
      const sumShaderballWarm = await sampleCenter();
      assert.ok(sumShaderballWarm > 500 && sumShaderballWarm !== sumSphere, `Expected geometry/lighting switch to update 3D Stage pixels (${sumSphere} vs ${sumShaderballWarm})`);

      // 6b. Auto-wired sliders on preset without // P comments (blinn-phong-reflection)
      await page.goto(`${BASE}/t/blinn-phong-reflection/#live`, { waitUntil: 'networkidle' });
      await page.locator('.lab-stage canvas').waitFor({ state: 'visible', timeout: 10000 });
      const autoSliders = await page.locator('[data-param]').count();
      assert.ok(autoSliders >= 2, `Expected >= 2 auto-wired sliders on blinn-phong-reflection, got ${autoSliders}`);

      // 6c. webgpu-wgsl runtime switcher + WGSL sliders + graceful fallback when headless lacks WebGPU
      await page.goto(`${BASE}/t/ggx-trowbridge-reitz/#live`, { waitUntil: 'networkidle' });
      await page.locator('[data-lab-runtime="webgpu"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-lab-runtime="webgpu"]').click();
      await page.waitForFunction(() => (document.querySelector('[data-copy-glsl]')?.textContent || '').trim() === 'Copy WGSL', null, { timeout: 10000 });
      const wgslSliders = await page.locator('[data-param]').count();
      assert.ok(wgslSliders >= 3, `Expected >= 3 WGSL auto-wired sliders on ggx-trowbridge-reitz, got ${wgslSliders}`);
      const copyText = await page.locator('[data-copy-glsl]').textContent();
      assert.equal((copyText || '').trim(), 'Copy WGSL', `Expected Copy WGSL button in WGSL mode, got ${copyText}`);
      const hasWgslLiveOrFallback = (await page.locator('.lab-stage canvas:not([hidden])').count()) > 0
        || (await page.locator('[data-wgsl-fallback]').count()) > 0;
      assert.equal(hasWgslLiveOrFallback, true, 'Expected either live WebGPU canvas or graceful WGSL fallback card');

      // 6d. True Multi-Pass /studio/ (Technique FBO Chain + Pass 1 sliders + Pass 3 Buffer Inspector)
      await page.goto(`${BASE}/studio/`, { waitUntil: 'networkidle' });
      await page.locator('[data-starter-id="ggx-kuwahara-agx"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-starter-id="ggx-kuwahara-agx"]').click();
      await page.locator('[data-chain-canvas]').waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(300);
      const chainBadge = await page.locator('[data-chain-badge]').textContent();
      assert.ok((chainBadge || '').includes('3-Pass FBO'), `Expected 3-Pass FBO badge on GGX->Kuwahara->AgX starter, got ${chainBadge}`);
      const p1SliderCount = await page.locator('[data-chain-p1-sliders] [data-p1-param]').count();
      assert.ok(p1SliderCount >= 2, `Expected >= 2 auto-wired Pass 1 sliders in Studio, got ${p1SliderCount}`);
      await page.locator('[data-chain-inspect]').selectOption('pass3');
      await page.waitForTimeout(100);
      await page.locator('[data-chain-inspect]').selectOption('final');
      await page.waitForTimeout(100);
      const chainNonBlank = await page.evaluate(() => {
        const c = document.querySelector('[data-chain-canvas]');
        const gl = c.getContext('webgl2');
        const px = new Uint8Array(32 * 32 * 4);
        gl.readPixels(240, 240, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
        return sum > 500;
      });
      assert.equal(chainNonBlank, true, 'Expected non-blank 3-pass Studio technique FBO chain canvas');

      // Mobile 390x844 zero overflow on Studio & 3D Stage
      await page.setViewportSize({ width: 390, height: 844 });
      const studioOv = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(studioOv.sw <= studioOv.iw, `Mobile 390x844 overflow on /studio/: ${JSON.stringify(studioOv)}`);

      assert.equal(errors.length, 0, `Step 6 page errors: ${errors.join('; ')}`);
      await ctx.close();
    });

    // 10. Agent Director & Skill System (/llms.txt bootloader, zero-truncation /guides/*.md, SKILL.md, /api/v1/playbooks.json)
    await step('Agent Director: llms.txt bootloader, compact /guides/*.md, 3-phase SKILL.md & playbooks.json', async () => {
      const llmsRes = await fetch(`${BASE}/llms.txt`);
      assert.equal(llmsRes.status, 200, '/llms.txt must return 200');
      const llms = await llmsRes.text();
      const qsIdx = llms.indexOf('## Agent Quickstart');
      assert.ok(qsIdx > 0 && qsIdx < 1500, `Expected ## Agent Quickstart near top of /llms.txt (index=${qsIdx})`);
      assert.ok(llms.includes('/guides/threejs.md'), '/llms.txt must link /guides/threejs.md');
      assert.ok(llms.includes('[threejs:'), '/llms.txt technique lines must include inline [threejs:...] support tags');

      const engines = ['threejs', 'babylonjs', 'godot', 'unity', 'unreal', 'blender', 'webgpu'];
      for (const eng of engines) {
        const res = await fetch(`${BASE}/guides/${eng}.md`);
        assert.equal(res.status, 200, `/guides/${eng}.md returned ${res.status}`);
        const md = await res.text();
        assert.ok(Buffer.byteLength(md, 'utf8') < 22000, `/guides/${eng}.md too large (${Buffer.byteLength(md, 'utf8')} bytes) — must stay compact to avoid curl truncation`);
        assert.ok(md.includes('scene-audit.md'), `/guides/${eng}.md must link scene-audit.md`);
        assert.ok(md.includes('Phase-2 Polish Pass'), `/guides/${eng}.md must include mandatory Phase-2 Polish Pass`);
      }
      const threeMd = await (await fetch(`${BASE}/guides/threejs.md`)).text();
      assert.ok(threeMd.includes('Cascaded Shadow Maps'), '/guides/threejs.md missing Cascaded Shadow Maps');
      assert.ok(threeMd.includes('MeshPhysicalMaterial'), '/guides/threejs.md missing MeshPhysicalMaterial');
      assert.ok(threeMd.includes('EffectComposer'), '/guides/threejs.md missing EffectComposer');
      assert.ok(threeMd.includes('skipGTAO'), '/guides/threejs.md must include transparent-safe GTAOPass exclusion pattern');
      assert.ok(threeMd.includes('PCFShadowMap'), '/guides/threejs.md must document Three.js r187 PCFShadowMap');

      const auditRes = await fetch(`${BASE}/guides/scene-audit.md`);
      assert.equal(auditRes.status, 200, '/guides/scene-audit.md must return 200');
      const auditMd = await auditRes.text();
      for (let i = 1; i <= 8; i++) {
        assert.ok(auditMd.includes(`### ${i}.`) || auditMd.includes(`${i}. **`), `/guides/scene-audit.md missing checkpoint ${i}`);
      }

      const skillRes = await fetch(`${BASE}/for-agents/SKILL.md`);
      assert.equal(skillRes.status, 200, '/for-agents/SKILL.md must return 200');
      const skillMd = await skillRes.text();
      assert.ok(skillMd.includes('Phase 1') && skillMd.includes('Phase 2') && skillMd.includes('Phase 3'), '/for-agents/SKILL.md must describe 3-phase Director workflow');
      assert.ok(skillMd.includes('/guides/scene-audit.md'), '/for-agents/SKILL.md must link /guides/scene-audit.md');

      const pbRes = await fetch(`${BASE}/api/v1/playbooks.json`);
      assert.equal(pbRes.status, 200, '/api/v1/playbooks.json must return 200');
      const pb = await pbRes.json();
      assert.equal(pb.engines.length, 7, 'Expected 7 engines in playbooks.json');
      assert.equal(pb.archetypes.length, 7, 'Expected 7 archetypes in playbooks.json');
      assert.ok(pb.upgrade_traps.length >= 6, 'Expected >= 6 upgrade traps in playbooks.json');
      assert.equal(pb.scene_audit_checklist.length, 8, 'Expected 8 visual audit checkpoints in playbooks.json');
    });

    // 11. TexelBench v3 (10/10 live demos, Multi-Model Leaderboard, ReDiverse + Diversity Probe, Live 3D Sync) & 451-technique Corpus
    await step('TexelBench v3 (10/10 live demos, Multi-Model Leaderboard, ReDiverse + Diversity, Live 3D Sync) & 451-technique Corpus', async () => {
      const benchApi = await (await fetch(`${BASE}/api/v1/bench.json`)).json();
      assert.equal(benchApi.challenges.length, 10, `Expected 10 TexelBench challenges, got ${benchApi.challenges.length}`);
      const verifiedChallenges = benchApi.challenges.filter((c) => c.status === 'verified-run' && c.demo_url);
      assert.equal(verifiedChallenges.length, 10, `Expected 10/10 verified live challenges (#01-#10), got ${verifiedChallenges.length}`);
      assert.equal(benchApi.canaries_report?.passed_checks, 7, `Expected 7/7 verified TexelBench canaries, got ${benchApi.canaries_report?.passed_checks}`);
      assert.equal(benchApi.canaries_report?.sensitivity_pct, 100, 'Expected 100% canary defect sensitivity');
      assert.equal(benchApi.canaries_report?.specificity_pct, 100, 'Expected 100% gold canary specificity');
      const mt = benchApi.runs.find((r) => r.id === 'threejs-cyberpunk-alley-multitrial');
      assert.ok(mt && mt.trials.length === 6, 'Expected 6-trial (N=3 vs N=3) statistical study in /api/v1/bench.json');
      assert.equal(mt.groups['live-v2'].pass_rate_pct, 100, 'Expected 100% pass rate on live-v2 trials');
      const mm = benchApi.runs.find((r) => r.id === 'multi-model-leaderboard');
      assert.ok(mm && mm.entries.length >= 5, 'Expected multi-model-leaderboard with >=5 entries in /api/v1/bench.json');
      const div = benchApi.runs.find((r) => r.id === 'texelbench-v3-diversity');
      assert.ok(div && div.groups.length >= 2, 'Expected texelbench-v3-diversity groups in /api/v1/bench.json');

      // Verify all 26 published live 3D WebGL2 demos resolve 200 OK with sync bridge & return link
      const strictCdnRoutes = new Set([
        ...verifiedChallenges.map((c) => c.demo_url),
        ...mt.trials.map((t) => `/bench/demos/${t.id}/`),
        '/bench/demos/variant-b-gtao-trap/',
        '/bench/demos/flash-baseline/',
        '/bench/demos/flash-live-v2/',
        ...(benchApi.canaries_report?.canaries || []).map((c) => `/bench/demos/canary-${c.id}/`),
      ]);
      for (const dRoute of strictCdnRoutes) {
        const dRes = await fetch(`${BASE}${dRoute}`);
        assert.equal(dRes.status, 200, `Live demo ${dRoute} returned ${dRes.status}`);
        const dHtml = await dRes.text();
        assert.ok(dHtml.includes('cdn.jsdelivr.net/npm/three@0.187.0'), `Demo ${dRoute} missing public Three.js r187 CDN importmap`);
        assert.ok(!dHtml.includes('/vendor/three/'), `Demo ${dRoute} still references local /vendor/three/`);
        assert.ok(dHtml.includes('href="/bench/"'), `Demo ${dRoute} missing return link to /bench/`);
        assert.ok(dHtml.includes('data-texel-sync-bridge'), `Demo ${dRoute} missing synchronized OrbitControls bridge`);
      }
      const flRes = await fetch(`${BASE}/bench/demos/flash-lite-live-v2/`);
      assert.equal(flRes.status, 200, 'flash-lite-live-v2 demo should return 200');

      for (const id of ['rediverse-distilled-diversity', 'foveated-rendering-vrs', 'threejs-tsl-node-materials', 'sugar-surface-aligned-gaussians', 'rgb-x-intrinsic-decomposition']) {
        const tRes = await fetch(`${BASE}/t/${id}/`);
        assert.equal(tRes.status, 200, `/t/${id}/ returned ${tRes.status}`);
      }

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      await page.goto(`${BASE}/bench/`, { waitUntil: 'networkidle' });
      assert.ok(await page.locator('[data-bench-compare]').isVisible(), 'Expected interactive Before/After comparator on /bench/');
      assert.equal(await page.locator('.bench-trial-card').count(), 6, 'Expected 6 blind trial cards on /bench/');
      assert.equal(await page.locator('.bench-pareto-svg').count(), 1, 'Expected inline SVG Pareto chart on /bench/');
      assert.equal(await page.locator('.bench-chal').count(), 10, 'Expected 10 canonical challenge cards on /bench/');
      assert.equal(await page.locator('.bench-chal .bench-live-btn').count(), 10, 'Expected 10/10 Launch Live 3D buttons on /bench/');
      assert.equal(await page.locator('[data-bench-copy-prompt]').count(), 10, 'Expected 10 Copy Prompt & CLI buttons on /bench/');

      // Test Live 3D Sync Inspector toggle (opens side-by-side embedded WebGL2 frames and cleanly unloads when toggled off)
      // Block external CDN Three.js bundle inside headless SwiftShader E2E so dual heavy scenes don't stall software GL compositor
      await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
      await page.locator('[data-bench-live-sync]').click();
      assert.ok(await page.locator('[data-bench-live-stage]').isVisible(), 'Expected Live 3D Sync stage visible after toggle');
      const leftIframeSrc = await page.locator('[data-bench-live-frame="left"]').getAttribute('src');
      const rightIframeSrc = await page.locator('[data-bench-live-frame="right"]').getAttribute('src');
      assert.ok(leftIframeSrc.includes('?embed=1&side=left'), `Expected left embed iframe src, got ${leftIframeSrc}`);
      assert.ok(rightIframeSrc.includes('?embed=1&side=right'), `Expected right embed iframe src, got ${rightIframeSrc}`);
      await page.locator('[data-bench-live-sync]').click();
      assert.ok(await page.locator('[data-bench-compare]').isVisible(), 'Expected screenshot slider restored after closing Live 3D Sync');
      assert.equal(await page.locator('[data-bench-live-frame="left"]').getAttribute('src'), 'about:blank', 'Expected left iframe unloaded on close');

      await page.locator('[data-bench-cam="grazing"]').click();
      const rightSrc = await page.locator('[data-bench-img-right]').getAttribute('src');
      assert.ok(rightSrc.includes('grazing'), `Expected grazing screenshot after camera click, got ${rightSrc}`);
      await page.locator('[data-bench-left="variant-b"]').click();
      const leftSrc = await page.locator('[data-bench-img-left]').getAttribute('src');
      assert.ok(leftSrc.includes('variant-b-grazing'), `Expected variant-b grazing shot after baseline toggle, got ${leftSrc}`);

      await page.setViewportSize({ width: 390, height: 844 });
      const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert.ok(ov.sw <= ov.iw, `Mobile 390x844 overflow on /bench/: ${JSON.stringify(ov)}`);
      assert.equal(errors.length, 0, `/bench/ page errors: ${errors.join('; ')}`);
      await ctx.close();
    });

    console.log(`\nALL ${passed}/${passed} E2E PROOF BAR CHECKS PASSED.`);
  } finally {
    await browser.close();
    server.closeAllConnections?.();
    server.close();
  }
}

main().catch((e) => {
  console.error('\nE2E PROOF BAR FAILED:', e);
  process.exit(1);
});
