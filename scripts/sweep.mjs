#!/usr/bin/env node
// sweep.mjs: keep the guide current. Pulls the newest arXiv cs.GR papers, drops ones already indexed,
// guesses a family from keywords, and checks cited implementation repos for new activity.
// Output: data/sweep/<date>.json, a queue for a research agent to draft entries from. Nothing reaches
// the site until it passes scripts/verify.mjs like every other draft.
// Usage: node scripts/sweep.mjs [--max=150]
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { p, readJSON, writeJSON, listJSON, sleep } from './lib/util.mjs';

const run = promisify(execFile);
const MAX = Number(process.argv.find((a) => a.startsWith('--max='))?.slice(6) || 150);
const today = new Date().toISOString().slice(0, 10);
const xmlText = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const FAMILY_HINTS = {
  gi: /global illumination|path trac|restir|radiance cach|light transport|irradiance|probe/i,
  visibility: /shadow|occlusion|visibility/i,
  materials: /brdf|bsdf|material|microfacet|texture|appearance|svbrdf/i,
  npr: /stylized|non-photorealistic|npr|toon|painterly|sketch|line drawing|hatching/i,
  geometry: /mesh|remesh|subdivision|signed distance|sdf|surface reconstruction|geometry processing|uv/i,
  procgen: /procedural|terrain|erosion|l-system|grammar|layout generation/i,
  volumes: /volum|cloud|fog|atmosphere|participating media|smoke|ocean|water/i,
  simulation: /simulation|fluid|cloth|physics|deformable|animation|skinning|character/i,
  capture: /gaussian splat|nerf|radiance field|reconstruction|photogrammetry|depth estimation|multi-view/i,
  genai: /text-to-3d|image-to-3d|diffusion|generative|large reconstruction|3d generation|world model/i,
  post: /tone ?mapp|denois|anti-alias|upscal|super-resolution|color grading|bloom|depth of field/i,
  performance: /level of detail|lod|compression|culling|real-time rendering of large|meshlet|impostor/i,
};

async function main() {
  const known = new Set();
  for (const f of listJSON(p('data/sources'))) { const s = readJSON(f); if (s.ids?.arxiv) known.add(s.ids.arxiv); }
  const url = `https://export.arxiv.org/api/query?search_query=cat:cs.GR&sortBy=submittedDate&sortOrder=descending&max_results=${MAX}`;
  const body = await (await fetch(url, { headers: { 'user-agent': '3d-technique-index-sweep/0.1' } })).text();
  const papers = [...body.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const id = e.match(/<id>https?:\/\/arxiv\.org\/abs\/([^<]+)<\/id>/)?.[1]?.replace(/v\d+$/, '');
    const title = xmlText(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
    const summary = xmlText(e.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || '');
    const families = Object.entries(FAMILY_HINTS).filter(([, re]) => re.test(title + ' ' + summary)).map(([k]) => k);
    return { arxiv: id, title, authors: [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => xmlText(m[1])), published: e.match(/<published>([^<]+)/)?.[1]?.slice(0, 10), families, url: `https://arxiv.org/abs/${id}` };
  }).filter((x) => x.arxiv && !known.has(x.arxiv));

  // implementation repos already cited: anything pushed since the last verification?
  const repos = [];
  for (const f of listJSON(p('data/sources'))) {
    const s = readJSON(f);
    if (s.type !== 'code' || !s.ids?.repo) continue;
    try {
      const { stdout } = await run('gh', ['api', `repos/${s.ids.repo}`, '--jq', '{pushed_at, archived, stars: .stargazers_count, license: .license.spdx_id}'], { maxBuffer: 1e6 });
      const now = JSON.parse(stdout);
      if (now.archived !== s.extra?.archived || (now.license || null) !== (s.license === 'NOASSERTION' ? 'NOASSERTION' : s.license) || now.pushed_at > (s.extra?.pushed_at || '')) repos.push({ repo: s.ids.repo, was: { pushed_at: s.extra?.pushed_at, archived: s.extra?.archived, license: s.license }, now });
    } catch { repos.push({ repo: s.ids.repo, error: 'unreachable' }); }
    await sleep(120);
  }
  const out = { date: today, arxiv_query: url, new_papers: papers, repo_changes: repos, next_step: 'Draft entries for relevant papers into data/drafts/<domain>/ (see data/SCHEMA.md), then run scripts/verify.mjs, verify-support.mjs, prove-presets.mjs, lineage.mjs, build.mjs, embed.mjs.' };
  writeJSON(p(`data/sweep/${today}.json`), out);
  console.log(`${papers.length} new cs.GR papers not yet indexed (${papers.filter((x) => x.families.length).length} with a family guess) · ${repos.length} cited repos changed → data/sweep/${today}.json`);
}
main().catch((e) => { console.error(e); process.exit(1); });
