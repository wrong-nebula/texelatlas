#!/usr/bin/env node
// illustrate.mjs: dev-only. Generates field-guide plate ILLUSTRATIONS for techniques that have no rendered specimen,
// via OpenRouter image models. Every image is labelled as generated on the site and carries its prompt inside the file.
// Usage: node scripts/illustrate.mjs [--model=google/gemini-3.1-flash-image] [--only=id,id] [--limit=N] [--out=site/plates] [--force]
// Needs OPENROUTER_API_KEY in .env.local (gitignored, never deployed).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { p, readJSON, writeJSON, listJSON, sleep } from './lib/util.mjs';

for (const line of (fs.existsSync(p('.env.local')) ? fs.readFileSync(p('.env.local'), 'utf8') : '').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error('OPENROUTER_API_KEY missing (.env.local)'); process.exit(1); }
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const MODEL = arg('model', 'google/gemini-3.1-flash-image');
const ONLY = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
const LIMIT = Number(arg('limit', '0')) || Infinity;
const OUT = p(arg('out', 'site/plates'));
const FORCE = process.argv.includes('--force');
const CONC = Number(arg('concurrency', '4'));
fs.mkdirSync(OUT, { recursive: true });

const STYLE = 'Natural-history field-guide plate, precise scientific illustration in gouache and fine ink, one specimen centred, the pale grey-green ground (#F2F3EF) filling the entire image edge to edge with no inner square, border, paper edge or frame, soft even daylight, crisp edges, generous empty space around the subject, restrained palette. Absolutely no text, letters, numbers, labels, captions, arrows, UI or logos.';
export const promptFor = (t, brief) => `${STYLE} Subject: the computer-graphics technique "${t.title}", shown through its visible effect: ${brief}`;

async function generate(prompt) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', 'x-title': 'Texel field guide' },
      body: JSON.stringify({ model: MODEL, modalities: ['image', 'text'], messages: [{ role: 'user', content: prompt }], image_config: { aspect_ratio: '1:1' } }),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (res.ok) {
      const j = await res.json();
      const img = j.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (img?.startsWith('data:image')) return { dataUrl: img, usage: j.usage || null, id: j.id };
      if (attempt === 2) throw new Error('no image in response: ' + JSON.stringify(j).slice(0, 300));
    } else if (attempt === 2) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    await sleep(3000 * (attempt + 1));
  }
}

async function main() {
  const briefs = Object.assign({}, ...listJSON(p('data/enrich')).filter((f) => path.basename(f).startsWith('briefs')).map(readJSON));
  const proofs = readJSON(p('data/_provenance/preset-proofs.json'), {});
  const log = readJSON(p('data/_provenance/illustrations.json'), {});
  const T = listJSON(p('data/techniques')).map(readJSON);
  const todo = T.filter((t) => (ONLY ? ONLY.has(t.id) : true))
    .filter((t) => ONLY || !(t.presets || []).some((pr) => proofs[pr.id]?.ok)) // rendered specimens win
    .filter((t) => briefs[t.id])
    .filter((t) => FORCE || !fs.existsSync(path.join(OUT, `${t.id}.webp`)))
    .slice(0, LIMIT);
  console.log(`${todo.length} to illustrate with ${MODEL}`);
  let i = 0, ok = 0, fail = 0;
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (i < todo.length) {
      const t = todo[i++];
      const prompt = promptFor(t, briefs[t.id]);
      try {
        const { dataUrl, usage } = await generate(prompt);
        const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
        const tmp = path.join(p('data/_build'), `${t.id}.${dataUrl.slice(11, dataUrl.indexOf(';'))}`);
        fs.writeFileSync(tmp, buf);
        const webp = path.join(OUT, `${t.id}.webp`);
        execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '768', '0', tmp, '-o', webp]);
        const embed = path.join(process.env.HOME || '', '.claude/skills/impeccable/scripts/impeccable');
        if (fs.existsSync(embed)) execFileSync(embed, ['embed-prompt', webp, '--prompt', `Generated with ${MODEL} via OpenRouter (illustration, not a render). Prompt: ${prompt}`]);
        log[t.id] = { model: MODEL, prompt, generated_at: new Date().toISOString(), image: `/plates/${t.id}.webp`, cost: usage?.cost ?? null };
        ok++;
        process.stdout.write(`\r${ok} ok, ${fail} failed`);
      } catch (e) { fail++; console.error(`\n✕ ${t.id}: ${String(e.message).slice(0, 200)}`); }
      writeJSON(p('data/_provenance/illustrations.json'), log);
    }
  }));
  const spent = Object.values(log).reduce((a, x) => a + (x.cost || 0), 0);
  console.log(`\n${ok} generated, ${fail} failed · logged cost so far $${spent.toFixed(2)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
