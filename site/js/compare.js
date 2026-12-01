// compare.js: Head-to-head 3D technique comparator with synchronized WebGL2 shader previews.
// Progressive enhancement on top of the static default comparison rendered by scripts/lib/pages.mjs.

import { synthMaterialGlsl, synthTonemapGlsl } from './specimen-lab.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ENGINES = [
  ['threejs', 'three.js'], ['babylonjs', 'Babylon.js'], ['godot', 'Godot'], ['unity', 'Unity'],
  ['unreal', 'Unreal'], ['blender', 'Blender'], ['webgpu', 'WebGPU'], ['metal', 'Metal'],
];
const LEVEL = {
  builtin: ['m-builtin', 'Built in'], official: ['m-official', 'Official add-on'], plugin: ['m-plugin', 'Plugin'],
  none: ['m-none', 'None found'], 'n/a': ['m-na', 'Not applicable'], unknown: ['m-unknown', 'Not researched'],
};
const STAGE = {
  geometry: 'Geometry', material: 'Material', lighting: 'Lighting', visibility: 'Visibility',
  volume: 'Volume', post: 'Post', simulation: 'Simulation', procedural: 'Procedural',
  capture: 'Capture', generation: 'Generation', performance: 'Performance',
};
const REALTIME = { realtime: 'Real-time', interactive: 'Interactive', offline: 'Offline' };
const COST = { cheap: 'Cheap (≪1 ms)', medium: 'Medium (1–4 ms)', heavy: 'Heavy (>4 ms)', offline: 'Offline' };
const SHORT = {
  gi: 'Light & GI', visibility: 'Shadows & AO', materials: 'Materials', npr: 'Stylized',
  geometry: 'Geometry & SDF', procgen: 'Procedural', volumes: 'Volumes & sky',
  simulation: 'Simulation', capture: 'Capture & splats', genai: 'Generative 3D',
  post: 'Post & color', performance: 'Performance',
};
const FID_SHORT = {
  'faithful-pass': 'Faithful pass',
  'reduced-sandbox': 'Reduced sandbox',
  'conceptual-diagram': 'Visual diagram',
  'parameter-only': 'Parameters only',
  none: 'No live shader',
};

const fmtWeight = (w) => {
  if (w == null || !Number.isFinite(w)) return '—';
  return w >= 100 ? Math.round(w).toLocaleString('en-US') : w >= 10 ? w.toFixed(1) : w.toFixed(2);
};

const markSvg = (id, label) => `<svg class="mark" role="img" aria-label="${esc(label)}"><use href="#${id}"/></svg>`;

