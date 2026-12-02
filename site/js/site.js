// Progressive enhancement only. Every page reads fully without this file.
// Search mirrors scripts/lib/bm25.mjs (keep tokenize/stem/expand in sync).

const STOP = new Set('a an and are as at be by for from has in into is it its of on or that the this to via with without your you how what when which why can do does use using my i'.split(' '));
const stem = (t) => (t.length <= 4 ? t : t.replace(/(ies)$/, 'y').replace(/(sses)$/, 'ss').replace(/([^s])s$/, '$1').replace(/(ing|ed)$/, '').replace(/(ation)$/, 'ate'));
const tokenize = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/([a-z])([0-9])/g, '$1 $2').replace(/([0-9])([a-z])/g, '$1 $2').split(/[^a-z0-9]+/).filter((t) => t && !STOP.has(t)).map(stem);
function expand(q, syn) {
  const lower = ` ${String(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const extra = [];
  for (const g of syn) if (g.some((ph) => lower.includes(` ${ph.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `))) extra.push(...g);
  return [q, ...extra].join(' ');
}
function bm25(idx, q, syn, limit = 8) {
  const toks = tokenize(expand(q, syn));
  const scores = new Float64Array(idx.N), seen = new Set();
  const keys = idx.__keys || (idx.__keys = Object.keys(idx.terms));
  for (const t of toks) {
    if (seen.has(t)) continue; seen.add(t);
    let list = idx.terms[t], damp = 1;
    if (!list) { if (t.length < 3) continue; const pref = keys.filter((k) => k.startsWith(t)).slice(0, 8); if (!pref.length) continue; list = pref.flatMap((k) => idx.terms[k]); damp = 0.6; }
    const idf = Math.log(1 + (idx.N - list.length + 0.5) / (list.length + 0.5));
    for (const [i, tf] of list) scores[i] += damp * idf * ((tf * (idx.k1 + 1)) / (tf + idx.k1 * (1 - idx.b + (idx.b * idx.lens[i]) / idx.avgdl)));
  }
  const out = []; scores.forEach((s, i) => { if (s > 0) out.push([idx.ids[i], s]); });
  return out.sort((a, b) => b[1] - a[1]).slice(0, limit);
}

// constraint-aware re-ranking: mirrors rerank() in scripts/lib/bm25.mjs
const ENGINE_PATTERNS = [['threejs', /\bthree(\.?js)?\b|\bthreejs\b|\br3f\b|react[- ]three/i], ['babylonjs', /\bbabylon(\.?js)?\b/i], ['godot', /\bgodot\b/i], ['unity', /\bunity\b|\bhdrp\b|\burp\b/i], ['unreal', /\bunreal\b|\bue ?[45]\b/i], ['blender', /\bblender\b|\bcycles\b|\beevee\b/i], ['webgpu', /\bwebgpu\b|\bwgsl\b/i], ['metal', /\bmetal\b|\bmetalfx\b/i]];
const LEVEL_BOOST = { b: 1.45, o: 1.35, p: 1.15, x: 1, n: 0.4 };
function rerank(scored, q, meta) {
  const engines = ENGINE_PATTERNS.filter(([, re]) => re.test(q)).map(([k]) => k);
  const cheap = /\b(cheap|mobile|phone|low[- ]?end|budget|lightweight|fast|quest|switch)\b/i.test(q);
  const rt = /\b(real[- ]?time|realtime|game|games|interactive|fps|vr|web(gl|gpu)?)\b/i.test(q);
  const dyn = /\b(dynamic|moving|animated|destructible|day[- ]night|time of day)\b/i.test(q);
  if (!engines.length && !cheap && !rt && !dyn) return scored;
  return scored.map(([id, s]) => {
    const m = meta[id] || []; const sup = Object.fromEntries((m[6] || '').split(',').filter(Boolean).map((x) => x.split(':')));
    let k = 1;
    if (engines.length) k *= Math.max(...engines.map((e) => LEVEL_BOOST[sup[e]] || 1));
    if (cheap) k *= m[5] === 'cheap' ? 1.2 : m[5] === 'heavy' || m[5] === 'offline' ? 0.8 : 1;
    if (cheap && m[7]) k *= 1.1;
    if (rt) k *= m[3] === 'offline' ? 0.7 : 1;
    if (dyn) k *= m[8] === 'static' ? 0.75 : 1;
    return [id, s * k];
  }).sort((a, b) => b[1] - a[1]);
}

let dataP = null;
const loadIndex = () => (dataP ||= fetch('/search-index.json').then((r) => r.json()));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------------------------------------------------------------- identify (search)
const input = document.getElementById('q');
const panel = document.getElementById('results');
if (input && panel) {
  let sel = -1, items = [];
  const close = () => { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); sel = -1; };
  const render = async () => {
    const q = input.value.trim();
    if (!q) return close();
    const { index, meta, synonyms } = await loadIndex();
    const res = rerank(bm25(index, q, synonyms, 40), q, meta).slice(0, 8);
    items = res.map(([id]) => ({ id, m: meta[id] }));
    panel.innerHTML = items.length
      ? `<ol role="listbox">${items.map(({ id, m }, i) => `<li><a role="option" id="r-${i}" href="/t/${id}/" aria-selected="${i === sel}" style="--c:var(--c-${m[2]})"><span class="sw" aria-hidden="true"></span><span class="t">${esc(m[0])}${m[1] ? `<i>${esc(m[1])}</i>` : ''}</span><span class="d">${esc(m[4])}</span></a></li>`).join('')}</ol><div class="foot"><span>↑↓ Enter</span><a href="/index/?q=${encodeURIComponent(q)}">All matches</a></div>`
      : `<p class="empty">Nothing found for “${esc(q)}”. Try a symptom or an engine, or browse the <a href="/index/">index</a>.</p>`;
    panel.hidden = false; input.setAttribute('aria-expanded', 'true');
  };
  const move = (d) => {
    if (!items.length) return;
    sel = (sel + d + items.length) % items.length;
    panel.querySelectorAll('[role=option]').forEach((a, i) => a.setAttribute('aria-selected', String(i === sel)));
    input.setAttribute('aria-activedescendant', `r-${sel}`);
  };
  input.addEventListener('focus', loadIndex, { once: true });
  input.addEventListener('input', () => { sel = -1; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); location.href = `/t/${items[sel].id}/`; }
    else if (e.key === 'Escape') { close(); input.blur(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) { e.preventDefault(); input.focus(); input.select(); }
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.identify')) close(); });
}

// ---------------------------------------------------------------- A–Z index filtering (?q=)
const az = document.querySelector('[data-az]');
if (az) {
  const params = new URLSearchParams(location.search);
  const filter = (q) => {
    const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
    az.querySelectorAll('.az-row').forEach((r) => { r.hidden = toks.length > 0 && !toks.every((t) => r.dataset.k.includes(t)); });
  };
  if (params.get('q')) { if (input) input.value = params.get('q'); filter(params.get('q')); }
  input?.addEventListener('input', () => filter(input.value));
}

// ---------------------------------------------------------------- copy buttons
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const code = b.parentElement.querySelector('code');
  try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1400); } catch { b.textContent = 'Select and copy'; }
});

// ---------------------------------------------------------------- choose ("Pick My Stack")
const chooseForm = document.querySelector('[data-choose]');
if (chooseForm) {
  const out = document.querySelector('[data-choose-out]');
  const count = document.querySelector('[data-choose-count]');
  const budgetBar = document.querySelector('[data-stack-budget]');
  const autoBtn = document.querySelector('[data-stack-auto]');
  const RANK = { builtin: 0, official: 1, plugin: 2, none: 3, 'n/a': 5, unknown: 4 };
  const LABEL = { builtin: 'Built in', official: 'Official add-on', plugin: 'Plugin', none: 'Implement it', 'n/a': 'Not applicable', unknown: 'Not researched' };
  const MARK = { builtin: 'm-builtin', official: 'm-official', plugin: 'm-plugin', none: 'm-none', 'n/a': 'm-na', unknown: 'm-unknown' };
  const SPEED = { realtime: 0, interactive: 1, offline: 2 };
  const BUDGET_META = {
    '2': { ms: 2, label: '≤ 2 ms' },
    '8.3': { ms: 8.3, label: '120 fps' },
    '16.6': { ms: 16.6, label: '60 fps' },
    '33.3': { ms: 33.3, label: '30 fps' },
  };
  const LEGACY_BUDGET = { '8ms': '8.3', '16ms': '16.6' };
  const fmtW = (v) => (!Number.isFinite(v) ? '—' : v >= 100 ? v.toFixed(0) : v.toFixed(1));
  const fmtMs = (v) => (!Number.isFinite(v) ? '—' : v < 0.1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : v.toFixed(1));

  const FIDELITY_LABEL = {
    'faithful-pass': 'Faithful',
    'reduced-sandbox': 'Sandbox',
    'conceptual-diagram': 'Diagram',
    'parameter-only': 'Params only',
  };
  let rows = null;
  let hasL4 = false;
  let hasA100 = false;
  let toolsMap = null;
  let scaffoldsMod = null;
  let lastFiltered = [];
  let stackCollapsed = false;
  let scaffoldOpen = true;
  let scaffoldEngine = '';
  let activeBlueprint = '';

  const params = new URLSearchParams(location.search);
  const selected = new Set((params.get('stack') || '').split(',').filter(Boolean));
  for (const [k, rawV] of params) {
    if (k === 'stack') continue;
    const v = k === 'budget' ? (LEGACY_BUDGET[rawV] || rawV) : rawV;
    if (k === 'gpu') {
      const radio = chooseForm.querySelector(`input[name="gpu"][value="${v}"]`);
      if (radio) radio.checked = true;
    } else if (chooseForm.elements[k]) {
      chooseForm.elements[k].value = v;
    }
  }

  const ensureData = async () => {
    if (!rows) {
      const [c, tl, sc] = await Promise.all([
        fetch('/api/v1/choose.json').then((r) => r.json()),
        fetch('/api/v1/tools.json').then((r) => r.json()).catch(() => ({ tools: [] })),
        import('./scaffolds.js'),
      ]);
      rows = c.rows;
      hasL4 = Boolean(c.has_l4 || rows.some((r) => Number.isFinite(r.l4_p50_ms)));
      hasA100 = Boolean(c.has_a100 || rows.some((r) => Number.isFinite(r.a100_p50_ms)));
      toolsMap = Object.fromEntries((tl.tools || []).map((t) => [t.id, t]));
      scaffoldsMod = sc;
    }
  };

  const activeGpu = (f) => {
    if (hasA100 && f.gpu === 'a100') return 'a100';
    if (hasL4 && f.gpu === 'l4') return 'l4';
    return 't4';
  };
  const metricFor = (r, gpu) => {
    if (gpu === 'a100' && typeof r.a100_p50_ms === 'number' && Number.isFinite(r.a100_p50_ms)) {
      return {
        p50_ms: r.a100_p50_ms,
        weight_x: Number.isFinite(r.a100_weight_x) ? r.a100_weight_x : r.gpu_weight?.weight_x,
        gpuName: 'NVIDIA A100',
        tier: r.gpu_weight?.a100?.tier || r.gpu_weight?.tier || null,
      };
    }
    if (gpu === 'l4' && typeof r.l4_p50_ms === 'number' && Number.isFinite(r.l4_p50_ms)) {
      return {
        p50_ms: r.l4_p50_ms,
        weight_x: Number.isFinite(r.l4_weight_x) ? r.l4_weight_x : r.gpu_weight?.weight_x,
        gpuName: 'NVIDIA L4',
        tier: r.gpu_weight?.l4?.tier || r.gpu_weight?.tier || null,
      };
    }
    if (r.gpu_weight && typeof r.gpu_weight.p50_ms === 'number' && Number.isFinite(r.gpu_weight.p50_ms)) {
      return {
        p50_ms: r.gpu_weight.p50_ms,
        weight_x: r.gpu_weight.weight_x,
        gpuName: r.gpu_weight.gpu || 'Tesla T4',
        tier: r.gpu_weight.tier || null,
      };
    }
    return null;
  };

  const renderBudgetBar = (f) => {
    if (!budgetBar) return;
    if (!selected.size || !rows || !scaffoldsMod) { budgetBar.hidden = true; budgetBar.innerHTML = ''; return; }
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    const rawPicks = [...selected].map((id) => byId[id]).filter(Boolean);
    if (!rawPicks.length) { budgetBar.hidden = true; budgetBar.innerHTML = ''; return; }

    const pipe = scaffoldsMod.orderPipeline(rawPicks);
    const picks = pipe.order;
    const gpu = activeGpu(f);
    const eng = f.engine || '';
    const engLabel = eng ? chooseForm.elements.engine.selectedOptions[0].text : 'Any engine';
    const matchedToolIds = [...new Set(picks.flatMap((r) => r.tools || []))];
    const matchedTools = matchedToolIds.map((id) => toolsMap?.[id]).filter(Boolean);
    const target = BUDGET_META[f.budget] || { ms: 16.6, label: '60 fps' };

    const t4Timed = picks.filter((r) => Number.isFinite(r.gpu_weight?.p50_ms));
    const l4Timed = picks.filter((r) => Number.isFinite(r.l4_p50_ms));
    const a100Timed = picks.filter((r) => Number.isFinite(r.a100_p50_ms));
    const t4Total = t4Timed.reduce((s, r) => s + r.gpu_weight.p50_ms, 0);
    const l4Total = l4Timed.reduce((s, r) => s + r.l4_p50_ms, 0);
    const a100Total = a100Timed.reduce((s, r) => s + r.a100_p50_ms, 0);
    const activeTotal = gpu === 'a100' && a100Timed.length ? a100Total : gpu === 'l4' && l4Timed.length ? l4Total : t4Total;
    const activeTimedCount = gpu === 'a100' ? a100Timed.length : gpu === 'l4' ? l4Timed.length : t4Timed.length;
    const unmeasuredCount = picks.length - activeTimedCount;
    const diagramCount = picks.filter((r) => r.execution_fidelity === 'conceptual-diagram').length;

    const pct = Math.round((activeTotal / target.ms) * 100);
    const fillPct = Math.min(100, Math.max(0, (activeTotal / target.ms) * 100));
    const overBudget = activeTotal > target.ms;

    const studioUrl = picks.length >= 2
      ? `/studio/?a=${encodeURIComponent(picks[0].id)}&b=${encodeURIComponent(picks[1].id)}#nodes=${encodeURIComponent(picks.slice(0, 4).map((r) => r.id).join(','))}`
      : `/studio/#nodes=${encodeURIComponent(picks[0].id)}`;
    const compareUrl = picks.length >= 2
      ? `/compare/?t=${encodeURIComponent(picks.slice(0, 4).map((r) => r.id).join(','))}`
      : '';

    const validScaffoldIds = scaffoldsMod.SCAFFOLD_ENGINES.map((e) => e.id);
    const activeScafEng = validScaffoldIds.includes(scaffoldEngine)
      ? scaffoldEngine
      : (validScaffoldIds.includes(eng) ? eng : 'threejs');
    const activeScafMeta = scaffoldsMod.SCAFFOLD_ENGINES.find((se) => se.id === activeScafEng) || { id: activeScafEng, label: activeScafEng };
    const scaffold = scaffoldsMod.generatePipelineScaffold(picks, {
      engine: activeScafEng,
      gpu,
      getSupport: (r, e) => (e === 'glsl' ? null : { level: r.support?.[e] || 'unknown', how: r.support_how?.[e] || '' }),
      getMs: (r, g) => metricFor(r, g)?.p50_ms ?? null,
    });

    const bridgeCount = pipe.edges.filter((e) => e.shared_io.length === 0).length;
    const flowStatus = picks.length <= 1
      ? 'Single pass'
      : bridgeCount === 0
        ? 'Connected end-to-end'
        : `${bridgeCount} I/O bridge${bridgeCount === 1 ? '' : 's'} needed`;

    const flowChainHtml = picks.map((r, i) => {
      const node = `<span class="stack-flow-node">${esc(r.title)}</span>`;
      const edge = i < picks.length - 1 ? pipe.edges[i] : null;
      if (!edge) return `<span class="stack-flow-seg">${node}</span>`;
      const hasShared = edge.shared_io.length > 0;
      const edgeLbl = hasShared ? edge.shared_io.slice(0, 2).join(', ') : 'bridge';
      return `<span class="stack-flow-seg">${node}<span class="stack-flow-edge${hasShared ? ' is-ok' : ' is-gap'}" title="${hasShared ? `Direct dataflow: ${esc(edge.shared_io.join(', '))}` : 'No direct outputs ∩ inputs match — insert adapter or intermediate pass'}"><span aria-hidden="true">→</span><code>${esc(edgeLbl)}</code><span aria-hidden="true">→</span></span></span>`;
    }).join('');

    const mdLines = [
      `# Render Pipeline Spec (${engLabel} · ${fmtMs(activeTotal)} ms / ${target.ms} ms ${target.label}${f.platform ? ` · ${f.platform}` : ''})`,
      '',
      `Dataflow status: ${flowStatus}. Required scene buffers: ${pipe.required_scene_inputs.join(', ') || 'color'}.`,
      '',
      ...picks.map((r, i) => {
        const lvl = eng ? (r.support?.[eng] || 'unknown') : null;
        const how = eng ? (r.support_how?.[eng] || '') : '';
        const m = metricFor(r, gpu);
        const edge = i > 0 ? pipe.edges[i - 1] : null;
        const linkNote = edge ? (edge.shared_io.length ? ` · receives \`${edge.shared_io.join(', ')}\`` : ' · bridge needed from previous pass') : '';
        return `${i + 1}. **${r.title}** (\`${r.stage}\`, \`${r.execution_fidelity || 'unknown'}\`, \`${r.cost || r.realtime}\`${m ? `, \`${fmtW(m.weight_x)}× · ${fmtMs(m.p50_ms)} ms on ${gpu.toUpperCase()}\`` : ''})${lvl ? ` — ${LABEL[lvl]}${how ? `: \`${how}\`` : ''}` : ''}${linkNote}\n   - Ref: ${r.url}${r.live ? ` ([Live WebGL2](${r.url}#live))` : ''}`;
      }),
      ...(matchedTools.length ? ['', '## Matched Tools & Hosted Runners', ...matchedTools.map((t) => `- [${t.name}](${t.url}) (${(t.access || []).join(', ')})`)] : []),
      '',
      `## Starter Scaffold (${activeScafEng})`,
      '',
      '```' + scaffold.ext,
      scaffold.code,
      '```',
      '',
      `Studio link: https://texelatlas.vercel.app${studioUrl}`,
      ...(compareUrl ? [`Compare link: https://texelatlas.vercel.app${compareUrl}`] : []),
    ].join('\n');

    const jsonSpec = JSON.stringify({
      constraints: Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
      frame_budget: {
        gpu,
        target_ms: target.ms,
        t4_total_ms: Number(t4Total.toFixed(4)),
        ...(hasL4 ? { l4_total_ms: Number(l4Total.toFixed(4)) } : {}),
        ...(hasA100 ? { a100_total_ms: Number(a100Total.toFixed(4)) } : {}),
        pct_of_budget: pct,
        fits_budget: !overBudget,
      },
      dataflow: {
        ordered_ids: picks.map((r) => r.id),
        connects_end_to_end: pipe.connects_end_to_end,
        edges: pipe.edges,
        required_scene_inputs: pipe.required_scene_inputs,
        final_outputs: pipe.final_outputs,
      },
      techniques: picks.map((r) => ({
        id: r.id, title: r.title, stage: r.stage, cost: r.cost, realtime: r.realtime, live_shader: r.live,
        execution_fidelity: r.execution_fidelity || null,
        benchmark_eligible: Boolean(r.benchmark_eligible),
        inputs: r.inputs || [],
        outputs: r.outputs || [],
        ...(r.gpu_weight ? { gpu_weight: { weight_x: r.gpu_weight.weight_x, tier: r.gpu_weight.tier, p50_ms: r.gpu_weight.p50_ms, gpu: r.gpu_weight.gpu, resolution: r.gpu_weight.resolution } } : {}),
        ...(Number.isFinite(r.l4_p50_ms) ? { l4_p50_ms: r.l4_p50_ms, l4_weight_x: r.l4_weight_x } : {}),
        ...(Number.isFinite(r.a100_p50_ms) ? { a100_p50_ms: r.a100_p50_ms, a100_weight_x: r.a100_weight_x } : {}),
        ...(eng ? { engine_support: r.support?.[eng] || 'unknown', engine_switch: r.support_how?.[eng] || null } : {}),
        url: r.url,
      })),
      tools: matchedTools.map((t) => ({ id: t.id, name: t.name, url: t.url, docs_url: t.docs_url || null, mcp: !!t.mcp })),
      scaffold_engine: activeScafEng,
      studio_url: `https://texelatlas.vercel.app${studioUrl}`,
      ...(compareUrl ? { compare_url: `https://texelatlas.vercel.app${compareUrl}` } : {}),
    }, null, 2);

    budgetBar.hidden = false;
    budgetBar.innerHTML = `<div class="stack-bar-head">
      <div class="stack-bar-top">
        <div class="stack-bar-title">
          <span class="stack-bar-kicker">Frame Stack Budget</span>
          <span class="stack-bar-count">${picks.length} pass${picks.length === 1 ? '' : 'es'} · ${esc(flowStatus)}${unmeasuredCount ? ` · ${unmeasuredCount} unmeasured` : ''}${diagramCount ? ` · ${diagramCount} diagram` : ''}</span>
        </div>
        <div class="stack-bar-acts">
          <button type="button" class="stack-collapse-btn" data-stack-collapse aria-expanded="${!stackCollapsed}">${stackCollapsed ? 'Show passes & code' : 'Hide passes'}</button>
          <button type="button" class="lab-btn" data-stack-clear>Clear stack</button>
          ${compareUrl ? `<a class="lab-btn" href="${compareUrl}">Compare →</a>` : ''}
          <a class="lab-btn solid" href="${studioUrl}">Open in Studio →</a>
        </div>
      </div>
      <div class="stack-bar-summary">
        <div class="stack-bar-metric${overBudget ? ' is-over' : ''}"><strong>${fmtMs(activeTotal)} ms</strong> / ${target.ms} ms — ${pct}% of ${esc(target.label)}${overBudget ? ' <span class="stack-over-tag">Over budget</span>' : ''}</div>
        <div class="stack-bar-gpus">
          <span class="${gpu === 't4' ? 'is-active' : ''}">T4 ${t4Timed.length ? `${fmtMs(t4Total)} ms` : '—'}</span>
          ${hasL4 ? `<span class="${gpu === 'l4' ? 'is-active' : ''}">L4 ${l4Timed.length ? `${fmtMs(l4Total)} ms` : '—'}</span>` : ''}
          ${hasA100 ? `<span class="${gpu === 'a100' ? 'is-active' : ''}">A100 ${a100Timed.length ? `${fmtMs(a100Total)} ms` : '—'}</span>` : ''}
        </div>
      </div>
      <div class="stack-meter${overBudget ? ' is-over' : ''}" role="progressbar" aria-valuenow="${Math.min(100, pct)}" aria-valuemin="0" aria-valuemax="100" aria-label="Frame budget utilization: ${pct}%"><span style="width:${fillPct.toFixed(1)}%"></span></div>
    </div>
    <div class="stack-bar-body"${stackCollapsed ? ' hidden' : ''}>
      <div class="stack-flow" data-stack-flow>
        <div class="stack-flow-chain"><span class="stack-foot-lbl">Dataflow order</span> ${flowChainHtml}</div>
        <div class="stack-flow-io"><span class="stack-foot-lbl">Scene buffers</span> <code>${esc(pipe.required_scene_inputs.join(', ') || 'color')}</code></div>
      </div>
      <ol class="stack-pass-list">${picks.map((r, idx) => {
        const lvl = eng ? (r.support?.[eng] || 'unknown') : null;
        const how = eng ? (r.support_how?.[eng] || '') : '';
        const fidLabel = FIDELITY_LABEL[r.execution_fidelity] || '';
        const t4m = Number.isFinite(r.gpu_weight?.p50_ms) ? `T4 ${fmtMs(r.gpu_weight.p50_ms)} ms` : null;
        const l4m = Number.isFinite(r.l4_p50_ms) ? `L4 ${fmtMs(r.l4_p50_ms)} ms` : null;
        const a100m = Number.isFinite(r.a100_p50_ms) ? `A100 ${fmtMs(r.a100_p50_ms)} ms` : null;
        const parts = [t4m, l4m, a100m].filter(Boolean);
        const msCell = parts.length
          ? `<span class="stack-pass-ms">${parts.join(' · ')}</span>`
          : '<span class="stack-pass-ms is-untimed">unmeasured</span>';
        return `<li>
          <span class="stack-pass-gutter"><span class="stack-pass-idx mono">${idx + 1}.</span><span class="stack-stage">${esc(r.stage)}</span></span>
          <div class="stack-pass-main">
            <div class="stack-pass-top"><a class="stack-pass-name" href="/t/${r.id}/">${esc(r.title)}</a>${fidLabel ? `<span class="tool-tag">${esc(fidLabel)}</span>` : ''}${r.live ? `<a class="tool-tag" href="/t/${r.id}/#live">Live</a>` : ''}${lvl ? `<span class="tool-tag">${esc(LABEL[lvl])}</span>` : ''}</div>
            ${how ? `<code class="stack-how" title="${esc(how)}">${esc(how)}</code>` : ''}
          </div>
          ${msCell}
          <button type="button" class="stack-rm" data-stack-toggle="${esc(r.id)}" aria-label="Remove ${esc(r.title)}">×</button>
        </li>`;
      }).join('')}</ol>
      <div class="stack-scaffold" data-scaffold-panel>
        <div class="stack-scaffold-head">
          <div class="stack-scaffold-left">
            <span class="stack-foot-lbl">Starter code</span>
            <div class="stack-scaffold-tabs" role="tablist" aria-label="Starter scaffold engine">
              ${scaffoldsMod.SCAFFOLD_ENGINES.map((se) => `<button type="button" role="tab" class="stack-scaf-tab${se.id === activeScafEng ? ' active' : ''}" data-scaffold-tab="${esc(se.id)}" aria-selected="${se.id === activeScafEng}">${esc(se.label)}</button>`).join('')}
            </div>
          </div>
          <div class="stack-scaffold-acts">
            <button type="button" class="stack-collapse-btn" data-scaffold-toggle aria-expanded="${scaffoldOpen}">${scaffoldOpen ? 'Hide code' : 'Show code'}</button>
            <button type="button" class="lab-btn" data-copy-scaffold>Copy ${esc(activeScafMeta.label)}</button>
            <button type="button" class="lab-btn" data-download-scaffold>.${esc(scaffold.ext)}</button>
          </div>
        </div>
        <pre class="stack-scaffold-code" data-scaffold-code tabindex="0" aria-label="Generated ${esc(activeScafEng)} starter code"${scaffoldOpen ? '' : ' hidden'}><code>${esc(scaffold.code)}</code></pre>
      </div>
      <div class="stack-bar-foot">
        <div class="stack-spec-exports">
          <span class="stack-foot-lbl">Render Pipeline Spec</span>
          <button type="button" class="lab-btn" data-copy-spec-md>Copy Markdown</button>
          <button type="button" class="lab-btn" data-copy-spec-json>Copy JSON</button>
        </div>
        ${matchedTools.length ? `<div class="stack-tools"><span>Tools:</span> ${matchedTools.slice(0, 6).map((t) => `<a href="/tools/#${esc(t.id)}">${esc(t.name)}</a>`).join(' · ')}</div>` : ''}
      </div>
    </div>`;

    budgetBar.querySelector('[data-copy-spec-md]')?.addEventListener('click', async (ev) => {
      try { await navigator.clipboard.writeText(mdLines); ev.target.textContent = 'Copied MD'; setTimeout(() => (ev.target.textContent = 'Copy Markdown'), 1400); } catch {}
    });
    budgetBar.querySelector('[data-copy-spec-json]')?.addEventListener('click', async (ev) => {
      try { await navigator.clipboard.writeText(jsonSpec); ev.target.textContent = 'Copied JSON'; setTimeout(() => (ev.target.textContent = 'Copy JSON'), 1400); } catch {}
    });
    budgetBar.querySelector('[data-copy-scaffold]')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const orig = btn.textContent;
      try { await navigator.clipboard.writeText(scaffold.code); btn.textContent = 'Copied code'; setTimeout(() => (btn.textContent = orig), 1400); } catch {}
    });
    budgetBar.querySelector('[data-download-scaffold]')?.addEventListener('click', () => {
      const blob = new Blob([scaffold.code], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `texel-pipeline-${activeScafEng}.${scaffold.ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  };

  const syncUrl = (f) => {
    const entries = Object.entries(f).filter(([k, v]) => v && !(k === 'gpu' && v === 't4'));
    if (selected.size) entries.push(['stack', [...selected].join(',')]);
    const qs = new URLSearchParams(entries).toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  };

  const run = async () => {
    await ensureData();
    const f = Object.fromEntries(new FormData(chooseForm));
    const gpu = activeGpu(f);
    const budgetMs = f.budget ? Number(f.budget) : null;
    const hasBudget = Number.isFinite(budgetMs) && budgetMs > 0;
    const qt = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);

    let list = rows.filter((r) => {
      if (f.stage && r.stage !== f.stage) return false;
      if (f.fidelity) {
        if (f.fidelity === 'verified-shaders' ? !r.benchmark_eligible : r.execution_fidelity !== f.fidelity) return false;
      }
      if (f.realtime && (f.realtime === 'realtime' ? r.realtime !== 'realtime' : f.realtime === 'interactive' ? SPEED[r.realtime] > 1 : false)) return false;
      if (hasBudget) {
        const m = metricFor(r, gpu);
        if (!m || m.p50_ms > budgetMs) return false;
      }
      if (f.platform && !(f.platform === 'web' ? (r.platforms || []).some((p) => p === 'webgl' || p === 'webgpu' || p === 'web') : (r.platforms || []).includes(f.platform))) return false;
      if (f.live && !r.live) return false;
      if (f.style && r.style !== f.style && r.style !== 'both') return false;
      if (f.dynamic && r.dynamic !== f.dynamic && r.dynamic !== 'both') return false;
      if (f.engine && r.support?.[f.engine] === 'n/a') return false;
      if (qt.length && !qt.every((t) => `${r.title} ${r.trade_offs} ${r.stage} ${r.domain}`.toLowerCase().includes(t))) return false;
      return true;
    });

    const cost = { cheap: 0, medium: 1, heavy: 2, offline: 3 };
    const msScore = (r) => {
      const m = metricFor(r, gpu);
      return m ? m.p50_ms : 1e6;
    };
    list.sort((a, b) =>
      (f.engine ? RANK[a.support?.[f.engine] || 'unknown'] - RANK[b.support?.[f.engine] || 'unknown'] : 0)
      || (hasBudget ? msScore(a) - msScore(b) : 0)
      || (Number(b.live) - Number(a.live))
      || (b.presets_rendered - a.presets_rendered)
      || ((cost[a.cost] ?? 2) - (cost[b.cost] ?? 2))
      || a.title.localeCompare(b.title));

    lastFiltered = list;
    const shown = list.slice(0, 60);
    const gpuLabel = gpu === 'a100' ? 'NVIDIA A100' : gpu === 'l4' ? 'NVIDIA L4' : 'Tesla T4';
    const budgetNote = hasBudget ? ` within ≤ ${budgetMs} ms on ${gpuLabel}` : '';
    count.textContent = `${list.length} technique${list.length === 1 ? '' : 's'} fit${budgetNote}${f.engine ? `, ranked by support in ${chooseForm.elements.engine.selectedOptions[0].text}` : ''}${list.length > 60 ? ' (showing 60)' : ''}.`;
    out.innerHTML = shown.map((r) => {
      const lvl = f.engine ? (r.support?.[f.engine] || 'unknown') : null;
      const how = f.engine ? (r.support_how?.[f.engine] || '') : '';
      const inStack = selected.has(r.id);
      const m = metricFor(r, gpu);
      const gwTag = m
        ? `<span class="choose-gw" title="${esc(`${m.gpuName} @ 1920×1080${m.tier ? ` · ${m.tier} tier` : ''}`)}">${fmtW(m.weight_x)}× · ${fmtMs(m.p50_ms)} ms</span>`
        : '<span class="choose-gw is-untimed">unmeasured</span>';
      const fidTag = r.execution_fidelity === 'faithful-pass'
        ? ' <span class="tool-tag" title="Faithful shader implementation verified on hardware">Faithful</span>'
        : r.execution_fidelity === 'reduced-sandbox'
          ? ' <span class="tool-tag" title="Reduced interactive shader sandbox">Sandbox</span>'
          : r.execution_fidelity === 'conceptual-diagram'
            ? ' <span class="tool-tag" title="Educational visual diagram proxy — excluded from verified shader benchmarks">Diagram</span>'
            : '';
      return `<li class="species-row" data-choose-row="${esc(r.id)}" style="grid-template-columns:minmax(0,1fr) auto"><div><h2><a href="/t/${r.id}/">${esc(r.title)}</a>${r.authority ? ` <span class="authority">${esc(r.authority)}</span>` : ''}${r.live ? ` <a class="tool-tag" href="/t/${r.id}/#live">Live</a>` : ''}${fidTag}</h2><p>${esc(r.trade_offs.slice(0, 220))}${r.trade_offs.length > 220 ? '…' : ''}</p>${how ? `<p class="choose-how"><code>${esc(how)}</code></p>` : ''}<div class="tags"><span>${esc(r.realtime)}</span><span>${esc(r.stage)}</span>${r.cost ? `<span>${esc(r.cost)}</span>` : ''}${m?.tier ? `<span>${esc(m.tier)}</span>` : ''}${(r.tools || []).slice(0, 2).map((tid) => toolsMap?.[tid] ? `<span>${esc(toolsMap[tid].name)}</span>` : '').join('')}</div></div><div class="choose-row-right">${gwTag}${lvl ? `<span class="row-lvl"><svg class="mark" aria-hidden="true"><use href="#${MARK[lvl]}"/></svg>${LABEL[lvl]}</span>` : ''}<button type="button" class="lab-btn choose-stack-btn${inStack ? ' solid' : ''}" data-stack-toggle="${esc(r.id)}" aria-pressed="${inStack}">${inStack ? '✓ In stack' : '+ Stack'}</button></div></li>`;
    }).join('');
    for (const bpEl of document.querySelectorAll('[data-blueprint]')) {
      bpEl.classList.toggle('is-active', bpEl.dataset.blueprint === activeBlueprint);
    }
    renderBudgetBar(f);
    syncUrl(f);
  };

  document.addEventListener('click', async (e) => {
    const bpEl = e.target.closest('[data-blueprint]');
    if (bpEl) {
      e.preventDefault();
      await ensureData();
      const bp = scaffoldsMod?.PIPELINE_BLUEPRINTS.find((b) => b.id === bpEl.dataset.blueprint);
      if (!bp) return;
      activeBlueprint = bp.id;
      for (const name of ['stage', 'platform', 'realtime', 'style', 'dynamic', 'live', 'fidelity', 'q']) {
        if (chooseForm.elements[name]) chooseForm.elements[name].value = '';
      }
      if (chooseForm.elements.engine) chooseForm.elements.engine.value = bp.engine || '';
      if (chooseForm.elements.budget) chooseForm.elements.budget.value = bp.budget || '';
      scaffoldEngine = scaffoldsMod.SCAFFOLD_ENGINES.some((se) => se.id === bp.engine) ? bp.engine : 'threejs';
      selected.clear();
      for (const id of bp.techniques) selected.add(id);
      stackCollapsed = false;
      scaffoldOpen = true;
      await run();
      budgetBar?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
      return;
    }
    const scafTab = e.target.closest('[data-scaffold-tab]');
    if (scafTab) {
      scaffoldEngine = scafTab.dataset.scaffoldTab || 'threejs';
      scaffoldOpen = true;
      renderBudgetBar(Object.fromEntries(new FormData(chooseForm)));
      return;
    }
    if (e.target.closest('[data-scaffold-toggle]')) {
      scaffoldOpen = !scaffoldOpen;
      renderBudgetBar(Object.fromEntries(new FormData(chooseForm)));
      return;
    }
    const toggleBtn = e.target.closest('[data-stack-toggle]');
    if (toggleBtn) {
      activeBlueprint = '';
      const id = toggleBtn.dataset.stackToggle;
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      run();
      return;
    }
    if (e.target.closest('[data-stack-clear]')) {
      activeBlueprint = '';
      selected.clear();
      run();
      return;
    }
    if (e.target.closest('[data-stack-collapse]')) {
      stackCollapsed = !stackCollapsed;
      renderBudgetBar(Object.fromEntries(new FormData(chooseForm)));
    }
  });
  autoBtn?.addEventListener('click', () => {
    const f = Object.fromEntries(new FormData(chooseForm));
    const gpu = activeGpu(f);
    const budgetMs = f.budget ? Number(f.budget) : null;
    const hasBudget = Number.isFinite(budgetMs) && budgetMs > 0;
    selected.clear();
    const stagesPicked = new Set();
    let accMs = 0;
    const preferredPool = [...lastFiltered].sort((a, b) => Number(Boolean(b.benchmark_eligible)) - Number(Boolean(a.benchmark_eligible)));
    for (const r of preferredPool) {
      if (stagesPicked.has(r.stage)) continue;
      const m = metricFor(r, gpu);
      if (hasBudget && m && accMs + m.p50_ms > budgetMs && selected.size > 0) continue;
      selected.add(r.id);
      stagesPicked.add(r.stage);
      if (m) accMs += m.p50_ms;
      if (selected.size >= 5) break;
    }
    stackCollapsed = false;
    run();
  });
  chooseForm.addEventListener('input', run);
  chooseForm.addEventListener('change', run);
  chooseForm.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  run();
}

// ---------------------------------------------------------------- combine (make a cross)
const comb = document.querySelector('[data-combine-out]');
if (comb) {
  let data = null;
  const picks = [...document.querySelectorAll('[data-pick]')];
  const load = async () => (data ||= await Promise.all([fetch('/api/v1/choose.json').then((r) => r.json()), fetch('/api/v1/ideas.json').then((r) => r.json())]).then(([c, ideas]) => ({ rows: Object.fromEntries(c.rows.map((r) => [r.id, r])), ideas })));
  const run = async () => {
    const ids = picks.map((s) => s.value).filter(Boolean);
    if (ids.length < 2) { comb.innerHTML = '<p>Pick at least two.</p>'; return; }
    const { rows, ideas } = await load();
    const ts = ids.map((id) => rows[id]);
    // order by dataflow: try every permutation, keep the one with most connected edges
    const perms = (a) => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
    let best = null;
    for (const order of perms(ts)) {
      const edges = order.slice(1).map((t, i) => (order[i].outputs || []).filter((o) => (t.inputs || []).includes(o)));
      const score = edges.filter((e) => e.length).length;
      if (!best || score > best.score) best = { order, edges, score };
    }
    const W = 640, bh = 64, gap = 54, H = best.order.length * bh + (best.order.length - 1) * gap + 20;
    let svg = `<svg class="flow" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dataflow between the chosen species">`;
    best.order.forEach((t, i) => {
      const y = 10 + i * (bh + gap);
      if (i > 0) {
        const e = best.edges[i - 1], y0 = y - gap, len = gap;
        svg += `<line class="edge ${e.length ? 'ok' : 'no'}" style="--len:${len}" x1="${W / 2}" y1="${y0}" x2="${W / 2}" y2="${y}"/><text x="${W / 2 + 12}" y="${y - gap / 2 + 5}" font-family="JetBrains Mono, monospace" font-size="13" fill="${e.length ? '#15171a' : '#6e747b'}">${e.length ? esc(e.join(', ')) : 'no direct dataflow'}</text>`;
      }
      svg += `<rect x="1" y="${y}" width="${W - 2}" height="${bh}" fill="#fff" stroke="#15171a"/><text x="16" y="${y + 28}" font-family="Archivo, sans-serif" font-weight="700" font-size="18" fill="#15171a">${esc(t.title)}</text><text x="16" y="${y + 50}" font-family="JetBrains Mono, monospace" font-size="12" fill="#565c63">in: ${esc((t.inputs || []).join(', ') || '—')} · out: ${esc((t.outputs || []).join(', ') || '—')}</text>`;
    });
    svg += '</svg>';
    const known = ideas.filter((i) => ids.every((id) => i.techniques.includes(id)) || i.techniques.every((id) => ids.includes(id)));
    const verdict = best.score === best.order.length - 1 ? 'These connect end to end.' : best.score ? 'These partly connect.' : 'No output of one feeds an input of another. They can still be layered, but there is no direct dataflow.';
    comb.innerHTML = `<p style="font:600 15px/1.4 var(--sans);color:var(--ink);margin-bottom:10px">${verdict}</p>${svg}${known.length ? `<p style="margin-top:12px">Existing crosses: ${known.map((i) => `<a href="/ideas/${i.id}/">${esc(i.title)}</a>`).join(', ')}</p>` : '<p style="margin-top:12px">No cross in the guide uses exactly these yet.</p>'}`;
  };
  picks.forEach((s) => s.addEventListener('change', run));
}

// ---------------------------------------------------------------- benchmarks (GPU Weight Atlas)
const benchPage = document.querySelector('[data-bench-page]');
if (benchPage) {
  const controls = benchPage.querySelector('[data-bench-controls]');
  const table = benchPage.querySelector('[data-bench-table]');
  const tbody = table?.querySelector('tbody');
  const countEl = benchPage.querySelector('[data-bench-count]');
  const fidelitySel = benchPage.querySelector('[data-bench-fidelity]');
  const domainSel = benchPage.querySelector('[data-bench-domain]');
  const searchIn = benchPage.querySelector('[data-bench-search]');
  const sortSel = benchPage.querySelector('[data-bench-sort]');
  const resetBtn = benchPage.querySelector('[data-bench-reset]');
  const histSvg = benchPage.querySelector('[data-bench-histogram]');
  const histMob = benchPage.querySelector('.bench-hist-mobile');
  const histBands = [...benchPage.querySelectorAll('[data-bench-hist-tier]')];
  const tierBtns = [...benchPage.querySelectorAll('[data-bench-tier]')];
  const sortCols = [...benchPage.querySelectorAll('[data-bench-sort-col]')];
  const scatterSvg = benchPage.querySelector('[data-bench-scatter]');
  const scatterReadout = benchPage.querySelector('[data-bench-scatter-readout]');

  if (scatterSvg) {
    scatterSvg.addEventListener('pointerover', (e) => {
      const pt = e.target.closest?.('.bench-scatter-pt');
      if (pt && scatterReadout) scatterReadout.textContent = pt.dataset.tip || '';
    });
    scatterSvg.addEventListener('pointerleave', () => {
      if (scatterReadout) scatterReadout.textContent = '';
    });
    scatterSvg.addEventListener('click', (e) => {
      const pt = e.target.closest?.('.bench-scatter-pt');
      if (pt?.dataset.href) location.href = pt.dataset.href;
    });
  }

  if (controls && tbody) {
    controls.hidden = false;
    const allRows = [...tbody.querySelectorAll('tr')];
    const emptyRow = document.createElement('tr');
    emptyRow.className = 'bench-empty-row';
    emptyRow.hidden = true;
    emptyRow.innerHTML = '<td colspan="6" style="padding:20px 0;color:var(--ink-2)">No specimens match these filters.</td>';
    const state = { tier: 'all', fidelity: 'all', domain: '', q: '', sort: 'weight-asc' };

    // Read initial query parameters if present
    const params = new URLSearchParams(location.search);
    if (params.get('tier') && tierBtns.some((b) => b.dataset.benchTier === params.get('tier'))) state.tier = params.get('tier');
    if (params.get('fidelity') && fidelitySel) { fidelitySel.value = params.get('fidelity'); if (fidelitySel.value) state.fidelity = fidelitySel.value; }
    if (params.get('domain') && domainSel) { domainSel.value = params.get('domain'); state.domain = domainSel.value; }
    if (params.get('q') && searchIn) { searchIn.value = params.get('q'); state.q = searchIn.value.trim().toLowerCase(); }
    if (params.get('sort') && sortSel) { sortSel.value = params.get('sort'); if (sortSel.value) state.sort = sortSel.value; }

    const syncControls = () => {
      for (const b of tierBtns) {
        const active = b.dataset.benchTier === state.tier;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      }
      if (histSvg) {
        if (state.tier === 'all') delete histSvg.dataset.activeTier;
        else histSvg.dataset.activeTier = state.tier;
      }
      if (histMob) {
        if (state.tier === 'all') delete histMob.dataset.activeTier;
        else histMob.dataset.activeTier = state.tier;
        for (const el of histMob.querySelectorAll('.bench-mbar')) {
          el.classList.toggle('active', el.dataset.benchHistTier === state.tier);
        }
      }
      if (sortSel && sortSel.value !== state.sort) sortSel.value = state.sort;
      const [colKey, colDir] = state.sort.split('-');
      for (const th of sortCols) {
        if (th.dataset.benchSortCol === colKey) {
          th.setAttribute('aria-sort', colDir === 'desc' ? 'descending' : 'ascending');
        } else {
          th.setAttribute('aria-sort', 'none');
        }
      }
      if (resetBtn) {
        resetBtn.hidden = state.tier === 'all' && state.fidelity === 'all' && !state.domain && !state.q;
      }
    };

    const syncUrl = () => {
      const next = new URLSearchParams();
      if (state.tier !== 'all') next.set('tier', state.tier);
      if (state.fidelity !== 'all') next.set('fidelity', state.fidelity);
      if (state.domain) next.set('domain', state.domain);
      if (state.q) next.set('q', searchIn ? searchIn.value.trim() : state.q);
      if (state.sort !== 'weight-asc') next.set('sort', state.sort);
      const qs = next.toString();
      const target = qs ? `${location.pathname}?${qs}${location.hash}` : `${location.pathname}${location.hash}`;
      if (target !== `${location.pathname}${location.search}${location.hash}`) {
        history.replaceState(null, '', target);
      }
    };

    const apply = (pushUrl = true) => {
      syncControls();
      const toks = state.q ? state.q.split(/\s+/).filter(Boolean) : [];
      const visible = [];
      for (const tr of allRows) {
        const okTier = state.tier === 'all' || tr.dataset.tier === state.tier;
        const okFid = state.fidelity === 'all' || tr.dataset.fidelity === state.fidelity;
        const okDomain = !state.domain || tr.dataset.domain === state.domain;
        const okQuery = !toks.length || toks.every((t) => (tr.dataset.title || '').includes(t));
        const show = okTier && okFid && okDomain && okQuery;
        tr.hidden = !show;
        if (show) visible.push(tr);
      }

      const num = (el, k) => Number(el.dataset[k] || 0);
      const cmp = (a, b) => {
        switch (state.sort) {
          case 'weight-desc': return (num(b, 'weight') - num(a, 'weight')) || (a.dataset.id || '').localeCompare(b.dataset.id || '');
          case 'p50-asc': return (num(a, 'p50') - num(b, 'p50')) || (a.dataset.id || '').localeCompare(b.dataset.id || '');
          case 'p50-desc': return (num(b, 'p50') - num(a, 'p50')) || (a.dataset.id || '').localeCompare(b.dataset.id || '');
          case 'title-asc': return (a.dataset.title || '').localeCompare(b.dataset.title || '');
          case 'title-desc': return (b.dataset.title || '').localeCompare(a.dataset.title || '');
          case 'weight-asc':
          default: return (num(a, 'weight') - num(b, 'weight')) || (a.dataset.id || '').localeCompare(b.dataset.id || '');
        }
      };
      allRows.sort(cmp);
      const frag = document.createDocumentFragment();
      for (const tr of allRows) frag.appendChild(tr);
      emptyRow.hidden = visible.length > 0;
      frag.appendChild(emptyRow);
      tbody.appendChild(frag);

      if (countEl) {
        countEl.textContent = visible.length === allRows.length
          ? `${allRows.length} specimens`
          : `${visible.length} of ${allRows.length} specimens`;
      }
      if (pushUrl) syncUrl();
    };

    for (const b of tierBtns) {
      b.addEventListener('click', () => {
        state.tier = b.dataset.benchTier || 'all';
        apply();
      });
    }
    for (const band of histBands) {
      band.addEventListener('click', () => {
        const t = band.dataset.benchHistTier || 'all';
        state.tier = state.tier === t ? 'all' : t;
        apply();
      });
    }
    resetBtn?.addEventListener('click', () => {
      state.tier = 'all';
      state.fidelity = 'all';
      state.domain = '';
      state.q = '';
      if (fidelitySel) fidelitySel.value = 'all';
      if (domainSel) domainSel.value = '';
      if (searchIn) searchIn.value = '';
      apply();
    });
    fidelitySel?.addEventListener('change', () => { state.fidelity = fidelitySel.value || 'all'; apply(); });
    domainSel?.addEventListener('change', () => { state.domain = domainSel.value; apply(); });
    searchIn?.addEventListener('input', () => { state.q = searchIn.value.trim().toLowerCase(); apply(); });
    sortSel?.addEventListener('change', () => { state.sort = sortSel.value || 'weight-asc'; apply(); });

    for (const th of sortCols) {
      th.tabIndex = 0;
      const toggleSort = () => {
        const col = th.dataset.benchSortCol;
        const [curCol, curDir] = state.sort.split('-');
        const nextDir = curCol === col ? (curDir === 'asc' ? 'desc' : 'asc') : (col === 'title' ? 'asc' : 'desc');
        state.sort = `${col}-${nextDir}`;
        apply();
      };
      th.addEventListener('click', toggleSort);
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSort(); }
      });
    }

    apply(false);
  }
}

