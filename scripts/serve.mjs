import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve(process.argv.includes('--dist') ? 'dist' : '.');
const port = Number(process.env.FIRST_OFFICE_PORT ?? 5173);
const base = process.argv.find(value => value.startsWith('--base='))?.slice(7) ?? '/';
if (!/^\/(?:[\w-]+\/)*$/.test(base)) throw new Error('Префикс должен начинаться и заканчиваться косой чертой.');
const types = { '.webm': 'video/webm', '.mp4': 'video/mp4', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.pdf': 'application/pdf',
  '.webp': 'image/webp', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const allowed = /^(index\.html|src\/[a-z\d-]+\.(?:js|css)|assets\/(?:[a-z\d-]+\.(?:png|ttf|txt)|team-[a-z]+\.webp|ending-scenes\/[a-z-]+\.webp))$/;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    const path = decodeURIComponent(url.pathname.slice(base.length)) || 'index.html';
    const file = resolve(root, path);
    const video = path === 'assets/gameplay.mp4' || path === 'assets/gameplay.webm';
    const audio = path === 'assets/zephiramusic-lo-fi-opener-598428.mp3' ||
      /^assets\/dialogue-bleeps\/bleep\d{3}\.wav$/.test(path) ||
      /^assets\/dustyroom\/((DM-CGS-\d{2}|watering|shift-report)\.wav|concrete-footsteps\.mp3)$/.test(path);
    if (!(allowed.test(path) || video || audio || path === 'assets/dustyroom/license.pdf' ||
        path === 'assets/dialogue-bleeps/credits.txt' || path === 'assets/studio-cover.webp') || !file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const contents = await readFile(file);
    if (video || audio) {
      res.setHeader('Accept-Ranges', 'bytes');
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
      if (range) {
        const start = Number(range[1]);
        const end = Math.min(Number(range[2] || contents.length - 1), contents.length - 1);
        if (start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${contents.length}` }).end();
          return;
        }
        res.writeHead(206, {
          'Content-Type': types[extname(file)],
          'Content-Range': `bytes ${start}-${end}/${contents.length}`,
          'Content-Length': end - start + 1,
        }).end(contents.subarray(start, end + 1));
        return;
      }
    }
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }).end(contents);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Первый офис: http://127.0.0.1:${port}${base}`));
