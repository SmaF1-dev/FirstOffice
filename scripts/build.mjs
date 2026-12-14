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
await mkdir('dist/assets/dustyroom', { recursive: true });
for (const name of await readdir('assets/dustyroom')) {
  if (/^((DM-CGS-\d{2}|watering|shift-report)\.wav|concrete-footsteps\.mp3|license\.pdf)$/.test(name)) await copyFile(`assets/dustyroom/${name}`, `dist/assets/dustyroom/${name}`);
}
await mkdir('dist/assets/dialogue-bleeps', { recursive: true });
for (const name of await readdir('assets/dialogue-bleeps')) {
  if (/^(bleep\d{3}\.wav|credits\.txt)$/.test(name)) await copyFile(`assets/dialogue-bleeps/${name}`, `dist/assets/dialogue-bleeps/${name}`);
}
await writeFile('dist/.nojekyll', '');
console.log('Готова статическая сборка dist.');
