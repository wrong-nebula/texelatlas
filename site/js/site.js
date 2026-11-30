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

// ---------------------------------------------------------------- choose
const chooseForm = document.querySelector('[data-choose]');
if (chooseForm) {
  const out = document.querySelector('[data-choose-out]');
  const count = document.querySelector('[data-choose-count]');
  const RANK = { builtin: 0, official: 1, plugin: 2, none: 3, 'n/a': 5, unknown: 4 };
  const LABEL = { builtin: 'Built in', official: 'Official add-on', plugin: 'Plugin', none: 'Implement it', 'n/a': 'Not applicable', unknown: 'Not researched' };
  const MARK = { builtin: 'm-builtin', official: 'm-official', plugin: 'm-plugin', none: 'm-none', 'n/a': 'm-na', unknown: 'm-unknown' };
  const SPEED = { realtime: 0, interactive: 1, offline: 2 };
  let rows = null;
  const params = new URLSearchParams(location.search);
  for (const [k, v] of params) if (chooseForm.elements[k]) chooseForm.elements[k].value = v;
  const run = async () => {
    rows ||= (await (await fetch('/api/v1/choose.json')).json()).rows;
    const f = Object.fromEntries(new FormData(chooseForm));
    const qt = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
    let list = rows.filter((r) =>
      (!f.stage || r.stage === f.stage) &&
      (!f.realtime || (f.realtime === 'realtime' ? r.realtime === 'realtime' : f.realtime === 'interactive' ? SPEED[r.realtime] <= 1 : true)) &&
      (!f.style || r.style === f.style || r.style === 'both') &&
      (!f.dynamic || r.dynamic === f.dynamic || r.dynamic === 'both') &&
      (!f.engine || r.support?.[f.engine] !== 'n/a') &&
      (!qt.length || qt.every((t) => `${r.title} ${r.trade_offs} ${r.stage} ${r.domain}`.toLowerCase().includes(t))));
    const cost = { cheap: 0, medium: 1, heavy: 2, offline: 3 };
    list.sort((a, b) => (f.engine ? RANK[a.support?.[f.engine] || 'unknown'] - RANK[b.support?.[f.engine] || 'unknown'] : 0) || (b.presets_rendered - a.presets_rendered) || ((cost[a.cost] ?? 2) - (cost[b.cost] ?? 2)) || a.title.localeCompare(b.title));
    const shown = list.slice(0, 60);
    count.textContent = `${list.length} technique${list.length === 1 ? '' : 's'} fit${f.engine ? `, ranked by support in ${chooseForm.elements.engine.selectedOptions[0].text}` : ''}${list.length > 60 ? ' (showing 60)' : ''}.`;
    out.innerHTML = shown.map((r) => {
      const lvl = f.engine ? (r.support?.[f.engine] || 'unknown') : null;
      return `<li class="species-row" style="grid-template-columns:minmax(0,1fr) auto"><div><h3><a href="/t/${r.id}/">${esc(r.title)}</a>${r.authority ? ` <span class="authority">${esc(r.authority)}</span>` : ''}</h3><p>${esc(r.trade_offs.slice(0, 220))}${r.trade_offs.length > 220 ? '…' : ''}</p><div class="tags"><span>${esc(r.realtime)}</span><span>${esc(r.stage)}</span>${r.cost ? `<span>${esc(r.cost)}</span>` : ''}</div></div>${lvl ? `<span class="row-lvl"><svg class="mark" aria-hidden="true"><use href="#${MARK[lvl]}"/></svg>${LABEL[lvl]}</span>` : ''}</li>`;
    }).join('');
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  };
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

// ---------------------------------------------------------------- live specimen lab (progressive enhancement)
if (document.querySelector('figure.plate[data-technique]')) {
  import('./specimen-lab.js').then((m) => m.initSpecimenLab()).catch(() => {});
}

// ---------------------------------------------------------------- multiplayer cross studio
if (document.querySelector('[data-studio]')) {
  import('./studio.js').then((m) => m.initStudio()).catch(() => {});
}
