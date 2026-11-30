#!/usr/bin/env node
// prior-art.mjs: run and LOG prior-art searches for each idea in data/ideas/*.json.
// Queries come from idea.search_terms (or the parents' titles). Hits are recorded exactly as the
// authority returned them (arXiv API, GitHub search API). The curator then marks which hits are real prior art.
// Usage: node scripts/prior-art.mjs [--only=<idea-id>]
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { p, readJSON, writeJSON, listJSON, sleep } from './lib/util.mjs';

const run = promisify(execFile);
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const NOW = new Date().toISOString();
const xmlText = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function arxiv(terms) {
  const q = terms.map((t) => `all:"${t}"`).join(' AND ');
  const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&max_results=6&sortBy=relevance`;
  for (let i = 0; i < 3; i++) {
    const res = await fetch(url, { headers: { 'user-agent': '3d-technique-index-prior-art/0.1' } }).catch(() => null);
    if (res?.ok) {
      const body = await res.text();
      const total = Number(body.match(/<opensearch:totalResults[^>]*>(\d+)</)?.[1] || 0);
      const hits = [...body.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
        source: 'arXiv API', id: e.match(/<id>https?:\/\/arxiv\.org\/abs\/([^<]+)<\/id>/)?.[1]?.replace(/v\d+$/, ''),
        title: xmlText(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ''),
        authors: [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => xmlText(m[1])).slice(0, 6),
        year: Number((e.match(/<published>(\d{4})/) || [])[1]) || null,
      })).filter((h) => h.id).map((h) => ({ ...h, url: `https://arxiv.org/abs/${h.id}` }));
      return { query: `arXiv: ${q}`, url, total, hits };
    }
    await sleep(6000 * (i + 1));
  }
  return { query: `arXiv: ${q}`, url, error: 'arXiv API unavailable', hits: [] };
}

async function github(terms) {
  // Pass each term as its own argument: gh quotes multi-word args as phrases and ANDs them.
  // Joining all terms into one argument made the whole set a single exact phrase (almost always 0 hits).
  const q = terms.map((t) => (/\s/.test(t) ? `"${t}"` : t)).join(' ');
  try {
    const { stdout } = await run('gh', ['search', 'repos', ...terms, '--limit', '6', '--json', 'fullName,description,url,stargazersCount,updatedAt,license'], { maxBuffer: 4e6 });
    const hits = JSON.parse(stdout).map((r) => ({ source: 'GitHub search', id: r.fullName, title: r.fullName, description: r.description || '', url: r.url, stars: r.stargazersCount, updated: r.updatedAt?.slice(0, 10), license: r.license?.key || null }));
    return { query: `GitHub repos: ${q}`, total: hits.length, hits };
  } catch (e) { return { query: `GitHub repos: ${q}`, error: String(e.stderr || e.message).slice(0, 200), hits: [] }; }
}

async function main() {
  const T = new Map(listJSON(p('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
  for (const f of listJSON(p('data/ideas'))) {
    const idea = readJSON(f);
    if (ONLY && idea.id !== ONLY) continue;
    const sets = idea.search_terms?.length ? idea.search_terms : [idea.techniques.map((id) => (T.get(id)?.aliases?.[0] && T.get(id).aliases[0].length < T.get(id).title.length ? T.get(id).aliases[0] : T.get(id)?.title || id))];
    const searches = [];
    for (const terms of sets) {
      searches.push(await arxiv(terms)); await sleep(3200);
      searches.push(await github(terms)); await sleep(1200);
    }
    idea.prior_art_search = { date: NOW.slice(0, 10), queries: searches.map((s) => `${s.query} → ${s.error ? s.error : `${s.total} result${s.total === 1 ? '' : 's'}`}`), results: searches };
    writeJSON(f, idea);
    console.log(`${idea.id}: ${searches.map((s) => `${s.query.split(':')[0]} ${s.error ? 'ERR' : s.total}`).join(' · ')}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
