#!/usr/bin/env node
// verify.mjs: resolve every source identifier in data/drafts against an authority,
// overwrite metadata with what the authority returned (with per-field provenance),
// and promote techniques that keep at least one verified primary source.
//
// Authorities: arXiv export API · Crossref · doi.org CSL (DataCite etc.) · GitHub (gh api) · HTTP + Wayback.
// Usage: node scripts/verify.mjs [--offline] [--only=<domain>] [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  p, sleep, sha1, today, readJSON, writeJSON, listJSON, titleSim, normArxiv, normDoi, normRepo, normUrl,
  sourceKey, keyToFile, privacyViolations, ALLOWED_OWN_REPOS,
} from './lib/util.mjs';

const run = promisify(execFile);
const args = new Set(process.argv.slice(2));
const OFFLINE = args.has('--offline');
const REFRESH = args.has('--refresh');
const AUDIT_CORPUS = args.has('--audit-corpus');
const ONLY = [...args].find((a) => a.startsWith('--only='))?.slice(7);
const ONLY_IDS_ARG = [...args].find((a) => a.startsWith('--only-ids='))?.slice(11);
const ONLY_IDS = ONLY_IDS_ARG ? new Set(ONLY_IDS_ARG.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const UA = '3d-technique-index-verifier/0.1 (+static site build; contact via repository)';
const CACHE = p('data/_provenance/cache');
const NOW = new Date().toISOString();

const STAGES = new Set(['geometry', 'material', 'lighting', 'visibility', 'volume', 'post', 'simulation', 'procedural', 'capture', 'generation', 'performance']);
const REALTIME = new Set(['realtime', 'interactive', 'offline']);
const ROLES = new Set(['primary', 'implementation', 'tutorial', 'talk', 'dataset', 'book', 'secondary', 'survey']);
const PRESET_RT = new Set(['glsl-fragment', 'three-material', 'three-tonemap', 'json-params']);
const taxonomy = readJSON(p('data/taxonomy.json'));
const IO = new Set(taxonomy.io_types);
const DOMAINS = taxonomy.domains.map((d) => d.id);

// ---------------------------------------------------------------- cache
function cacheGet(ns, id) {
  if (REFRESH) return null;
  const f = path.join(CACHE, ns, sha1(id) + '.json');
  return fs.existsSync(f) ? readJSON(f) : null;
}
function cachePut(ns, id, value) { writeJSON(path.join(CACHE, ns, sha1(id) + '.json'), { id, fetched_at: NOW, value }); return value; }

async function http(url, { headers = {}, timeout = 25000, method = 'GET' } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, { method, headers: { 'user-agent': UA, ...headers }, redirect: 'follow', signal: ctl.signal });
    const ct = res.headers.get('content-type') || '';
    let body = '';
    if (method !== 'HEAD' && !/pdf|octet-stream|zip|image|video/.test(ct)) {
      const buf = Buffer.from(await res.arrayBuffer());
      body = buf.subarray(0, 600_000).toString('utf8');
    }
    return { ok: res.ok, status: res.status, url: res.url, ct, body };
  } catch (e) {
    return { ok: false, status: 0, url, ct: '', body: '', error: String(e.message || e) };
  } finally { clearTimeout(t); }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

