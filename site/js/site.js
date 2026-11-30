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
  const specBox = document.querySelector('[data-stack-spec]');
  const autoBtn = document.querySelector('[data-stack-auto]');
  const clearBtn = document.querySelector('[data-stack-clear]');
  const RANK = { builtin: 0, official: 1, plugin: 2, none: 3, 'n/a': 5, unknown: 4 };
  const LABEL = { builtin: 'Built in', official: 'Official add-on', plugin: 'Plugin', none: 'Implement it', 'n/a': 'Not applicable', unknown: 'Not researched' };
  const MARK = { builtin: 'm-builtin', official: 'm-official', plugin: 'm-plugin', none: 'm-none', 'n/a': 'm-na', unknown: 'm-unknown' };
  const SPEED = { realtime: 0, interactive: 1, offline: 2 };
  const BUDGET_COSTS = { '8ms': new Set(['cheap']), '16ms': new Set(['cheap', 'medium']) };
  let rows = null;
  let toolsMap = null;
  let lastFiltered = [];
  const params = new URLSearchParams(location.search);
  const selected = new Set((params.get('stack') || '').split(',').filter(Boolean));
  for (const [k, v] of params) if (k !== 'stack' && chooseForm.elements[k]) chooseForm.elements[k].value = v;

  const ensureData = async () => {
    if (!rows) {
      const [c, tl] = await Promise.all([
        fetch('/api/v1/choose.json').then((r) => r.json()),
        fetch('/api/v1/tools.json').then((r) => r.json()).catch(() => ({ tools: [] })),
      ]);
      rows = c.rows;
      toolsMap = Object.fromEntries((tl.tools || []).map((t) => [t.id, t]));
    }
  };

  const renderSpec = (f) => {
    if (!specBox) return;
    if (!selected.size || !rows) { specBox.hidden = true; specBox.innerHTML = ''; return; }
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    const picks = [...selected].map((id) => byId[id]).filter(Boolean);
    if (!picks.length) { specBox.hidden = true; specBox.innerHTML = ''; return; }
    const eng = f.engine || '';
    const engLabel = eng ? chooseForm.elements.engine.selectedOptions[0].text : 'Any engine';
    const matchedToolIds = [...new Set(picks.flatMap((r) => r.tools || []))];
    const matchedTools = matchedToolIds.map((id) => toolsMap?.[id]).filter(Boolean);
    const liveIds = picks.filter((r) => r.live).map((r) => r.id);
    const studioUrl = `/studio/#nodes=${encodeURIComponent(picks.slice(0, 4).map((r) => r.id).join(','))}`;

    const mdLines = [
      `# Render Pipeline Spec (${engLabel}${f.budget ? ` · ${f.budget}` : ''}${f.platform ? ` · ${f.platform}` : ''})`,
      '',
      ...picks.map((r, i) => {
        const lvl = eng ? (r.support?.[eng] || 'unknown') : null;
        const how = eng ? (r.support_how?.[eng] || '') : '';
        return `${i + 1}. **${r.title}** (\`${r.stage}\`, \`${r.cost || r.realtime}\`${r.gpu_weight ? `, \`${r.gpu_weight.weight_x}× baseline · ${r.gpu_weight.p50_ms} ms\`` : ''})${lvl ? ` — ${LABEL[lvl]}${how ? `: \`${how}\`` : ''}` : ''}\n   - Ref: ${r.url}${r.live ? ` ([Live WebGL2](${r.url}#live))` : ''}`;
      }),
      ...(matchedTools.length ? ['', '## Matched Tools & Hosted Runners', ...matchedTools.map((t) => `- [${t.name}](${t.url}) (${(t.access || []).join(', ')})`)] : []),
      '',
      `Studio link: https://texelatlas.vercel.app${studioUrl}`,
    ].join('\n');

    const jsonSpec = JSON.stringify({
      constraints: Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
      techniques: picks.map((r) => ({
        id: r.id, title: r.title, stage: r.stage, cost: r.cost, realtime: r.realtime, live_shader: r.live,
        ...(r.gpu_weight ? { gpu_weight: { weight_x: r.gpu_weight.weight_x, tier: r.gpu_weight.tier, p50_ms: r.gpu_weight.p50_ms, gpu: r.gpu_weight.gpu, resolution: r.gpu_weight.resolution } } : {}),
        ...(eng ? { engine_support: r.support?.[eng] || 'unknown', engine_switch: r.support_how?.[eng] || null } : {}),
        url: r.url,
      })),
      tools: matchedTools.map((t) => ({ id: t.id, name: t.name, url: t.url, docs_url: t.docs_url || null, mcp: !!t.mcp })),
      studio_url: `https://texelatlas.vercel.app${studioUrl}`,
    }, null, 2);

    specBox.hidden = false;
    specBox.innerHTML = `<div class="stack-head">
      <div><strong>Render Pipeline Spec (${picks.length} technique${picks.length === 1 ? '' : 's'})</strong><span class="stack-sub">${esc(engLabel)}${f.budget ? ` · ${esc(f.budget)}` : ''}${f.platform ? ` · ${esc(f.platform)}` : ''}${liveIds.length ? ` · ${liveIds.length} live WebGL2` : ''}</span></div>
      <div class="stack-acts">
        <button type="button" class="lab-btn" data-copy-spec-md>Copy Markdown</button>
        <button type="button" class="lab-btn" data-copy-spec-json>Copy JSON</button>
        <a class="lab-btn solid" href="${studioUrl}">Open stack in Studio →</a>
      </div>
    </div>
    <ol class="stack-list">${picks.map((r) => {
      const lvl = eng ? (r.support?.[eng] || 'unknown') : null;
      const how = eng ? (r.support_how?.[eng] || '') : '';
      return `<li><span class="stack-stage">${esc(r.stage)}</span><a href="/t/${r.id}/">${esc(r.title)}</a>${r.live ? ` <a class="tool-tag" href="/t/${r.id}/#live">Live</a>` : ''}${lvl ? ` <span class="tool-tag">${esc(LABEL[lvl])}</span>` : ''}${how ? ` <code class="stack-how">${esc(how.slice(0, 72))}${how.length > 72 ? '…' : ''}</code>` : ''}<button type="button" class="stack-rm" data-stack-toggle="${esc(r.id)}" aria-label="Remove ${esc(r.title)}">×</button></li>`;
    }).join('')}</ol>
    ${matchedTools.length ? `<div class="stack-tools"><span>Matched tools:</span> ${matchedTools.slice(0, 8).map((t) => `<a href="/tools/#${esc(t.id)}">${esc(t.name)}</a>`).join(' · ')}</div>` : ''}`;

    specBox.querySelector('[data-copy-spec-md]')?.addEventListener('click', async (ev) => {
      try { await navigator.clipboard.writeText(mdLines); ev.target.textContent = 'Copied MD'; setTimeout(() => (ev.target.textContent = 'Copy Markdown'), 1400); } catch {}
    });
    specBox.querySelector('[data-copy-spec-json]')?.addEventListener('click', async (ev) => {
      try { await navigator.clipboard.writeText(jsonSpec); ev.target.textContent = 'Copied JSON'; setTimeout(() => (ev.target.textContent = 'Copy JSON'), 1400); } catch {}
    });
  };

  const syncUrl = (f) => {
    const entries = Object.entries(f).filter(([, v]) => v);
    if (selected.size) entries.push(['stack', [...selected].join(',')]);
    const qs = new URLSearchParams(entries).toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  };

  const run = async () => {
    await ensureData();
    const f = Object.fromEntries(new FormData(chooseForm));
    const qt = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
    let list = rows.filter((r) =>
      (!f.stage || r.stage === f.stage) &&
      (!f.realtime || (f.realtime === 'realtime' ? r.realtime === 'realtime' : f.realtime === 'interactive' ? SPEED[r.realtime] <= 1 : true)) &&
      (!f.budget || (f.budget === 'offline' ? true : (r.realtime === 'realtime' && (!r.cost || BUDGET_COSTS[f.budget].has(r.cost))))) &&
      (!f.platform || (f.platform === 'web' ? (r.platforms || []).some((p) => p === 'webgl' || p === 'webgpu' || p === 'web') : (r.platforms || []).includes(f.platform))) &&
      (!f.live || r.live) &&
      (!f.style || r.style === f.style || r.style === 'both') &&
      (!f.dynamic || r.dynamic === f.dynamic || r.dynamic === 'both') &&
      (!f.engine || r.support?.[f.engine] !== 'n/a') &&
      (!qt.length || qt.every((t) => `${r.title} ${r.trade_offs} ${r.stage} ${r.domain}`.toLowerCase().includes(t))));
    const cost = { cheap: 0, medium: 1, heavy: 2, offline: 3 };
    const gwScore = (r) => (r.gpu_weight && typeof r.gpu_weight.weight_x === 'number' ? r.gpu_weight.weight_x : 1e6);
    list.sort((a, b) => (f.engine ? RANK[a.support?.[f.engine] || 'unknown'] - RANK[b.support?.[f.engine] || 'unknown'] : 0) || (f.budget && f.budget !== 'offline' ? gwScore(a) - gwScore(b) : 0) || (Number(b.live) - Number(a.live)) || (b.presets_rendered - a.presets_rendered) || ((cost[a.cost] ?? 2) - (cost[b.cost] ?? 2)) || a.title.localeCompare(b.title));
    lastFiltered = list;
    const shown = list.slice(0, 60);
    count.textContent = `${list.length} technique${list.length === 1 ? '' : 's'} fit${f.engine ? `, ranked by support in ${chooseForm.elements.engine.selectedOptions[0].text}` : ''}${list.length > 60 ? ' (showing 60)' : ''}.`;
    out.innerHTML = shown.map((r) => {
      const lvl = f.engine ? (r.support?.[f.engine] || 'unknown') : null;
      const how = f.engine ? (r.support_how?.[f.engine] || '') : '';
      const inStack = selected.has(r.id);
      const gwTag = r.gpu_weight ? `<span class="tool-tag" title="${esc(`${r.gpu_weight.p50_ms} ms p50 on ${r.gpu_weight.gpu} @ ${r.gpu_weight.resolution}`)}">${esc(r.gpu_weight.weight_x)}× GPU · ${esc(r.gpu_weight.p50_ms)} ms</span>` : '';
      return `<li class="species-row" style="grid-template-columns:minmax(0,1fr) auto"><div><h3><a href="/t/${r.id}/">${esc(r.title)}</a>${r.authority ? ` <span class="authority">${esc(r.authority)}</span>` : ''}${r.live ? ` <a class="tool-tag" href="/t/${r.id}/#live">Live WebGL2</a>` : ''}${gwTag ? ` ${gwTag}` : ''}</h3><p>${esc(r.trade_offs.slice(0, 220))}${r.trade_offs.length > 220 ? '…' : ''}</p>${how ? `<p class="choose-how"><code>${esc(how)}</code></p>` : ''}<div class="tags"><span>${esc(r.realtime)}</span><span>${esc(r.stage)}</span>${r.cost ? `<span>${esc(r.cost)}</span>` : ''}${r.gpu_weight ? `<span>weight: ${esc(r.gpu_weight.tier)}</span>` : ''}${(r.tools || []).slice(0, 2).map((tid) => toolsMap?.[tid] ? `<span>${esc(toolsMap[tid].name)}</span>` : '').join('')}</div></div><div class="choose-row-right">${lvl ? `<span class="row-lvl"><svg class="mark" aria-hidden="true"><use href="#${MARK[lvl]}"/></svg>${LABEL[lvl]}</span>` : ''}<button type="button" class="lab-btn${inStack ? ' solid' : ''}" data-stack-toggle="${esc(r.id)}">${inStack ? 'In stack ✓' : '+ Stack'}</button></div></li>`;
    }).join('');
    renderSpec(f);
    syncUrl(f);
  };

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-stack-toggle]');
    if (!t) return;
    const id = t.dataset.stackToggle;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    run();
  });
  autoBtn?.addEventListener('click', () => {
    selected.clear();
    const stagesPicked = new Set();
    for (const r of lastFiltered) {
      if (stagesPicked.has(r.stage)) continue;
      selected.add(r.id);
      stagesPicked.add(r.stage);
      if (selected.size >= 5) break;
    }
    run();
  });
  clearBtn?.addEventListener('click', () => { selected.clear(); run(); });
  chooseForm.addEventListener('input', run);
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
  const domainSel = benchPage.querySelector('[data-bench-domain]');
  const searchIn = benchPage.querySelector('[data-bench-search]');
  const sortSel = benchPage.querySelector('[data-bench-sort]');
  const resetBtn = benchPage.querySelector('[data-bench-reset]');
  const histSvg = benchPage.querySelector('[data-bench-histogram]');
  const histMob = benchPage.querySelector('.bench-hist-mobile');
  const histBands = [...benchPage.querySelectorAll('[data-bench-hist-tier]')];
  const tierBtns = [...benchPage.querySelectorAll('[data-bench-tier]')];
  const sortCols = [...benchPage.querySelectorAll('[data-bench-sort-col]')];

  if (controls && tbody) {
    controls.hidden = false;
    const allRows = [...tbody.querySelectorAll('tr')];
    const emptyRow = document.createElement('tr');
    emptyRow.className = 'bench-empty-row';
    emptyRow.hidden = true;
    emptyRow.innerHTML = '<td colspan="6" style="padding:20px 0;color:var(--ink-2)">No specimens match these filters.</td>';
    const state = { tier: 'all', domain: '', q: '', sort: 'weight-asc' };

    // Read initial query parameters if present
    const params = new URLSearchParams(location.search);
    if (params.get('tier') && tierBtns.some((b) => b.dataset.benchTier === params.get('tier'))) state.tier = params.get('tier');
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
        resetBtn.hidden = state.tier === 'all' && !state.domain && !state.q;
      }
    };

    const syncUrl = () => {
      const next = new URLSearchParams();
      if (state.tier !== 'all') next.set('tier', state.tier);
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
        const okDomain = !state.domain || tr.dataset.domain === state.domain;
        const okQuery = !toks.length || toks.every((t) => (tr.dataset.title || '').includes(t));
        const show = okTier && okDomain && okQuery;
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
      state.domain = '';
      state.q = '';
      if (domainSel) domainSel.value = '';
      if (searchIn) searchIn.value = '';
      apply();
    });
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

// ---------------------------------------------------------------- live specimen lab (progressive enhancement)
if (document.querySelector('figure.plate[data-technique]')) {
  import('./specimen-lab.js').then((m) => m.initSpecimenLab()).catch(() => {});
}

// ---------------------------------------------------------------- multiplayer cross studio
if (document.querySelector('[data-studio]')) {
  import('./studio.js').then((m) => m.initStudio()).catch(() => {});
}
