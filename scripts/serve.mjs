import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve(process.argv.includes('--dist') ? 'dist' : '.');
const port = Number(process.env.FIRST_OFFICE_PORT ?? 5173);
const base = process.argv.find(value => value.startsWith('--base='))?.slice(7) ?? '/';
if (!/^\/(?:[\w-]+\/)*$/.test(base)) throw new Error('Префикс должен начинаться и заканчиваться косой чертой.');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.wav': 'audio/wav',
  '.webp': 'image/webp', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const allowed = /^(index\.html|src\/[a-z\d-]+\.(?:js|css)|assets\/(?:[a-z\d-]+\.(?:png|wav|ttf|txt)|ending-scenes\/[a-z-]+\.webp))$/;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    const path = decodeURIComponent(url.pathname.slice(base.length)) || 'index.html';
    const file = resolve(root, path);
    if (!allowed.test(path) || !file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const contents = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }).end(contents);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Первый офис: http://127.0.0.1:${port}${base}`));
