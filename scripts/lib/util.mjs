// Shared helpers. Zero dependencies.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const p = (...xs) => path.join(ROOT, ...xs);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');
export const today = () => new Date().toISOString().slice(0, 10);

export function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Bad JSON in ${file}: ${e.message}`);
  }
}
export function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}
export function listJSON(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listJSON(f));
    else if (ent.name.endsWith('.json')) out.push(f);
  }
  return out.sort();
}

// --- titles -------------------------------------------------------------
const STOP = new Set(['a', 'an', 'the', 'of', 'for', 'and', 'in', 'on', 'with', 'to', 'via', 'using', 'from', 'by', 'at']);
export function normTitle(s = '') {
  return String(s)
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\$[^$]*\$/g, ' ')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
export function titleTokens(s) { return normTitle(s).split(' ').filter((t) => t && !STOP.has(t)); }
/** Dice coefficient on content tokens, with containment shortcut. */
export function titleSim(a, b) {
  const na = normTitle(a), nb = normTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if ((na.length > 12 && nb.includes(na)) || (nb.length > 12 && na.includes(nb))) return 0.95;
  // acronym titles: authority "XPBD" vs "XPBD: position-based simulation …" (title before the colon)
  const head = (s) => normTitle(String(s).split(/[:—-]\s/)[0]);
  if (head(a) && (head(a) === nb || head(b) === na)) return 0.9;
  const A = new Set(titleTokens(a)), B = new Set(titleTokens(b));
  if (!A.size || !B.size) return 0;
  let common = 0; for (const t of A) if (B.has(t)) common++;
  return (2 * common) / (A.size + B.size);
}

// --- identifiers --------------------------------------------------------
export function normArxiv(id = '') {
  let s = String(id).trim().replace(/^arxiv:\s*/i, '').replace(/^https?:\/\/arxiv\.org\/(abs|pdf)\//i, '').replace(/\.pdf$/i, '');
  s = s.replace(/v\d+$/i, '');
  return s;
}
export function normDoi(doi = '') {
  return String(doi).trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').toLowerCase();
}
export function normRepo(r = '') {
  return String(r).trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '').split('/').slice(0, 2).join('/');
}
export function normUrl(u = '') {
  try {
    const url = new URL(String(u).trim());
    url.hash = '';
    for (const k of [...url.searchParams.keys()]) if (/^utm_|^ref$|^fbclid$/.test(k)) url.searchParams.delete(k);
    let s = url.toString();
    if (s.endsWith('/') && url.pathname !== '/') s = s.slice(0, -1);
    return s;
  } catch { return null; }
}

/** Canonical key for a draft source reference. arXiv DOIs collapse to arxiv keys. */
export function sourceKey(src) {
  if (src.doi) {
    const d = normDoi(src.doi);
    const m = d.match(/^10\.48550\/arxiv\.(.+)$/);
    if (m) return `arxiv:${normArxiv(m[1])}`;
  }
  if (src.arxiv) return `arxiv:${normArxiv(src.arxiv)}`;
  if (src.doi) return `doi:${normDoi(src.doi)}`;
  if (src.repo) return `gh:${normRepo(src.repo).toLowerCase()}`;
  if (src.url) {
    const u = normUrl(src.url);
    if (!u) return null;
    const gh = u.match(/^https:\/\/github\.com\/([^/]+\/[^/#?]+)$/i);
    if (gh) return `gh:${normRepo(gh[1]).toLowerCase()}`;
    const ax = u.match(/^https?:\/\/arxiv\.org\/(abs|pdf)\/([^?#]+)/i);
    if (ax) return `arxiv:${normArxiv(ax[2])}`;
    const dx = u.match(/^https?:\/\/(dx\.)?doi\.org\/(.+)$/i);
    if (dx) return sourceKey({ doi: decodeURIComponent(dx[2]) });
    return `url:${u}`;
  }
  return null;
}
export const keyToFile = (key) => key.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120) + '-' + sha1(key).slice(0, 8) + '.json';

export function slugify(s) {
  return String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// --- privacy guard ------------------------------------------------------
export const ALLOWED_OWN_REPOS = new Set([
  'wrong-nebula/texelatlas', 'wrong-nebula/fast-sdf-ao', 'wrong-nebula/afntc', 'wrong-nebula/procgen-kit', 'wrong-nebula/potemkin3d', 'wrong-nebula/sillage3d',
]);
// The maintainer's private name and home paths must never ship (anywhere in any output file).
const PRIVATE_MARKERS = [/\/Users\/[a-z]/i, /~\/conductor/i, /\/conductor\//i];
const PRIVATE_TOKEN_HASHES = new Set([
  '90cc33a41b541af2', '6448403140ec1d1d', '732e01a5f7fa8934', '0622a200bd3d4fea', 'a9ab508f1f406a31',
]);
export function privacyViolations(text) {
  const out = [];
  for (const re of PRIVATE_MARKERS) if (re.test(text)) out.push(`marker ${re}`);
  const seen = new Set();
  for (const m of text.toLowerCase().matchAll(/[a-z0-9]{4,}/g)) {
    const tok = m[0];
    if (seen.has(tok)) continue;
    seen.add(tok);
    const h = crypto.createHash('sha256').update(tok).digest('hex').slice(0, 16);
    if (PRIVATE_TOKEN_HASHES.has(h)) out.push(`private token hash ${h}`);
  }
  for (const m of text.matchAll(/wrong-nebula(?:\.github\.io)?\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)/gi)) {
    const repo = `wrong-nebula/${m[1].toLowerCase()}`;
    if (!ALLOWED_OWN_REPOS.has(repo)) out.push(`own repo not allow-listed: ${m[0]}`);
  }
  return out;
}