// ---------------------------------------------------------------- authorities
const xmlText = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function arxivBatch(ids) {
  const out = {};
  const todo = [];
  for (const id of ids) { const c = cacheGet('arxiv', id); if (c) out[id] = c.value; else todo.push(id); }
  if (OFFLINE) return out;
  for (let i = 0; i < todo.length; i += 40) {
    const chunk = todo.slice(i, i + 40);
    const url = `https://export.arxiv.org/api/query?id_list=${chunk.map(encodeURIComponent).join(',')}&max_results=${chunk.length}`;
    let res;
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await http(url, { timeout: 60000 });
      if (res.ok) break;
      await sleep(5000 * (attempt + 1));
    }
    if (!res.ok) { for (const id of chunk) out[id] = { error: `arxiv http ${res.status} ${res.error || ''}` }; continue; }
    const entries = [...res.body.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
    const found = {};
    for (const e of entries) {
      const idm = e.match(/<id>https?:\/\/arxiv\.org\/abs\/([^<]+)<\/id>/);
      const title = xmlText(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
      if (!idm || /^error$/i.test(title)) continue;
      const id = normArxiv(idm[1]);
      found[id] = {
        id, version: idm[1].match(/v(\d+)$/)?.[1] || null,
        title,
        authors: [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => xmlText(m[1])),
        published: e.match(/<published>([^<]+)<\/published>/)?.[1] || null,
        doi: e.match(/<arxiv:doi[^>]*>([^<]+)<\/arxiv:doi>/)?.[1] || null,
        journal_ref: xmlText(e.match(/<arxiv:journal_ref[^>]*>([\s\S]*?)<\/arxiv:journal_ref>/)?.[1] || '') || null,
        category: e.match(/<arxiv:primary_category[^>]*term="([^"]+)"/)?.[1] || null,
      };
    }
    for (const id of chunk) out[id] = cachePut('arxiv', id, found[id] || { error: 'not found on arXiv' });
    await sleep(3200); // arXiv asks for ≥3 s between requests
  }
  return out;
}

async function crossref(doi) {
  const c = cacheGet('crossref', doi); if (c) return c.value;
  if (OFFLINE) return { error: 'offline' };
  const res = await http(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { accept: 'application/json' } });
  if (!res.ok) return cachePut('crossref', doi, { error: `crossref http ${res.status}` });
  try {
    const m = JSON.parse(res.body).message;
    return cachePut('crossref', doi, {
      title: (m.title || [])[0] || '',
      authors: (m.author || []).map((a) => a.name || [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean),
      year: m.issued?.['date-parts']?.[0]?.[0] || m.published?.['date-parts']?.[0]?.[0] || null,
      venue: (m['container-title'] || [])[0] || m.event?.name || m.publisher || null,
      type: m.type || null,
      url: m.URL || `https://doi.org/${doi}`,
      license: (m.license || [])[0]?.URL || null,
    });
  } catch (e) { return cachePut('crossref', doi, { error: 'crossref parse ' + e.message }); }
}

