#!/usr/bin/env node
import { runMcpCli } from '../src/mcp-core.mjs';

await runMcpCli(process.argv.slice(2));
