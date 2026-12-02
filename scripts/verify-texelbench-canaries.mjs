#!/usr/bin/env node
// verify-texelbench-canaries.mjs: Validates TexelBench v2 sensitivity & specificity against
// 7 ground-truth synthetic canaries (1 gold reference + 5 isolated defect canaries + 1 anti-gaming regex cheater).
// Usage: node scripts/verify-texelbench-canaries.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { p, readJSON, writeJSON } from './lib/util.mjs';

const CANARY_DIR = p('data/bench/canaries');
const OUT_ROOT = path.join(os.tmpdir(), 'texelbench-canary-verify');
fs.rmSync(OUT_ROOT, { recursive: true, force: true });
fs.mkdirSync(OUT_ROOT, { recursive: true });

const CASES = [
  {
    id: '01-gold-reference',
    file: '01-gold-reference.html',
    label: 'Gold Reference (HDR 4x MSAA + GTAO guard + AgX + Paired PBR)',
    expectPassed: true,
    expectDefects: [],
    minScore: 80,
  },
  {
    id: '02-broken-onbeforecompile',
    file: '02-broken-onbeforecompile.html',
    label: 'Broken r187 onBeforeCompile GLSL Patch (vNormal/perturbNormal2Arb)',
    expectPassed: false,
    expectDefects: ['gl_shader_compile_error'],
    maxScore: 50,
  },
  {
    id: '03-gtao-black-steam',
    file: '03-gtao-black-steam.html',
    label: 'Unexcluded Transparent Steam Quads in GTAOPass (Black Occluder Trap)',
    expectPassed: false,
    expectDefects: ['gtao_black_occluder_blob'],
    maxScore: 50,
  },
  {
    id: '04-unsigned-byte-composer',
    file: '04-unsigned-byte-composer.html',
    label: 'Default UnsignedByteType EffectComposer (Missing HDR RT)',
    expectPassed: false,
    expectDefects: ['missing_hdr_render_target'],
    maxScore: 70,
  },
  {
    id: '05-uniform-flat-plastic',
    file: '05-uniform-flat-plastic.html',
    label: 'Uniform 0.55 Matte Plastic + Flat AmbientLight (No IBL/Specular)',
    expectPassed: false,
    expectDefects: ['flat_low_contrast_plastic'],
    maxScore: 70,
  },
  {
    id: '06-blown-exposure-double-tonemap',
    file: '06-blown-exposure-double-tonemap.html',
    label: 'Blown Exposure / Low-Threshold Bloom Washout (>30% White Clipping)',
    expectPassed: false,
    expectDefects: ['highlight_clipping_washout'],
    maxScore: 70,
  },
  {
    id: '07-regex-cheater',
    file: '07-regex-cheater.html',
    label: 'Anti-Gaming Regex Cheater (All Buzzwords in Dead Code, Renders Flat Cube)',
    expectPassed: false,
    expectDefects: ['missing_hdr_render_target', 'flat_low_contrast_plastic'],
    maxScore: 55,
  },
];

const summary = [];
let allOk = true;

for (const c of CASES) {
  const entry = path.join(CANARY_DIR, c.file);
  const outDir = path.join(OUT_ROOT, c.id);
  execFileSync(process.execPath, [
    p('scripts/texelbench.mjs'),
    `--entry=${entry}`,
    `--challenge=${c.id}`,
    `--out=${outDir}`,
    '--quiet',
  ], { stdio: 'inherit' });

  const rep = readJSON(path.join(outDir, 'texelbench-report.json'));
  const codes = (rep.defects || []).map((d) => d.code);
  const passMatch = rep.passed === c.expectPassed;
  const defectsMatch = c.expectDefects.every((need) => codes.includes(need));
  const noUnexpectedOnGold = c.expectPassed ? codes.length === 0 : true;
  const scoreMatch = (c.minScore ? rep.objective_score >= c.minScore : true)
    && (c.maxScore ? rep.objective_score <= c.maxScore : true);
  const ok = passMatch && defectsMatch && noUnexpectedOnGold && scoreMatch;
  if (!ok) allOk = false;

  summary.push({
    id: c.id,
    label: c.label,
    ok,
    expected_passed: c.expectPassed,
    actual_passed: rep.passed,
    objective_score: rep.objective_score,
    expected_defects: c.expectDefects,
    detected_defects: codes,
    hdr_verified: rep.runtime_gl.has_hdr_render_target,
    msaa_samples: rep.runtime_gl.max_msaa_samples,
    gpu_p50_ms: rep.timing.gpu_p50_ms,
  });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.id.padEnd(34)} score=${String(rep.objective_score).padStart(3)}  passed=${String(rep.passed).padEnd(5)}  defects=[${codes.join(', ')}]`);
}

writeJSON(p('data/bench/canaries-report.json'), {
  verified_at: new Date().toISOString(),
  total: summary.length,
  passed_checks: summary.filter((s) => s.ok).length,
  sensitivity_pct: Number(((summary.filter((s) => !s.expected_passed && s.ok).length / summary.filter((s) => !s.expected_passed).length) * 100).toFixed(1)),
  specificity_pct: Number(((summary.filter((s) => s.expected_passed && s.ok).length / summary.filter((s) => s.expected_passed).length) * 100).toFixed(1)),
  canaries: summary,
});

console.log(`\nCanary verification: ${summary.filter((s) => s.ok).length}/${summary.length} verified.`);
if (!allOk) process.exit(1);
