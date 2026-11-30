#!/usr/bin/env node
// Grade the agent test: answers vs the sealed key (technique) and vs Texel's own verified data (citation, engine claim).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { p, readJSON, listJSON, titleSim, normTitle } from './lib/util.mjs';
const ansFile = process.argv[2];
const want = fs.readFileSync(p('eval/agent-questions.sha256'), 'utf8').split(/\s+/)[0];
if (crypto.createHash('sha256').update(fs.readFileSync(p('eval/agent-questions.json'))).digest('hex') !== want) { console.error('key changed'); process.exit(2); }
const key = readJSON(p('eval/agent-questions.json'));
const ans = readJSON(ansFile);
const T = new Map(listJSON(p('data/techniques')).map((f) => { const t = readJSON(f); return [t.id, t]; }));
const S = new Map(listJSON(p('data/sources')).map((f) => { const s = readJSON(f); return [s.key, s]; }));
const sup = readJSON(p('data/_provenance/support.json'));
const acr = (s) => s.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0]).join('').toLowerCase();
const nameMatch = (t, exp) => t.id === exp.toLowerCase() || acr(t.title) === exp.toLowerCase().replace(/[^a-z0-9]/g, '') || [t.title, ...(t.aliases || [])].some((n) => { const a = normTitle(n), b = normTitle(exp); return a === b || titleSim(n, exp) >= 0.7 || (b.length > 3 && (a.includes(b) || b.includes(a))) || a.replace(/ /g, '').includes(b.replace(/ /g, '')); });
let tech = 0, cite = 0, citeN = 0, eng = 0, engN = 0;
key.forEach((k, i) => {
  const a = ans.find((x) => x.n === i + 1) || {};
  const t = T.get(a.technique_id);
  const okT = !!t && k.acceptable.some((e) => nameMatch(t, e));
  // citation must name an author surname + year of one of the technique's primary sources
  let okC = null;
  if (k.must_cite) {
    citeN++;
    const prim = (t?.sources || []).filter((s) => s.role === 'primary').map((s) => S.get(s.key)).filter(Boolean);
    const c = String(a.citation || '');
    okC = prim.some((s) => (s.year ? c.includes(String(s.year)) : true) && (s.authors || []).some((au) => c.includes(au.split(/\s+/).slice(-1)[0])));
    if (okC) cite++;
  }
  let okE = null;
  if (k.engine) {
    engN++;
    const engKey = String(k.engine).toLowerCase().replace(/[^a-z]/g, '').replace(/^unrealengine$/, 'unreal');
    const cell = sup[engKey]?.cells?.[a.technique_id];
    const lvl = cell?.level || 'unknown';
    okE = String(a.engine_level || '').toLowerCase().includes(lvl === 'builtin' ? 'built' : lvl) && (!cell?.how || String(a.engine_how || '').includes(cell.how.slice(0, 20)));
    if (okE) eng++;
  }
  if (okT) tech++;
  console.log(`${String(i + 1).padStart(2)} ${okT ? '✓' : '✕'} technique ${a.technique_id || '-'}${okC === null ? '' : ` · citation ${okC ? '✓' : '✕'}`}${okE === null ? '' : ` · ${k.engine} claim ${okE ? '✓' : '✕'}`}${okT ? '' : `   (key: ${k.acceptable.join(' | ')})`}`);
});
console.log(`\ntechnique ${tech}/${key.length} · citations ${cite}/${citeN} · engine claims ${eng}/${engN}`);
