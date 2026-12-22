#!/usr/bin/env node
/**
 * Testserver für dist/ am Rechner – mit denselben Kopfzeilen wie der Space (COOP/COEP,
 * damit mehrere Threads gehen).   node serve.mjs [port] [modell-ordner]
 * Mit modell-ordner werden /models/quran-*.bin von dort geliefert (Seite mit ?modellquelle=lokal).
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, 'dist');
const port = Number(process.argv[2] ?? 7860);
const modelDir = process.argv[3];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let file;
    if (modelDir && url.pathname.startsWith('/models/')) file = path.join(modelDir, path.basename(url.pathname));
    else file = path.join(dist, path.normalize(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(modelDir ?? dist) && !file.startsWith(dist)) return res.writeHead(403).end();
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return res.writeHead(404).end('404');
      // NO_COEP=1: wie im iframe auf huggingface.co (keine Isolation → Ein-Thread-Variante)
      const iso = process.env.NO_COEP === '1' ? {} : {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        'Content-Length': st.size,
        ...iso,
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(file).pipe(res);
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
