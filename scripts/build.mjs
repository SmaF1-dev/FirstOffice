import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';

await mkdir('dist/src', { recursive: true });
await mkdir('dist/assets', { recursive: true });
await copyFile('index.html', 'dist/index.html');
for (const name of await readdir('src')) {
  if (/^[a-z\d-]+\.(js|css)$/.test(name)) await copyFile(`src/${name}`, `dist/src/${name}`);
}
for (const name of ['paper.png', 'confirm.wav', 'rubik-latin.woff2', 'rubik-cyrillic.woff2', 'rubik-ofl.txt']) {
  await copyFile(`assets/${name}`, `dist/assets/${name}`);
}
await writeFile('dist/.nojekyll', '');
console.log('Готова статическая сборка dist.');
