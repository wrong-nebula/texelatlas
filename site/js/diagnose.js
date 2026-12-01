// diagnose.js: Interactive visual symptom & full-corpus field-mark matcher for /diagnose/.
// Zero external dependencies; page remains 100% readable without JS.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const SHORT_DOMAIN = {
  gi: 'Light & GI',
  visibility: 'Shadows & AO',
  materials: 'Materials',
  npr: 'Stylized',
  geometry: 'Geometry & SDF',
  procgen: 'Procedural',
  volumes: 'Volumes & sky',
  simulation: 'Simulation',
  capture: 'Capture & splats',
  genai: 'Generative 3D',
  post: 'Post & color',
  performance: 'Performance',
};

function highlightTokens(text, tokens) {
  let out = esc(text);
  for (const tok of tokens) {
    if (tok.length < 2) continue;
    const safe = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(${safe})`, 'ig'), '<mark>$1</mark>');
  }
  return out;
}

function initDiagnose() {
  const grid = document.querySelector('[data-diag-grid]');
  if (!grid) return;

  const searchInput = document.querySelector('[data-diag-search]');
  const resetBtn = document.querySelector('[data-diag-reset]');
  const resetInlineBtn = document.querySelector('[data-diag-reset-inline]');
  const countEl = document.querySelector('[data-diag-count]');
  const emptyEl = document.querySelector('[data-diag-empty]');
  const catBtns = [...document.querySelectorAll('[data-diag-cat]')];
  const exampleBtns = [...document.querySelectorAll('[data-diag-example]')];
  const cards = [...document.querySelectorAll('[data-diag-card]')];

  const corpusSection = document.querySelector('[data-diag-corpus]');
  const corpusTitle = document.querySelector('[data-diag-corpus-title]');
  const corpusList = document.querySelector('[data-diag-corpus-list]');
  const corpusCompare = document.querySelector('[data-diag-corpus-compare]');

  let activeCat = 'all';
  let query = '';
  let corpusPromise = null;
  let corpusData = null;

  async function ensureCorpus() {
    if (corpusData) return corpusData;
    if (!corpusPromise) {
      corpusPromise = fetch('/api/v1/symptoms.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { corpusData = d; return d; })
        .catch(() => null);
    }
    return corpusPromise;
  }

  function syncUrl() {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (activeCat !== 'all') params.set('cat', activeCat);
    const qs = params.toString();
    const next = qs ? `${location.pathname}?${qs}` : location.pathname;
    history.replaceState(null, '', next);
  }

  async function renderCorpusMatches(rawQuery) {
    const q = rawQuery.trim().toLowerCase();
    if (!q || q.length < 2) {
      if (corpusSection) corpusSection.hidden = true;
      return;
    }
    const data = await ensureCorpus();
    if (!data || !Array.isArray(data.failure_index)) return;
    // Ignore stale results if user kept typing
    if (query.trim().toLowerCase() !== q) return;

    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    if (!tokens.length) {
      if (corpusSection) corpusSection.hidden = true;
      return;
    }

    const scored = [];
    for (const item of data.failure_index) {
      const titleLow = item.title.toLowerCase();
      const matchedMarks = [];
      let score = 0;

      for (const mark of item.marks || []) {
        const low = mark.toLowerCase();
        if (low.includes(q)) {
          score += 12;
          matchedMarks.push(mark);
        } else {
          let hits = 0;
          for (const tok of tokens) if (low.includes(tok)) hits += 1;
          if (hits > 0) {
            score += hits === tokens.length ? 6 : hits * 2;
            matchedMarks.push(mark);
          }
        }
      }

      if (titleLow.includes(q)) score += 8;
      else {
        for (const tok of tokens) if (titleLow.includes(tok)) score += 2;
      }

      if (score > 0 && (matchedMarks.length > 0 || titleLow.includes(q))) {
        scored.push({ item, score, matchedMarks: matchedMarks.length ? matchedMarks : (item.marks || []).slice(0, 2) });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
    const top = scored.slice(0, 14);

    if (!corpusSection || !corpusList || !corpusTitle) return;
    corpusSection.hidden = false;

    if (!top.length) {
      corpusTitle.textContent = `No field marks matching “${rawQuery.trim()}”`;
      corpusList.innerHTML = `<li class="diag-corpus-empty">Try broader visual terms such as <code>acne</code>, <code>ghosting</code>, <code>banding</code>, <code>seam</code>, <code>shimmer</code>, <code>halo</code>, or <code>noise</code>.</li>`;
      if (corpusCompare) corpusCompare.hidden = true;
      return;
    }

    corpusTitle.textContent = `${scored.length} technique${scored.length === 1 ? '' : 's'} mention “${rawQuery.trim()}” in field marks${scored.length > top.length ? ` (showing top ${top.length})` : ''}`;
    if (corpusCompare) {
      if (top.length >= 2) {
        const cmpIds = top.slice(0, 4).map((x) => x.item.id).join(',');
        corpusCompare.href = `/compare/?t=${encodeURIComponent(cmpIds)}`;
        corpusCompare.textContent = `Compare top ${Math.min(4, top.length)} matches →`;
        corpusCompare.hidden = false;
      } else {
        corpusCompare.hidden = true;
      }
    }

    corpusList.innerHTML = top.map(({ item, matchedMarks }) => {
      const domLabel = SHORT_DOMAIN[item.domain] || item.domain;
      const wt = item.weight_x != null ? `<span class="diag-wt">${item.weight_x < 10 ? item.weight_x.toFixed(1) : Math.round(item.weight_x)}×</span>` : '';
      const marksHtml = matchedMarks.slice(0, 2).map((m) => `<li>${highlightTokens(m, tokens)}</li>`).join('');
      return `<li class="diag-corpus-item">
        <div class="diag-corpus-head">
          <a class="diag-corpus-link" href="/t/${esc(item.id)}/">${esc(item.title)}</a>
          <span class="diag-corpus-meta">${esc(domLabel)} ${wt}</span>
        </div>
        <ul class="diag-corpus-marks">${marksHtml}</ul>
      </li>`;
    }).join('');
  }

  function applyFilter() {
    const q = query.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    let visible = 0;

    for (const card of cards) {
      const cat = card.dataset.cat || '';
      const hay = card.dataset.search || '';
      const catOk = activeCat === 'all' || cat === activeCat;
      const qOk = !tokens.length || tokens.every((tok) => hay.includes(tok));
      const show = catOk && qOk;
      card.hidden = !show;
      if (show) visible += 1;
    }

    if (countEl) {
      countEl.textContent = `${visible} of ${cards.length} visual plate${cards.length === 1 ? '' : 's'}`;
    }
    if (emptyEl) emptyEl.hidden = visible > 0;
    if (resetBtn) resetBtn.hidden = !(q || activeCat !== 'all');

    for (const btn of catBtns) {
      const isAct = btn.dataset.diagCat === activeCat;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    }

    syncUrl();
    renderCorpusMatches(query);
  }

  function resetAll() {
    activeCat = 'all';
    query = '';
    if (searchInput) searchInput.value = '';
    applyFilter();
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      query = searchInput.value;
      applyFilter();
    });
  }

  for (const btn of catBtns) {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.diagCat || 'all';
      applyFilter();
    });
  }

  for (const btn of exampleBtns) {
    btn.addEventListener('click', () => {
      activeCat = 'all';
      query = btn.dataset.diagExample || '';
      if (searchInput) {
        searchInput.value = query;
        searchInput.focus();
      }
      applyFilter();
    });
  }

  if (resetBtn) resetBtn.addEventListener('click', resetAll);
  if (resetInlineBtn) resetInlineBtn.addEventListener('click', resetAll);

  // Hydrate initial state from URL query (?q=...&cat=...)
  const params = new URLSearchParams(location.search);
  const initQ = params.get('q') || '';
  const initCat = params.get('cat') || 'all';
  if (initQ || (initCat && initCat !== 'all')) {
    query = initQ;
    if (searchInput) searchInput.value = initQ;
    if (catBtns.some((b) => b.dataset.diagCat === initCat)) activeCat = initCat;
    applyFilter();
  }
}

initDiagnose();
