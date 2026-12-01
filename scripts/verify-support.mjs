#!/usr/bin/env node
// verify-support.mjs: check every engine-support cell's evidence. Each evidence URL must resolve,
// and its `match` string must literally appear in the page (or raw file for GitHub blobs).
// Cells that fail are downgraded to "unverified" and excluded from the site.
// Usage: node scripts/verify-support.mjs [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { p, sha1, readJSON, writeJSON, listJSON, sleep } from './lib/util.mjs';

const REFRESH = process.argv.includes('--refresh');
const UA = 'Mozilla/5.0 (compatible; 3d-technique-index-verifier/0.1)';
const CACHE = p('data/_provenance/cache/support');
const NOW = new Date().toISOString();
const LEVELS = new Set(['builtin', 'official', 'plugin', 'none', 'n/a']);
export const ENGINES = ['threejs', 'babylonjs', 'godot', 'unity', 'unreal', 'blender', 'webgpu', 'metal'];

function rawUrl(u) {
  const m = u.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
  return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}/${m[4].split('#')[0]}` : null;
}

async function fetchText(url) {
  const f = path.join(CACHE, sha1(url) + '.json');
  if (!REFRESH && fs.existsSync(f)) return readJSON(f);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 30000);
  let out;
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain,*/*' }, redirect: 'follow', signal: ctl.signal });
    const body = res.ok ? (await res.text()).slice(0, 3_000_000) : '';
    out = { status: res.status, ok: res.ok, final_url: res.url, body };
  } catch (e) { out = { status: 0, ok: false, error: String(e.message || e), body: '' }; }
  finally { clearTimeout(t); }
  writeJSON(f, out);
  return out;
}

const isHtmlBody = (u, body) => {
  if (/\.(fx|glsl|wgsl|hlsl|ts|tsx|js|mjs|cs|cpp|cc|c|h|hpp|metal|py|rs|xml|md|txt|json|shader|cginc|ush|usf)(\?|$)/i.test(u)) return false;
  const head = body.slice(0, 512).trimStart().toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || /<html[\s>]/.test(head);
};
const normHtml = (s) => s.toLowerCase().replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const normRaw = (s) => s.toLowerCase().replace(/\s+/g, ' ');

async function checkEvidence(ev) {
  const urls = [ev.url, rawUrl(ev.url)].filter(Boolean);
  // three.js docs are a JS app: the hash route maps to a static page under /docs/
  const tj = ev.url.match(/^https:\/\/threejs\.org\/docs\/#(api|examples)\/(\w+)\/(.+)$/);
  if (tj) urls.push(`https://threejs.org/docs/${tj[1]}/${tj[2]}/${tj[3]}.html`);
  for (const u of urls) {
    const r = await fetchText(u);
    if (!r.ok) continue;
    const html = isHtmlBody(u, r.body);
    const hay = html ? normHtml(r.body) : normRaw(r.body);
    const needle = (html ? normHtml(ev.match || '') : normRaw(ev.match || '')).trim();
    if (!needle) return { ok: false, reason: 'empty match string', url: u };
    if (hay.includes(needle)) return { ok: true, url: u, status: r.status };
  }
  return { ok: false, reason: `match "${ev.match}" not found or page unreachable`, url: ev.url };
}

function supportSortKey(f) {
  const base = path.basename(f, '.json');
  const m = base.match(/^(.+?)-wave(\d+)$/);
  return m ? [m[1], Number(m[2]), base] : [base, 0, base];
}

async function main() {
  const techIds = new Set(listJSON(p('data/techniques')).map((f) => path.basename(f, '.json')));
  const report = { generated_at: NOW, engines: {} };
  const support = {};
  const files = listJSON(p('data/support')).sort((a, b) => {
    const ka = supportSortKey(a), kb = supportSortKey(b);
    return ka[0].localeCompare(kb[0]) || ka[1] - kb[1] || ka[2].localeCompare(kb[2]);
  });
  for (const f of files) {
    const doc = readJSON(f);
    const eng = doc.engine;
    if (!ENGINES.includes(eng)) { console.warn('unknown engine', eng); continue; }
    const rep = { verified: 0, downgraded: 0, none: 0, unknown_ids: [], failures: [] };
    const cells = {};
    const entries = Object.entries(doc.cells || {});
    for (const [id, cell] of entries) {
      if (!techIds.has(id)) { rep.unknown_ids.push(id); continue; }
      if (!LEVELS.has(cell.level)) { rep.failures.push({ id, reason: `bad level ${cell.level}` }); continue; }
      if (cell.level === 'none' || cell.level === 'n/a') { cells[id] = { level: cell.level, note: cell.note || null }; rep.none++; continue; }
      const evs = cell.evidence || [];
      let proof = null;
      for (const ev of evs) { proof = await checkEvidence(ev); if (proof.ok) break; await sleep(150); }
      if (proof?.ok) {
        cells[id] = { level: cell.level, how: cell.how || null, since: cell.since || null, note: cell.note || null,
          evidence: { url: evs.find((e) => proof.url === e.url || proof.url === rawUrl(e.url) || proof.url.includes(e.url.split('#')[1] || '\u0000'))?.url || evs[0].url, match: evs[0].match, checked_at: NOW, fetched: proof.url } };
        rep.verified++;
      } else {
        rep.downgraded++;
        rep.failures.push({ id, level: cell.level, reason: proof?.reason || 'no evidence', url: evs[0]?.url });
      }
    }
    // several files may carry the same engine (e.g. threejs.json + threejs-wave2.json): merge cells in wave order
    const prev = support[eng];
    support[eng] = { engine_version: doc.engine_version || prev?.engine_version || null, checked: NOW.slice(0, 10), cells: { ...(prev?.cells || {}), ...cells } };
    if (report.engines[eng]) { for (const k of ['verified', 'downgraded', 'none']) report.engines[eng][k] += rep[k]; report.engines[eng].failures.push(...rep.failures); report.engines[eng].unknown_ids.push(...rep.unknown_ids); } else report.engines[eng] = rep;
    console.log(`${path.basename(f, '.json').padEnd(20)} verified ${rep.verified}, none/n-a ${rep.none}, downgraded ${rep.downgraded}, unknown ids ${rep.unknown_ids.length}`);
  }
  console.log('\n--- Merged Support Summary ---');
  let grandTotal = 0;
  for (const eng of ENGINES) {
    const cells = support[eng]?.cells || {};
    const total = Object.keys(cells).length;
    const active = Object.values(cells).filter((c) => c.level !== 'none' && c.level !== 'n/a').length;
    grandTotal += total;
    if (report.engines[eng]) { report.engines[eng].merged_total = total; report.engines[eng].merged_active = active; }
    console.log(`${eng.padEnd(10)} ${total}/${techIds.size} cells (${active} active, ${total - active} none/n-a)`);
  }
  console.log(`TOTAL      ${grandTotal}/${ENGINES.length * techIds.size} cells`);
  writeJSON(p('data/_provenance/support.json'), support);
  writeJSON(p('data/_provenance/support-report.json'), report);
}

main().catch((e) => { console.error(e); process.exit(1); });
