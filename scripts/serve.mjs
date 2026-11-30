#!/usr/bin/env node
// Tiny static server (dev only). Usage: node scripts/serve.mjs [root=dist] [port=4173]
// Mirrors Vercel cleanUrls: /t/x/ → /t/x/index.html, /about → /about/index.html or /about.html.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { p } from './lib/util.mjs';

const root = path.resolve(p(), process.argv[2] || 'dist');
const port = Number(process.env.PORT || process.argv[3] || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.jsonl': 'application/x-ndjson', '.bib': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.wasm': 'application/wasm' };

export function startServer(dir = root, prt = port) {
  const server = http.createServer((req, res) => {
    let u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(dir, u);
    if (!f.startsWith(dir)) { res.writeHead(403); return res.end(); }
    const candidates = [f, path.join(f, 'index.html'), f + '.html'];
    const hit = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
    if (!hit) {
      const nf = path.join(dir, '404.html');
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'not found');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(hit)] || 'application/octet-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    fs.createReadStream(hit).pipe(res);
  });
  return new Promise((resolve) => server.listen(prt, '127.0.0.1', () => resolve(server)));
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] || '')) {
  startServer().then(() => console.log(`serving ${root} on http://127.0.0.1:${port}`));
}