// ---------------------------------------------------------------- tools workbench (/tools/)
function initToolsWorkbench() {
  const bar = document.querySelector('[data-tools-bar]');
  if (!bar) return;

  const root = document.querySelector('[data-tools-root]');
  const qIn = bar.querySelector('[data-tools-q]');
  const fmtSel = bar.querySelector('[data-tools-fmt]');
  const viewBtns = [...bar.querySelectorAll('[data-tools-view] [data-view]')];
  const catBtns = [...bar.querySelectorAll('[data-tools-cats] [data-cat]')];
  const accessBtns = [...bar.querySelectorAll('[data-tools-access] [data-access]')];
  const countEl = bar.querySelector('[data-tools-count]');
  const resetBtn = bar.querySelector('[data-tools-reset]');
  const cardsWrap = document.querySelector('[data-tools-cards]');
  const tableWrap = document.querySelector('[data-tools-table]');
  const emptyEl = document.querySelector('[data-tools-empty]');
  const clearBtn = document.querySelector('[data-tools-clear]');
  const cards = [...document.querySelectorAll('[data-tool-card]')];
  const rows = [...document.querySelectorAll('[data-tool-row]')];
  const groups = [...document.querySelectorAll('.tools-group')];

  const state = { q: '', fmt: '', cat: '', access: '', view: 'cards' };

  const params = new URLSearchParams(location.search);
  const pCat = params.get('cat') || '';
  if (pCat && catBtns.some((b) => b.dataset.cat === pCat)) state.cat = pCat;
  const pAccess = params.get('access') || '';
  if (pAccess && accessBtns.some((b) => b.dataset.access === pAccess)) state.access = pAccess;
  const pFmt = (params.get('fmt') || '').toLowerCase();
  if (pFmt && fmtSel && [...fmtSel.options].some((o) => o.value === pFmt)) {
    state.fmt = pFmt;
    fmtSel.value = pFmt;
  }
  const pQ = params.get('q') || '';
  if (pQ && qIn) {
    qIn.value = pQ;
    state.q = pQ.trim().toLowerCase();
  }
  const pView = params.get('view') || '';
  if (pView === 'table' || pView === 'cards') state.view = pView;

  const syncControls = () => {
    for (const b of catBtns) {
      const on = (b.dataset.cat || '') === state.cat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    for (const b of accessBtns) {
      const on = (b.dataset.access || '') === state.access;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    for (const b of viewBtns) {
      const on = b.dataset.view === state.view;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (resetBtn) {
      resetBtn.hidden = !(state.q || state.fmt || state.cat || state.access);
    }
  };

  const syncUrl = () => {
    const next = new URLSearchParams();
    if (state.cat) next.set('cat', state.cat);
    if (state.access) next.set('access', state.access);
    if (state.fmt) next.set('fmt', state.fmt);
    if (state.q) next.set('q', qIn ? qIn.value.trim() : state.q);
    if (state.view === 'table') next.set('view', 'table');
    const qs = next.toString();
    const target = qs ? `${location.pathname}?${qs}${location.hash}` : `${location.pathname}${location.hash}`;
    if (target !== `${location.pathname}${location.search}${location.hash}`) {
      history.replaceState(null, '', target);
    }
  };

  const apply = (pushUrl = true) => {
    syncControls();
    const toks = state.q ? state.q.split(/\s+/).filter(Boolean) : [];
    const matches = (el) => {
      if (state.cat && el.dataset.cat !== state.cat) return false;
      if (state.access && !(el.dataset.access || '').split(/\s+/).includes(state.access)) return false;
      if (state.fmt && !(el.dataset.exports || '').split(/\s+/).includes(state.fmt)) return false;
      if (toks.length && !toks.every((t) => (el.dataset.q || '').includes(t))) return false;
      return true;
    };

    let visibleCount = 0;
    for (const card of cards) {
      const ok = matches(card);
      card.hidden = !ok;
      if (ok) visibleCount++;
    }
    for (const row of rows) {
      row.hidden = !matches(row);
    }
    for (const g of groups) {
      const n = g.querySelectorAll('[data-tool-card]:not([hidden])').length;
      g.hidden = n === 0;
      const cEl = g.querySelector('[data-group-count]');
      if (cEl) cEl.textContent = `(${n})`;
    }

    const isTable = state.view === 'table';
    root?.classList.toggle('is-table', isTable);
    if (cardsWrap) cardsWrap.hidden = isTable || visibleCount === 0;
    if (tableWrap) tableWrap.hidden = !isTable || visibleCount === 0;
    if (emptyEl) emptyEl.hidden = visibleCount > 0;
    if (countEl) countEl.textContent = `Showing ${visibleCount} of ${cards.length} tools`;
    if (pushUrl) syncUrl();
  };

  const resetFilters = () => {
    state.q = '';
    state.fmt = '';
    state.cat = '';
    state.access = '';
    if (qIn) qIn.value = '';
    if (fmtSel) fmtSel.value = '';
    apply();
  };

  qIn?.addEventListener('input', () => {
    state.q = qIn.value.trim().toLowerCase();
    apply();
  });
  fmtSel?.addEventListener('change', () => {
    state.fmt = fmtSel.value;
    apply();
  });
  for (const b of catBtns) {
    b.addEventListener('click', () => {
      state.cat = b.dataset.cat || '';
      apply();
    });
  }
  for (const b of accessBtns) {
    b.addEventListener('click', () => {
      state.access = b.dataset.access || '';
      apply();
    });
  }
  for (const b of viewBtns) {
    b.addEventListener('click', () => {
      state.view = b.dataset.view === 'table' ? 'table' : 'cards';
      apply();
    });
  }
  resetBtn?.addEventListener('click', resetFilters);
  clearBtn?.addEventListener('click', resetFilters);

  document.addEventListener('click', (e) => {
    const jump = e.target.closest('[data-tool-jump]');
    if (!jump) return;
    const id = jump.dataset.toolJump;
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    let dirty = false;
    if (target.hidden) {
      state.q = '';
      state.fmt = '';
      state.cat = '';
      state.access = '';
      if (qIn) qIn.value = '';
      if (fmtSel) fmtSel.value = '';
      dirty = true;
    }
    if (state.view !== 'cards') {
      state.view = 'cards';
      dirty = true;
    }
    if (dirty) apply();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    target.classList.remove('is-flash');
    void target.offsetWidth;
    target.classList.add('is-flash');
    clearTimeout(target.__flashTimer);
    target.__flashTimer = setTimeout(() => target.classList.remove('is-flash'), 1200);
    if (location.hash !== `#${id}`) {
      history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
    }
  });

  apply(false);

  // Production pipelines category filter
  const pipeBar = document.querySelector('[data-pipeline-bar]');
  if (pipeBar) {
    const pipeBtns = [...pipeBar.querySelectorAll('[data-pipe-filter]')];
    const pipeCards = [...document.querySelectorAll('.pipeline-card[data-pipe-cat]')];
    const pipeCount = pipeBar.querySelector('[data-pipeline-count]');
    let pcat = params.get('pcat') || '';
    if (pcat && !pipeBtns.some((b) => b.dataset.pipeFilter === pcat)) pcat = '';
    const applyPipes = (pushUrl = true) => {
      let shown = 0;
      for (const b of pipeBtns) {
        const on = (b.dataset.pipeFilter || '') === pcat;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      for (const c of pipeCards) {
        const ok = !pcat || c.dataset.pipeCat === pcat;
        c.hidden = !ok;
        if (ok) shown++;
      }
      if (pipeCount) pipeCount.textContent = `Showing ${shown} of ${pipeCards.length} pipelines`;
      if (pushUrl) {
        const next = new URLSearchParams(location.search);
        if (pcat) next.set('pcat', pcat); else next.delete('pcat');
        const qs = next.toString();
        history.replaceState(null, '', qs ? `${location.pathname}?${qs}${location.hash}` : `${location.pathname}${location.hash}`);
      }
    };
    for (const b of pipeBtns) {
      b.addEventListener('click', () => {
        pcat = b.dataset.pipeFilter || '';
        applyPipes(true);
      });
    }
    applyPipes(false);
  }
}
initToolsWorkbench();

// ---------------------------------------------------------------- family evolution plates (/f/<family>/)
function initEvolutionPlate() {
  const plate = document.querySelector('[data-evo-plate]');
  if (!plate) return;
  const dataEl = plate.querySelector('[data-evo-data]');
  const readout = plate.querySelector('[data-evo-readout]');
  const svg = plate.querySelector('.evo-svg');
  if (!dataEl || !readout || !svg) return;

  let data;
  try { data = JSON.parse(dataEl.textContent || '{}'); } catch { return; }
  const nodesMap = data.nodes || {};
  const defaultHtml = readout.innerHTML;
  const modeBtns = [...plate.querySelectorAll('[data-evo-mode]')];
  const nodeEls = [...svg.querySelectorAll('[data-evo-node]')];
  const edgeEls = [...svg.querySelectorAll('.evo-edge')];

  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let mode = 'all';
  let activeId = null;

  const setMode = (nextMode) => {
    mode = nextMode === 'explicit' ? 'explicit' : 'all';
    plate.dataset.mode = mode;
    for (const b of modeBtns) {
      const on = b.dataset.evoMode === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (activeId) highlight(activeId);
  };

  const clearHighlight = () => {
    activeId = null;
    plate.classList.remove('has-focus');
    for (const el of nodeEls) el.classList.remove('is-active', 'is-rel');
    for (const el of edgeEls) el.classList.remove('is-rel');
    readout.innerHTML = defaultHtml;
  };

  const highlight = (id) => {
    const info = nodesMap[id];
    if (!info) return;
    activeId = id;
    const ancs = mode === 'explicit' ? (info.ancestors_explicit || []) : (info.ancestors_all || []);
    const descs = mode === 'explicit' ? (info.descendants_explicit || []) : (info.descendants_all || []);
    const relSet = new Set([id, ...ancs, ...descs]);
    const ancSet = new Set([id, ...ancs]);
    const descSet = new Set([id, ...descs]);

    plate.classList.add('has-focus');
    for (const el of nodeEls) {
      const nid = el.dataset.evoNode;
      el.classList.toggle('is-active', nid === id);
      el.classList.toggle('is-rel', relSet.has(nid));
    }
    for (const el of edgeEls) {
      if (mode === 'explicit' && el.dataset.kind === 'cites') {
        el.classList.remove('is-rel');
        continue;
      }
      const f = el.dataset.from;
      const t = el.dataset.to;
      const onAncPath = ancSet.has(f) && ancSet.has(t);
      const onDescPath = descSet.has(f) && descSet.has(t);
      el.classList.toggle('is-rel', onAncPath || onDescPath);
    }

    const cmpIds = [id, ...((info.parents_explicit || []).slice(0, 1)), ...((info.children_explicit || []).slice(0, 2)), ...ancs, ...descs]
      .filter((x, i, arr) => x && arr.indexOf(x) === i)
      .slice(0, 4);
    const cmpHref = cmpIds.length >= 2 ? `/compare/?t=${encodeURIComponent(cmpIds.join(','))}` : `/compare/?t=${encodeURIComponent(id)}`;
    const metaBits = [
      info.year ? `${info.year}` : 'Undated',
      info.authority || '',
      `${ancs.length} ancestor${ancs.length === 1 ? '' : 's'}`,
      `${descs.length} descendant${descs.length === 1 ? '' : 's'}`,
    ].filter(Boolean);

    readout.innerHTML = `<div class="evo-readout-row">`
      + `<span class="evo-readout-spec"><a href="/t/${esc(id)}/"><strong>${esc(info.title)}</strong></a>${info.keystone ? ' <span class="evo-key-badge">Keystone</span>' : ''}</span>`
      + `<span class="evo-readout-meta mono">${esc(metaBits.join(' · '))}</span>`
      + `<span class="evo-readout-acts"><a href="/t/${esc(id)}/">Account →</a><a class="evo-readout-cmp" href="${esc(cmpHref)}">Compare lineage →</a></span>`
      + `</div>`
      + (info.summary ? `<p class="evo-readout-sum">${esc(info.summary)}</p>` : '');
  };

  for (const b of modeBtns) {
    b.addEventListener('click', () => setMode(b.dataset.evoMode));
  }
  for (const el of nodeEls) {
    const nid = el.dataset.evoNode;
    el.addEventListener('mouseenter', () => highlight(nid));
    el.addEventListener('focus', () => highlight(nid));
  }
  svg.addEventListener('mouseleave', () => {
    if (!svg.contains(document.activeElement)) clearHighlight();
  });
  plate.addEventListener('focusout', (e) => {
    if (!plate.contains(e.relatedTarget)) clearHighlight();
  });
  setMode('all');
}
initEvolutionPlate();

// ---------------------------------------------------------------- texelbench before/after comparison slider
function initTexelBench() {
  const study = document.querySelector('[data-bench-study]');
  if (!study) return;
  const payloadEl = study.querySelector('[data-bench-payload]');
  const compare = study.querySelector('[data-bench-compare]');
  const range = study.querySelector('[data-bench-range]');
  const imgLeft = study.querySelector('[data-bench-img-left]');
  const imgRight = study.querySelector('[data-bench-img-right]');
  const lblLeft = study.querySelector('[data-bench-label-left]');
  const lblRight = study.querySelector('[data-bench-label-right]');
  if (!payloadEl || !compare || !range || !imgLeft || !imgRight) return;

  let data;
  try { data = JSON.parse(payloadEl.textContent || '{}'); } catch { return; }
  let activeCam = 'hero';
  let activeLeft = Object.keys(data.lefts || {})[0] || 'variant-1';

  const setPos = (pct) => {
    const clamped = Math.max(0, Math.min(100, Number(pct)));
    compare.style.setProperty('--pos', `${clamped}%`);
    range.value = String(Math.round(clamped));
  };

  const syncViews = () => {
    const left = data.lefts?.[activeLeft];
    const right = data.right;
    if (!left || !right) return;
    if (left.shots?.[activeCam]) imgLeft.src = left.shots[activeCam];
    if (right.shots?.[activeCam]) imgRight.src = right.shots[activeCam];
    if (lblLeft) lblLeft.textContent = left.label;
    if (lblRight) lblRight.textContent = right.label;
    for (const b of study.querySelectorAll('[data-bench-cam]')) {
      const on = b.dataset.benchCam === activeCam;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    for (const b of study.querySelectorAll('[data-bench-left]')) {
      const on = b.dataset.benchLeft === activeLeft;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (liveOn) syncLiveFrames(true);
  };

  // Part 5: Live Side-by-Side Synchronized WebGL2 Inspector
  const liveBtn = study.querySelector('[data-bench-live-sync]');
  const liveStage = study.querySelector('[data-bench-live-stage]');
  const frameL = study.querySelector('[data-bench-live-frame="left"]');
  const frameR = study.querySelector('[data-bench-live-frame="right"]');
  const liveLblL = study.querySelector('[data-bench-live-label="left"]');
  const liveLblR = study.querySelector('[data-bench-live-label="right"]');
  const liveLinkL = study.querySelector('[data-bench-live-open="left"]');
  let liveOn = false;
  let loadedLeftUrl = '';
  let loadedRightUrl = '';

  const broadcastPreset = (preset) => {
    if (!liveOn) return;
    frameL?.contentWindow?.postMessage({ type: 'texel-preset', preset }, '*');
    frameR?.contentWindow?.postMessage({ type: 'texel-preset', preset }, '*');
  };

  const syncLiveFrames = (sendPreset = false) => {
    if (!liveStage || !frameL || !frameR) return;
    const left = data.lefts?.[activeLeft];
    const right = data.right;
    const leftDemo = left?.demo_url || '/bench/demos/baseline-t1/';
    const rightDemo = right?.demo_url || '/bench/demos/live-v2-t1/';
    const urlL = `${leftDemo}?embed=1&side=left`;
    const urlR = `${rightDemo}?embed=1&side=right`;
    if (liveLblL && left) liveLblL.textContent = left.label;
    if (liveLblR && right) liveLblR.textContent = right.label;
    if (liveLinkL) liveLinkL.href = leftDemo;
    if (loadedLeftUrl !== urlL) { frameL.src = urlL; loadedLeftUrl = urlL; }
    if (loadedRightUrl !== urlR) { frameR.src = urlR; loadedRightUrl = urlR; }
    if (sendPreset) broadcastPreset(activeCam);
  };

  if (liveBtn && liveStage) {
    liveBtn.addEventListener('click', () => {
      liveOn = !liveOn;
      liveBtn.classList.toggle('is-on', liveOn);
      liveBtn.setAttribute('aria-pressed', liveOn ? 'true' : 'false');
      liveBtn.textContent = liveOn ? 'Back to Screenshot Slider' : 'Switch to Live 3D Sync';
      compare.hidden = liveOn;
      liveStage.hidden = !liveOn;
      if (liveOn) {
        syncLiveFrames(false);
      } else {
        if (frameL) frameL.src = 'about:blank';
        if (frameR) frameR.src = 'about:blank';
        loadedLeftUrl = '';
        loadedRightUrl = '';
      }
    });
    window.addEventListener('message', (ev) => {
      if (!liveOn || !ev.data || ev.data.type !== 'texel-cam-sync') return;
      if (ev.data.source === 'left') frameR?.contentWindow?.postMessage(ev.data, '*');
      else if (ev.data.source === 'right') frameL?.contentWindow?.postMessage(ev.data, '*');
    });
  }

  range.addEventListener('input', () => setPos(range.value));
  for (const b of study.querySelectorAll('[data-bench-cam]')) {
    b.addEventListener('click', () => { activeCam = b.dataset.benchCam; syncViews(); });
  }
  for (const b of study.querySelectorAll('[data-bench-left]')) {
    b.addEventListener('click', () => { activeLeft = b.dataset.benchLeft; syncViews(); });
  }
  setPos(50);
  syncViews();
}
initTexelBench();

// TexelBench challenge prompt/CLI copy buttons
for (const btn of document.querySelectorAll('[data-bench-copy-prompt]')) {
  btn.addEventListener('click', async () => {
    const text = btn.getAttribute('data-bench-copy-prompt') || '';
    if (!text) return;
    const orig = btn.textContent;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied Prompt & CLI ✓';
    } catch {
      btn.textContent = 'Copy failed';
    }
    setTimeout(() => { btn.textContent = orig; }, 1800);
  });
}

// ---------------------------------------------------------------- live specimen lab (progressive enhancement)
if (document.querySelector('figure.plate[data-technique]')) {
  import('./specimen-lab.js').then((m) => m.initSpecimenLab()).catch(() => {});
}

// ---------------------------------------------------------------- multiplayer cross studio
if (document.querySelector('[data-studio]')) {
  import('./studio.js').then((m) => m.initStudio()).catch(() => {});
}
