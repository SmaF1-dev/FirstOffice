import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';

await mkdir('dist/src', { recursive: true });
await mkdir('dist/assets', { recursive: true });
await copyFile('index.html', 'dist/index.html');
for (const name of await readdir('src')) {
  if (/^[a-z\d-]+\.(js|css)$/.test(name)) await copyFile(`src/${name}`, `dist/src/${name}`);
}
for (const name of ['paper.png', 'rubik.ttf', 'rubik-ofl.txt', 'garage-purchase.png', 'zephiramusic-lo-fi-opener-598428.mp3',
  'gameplay.mp4', 'gameplay.webm', 'studio-cover.webp', 'repo.png',
  'team-savenok.webp', 'team-smetanin.webp', 'team-lyutyy.webp', 'team-trikula.webp']) {
  await copyFile(`assets/${name}`, `dist/assets/${name}`);
}
await mkdir('dist/assets/ending-scenes', { recursive: true });
for (const name of await readdir('assets/ending-scenes')) {
  if (/^[a-z-]+\.webp$/.test(name)) await copyFile(`assets/ending-scenes/${name}`, `dist/assets/ending-scenes/${name}`);
}
await writeFile('dist/.nojekyll', '');
console.log('Готова статическая сборка dist.');