async function doiCsl(doi) {
  const c = cacheGet('doicsl', doi); if (c) return c.value;
  if (OFFLINE) return { error: 'offline' };
  const res = await http(`https://doi.org/${doi}`, { headers: { accept: 'application/vnd.citationstyles.csl+json' } });
  if (!res.ok) return cachePut('doicsl', doi, { error: `doi.org http ${res.status}` });
  try {
    const m = JSON.parse(res.body);
    return cachePut('doicsl', doi, {
      title: Array.isArray(m.title) ? m.title[0] : (m.title || ''),
      authors: (m.author || []).map((a) => a.literal || [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean),
      year: m.issued?.['date-parts']?.[0]?.[0] || null,
      venue: (Array.isArray(m['container-title']) ? m['container-title'][0] : m['container-title']) || m.publisher || null,
      type: m.type || null,
      url: m.URL || `https://doi.org/${doi}`,
    });
  } catch (e) { return cachePut('doicsl', doi, { error: 'doi.org parse ' + e.message }); }
}

async function github(repo) {
  const c = cacheGet('github', repo.toLowerCase()); if (c) return c.value;
  if (OFFLINE) return { error: 'offline' };
  try {
    const { stdout } = await run('gh', ['api', `repos/${repo}`], { maxBuffer: 4e6 });
    const r = JSON.parse(stdout);
    return cachePut('github', repo.toLowerCase(), {
      full_name: r.full_name, description: r.description || '', html_url: r.html_url, owner: r.owner?.login,
      license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : (r.license ? 'NOASSERTION' : null),
      license_name: r.license?.name || null,
      archived: !!r.archived, fork: !!r.fork, stars: r.stargazers_count, pushed_at: r.pushed_at, created_at: r.created_at,
      language: r.language, homepage: r.homepage || null, private: !!r.private,
    });
  } catch (e) {
    const msg = String(e.stderr || e.message || e);
    return cachePut('github', repo.toLowerCase(), { error: /Not Found|404/.test(msg) ? 'github repo not found' : 'gh error: ' + msg.slice(0, 200) });
  }
}

async function wayback(url) {
  const res = await http(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`, { timeout: 20000 });
  try { const j = JSON.parse(res.body); const s = j.archived_snapshots?.closest; return s?.available ? { url: s.url, timestamp: s.timestamp } : null; } catch { return null; }
}

async function webPage(url) {
  const c = cacheGet('web', url); if (c) return c.value;
  if (OFFLINE) return { error: 'offline' };
  let res = await http(url);
  if (!res.ok && (res.status === 405 || res.status === 0)) res = await http(url, { timeout: 40000 });
  const title = res.body ? xmlText(res.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '') : '';
  const og = res.body ? (res.body.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)?.[1] || '') : '';
  const author = res.body ? (res.body.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)/i)?.[1] || '') : '';
  const value = { status: res.status, ok: res.ok, final_url: res.url, content_type: res.ct, page_title: og || title, page_author: author || null };
  if (!res.ok) value.error = `http ${res.status}${res.error ? ' ' + res.error : ''}`;
  const snap = await wayback(res.ok ? res.url : url);
  if (snap) value.archive = snap;
  return cachePut('web', url, value);
}

const splitAuthors = (s) => String(s).split(/\s*(?:;|,(?!\s*(?:Jr|Sr|II|III)\b)|\band\b|&)\s*/).map((x) => x.trim()).filter((x) => x && x.length > 1 && !/^et al\.?$/i.test(x));

// ---------------------------------------------------------------- resolve one source
function prov(authority, endpoint) { return { authority, endpoint, checked_at: NOW }; }

async function resolveDoi(key, hint) {
  const doi = key.slice(4);
  let m = await crossref(doi), authority = 'crossref', endpoint = `https://api.crossref.org/works/${doi}`;
  if (m.error || !m.title) { m = await doiCsl(doi); authority = 'doi.org'; endpoint = `https://doi.org/${doi} (CSL-JSON)`; }
  for (let i = 0; i < 3 && m.error && /429/.test(m.error); i++) { await sleep(8000 * (i + 1)); fs.rmSync(path.join(CACHE, 'doicsl', sha1(doi) + '.json'), { force: true }); m = await doiCsl(doi); }
  if (m.error) return { status: 'rejected', reason: m.error };
  const sim = hint.title_hint ? titleSim(hint.title_hint, m.title) : null;
  if (sim !== null && sim < 0.6) return { status: 'rejected', reason: `title mismatch (${sim.toFixed(2)}): hint "${hint.title_hint}" vs authority "${m.title}"` };
  const type = /book/.test(m.type || '') ? (m.type === 'book-chapter' ? 'chapter' : 'book') : m.type === 'dataset' ? 'dataset' : 'paper';
  const P = prov(authority, endpoint);
  return {
    status: 'verified', title_sim: sim,
    record: {
      key, type, title: m.title, authors: m.authors, year: m.year, venue: m.venue, url: `https://doi.org/${doi}`,
      ids: { doi }, license: null, extra: { csl_type: m.type || null },
      provenance: { title: P, authors: P, year: P, venue: P, url: P },
    },
  };
}

async function resolveArxiv(key, hint, ax) {
  const id = key.slice(6);
  const m = ax[id];
  if (!m || m.error) return { status: 'rejected', reason: m?.error || 'not found on arXiv' };
  const sim = hint.title_hint ? titleSim(hint.title_hint, m.title) : null;
  if (sim !== null && sim < 0.6) return { status: 'rejected', reason: `title mismatch (${sim.toFixed(2)}): hint "${hint.title_hint}" vs arXiv "${m.title}"` };
  const P = prov('arxiv', `https://export.arxiv.org/api/query?id_list=${id}`);
  const venue = m.journal_ref || `arXiv preprint (${m.category || 'arXiv'})`;
  return {
    status: 'verified', title_sim: sim,
    record: {
      key, type: 'paper', title: m.title, authors: m.authors, year: m.published ? Number(m.published.slice(0, 4)) : null,
      venue, url: `https://arxiv.org/abs/${id}`, ids: { arxiv: id, ...(m.doi ? { doi: m.doi.toLowerCase() } : {}) }, license: null,
      extra: { arxiv_version: m.version, category: m.category },
      provenance: { title: P, authors: P, year: P, venue: P, url: P },
    },
  };
}

async function resolveGithub(key, hint) {
  const repo = key.slice(3);
  const m = await github(repo);
  if (m.error) return { status: 'rejected', reason: m.error };
  if (m.private) return { status: 'rejected', reason: 'private repository' };
  if (m.owner?.toLowerCase() === 'wrong-nebula' && !ALLOWED_OWN_REPOS.has(m.full_name.toLowerCase())) return { status: 'rejected', reason: 'owner project not on resource allow-list' };
  const P = prov('github', `https://api.github.com/repos/${m.full_name}`);
  return {
    status: 'verified',
    record: {
      key: `gh:${m.full_name.toLowerCase()}`, type: 'code', title: m.full_name, description: m.description,
      authors: [m.owner], year: m.created_at ? Number(m.created_at.slice(0, 4)) : null, venue: 'GitHub',
      url: m.html_url, ids: { repo: m.full_name }, license: m.license,
      extra: { stars: m.stars, stars_checked: today(), archived: m.archived, fork: m.fork, pushed_at: m.pushed_at, language: m.language, homepage: m.homepage, license_name: m.license_name },
      provenance: { title: P, authors: P, year: P, venue: P, url: P, license: P },
    },
  };
}

async function resolveUrl(key, hint, role) {
  const url = key.slice(4);
  const m = await webPage(url);
  const live = m.ok;
  if (!live && !m.archive) return { status: 'rejected', reason: `${m.error || 'unreachable'}; no Wayback snapshot` };
  const finalUrl = live ? normUrl(m.final_url) || url : url;
  const P = prov(live ? 'http' : 'wayback', live ? `GET ${url} → ${m.status}` : `https://archive.org/wayback/available?url=${url}`);
  const H = { authority: 'research-draft', endpoint: 'title_hint/author_hint, checked against page title where available', checked_at: NOW };
  const pageTitle = m.page_title || '';
  const sim = hint.title_hint && pageTitle ? titleSim(hint.title_hint, pageTitle) : null;
  // The page <title> is often just the site name ("Inigo Quilez :: …", "Post Page"), so the article title from the
  // draft is kept, and its provenance says so; the page title is recorded and only adopted when it agrees.
  const pageAgrees = sim !== null && sim >= 0.6;
  const useHint = !!hint.title_hint || !pageTitle;
  const title = hint.title_hint || pageTitle;
  if (hint.title_hint && pageTitle && !pageAgrees && !/^(just a moment|access denied|attention required|redirect|403|404)/i.test(pageTitle)) {
    // keep, but flag for editorial review
    m.__title_unconfirmed = true;
  }
  const type = role === 'talk' ? 'talk' : role === 'tutorial' ? 'tutorial' : role === 'dataset' ? 'dataset' : 'web';
  const host = (() => { try { return new URL(finalUrl).hostname.replace(/^www\./, ''); } catch { return null; } })();
  return {
    status: 'verified', title_sim: sim,
    record: {
      key, type, title, authors: hint.author_hint ? splitAuthors(hint.author_hint) : (m.page_author ? splitAuthors(m.page_author) : []),
      year: hint.year_hint ? Number(hint.year_hint) || null : null, venue: hint.venue_hint || host, url: finalUrl, ids: {}, license: null,
      extra: { http_status: m.status, live, archive: m.archive || null, page_title: pageTitle || null, host, title_confirmed_by_page: pageAgrees, title_unconfirmed: !!m.__title_unconfirmed },
      provenance: {
        title: pageAgrees ? P : H, url: P,
        authors: hint.author_hint ? H : (m.page_author ? P : H), venue: hint.venue_hint ? H : P, year: H,
      },
    },
  };
}

// ---------------------------------------------------------------- draft validation
function validateDraft(d, file) {
  const errs = [];
  for (const k of ['id', 'title', 'domain', 'stage', 'realtime', 'summary', 'how_it_works', 'when_to_use', 'sources']) if (!d[k]) errs.push(`missing ${k}`);
  if (d.id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.id)) errs.push(`bad id ${d.id}`);
  if (d.domain && !DOMAINS.includes(d.domain)) errs.push(`unknown domain ${d.domain}`);
  if (d.stage && !STAGES.has(d.stage)) errs.push(`unknown stage ${d.stage}`);
  if (d.realtime && !REALTIME.has(d.realtime)) errs.push(`unknown realtime ${d.realtime}`);
  for (const t of [...(d.inputs || []), ...(d.outputs || [])]) if (!IO.has(t)) errs.push(`unknown io type ${t}`);
  for (const s of d.sources || []) if (!ROLES.has(s.role)) errs.push(`unknown role ${s.role}`);
  for (const pr of d.presets || []) if (!PRESET_RT.has(pr.runtime)) errs.push(`unknown preset runtime ${pr.runtime}`);
  if ((d.summary || '').length > 320) errs.push('summary > 320 chars');
  const leaks = privacyViolations(JSON.stringify(d));
  if (leaks.length) errs.push('PRIVACY: ' + leaks.join('; '));
  return errs;
}

// ---------------------------------------------------------------- main
function auditPromotedCorpus() {
  const techFiles = listJSON(p('data/techniques'));
  const sourceFiles = listJSON(p('data/sources'));
  const sources = new Map();
  const byAuthority = {};
  for (const f of sourceFiles) {
    const s = readJSON(f);
    sources.set(s.key, s);
    const auth = s.provenance?.url?.authority || 'unknown';
    byAuthority[auth] = (byAuthority[auth] || 0) + 1;
  }
  const invalid = [];
  const warnings = [];
  const techIds = new Set(techFiles.map((f) => path.basename(f, '.json')));
  for (const f of techFiles) {
    const t = readJSON(f);
    const errs = validateDraft(t, f);
    const hard = errs.filter((e) => /^missing|PRIVACY|bad id|unknown /.test(e));
    if (hard.length) invalid.push({ file: path.relative(p(), f), id: t.id, errors: hard });
    else if (errs.length) warnings.push({ file: path.relative(p(), f), id: t.id, errors: errs });
    const hasPrimary = (t.sources || []).some((r) => r.role === 'primary' && sources.has(r.key));
    if (!hasPrimary) invalid.push({ file: path.relative(p(), f), id: t.id, errors: ['missing verified primary source'] });
    const dangling = [...(t.related || []), ...(t.extends || []), ...(t.supersedes || []), ...(t.combines_with || []).map((c) => c.id)].filter((x) => !techIds.has(x));
    if (dangling.length) warnings.push({ id: t.id, dangling: [...new Set(dangling)] });
  }
  const prev = readJSON(p('data/_provenance/verify-report.json'), {});
  const report = {
    generated_at: NOW,
    mode: 'audit-corpus',
    drafts: techFiles.length,
    invalid,
    duplicates: [],
    rejected_sources: prev.rejected_sources || [],
    rejected_techniques: prev.rejected_techniques || [],
    warnings,
    summary: {
      techniques_promoted: techFiles.length,
      techniques_rejected: (prev.rejected_techniques || []).length,
      sources_unique: sources.size,
      sources_verified: sources.size,
      sources_rejected: (prev.rejected_sources || []).length,
      by_authority: byAuthority,
    },
  };
  writeJSON(p('data/_provenance/verify-report.json'), report);
  console.log(JSON.stringify(report.summary, null, 2));
  if (invalid.length) {
    console.error(`audit-corpus found ${invalid.length} invalid technique(s):`, invalid.slice(0, 10));
    process.exitCode = 1;
  }
}

async function main() {
  if (AUDIT_CORPUS) {
    auditPromotedCorpus();
    return;
  }
  const files = listJSON(p('data/drafts')).filter((f) => {
    if (ONLY && !f.includes(`/drafts/${ONLY}/`)) return false;
    if (ONLY_IDS && !ONLY_IDS.has(path.basename(f, '.json'))) return false;
    return true;
  });
  const drafts = [];
  const report = { generated_at: NOW, drafts: files.length, invalid: [], duplicates: [], rejected_sources: [], rejected_techniques: [], warnings: [] };
  const byId = new Map();
  for (const f of files) {
    let d; try { d = readJSON(f); } catch (e) { report.invalid.push({ file: path.relative(p(), f), errors: [e.message] }); continue; }
    const errs = validateDraft(d, f);
    const hard = errs.filter((e) => /^missing|PRIVACY|bad id|unknown /.test(e));
    if (errs.length) report[hard.length ? 'invalid' : 'warnings'].push({ file: path.relative(p(), f), errors: errs });
    if (hard.length) continue;
    if (byId.has(d.id)) {
      const first = byId.get(d.id);
      report.duplicates.push({ id: d.id, kept: first.__file, merged: path.relative(p(), f) });
      first.sources.push(...(d.sources || []));
      first.related = [...new Set([...(first.related || []), ...(d.related || [])])];
      first.presets = [...(first.presets || []), ...(d.presets || [])];
      first.aliases = [...new Set([...(first.aliases || []), ...(d.aliases || []), d.title !== first.title ? d.title : null].filter(Boolean))];
      continue;
    }
    d.__file = path.relative(p(), f);
    byId.set(d.id, d); drafts.push(d);
  }

  // collect unique keys
  const refs = new Map(); // key -> {hint, roles:Set}
  for (const d of drafts) for (const s of d.sources) {
    const key = sourceKey(s);
    if (!key) { report.rejected_sources.push({ technique: d.id, source: s, reason: 'no usable identifier' }); continue; }
    s.__key = key;
    const r = refs.get(key) || { hint: {}, roles: new Set() };
    r.roles.add(s.role);
    for (const k of ['title_hint', 'author_hint', 'venue_hint', 'year_hint']) if (s[k] && !r.hint[k]) r.hint[k] = s[k];
    refs.set(key, r);
  }
  const keys = [...refs.keys()];
  console.log(`${drafts.length} drafts, ${keys.length} unique sources`);

  const arxivIds = keys.filter((k) => k.startsWith('arxiv:')).map((k) => k.slice(6));
  console.log(`arXiv: ${arxivIds.length} ids (batched, 3.2 s spacing)`);
  const ax = await arxivBatch(arxivIds);

  const results = new Map();
  const doKey = async (key) => {
    const { hint, roles } = refs.get(key);
    const role = roles.has('primary') ? 'primary' : [...roles][0];
    let r;
    if (key.startsWith('arxiv:')) r = await resolveArxiv(key, hint, ax);
    else if (key.startsWith('doi:')) r = await resolveDoi(key, hint);
    else if (key.startsWith('gh:')) r = await resolveGithub(key, hint);
    else r = await resolveUrl(key, hint, role);
    results.set(key, r);
  };
  const nonArxiv = keys.filter((k) => !k.startsWith('arxiv:'));
  let done = 0;
  await pool(nonArxiv, 6, async (k) => { await doKey(k); if (++done % 50 === 0) console.log(`  ${done}/${nonArxiv.length}`); });
  for (const k of keys.filter((k) => k.startsWith('arxiv:'))) await doKey(k);

  // write sources
  const verified = new Map();
  if (!ONLY_IDS) fs.rmSync(p('data/sources'), { recursive: true, force: true });
  else fs.mkdirSync(p('data/sources'), { recursive: true });
  for (const [key, r] of results) {
    if (r.status !== 'verified') {
      report.rejected_sources.push({ key, reason: r.reason, used_by: drafts.filter((d) => d.sources.some((s) => s.__key === key)).map((d) => d.id) });
      continue;
    }
    const rec = r.record;
    rec.status = 'verified'; rec.checked_at = NOW; rec.title_sim = r.title_sim ?? null;
    verified.set(key, rec);
    if (rec.key !== key) verified.set(rec.key, rec);
    writeJSON(p('data/sources', keyToFile(rec.key)), rec);
  }

  // Preserve technique-only presets (e.g. *-live presets) already in data/techniques/ so full verify never drops them
  const EXISTING_PRESETS = {};
  for (const f of listJSON(p('data/techniques'))) {
    try {
      const existing = readJSON(f);
      if (existing?.id && Array.isArray(existing.presets) && existing.presets.length) {
        EXISTING_PRESETS[existing.id] = existing.presets;
      }
    } catch { /* ignore unreadable prior file */ }
  }

  // extra presets written after drafting (data/enrich/presets-*.json: { techniqueId: [preset, ...] })
  const EXTRA_PRESETS = {};
  for (const f of listJSON(p('data/enrich')).filter((f) => path.basename(f).startsWith('presets'))) for (const [id, ps] of Object.entries(readJSON(f))) (EXTRA_PRESETS[id] ||= []).push(...ps);
  for (const d of drafts) {
    const merged = [...(d.presets || [])];
    const have = new Set(merged.map((x) => x.id));
    for (const src of [EXTRA_PRESETS[d.id] || [], EXISTING_PRESETS[d.id] || []]) {
      for (const x of src) if (!have.has(x.id)) { have.add(x.id); merged.push(x); }
    }
    d.presets = merged;
  }

  // promote techniques non-destructively (write verified promotions, only remove stale files if --prune is passed)
  fs.mkdirSync(p('data/techniques'), { recursive: true });
  const PRUNE = process.argv.includes('--prune');
  let promoted = 0;
  const ids = new Set([
    ...drafts.map((d) => d.id),
    ...listJSON(p('data/techniques')).map((f) => path.basename(f, '.json')),
  ]);
  for (const d of drafts) {
    const seen = new Set();
    const srcs = [];
    for (const s of d.sources) {
      const rec = s.__key && verified.get(s.__key);
      if (!rec || seen.has(rec.key + s.role)) continue;
      seen.add(rec.key + s.role);
      srcs.push({ key: rec.key, role: s.role });
    }
    // Techniques introduced at a conference talk (Advances, GDC) have no paper: the first verified talk is their primary.
    if (!srcs.some((s) => s.role === 'primary')) {
      const talk = srcs.find((s) => s.role === 'talk');
      if (talk) { talk.role = 'primary'; talk.promoted_from = 'talk'; }
    }
    const hasPrimary = srcs.some((s) => s.role === 'primary');
    if (!hasPrimary) {
      report.rejected_techniques.push({ id: d.id, file: d.__file, reason: srcs.length ? 'no verified primary source' : 'no verified sources' });
      continue;
    }
    const clean = (arr) => (arr || []).filter((x) => ids.has(typeof x === 'string' ? x : x.id));
    const out = {
      id: d.id, title: d.title, aliases: d.aliases || [], domain: d.domain, subdomain: d.subdomain || null, stage: d.stage,
      realtime: d.realtime, platforms: d.platforms || [], year_introduced: d.year_introduced || null,
      inputs: d.inputs || [], outputs: d.outputs || [], style: d.style || 'both', dynamic: d.dynamic || 'both',
      summary: d.summary, how_it_works: d.how_it_works, when_to_use: d.when_to_use, cost: d.cost || null,
      failure_modes: d.failure_modes || [], sources: srcs, presets: d.presets || [],
      related: clean(d.related), extends: clean(d.extends), supersedes: clean(d.supersedes), combines_with: clean(d.combines_with),
      provenance: { prose: 'original text written for this index (research draft, editorially reviewed)', sources_verified_at: NOW, draft: d.__file },
    };
    const dangling = [...(d.related || []), ...(d.extends || []), ...(d.supersedes || []), ...(d.combines_with || []).map((c) => c.id)].filter((x) => !ids.has(x));
    if (dangling.length) report.warnings.push({ id: d.id, dangling: [...new Set(dangling)] });
    writeJSON(p('data/techniques', `${d.id}.json`), out);
    promoted++;
  }

  if (PRUNE && !ONLY_IDS && !ONLY) {
    const promotedSet = new Set(drafts.filter((d) => !report.rejected_techniques.some((r) => r.id === d.id)).map((d) => d.id));
    for (const f of listJSON(p('data/techniques'))) {
      if (!promotedSet.has(path.basename(f, '.json'))) fs.rmSync(f, { force: true });
    }
  }

  report.summary = {
    techniques_promoted: promoted, techniques_rejected: report.rejected_techniques.length,
    sources_unique: keys.length, sources_verified: [...results.values()].filter((r) => r.status === 'verified').length,
    sources_rejected: report.rejected_sources.length,
    by_authority: [...verified.values()].reduce((a, r) => { const k = r.provenance.url.authority; a[k] = (a[k] || 0) + 1; return a; }, {}),
  };
  const reportPath = ONLY_IDS ? p('data/_provenance/verify-report-incremental.json') : p('data/_provenance/verify-report.json');
  writeJSON(reportPath, report);
  console.log(JSON.stringify(report.summary, null, 2));
  if (report.invalid.length) console.log(`invalid drafts: ${report.invalid.length} (see report)`);
  if (report.invalid.length || report.rejected_techniques.length) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
