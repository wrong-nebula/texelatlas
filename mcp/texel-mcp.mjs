#!/usr/bin/env node
// texel-mcp.mjs: Zero-dependency Texel Atlas MCP 2.0 server over stdio JSON-RPC 2.0.
// Configure in Claude Code / OpenCode / Cursor:
//   { "command": "npx", "args": ["-y", "texelatlas-mcp"] }
//   or locally: { "command": "node", "args": ["mcp/texel-mcp.mjs"] }
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMcpCli } from '../scripts/lib/mcp-core.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await runMcpCli(process.argv.slice(2), { repoRoot: REPO_ROOT });
