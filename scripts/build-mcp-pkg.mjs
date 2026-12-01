#!/usr/bin/env node
// build-mcp-pkg.mjs: Sync zero-dependency runtime modules into packages/texelatlas-mcp/src/
// so `packages/texelatlas-mcp` is completely self-contained and publishable via `npm pack` / `npx`.
import fs from 'node:fs';
import path from 'node:path';
import { p } from './lib/util.mjs';

const MODULES = ['bm25.mjs', 'fidelity.mjs', 'diagnostics.mjs', 'retrieval.mjs', 'scaffolds.mjs', 'playbooks.mjs', 'mcp-core.mjs'];
const SRC_DIR = p('scripts/lib');
const OUT_DIR = p('packages/texelatlas-mcp/src');

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const mod of MODULES) {
  const from = path.join(SRC_DIR, mod);
  const to = path.join(OUT_DIR, mod);
  fs.copyFileSync(from, to);
}

const binFile = p('packages/texelatlas-mcp/bin/texelatlas-mcp.mjs');
if (fs.existsSync(binFile)) fs.chmodSync(binFile, 0o755);

const mcpEntry = p('mcp/texel-mcp.mjs');
if (fs.existsSync(mcpEntry)) fs.chmodSync(mcpEntry, 0o755);

console.log(`Synced ${MODULES.length} zero-dep ESM modules -> packages/texelatlas-mcp/src/`);
