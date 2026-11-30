// Minimal, safe markdown → HTML for the prose we author (paragraphs, lists, emphasis,
// inline code, fenced code, links, technique cross-links written as [[id]]).
import { escapeHtml } from './util.mjs';

function renderInlineTex(expr) {
  let s = expr
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\hat\{([^{}]+)\}/g, '$1\u0302')
    .replace(/\\(?:t|d)?frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\approx(?![a-zA-Z])/g, '≈')
    .replace(/\\propto(?![a-zA-Z])/g, '∝')
    .replace(/\\times(?![a-zA-Z])/g, '×')
    .replace(/\\in(?![a-zA-Z])/g, '∈')
    .replace(/\\le(?![a-zA-Z])/g, '≤')
    .replace(/\\ge(?![a-zA-Z])/g, '≥')
    .replace(/\\pm(?![a-zA-Z])/g, '±')
    .replace(/\\cdot(?![a-zA-Z])/g, '·')
    .replace(/\\tau(?![a-zA-Z])/g, 'τ')
    .replace(/\\phi(?![a-zA-Z])/g, 'φ')
    .replace(/\\Phi(?![a-zA-Z])/g, 'Φ')
    .replace(/\\theta(?![a-zA-Z])/g, 'θ')
    .replace(/\\alpha(?![a-zA-Z])/g, 'α')
    .replace(/\\beta(?![a-zA-Z])/g, 'β')
    .replace(/\\gamma(?![a-zA-Z])/g, 'γ')
    .replace(/\\lambda(?![a-zA-Z])/g, 'λ')
    .replace(/\\omega(?![a-zA-Z])/g, 'ω')
    .replace(/\\pi(?![a-zA-Z])/g, 'π')
    .replace(/\\sigma(?![a-zA-Z])/g, 'σ')
    .replace(/\\Delta(?![a-zA-Z])/g, 'Δ')
    .replace(/\\,/g, ' ')
    .replace(/\\%/g, '%')
    .replace(/\\([{}])/g, '$1')
    .replace(/√\(([0-9a-zA-Z])\)/g, '√$1')
    .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
    .replace(/\^([0-9a-zA-Z+-])/g, '<sup>$1</sup>')
    .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
    .replace(/_([0-9a-zA-Z])/g, '<sub>$1</sub>');
  return `<span class="math">${s}</span>`;
}

function inline(s, ctx = {}) {
  let out = escapeHtml(s);
  // code spans first (protect contents)
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  // inline $...$ math (protect rendered HTML from * / _ transforms)
  const maths = [];
  out = out.replace(/\$([^$\n]+?)\$/g, (_, m) => { maths.push(renderInlineTex(m)); return `\u0001${maths.length - 1}\u0001`; });
  // [[technique-id]] or [[technique-id|label]]
  out = out.replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id, label) => {
    const t = ctx.techniques?.get(id);
    if (!t) return label || id;
    return `<a class="xref" href="/t/${id}/">${label || escapeHtml(t.title)}</a>`;
  });
  // [label](url): http(s), site-relative, or bare technique id slug
  out = out.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g, (_, l, u) => `<a href="${u}"${u.startsWith('http') ? ' rel="noopener"' : ''}>${l}</a>`);
  out = out.replace(/\[([^\]]+)\]\(([a-z0-9-]+)\)/g, (m, l, id) => {
    const t = ctx.techniques?.get(id);
    if (!t) return l;
    const text = l.toLowerCase() === id ? escapeHtml(t.title) : l;
    return `<a class="xref" href="/t/${id}/">${text}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  out = out.replace(/\u0001(\d+)\u0001/g, (_, i) => maths[+i]);
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => {
    const c = codes[+i];
    const t = ctx.techniques?.get(c);
    return t ? `<a class="xref" href="/t/${c}/">${escapeHtml(t.title)}</a>` : `<code>${c}</code>`;
  });
  return out;
}

/** Auto-link bare technique ids/titles is NOT done; authors link explicitly. */
export function md(src = '', ctx = {}) {
  const lines = String(src).replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let para = [], list = null, code = null;
  const flushPara = () => { if (para.length) { html.push(`<p>${inline(para.join(' '), ctx)}</p>`); para = []; } };
  const flushList = () => { if (list) { html.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i, ctx)}</li>`).join('')}</${list.tag}>`); list = null; } };
  for (const line of lines) {
    if (code) {
      if (/^```/.test(line)) { html.push(`<pre><code${code.lang ? ` class="lang-${escapeHtml(code.lang)}"` : ''}>${escapeHtml(code.body.join('\n'))}</code></pre>`); code = null; }
      else code.body.push(line);
      continue;
    }
    const fence = line.match(/^```\s*([\w-]*)/);
    if (fence) { flushPara(); flushList(); code = { lang: fence[1], body: [] }; continue; }
    const li = line.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/);
    if (li) {
      flushPara();
      const tag = li[1] ? 'ol' : 'ul';
      if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push(li[2]);
      continue;
    }
    const h = line.match(/^(#{2,4})\s+(.*)$/);
    if (h) { flushPara(); flushList(); const lvl = Math.min(h[1].length + 1, 5); html.push(`<h${lvl}>${inline(h[2], ctx)}</h${lvl}>`); continue; }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1] += ' ' + line.trim(); continue; }
    flushList();
    para.push(line.trim());
  }
  if (code) html.push(`<pre><code>${escapeHtml(code.body.join('\n'))}</code></pre>`);
  flushPara(); flushList();
  return html.join('\n');
}

/** Strip markdown to plain text (for search, llms, summaries). */
export function plain(src = '') {
  return String(src)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id, l) => l || id.replace(/-/g, ' '))
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ').trim();
}