function compileGl2(gl, fragBody) {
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

function gpuMetricOf(item, gpu) {
  if (!item.gpu_weight) return null;
  if (gpu === 'l4' && item.gpu_weight.l4) return { weight_x: item.gpu_weight.l4.weight_x, p50_ms: item.gpu_weight.l4.p50_ms, label: 'L4' };
  if (gpu === 'a100' && item.gpu_weight.a100) return { weight_x: item.gpu_weight.a100.weight_x, p50_ms: item.gpu_weight.a100.p50_ms, label: 'A100' };
  if (gpu !== 't4') return null;
  return { weight_x: item.gpu_weight.weight_x, p50_ms: item.gpu_weight.p50_ms, label: 'T4' };
}

async function initCompare() {
  const resultsEl = document.querySelector('[data-cmp-results]');
  if (!resultsEl) return;

  const chipsEl = document.querySelector('[data-cmp-chips]');
  const addWrap = document.querySelector('[data-cmp-add-wrap]');
  const addInput = document.querySelector('[data-cmp-add]');
  const addList = document.getElementById('cmp-add-list');
  const actionsEl = document.querySelector('[data-cmp-actions]');
  const diffCheckbox = document.querySelector('[data-cmp-diff-only]');
  const gpuSelect = document.querySelector('[data-cmp-gpu]');
  const liveBtn = document.querySelector('[data-cmp-live-btn]');
  const copyBtn = document.querySelector('[data-cmp-copy]');
  const studioLink = document.querySelector('[data-cmp-studio]');
  const presetLinks = [...document.querySelectorAll('[data-cmp-preset]')];

  const liveStage = document.querySelector('[data-cmp-live-stage]');
  const liveGrid = document.querySelector('[data-cmp-live-grid]');
  const livePauseBtn = document.querySelector('[data-cmp-live-pause]');
  const liveCloseBtn = document.querySelector('[data-cmp-live-close]');

  let indexData = null;
  try {
    const res = await fetch('/api/v1/compare-index.json');
    if (!res.ok) return;
    indexData = await res.json();
  } catch {
    return;
  }
  if (!indexData?.items?.length) return;

  const byId = new Map(indexData.items.map((x) => [x.id, x]));
  const techCache = new Map();

  let selectedIds = [];
  let diffOnly = false;
  let activeGpu = 't4';
  let liveOpen = false;
  let livePaused = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let liveRunners = [];
  let liveRaf = 0;
  let liveStart = 0;
  let liveElapsed = 0;
  let liveVisible = true;
  let liveObs = null;

  function parseInitialIds() {
    const params = new URLSearchParams(location.search);
    const raw = params.get('t') || params.get('ids') || '';
    const parsed = raw.split(',').map((s) => s.trim()).filter((id) => byId.has(id));
    const uniq = [...new Set(parsed)].slice(0, 4);
    if (uniq.length >= 1) return uniq;
    return (indexData.curated?.[0]?.ids || indexData.items.slice(0, 3).map((x) => x.id)).slice(0, 4);
  }

  function stopLive() {
    if (liveRaf) {
      cancelAnimationFrame(liveRaf);
      liveRaf = 0;
    }
    if (liveObs) {
      liveObs.disconnect();
      liveObs = null;
    }
    for (const r of liveRunners) {
      try {
        r.gl.deleteProgram(r.prog);
        r.gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch { /* ignore */ }
    }
    liveRunners = [];
  }

  function closeLive() {
    stopLive();
    liveOpen = false;
    if (liveStage) liveStage.hidden = true;
    if (liveGrid) liveGrid.innerHTML = '';
    if (liveBtn) liveBtn.textContent = 'Run live WebGL2 preview';
  }

  function renderLiveFrame(tSec) {
    for (const r of liveRunners) {
      const { gl, prog, uRes, uTime, uMouse, uSplit, w, h } = r;
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog);
      if (uRes) gl.uniform3f(uRes, w, h, 1);
      if (uTime) gl.uniform1f(uTime, tSec);
      if (uMouse) gl.uniform4f(uMouse, 0, 0, 0, 0);
      if (uSplit) gl.uniform1f(uSplit, 0.5);
      const uCam = gl.getUniformLocation(prog, 'uStageCam');
      if (uCam) gl.uniform4f(uCam, 0.35, 0.22, 2.65, 0);
      const uMeta = gl.getUniformLocation(prog, 'uStageMeta');
      if (uMeta) gl.uniform4f(uMeta, 0, 0, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  function scheduleLiveTick() {
    if (!liveOpen || livePaused || !liveVisible || document.hidden || !liveRunners.length) return;
    liveStart = performance.now() - liveElapsed * 1000;
    let lastDraw = 0;
    let minGapMs = 0;
    const step = (now) => {
      if (!liveOpen || livePaused || !liveVisible || document.hidden) {
        liveRaf = 0;
        return;
      }
      if (now - lastDraw >= minGapMs) {
        const t0 = performance.now();
        liveElapsed = (now - liveStart) / 1000;
        renderLiveFrame(liveElapsed);
        const drawMs = performance.now() - t0;
        // Keep browser UI responsive on heavy shaders or software GPUs
        minGapMs = drawMs > 30 ? Math.min(250, drawMs * 2.5) : 0;
        lastDraw = now;
      }
      liveRaf = requestAnimationFrame(step);
    };
    liveRaf = requestAnimationFrame(step);
  }

  async function fetchTechFull(id) {
    if (techCache.has(id)) return techCache.get(id);
    const res = await fetch(`/api/v1/t/${encodeURIComponent(id)}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    techCache.set(id, data);
    return data;
  }

  async function openLive() {
    if (!liveStage || !liveGrid) return;
    stopLive();
    liveOpen = true;
    liveStage.hidden = false;
    if (liveBtn) liveBtn.textContent = 'Live preview active';
    if (livePauseBtn) livePauseBtn.textContent = livePaused ? 'Play' : 'Pause';

    const items = selectedIds.map((id) => byId.get(id)).filter(Boolean);
    liveGrid.style.setProperty('--cmp-n', String(items.length));
    liveGrid.innerHTML = items.map((x) => `
      <div class="cmp-live-tile" data-live-id="${esc(x.id)}">
        <div class="cmp-live-canvas-wrap">
          ${x.live_preset_id
            ? `<canvas width="360" height="240" aria-label="Live WebGL2 preview of ${esc(x.title)}"></canvas>`
            : x.specimen_image
              ? `<img src="${esc(x.specimen_image)}" alt="Static specimen of ${esc(x.title)}" width="360" height="240">`
              : `<div class="cmp-live-fallback">No WebGL2 shader</div>`}
        </div>
        <div class="cmp-live-cap">
          <strong>${esc(x.title)}</strong>
          <span class="bench-fid bench-fid-${esc(x.execution_fidelity)}">${esc(FID_SHORT[x.execution_fidelity] || x.fidelity_label)}</span>
        </div>
      </div>`).join('');

    const fulls = await Promise.all(items.map((x) => (x.live_preset_id ? fetchTechFull(x.id).catch(() => null) : Promise.resolve(null))));
    if (!liveOpen) return;

    items.forEach((x, idx) => {
      const tile = liveGrid.querySelector(`[data-live-id="${CSS.escape(x.id)}"]`);
      const canvas = tile?.querySelector('canvas');
      const full = fulls[idx];
      if (!canvas || !full) return;

      const pr = (full.presets || []).find((p) => p.id === x.live_preset_id) || (full.presets || [])[0];
      if (!pr) return;

      let frag = '';
      if (pr.runtime === 'glsl-fragment' && pr.code) frag = pr.code;
      else if (pr.runtime === 'three-material') frag = synthMaterialGlsl(pr.params || {});
      else if (pr.runtime === 'three-tonemap') frag = synthTonemapGlsl(pr.params || {});
      if (!frag) return;

      const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
      if (!gl) {
        tile.querySelector('.cmp-live-canvas-wrap').innerHTML = x.specimen_image
          ? `<img src="${esc(x.specimen_image)}" alt="Static fallback of ${esc(x.title)}">`
          : `<div class="cmp-live-fallback">WebGL2 unavailable</div>`;
        return;
      }

      try {
        const prog = compileGl2(gl, frag);
        liveRunners.push({
          gl,
          prog,
          uRes: gl.getUniformLocation(prog, 'iResolution'),
          uTime: gl.getUniformLocation(prog, 'iTime'),
          uMouse: gl.getUniformLocation(prog, 'iMouse'),
          uSplit: gl.getUniformLocation(prog, 'uSplit'),
          w: canvas.width,
          h: canvas.height,
        });
      } catch {
        tile.querySelector('.cmp-live-canvas-wrap').innerHTML = x.specimen_image
          ? `<img src="${esc(x.specimen_image)}" alt="Static fallback of ${esc(x.title)}">`
          : `<div class="cmp-live-fallback">Shader compile fallback</div>`;
      }
    });

    if (liveRunners.length) {
      liveElapsed = 1.25;
      renderLiveFrame(liveElapsed);
      if ('IntersectionObserver' in window) {
        liveObs = new IntersectionObserver((entries) => {
          liveVisible = entries.some((e) => e.isIntersecting);
          if (liveVisible) scheduleLiveTick();
        }, { threshold: 0.05 });
        liveObs.observe(liveStage);
      }
      scheduleLiveTick();
    }
  }

  function syncUrl() {
    const qs = selectedIds.length ? `?t=${encodeURIComponent(selectedIds.join(','))}` : '';
    history.replaceState(null, '', `${location.pathname}${qs}`);
  }

  function renderTable() {
    const items = selectedIds.map((id) => byId.get(id)).filter(Boolean);
    if (!items.length) {
      resultsEl.innerHTML = `<p class="cmp-empty">Pick 2 to 4 techniques above or select a canonical matchup.</p>`;
      return;
    }

    const gpuLabel = activeGpu === 'l4' ? 'L4 1080p' : activeGpu === 'a100' ? 'A100 1080p' : 'T4 1080p';
    const eligibleWeights = items.map((x) => {
      if (!x.benchmark_eligible) return 0;
      const m = gpuMetricOf(x, activeGpu);
      return m ? m.weight_x : 0;
    });
    const maxW = Math.max(1, ...eligibleWeights);

    const colHeads = items.map((x) => {
      const img = x.specimen_image
        ? `<img src="${esc(x.specimen_image)}" alt="${x.specimen_kind === 'render' ? `Specimen render of ${esc(x.title)}` : `Illustration of ${esc(x.title)}`}" width="160" height="160" loading="lazy">`
        : `<div class="cmp-thumb-empty" aria-hidden="true">${esc(SHORT[x.domain] || x.domain)}</div>`;
      return `<th scope="col" class="cmp-col-head" style="--fam:var(--c-${esc(x.domain)})">
        <div class="cmp-card-top">
          <a class="cmp-thumb" href="/t/${esc(x.id)}/">${img}</a>
          <div class="cmp-card-meta">
            <span class="cmp-fam"><span class="fam-dot" aria-hidden="true"></span>${esc(SHORT[x.domain] || x.domain_title)}</span>
            <a class="cmp-title" href="/t/${esc(x.id)}/">${esc(x.title)}</a>
            ${x.authority ? `<span class="cmp-auth">${esc(x.authority)}</span>` : ''}
          </div>
        </div>
      </th>`;
    }).join('');

    const allSame = (vals) => vals.length > 1 && vals.every((v) => v === vals[0]);
    const row = (label, cells, { diff = true, rowClass = '' } = {}) =>
      `<tr class="${esc(rowClass)}" data-cmp-diff="${diff ? '1' : '0'}"><th scope="row">${label}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;

    const stageVals = items.map((x) => `${STAGE[x.stage] || x.stage} · ${REALTIME[x.realtime] || x.realtime}`);
    const costVals = items.map((x) => x.cost ? (COST[x.cost] || x.cost) : '—');
    const fidVals = items.map((x) => x.execution_fidelity);

    const gpuCells = items.map((x) => {
      if (!x.gpu_weight) return '<span class="cmp-muted">Not benchmarked</span>';
      if (!x.benchmark_eligible) {
        return `<span class="cmp-fid-note">Visual diagram (${fmtWeight(x.gpu_weight.weight_x)}× proxy — excluded from shader ranking)</span>`;
      }
      const m = gpuMetricOf(x, activeGpu);
      if (!m) {
        return `<span class="cmp-muted">Not measured on ${activeGpu.toUpperCase()} (T4: ${fmtWeight(x.gpu_weight.weight_x)}×)</span>`;
      }
      const pct = Math.max(6, Math.min(100, Math.round((m.weight_x / maxW) * 100)));
      const alts = [
        activeGpu !== 't4' ? `T4 ${fmtWeight(x.gpu_weight.weight_x)}×` : '',
        activeGpu !== 'l4' && x.gpu_weight.l4 ? `L4 ${fmtWeight(x.gpu_weight.l4.weight_x)}×` : '',
        activeGpu !== 'a100' && x.gpu_weight.a100 ? `A100 ${fmtWeight(x.gpu_weight.a100.weight_x)}×` : '',
      ].filter(Boolean).join(' · ');
      return `<div class="cmp-wt-cell">
        <strong>${fmtWeight(m.weight_x)}×</strong>
        <span class="cmp-tier">${esc(x.gpu_weight.tier)}</span>
        <span class="cmp-ms">${m.p50_ms.toFixed(2)} ms p50</span>
        <span class="cmp-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
        ${alts ? `<span class="cmp-gpu-alt">${esc(alts)}</span>` : ''}
      </div>`;
    });

    const engineRows = ENGINES.map(([engKey, engLabel]) => {
      const lvls = items.map((x) => x.support?.[engKey]?.level || 'unknown');
      const cells = items.map((x) => {
        const s = x.support?.[engKey] || { level: 'unknown', how: null };
        const lv = LEVEL[s.level] || LEVEL.unknown;
        return `<div class="cmp-eng-cell lvl-${s.level === 'n/a' ? 'none' : esc(s.level)}">${markSvg(lv[0], lv[1])}<span>${esc(lv[1])}</span>${s.how ? `<code class="cmp-how">${esc(s.how)}</code>` : ''}</div>`;
      });
      return row(esc(engLabel), cells, { diff: !allSame(lvls), rowClass: 'cmp-eng-row' });
    }).join('\n');

    const lineageCells = items.map((x) => {
      const parts = [];
      if (x.extends?.length) parts.push(`Extends: ${x.extends.slice(0, 2).map((id) => `<a href="/t/${esc(id)}/">${esc(byId.get(id)?.title || id)}</a>`).join(', ')}`);
      if (x.supersedes?.length) parts.push(`Supersedes: ${x.supersedes.slice(0, 2).map((id) => `<a href="/t/${esc(id)}/">${esc(byId.get(id)?.title || id)}</a>`).join(', ')}`);
      if (x.combines_with?.length) parts.push(`Pairs with: ${x.combines_with.slice(0, 2).map((id) => `<a href="/t/${esc(id)}/">${esc(byId.get(id)?.title || id)}</a>`).join(', ')}`);
      return parts.length ? `<div class="cmp-lineage">${parts.map((p) => `<p>${p}</p>`).join('')}</div>` : '<span class="cmp-muted">—</span>';
    });

    const links = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        const shared = (items[i].outputs || []).filter((o) => (items[j].inputs || []).includes(o));
        if (shared.length) links.push(`${items[i].title} → ${items[j].title} (${shared.slice(0, 2).join(', ')})`);
      }
    }

    resultsEl.innerHTML = `<div class="cmp-table-wrap">
      <table class="cmp-table${diffOnly ? ' cmp-diff-only' : ''}">
        <thead>
          <tr><th scope="col" class="cmp-corner">Attribute</th>${colHeads}</tr>
        </thead>
        <tbody>
          ${row('Summary', items.map((x) => `<p class="cmp-text">${esc(x.summary)}</p>`), { diff: true })}
          ${row('Stage &amp; speed', stageVals.map((v) => esc(v)), { diff: !allSame(stageVals) })}
          ${row('Execution fidelity', items.map((x) => `<span class="bench-fid bench-fid-${esc(x.execution_fidelity)}">${esc(FID_SHORT[x.execution_fidelity] || x.fidelity_label)}</span>`), { diff: !allSame(fidVals) })}
          ${row(`Measured GPU weight <small>(${gpuLabel})</small>`, gpuCells, { diff: true })}
          ${row('Estimated cost', items.map((x) => `<strong>${esc(x.cost ? (COST[x.cost] || x.cost) : '—')}</strong>${x.cost_notes ? `<p class="cmp-subtext">${esc(x.cost_notes)}</p>` : ''}`), { diff: !allSame(costVals) })}
          ${row('When to choose', items.map((x) => `<p class="cmp-text">${esc(x.when_to_use || '—')}</p>`), { diff: true })}
          ${row('Inputs', items.map((x) => x.inputs?.length ? `<div class="cmp-io">${x.inputs.map((i) => `<code>${esc(i)}</code>`).join(' ')}</div>` : '<span class="cmp-muted">—</span>'), { diff: true })}
          ${row('Outputs', items.map((x) => x.outputs?.length ? `<div class="cmp-io">${x.outputs.map((o) => `<code>${esc(o)}</code>`).join(' ')}</div>` : '<span class="cmp-muted">—</span>'), { diff: true })}
          ${row('Field marks <small>(failure modes)</small>', items.map((x) => x.failure_modes?.length ? `<ul class="cmp-marks">${x.failure_modes.slice(0, 3).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : '<span class="cmp-muted">—</span>'), { diff: true })}
          ${row('Lineage &amp; pairings', lineageCells, { diff: true })}
          <tr class="cmp-group-row"><th scope="colgroup" colspan="${items.length + 1}">Engine &amp; API support</th></tr>
          ${engineRows}
        </tbody>
      </table>
    </div>
    ${links.length ? `<div class="cmp-compat"><strong>Pipeline compatibility detected:</strong> ${esc(links.slice(0, 4).join(' · '))}</div>` : ''}`;
  }

  function renderChipsAndControls() {
    const items = selectedIds.map((id) => byId.get(id)).filter(Boolean);
    if (chipsEl) {
      chipsEl.innerHTML = items.map((x) => `<span class="cmp-chip" style="--fam:var(--c-${esc(x.domain)})" data-cmp-chip="${esc(x.id)}">
        <span class="fam-dot" aria-hidden="true"></span>
        <span>${esc(x.title)}</span>
        ${items.length > 1 ? `<button type="button" class="cmp-chip-rm" data-cmp-rm="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">×</button>` : ''}
      </span>`).join('');
    }

    if (addInput) {
      addInput.disabled = selectedIds.length >= 4;
      addInput.placeholder = selectedIds.length >= 4 ? 'Max 4 techniques selected' : 'Add technique (up to 4)…';
    }

    const hasLive = items.some((x) => x.live_preset_id);
    if (liveBtn) {
      liveBtn.disabled = !hasLive;
      liveBtn.textContent = liveOpen ? 'Live preview active' : hasLive ? 'Run live WebGL2 preview' : 'No WebGL2 presets selected';
    }

    if (studioLink) {
      studioLink.href = `/studio/#nodes=${encodeURIComponent(selectedIds.join(','))}`;
    }

    const activeKey = selectedIds.join(',');
    for (const a of presetLinks) {
      a.classList.toggle('active', a.dataset.cmpPreset === activeKey);
    }
  }

  function updateAll({ refreshLive = true } = {}) {
    syncUrl();
    renderChipsAndControls();
    renderTable();
    if (refreshLive && liveOpen) {
      const items = selectedIds.map((id) => byId.get(id)).filter(Boolean);
      if (items.some((x) => x.live_preset_id)) openLive();
      else closeLive();
    }
  }

  // Reveal progressive-enhancement controls
  if (addWrap) addWrap.hidden = false;
  if (actionsEl) actionsEl.hidden = false;

  // Chip removal
  if (chipsEl) {
    chipsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cmp-rm]');
      if (!btn) return;
      const id = btn.dataset.cmpRm;
      selectedIds = selectedIds.filter((x) => x !== id);
      updateAll();
    });
  }

  // Curated matchup clicks (SPA-instant without page reload)
  for (const a of presetLinks) {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const ids = (a.dataset.cmpPreset || '').split(',').filter((id) => byId.has(id)).slice(0, 4);
      if (ids.length) {
        selectedIds = ids;
        updateAll();
      }
    });
  }

  // Search-to-add combobox
  let comboMatches = [];
  let comboIdx = -1;

  function closeCombo() {
    if (!addList || !addInput) return;
    addList.hidden = true;
    addInput.setAttribute('aria-expanded', 'false');
    comboIdx = -1;
  }

  function renderCombo(q) {
    if (!addList || !addInput) return;
    const low = q.trim().toLowerCase();
    if (!low) {
      closeCombo();
      return;
    }
    const selSet = new Set(selectedIds);
    const tokens = low.split(/\s+/).filter(Boolean);
    comboMatches = indexData.items
      .filter((x) => {
        if (selSet.has(x.id)) return false;
        const hay = `${x.title} ${x.id.replace(/-/g, ' ')} ${x.domain_title || ''}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .sort((a, b) => Number(!a.title.toLowerCase().startsWith(tokens[0])) - Number(!b.title.toLowerCase().startsWith(tokens[0])) || a.title.localeCompare(b.title))
      .slice(0, 8);

    if (!comboMatches.length) {
      addList.innerHTML = `<div class="cmp-add-empty">No matching techniques</div>`;
      addList.hidden = false;
      addInput.setAttribute('aria-expanded', 'true');
      return;
    }

    comboIdx = 0;
    addList.innerHTML = comboMatches.map((x, idx) => `
      <button type="button" role="option" class="cmp-add-opt${idx === 0 ? ' active' : ''}" data-add-id="${esc(x.id)}" aria-selected="${idx === 0 ? 'true' : 'false'}">
        <span class="cmp-add-title">${esc(x.title)}</span>
        <span class="cmp-add-meta">${esc(SHORT[x.domain] || x.domain)}${x.benchmark_eligible && x.gpu_weight ? ` · ${fmtWeight(x.gpu_weight.weight_x)}×` : ''}</span>
      </button>`).join('');
    addList.hidden = false;
    addInput.setAttribute('aria-expanded', 'true');
  }

  function pickCombo(id) {
    if (!byId.has(id) || selectedIds.includes(id) || selectedIds.length >= 4) return;
    selectedIds = [...selectedIds, id];
    if (addInput) addInput.value = '';
    closeCombo();
    updateAll();
  }

  if (addInput && addList) {
    addInput.addEventListener('input', () => renderCombo(addInput.value));
    addInput.addEventListener('keydown', (e) => {
      if (addList.hidden || !comboMatches.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        comboIdx = (comboIdx + 1) % comboMatches.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        comboIdx = (comboIdx - 1 + comboMatches.length) % comboMatches.length;
      } else if (e.key === 'Enter' && comboIdx >= 0) {
        e.preventDefault();
        pickCombo(comboMatches[comboIdx].id);
        return;
      } else if (e.key === 'Escape') {
        closeCombo();
        return;
      } else {
        return;
      }
      const opts = [...addList.querySelectorAll('[data-add-id]')];
      opts.forEach((el, idx) => {
        el.classList.toggle('active', idx === comboIdx);
        el.setAttribute('aria-selected', idx === comboIdx ? 'true' : 'false');
      });
    });

    addList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-id]');
      if (btn) pickCombo(btn.dataset.addId);
    });

    document.addEventListener('click', (e) => {
      if (!addWrap?.contains(e.target)) closeCombo();
    });
  }

  if (diffCheckbox) {
    diffCheckbox.addEventListener('change', () => {
      diffOnly = diffCheckbox.checked;
      const tbl = resultsEl.querySelector('.cmp-table');
      if (tbl) tbl.classList.toggle('cmp-diff-only', diffOnly);
    });
  }

  if (gpuSelect) {
    gpuSelect.addEventListener('change', () => {
      activeGpu = gpuSelect.value || 't4';
      renderTable();
    });
  }

  if (liveBtn) {
    liveBtn.addEventListener('click', () => {
      if (liveOpen) closeLive();
      else openLive();
    });
  }
  if (livePauseBtn) {
    livePauseBtn.addEventListener('click', () => {
      livePaused = !livePaused;
      livePauseBtn.textContent = livePaused ? 'Play' : 'Pause';
      if (!livePaused) scheduleLiveTick();
    });
  }
  if (liveCloseBtn) {
    liveCloseBtn.addEventListener('click', closeLive);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && liveOpen && !livePaused) scheduleLiveTick();
  });

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        const orig = copyBtn.textContent;
        copyBtn.textContent = 'Link copied';
        setTimeout(() => { copyBtn.textContent = orig; }, 1600);
      } catch { /* ignore */ }
    });
  }

  // Initial hydrate
  selectedIds = parseInitialIds();
  updateAll({ refreshLive: false });
}

initCompare();
