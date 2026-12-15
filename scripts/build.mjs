import { copyFile, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';

await mkdir('dist/src', { recursive: true });
await mkdir('dist/assets', { recursive: true });
await unlink('dist/src/simple-style.css').catch(error => { if (error.code !== 'ENOENT') throw error; });
await copyFile('index.html', 'dist/index.html');
const entry = new Set(['bootstrap.js']);
for (const name of entry) {
  const contents = await readFile(`src/${name}`, 'utf8');
  for (const [, dependency] of contents.matchAll(/\b(?:from|import)\s+['"]\.\/([a-z\d-]+\.js)['"]/g)) entry.add(dependency);
}
for (const name of await readdir('dist/src')) {
  if (/^[a-z\d-]+\.js$/.test(name) && !entry.has(name)) await unlink(`dist/src/${name}`);
}
for (const name of await readdir('src')) {
  if (entry.has(name) || /^[a-z\d-]+\.css$/.test(name)) await copyFile(`src/${name}`, `dist/src/${name}`);
}
for (const name of ['paper.png', 'rubik.ttf', 'rubik-ofl.txt', 'garage-purchase.png', 'zephiramusic-lo-fi-opener-598428.mp3',
  'studio-cover.webp', 'repo.png', 'presentation-office.webp', 'presentation-plan.webp',
  'team-savenok.jpg', 'team-smetanin.jpg', 'team-lyutyy.jpg', 'team-trikula.jpg']) {
  await copyFile(`assets/${name}`, `dist/assets/${name}`);
}
await mkdir('dist/assets/ending-scenes', { recursive: true });
for (const name of await readdir('assets/ending-scenes')) {
  if (/^island-[a-z-]+\.webp$/.test(name)) await copyFile(`assets/ending-scenes/${name}`, `dist/assets/ending-scenes/${name}`);
}
await mkdir('dist/assets/dustyroom', { recursive: true });
for (const name of await readdir('assets/dustyroom')) {
  if (/^(DM-CGS-\d{2}\.wav|license\.pdf)$/.test(name)) await copyFile(`assets/dustyroom/${name}`, `dist/assets/dustyroom/${name}`);
}
const obsolete = [
  'gameplay.mp4', 'gameplay.webm', 'dustyroom/concrete-footsteps.mp3', 'dustyroom/shift-report.wav', 'dustyroom/watering.wav',
  'dustyroom/DM-CGS-07.wav', 'dustyroom/DM-CGS-30.wav',
  'team-savenok.webp', 'team-smetanin.webp', 'team-lyutyy.webp', 'team-trikula.webp',
  ...(await readdir('dist/assets/ending-scenes')).filter(name => /^(classic|kontur|ryad)-[a-z-]+\.webp$/.test(name)).map(name => `ending-scenes/${name}`),
];
for (const name of obsolete) await unlink(`dist/assets/${name}`).catch(error => { if (error.code !== 'ENOENT') throw error; });
await mkdir('dist/assets/dialogue-bleeps', { recursive: true });
for (const name of await readdir('assets/dialogue-bleeps')) {
  if (/^(bleep\d{3}\.wav|credits\.txt)$/.test(name)) await copyFile(`assets/dialogue-bleeps/${name}`, `dist/assets/dialogue-bleeps/${name}`);
}
await writeFile('dist/.nojekyll', '');
console.log('Готова статическая сборка dist.');
