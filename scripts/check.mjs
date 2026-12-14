import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const files = ['index.html', 'package.json', 'README.md', '.github/workflows/pages.yml'];
for (const directory of ['src', 'scripts', 'tests', 'app/src']) {
  for (const name of await readdir(directory)) {
    if (/^[a-z\d.-]+\.(js|mjs|css)$/.test(name)) files.push(`${directory}/${name}`);
  }
}
for (const file of files) {
  const contents = await readFile(file, 'utf8');
  if (/[^\S\r\n]+\r?$/m.test(contents) || !contents.endsWith('\n')) {
    console.error(`${file}: проверьте пробелы в конце строк и завершающий перевод строки.`);
    process.exitCode = 1;
  }
  if (/\.m?js$/.test(file)) {
    const check = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
    if (check.status !== 0) process.exitCode = 1;
  }
}
if (!process.exitCode) console.log(`Проверено файлов: ${files.length}.`);
