import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { checkStudioGame } from './studio-browser.mjs';

const candidates = [
  process.env.FIRST_OFFICE_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const executable = candidates.find(path => path && existsSync(path));
if (!executable) throw new Error('Укажите путь к Chrome или Edge в FIRST_OFFICE_BROWSER.');

const useDist = process.argv.includes('--dist');
const screenshots = process.argv.find(item => item.startsWith('--screenshots='))?.slice(14);
const port = process.env.FIRST_OFFICE_TEST_PORT ?? '5187';
const base = '/FirstOffice/';
const page = `http://127.0.0.1:${port}${base}`;
const profile = await mkdtemp(join(tmpdir(), 'first-office-browser-'));
const server = spawn(process.execPath, ['scripts/serve.mjs', `--base=${base}`, ...(useDist ? ['--dist'] : [])],
  { env: { ...process.env, FIRST_OFFICE_PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] });
const browser = spawn(executable, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', 'about:blank'],
{ stdio: ['ignore', 'ignore', 'pipe'] });

async function until(task, label, timeout = 8000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await task();
    if (result) return result;
    await delay(80);
  }
  throw new Error(`Истекло время ожидания: ${label}`);
}

let socket;
try {
  let endpoint;
  browser.stderr.on('data', data => {
    endpoint ??= String(data).match(/DevTools listening on ws:\/\/([^/]+)/)?.[1];
  });
  const host = await until(() => endpoint, 'Chrome DevTools');
  await until(() => fetch(page).then(response => response.ok).catch(() => false), 'локальный сервер');
  assert.equal((await fetch(new URL('/', page))).status, 404);
  const targets = await fetch(`http://${host}/json/list`).then(response => response.json());
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map(), exceptions = [], paths = new Set(), failures = [], external = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const error = message.params.exceptionDetails;
      exceptions.push(error.exception?.description ?? error.text);
    }
    if (message.method === 'Network.responseReceived') {
      const { url, status } = message.params.response;
      if (url.startsWith(page)) {
        paths.add(new URL(url).pathname);
        if (status >= 400) failures.push(`${status} ${url}`);
      } else if (url.startsWith('http')) {
        external.push(url);
      }
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true });
    assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
    return result.result.value;
  };
  const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const clickAt = selector => evaluate(`(() => {
    const item = ${query(selector)};
    if (!item || item.disabled) throw Error(${JSON.stringify('Кнопка недоступна: ' + selector)});
    item.click();
    return true;
  })()`);
  const openDialog = () => until(() => evaluate('document.querySelector("dialog").open'), 'окно офиса');
  async function viewport(width, height) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await delay(160);
  }
  async function capture(name) {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    const result = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(screenshots, name + '.png'), Buffer.from(result.data, 'base64'));
  }
  async function checkEnding(id, { bankrupt = false, skip = false, automatic = false } = {}) {
    const screen = 'document.querySelector(".ending-screen")';
    await until(() => evaluate(`${screen}.open`), 'открылась сцена');
    assert.equal(await evaluate(`${screen}.dataset.endingId`), id);
    assert.equal(await evaluate(`${screen}.dataset.shot`), 'office');
    assert.equal(await evaluate('document.querySelector("#dialog").open'), false);
    if (bankrupt) assert.match(await evaluate(`${screen}.querySelector("p").textContent`), /Не хватает/);
    if (skip) {
      await clickAt('[data-ending-skip]');
    } else {
      if (bankrupt) await clickAt('[data-ending-next]');
      if (await evaluate(`${screen}.classList.contains('office-conversation')`)) {
        for (let i = 0; i < 4; i++) {
          await until(() => evaluate(`!document.querySelector('#office-speech').hidden &&
            document.querySelector('#office-speech').textContent === ${screen}.querySelector('p').textContent`), 'реплика сотрудника');
          if (!automatic) await clickAt('[data-ending-next]');
          else break;
        }
      } else if (!automatic) await clickAt('[data-ending-next]');
      await until(() => evaluate(`${screen}.dataset.shot === "illustration" && ${screen}.querySelector("img").naturalWidth > 0`),
        'загружена иллюстрация финала', automatic ? 24000 : 8000);
      assert.match(await evaluate(`${screen}.querySelector("img").src`), new RegExp('/assets/ending-scenes/' + id + '\\.webp$'));
      await capture(id + (await evaluate('innerWidth') < 600 ? '-mobile' : '-scene'));
      await clickAt('[data-ending-next]');
    }
    await until(() => evaluate(`!${screen}.open`), 'сцена закрылась');
    await openDialog();
    assert.ok(await evaluate('document.querySelector("#dialog").contains(document.activeElement)'));
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'Object.defineProperty(crypto, "getRandomValues", { value: values => values.fill(0) });',
  });
  await viewport(1280, 720);
  for (const path of ['src/main.js', 'src/simple-game.js', 'assets/gameplay.mp4']) {
    assert.equal((await fetch(new URL(path, page))).status, 404, path);
  }
  await send('Page.navigate', { url: page });
  await checkStudioGame({ evaluate, clickAt, send, until, capture, viewport, page, checkEnding });

  const saved = await evaluate('localStorage.getItem("first-office-studio-v1")');
  await send('Page.navigate', { url: page + '?presentation' });
  await until(() => evaluate('!!document.querySelector("#defense[open] [data-next]")'), 'презентация');
  await clickAt('#defense [data-next]');
  await until(() => evaluate(`Array.from(document.querySelectorAll('#defense .project-team:not([hidden]) img.team-avatar'))
    .filter(photo => photo.naturalWidth > 0).length === 4`), 'фотографии на слайде команды');
  await capture('presentation-team');
  for (let index = 0; index < 2; index += 1) await clickAt('#defense [data-next]');
  assert.equal(await evaluate('document.querySelector("#defense nav output").value'), '4 из 7');
  assert.match(await evaluate('document.querySelector("#defense .calculation form").innerText'), /уже есть разработчик и один тестировщик/);
  assert.deepEqual(await evaluate('Array.from(document.querySelector("#defense select[name=strategy]").options, option => option.text)'),
    ['Один тестировщик', 'Второй с первой смены', 'Второй со второй смены']);
  assert.match(await evaluate('document.querySelector("[data-demo-result]").innerText'), /Проверено 3 из 6/);
  await evaluate(`(() => {
    const form = document.querySelector('#defense form');
    form.elements.strategy.value = 'early';
    form.elements.strategy.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await until(() => evaluate('document.querySelector("[data-demo-result]").innerText.includes("Проверено 6 из 6")'), 'автоматический расчёт');
  await capture('presentation-calculation');
  await evaluate(`(() => {
    const select = document.querySelector('#defense select[name="strategy"]');
    select.value = 'base';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await until(() => evaluate('document.querySelector("[data-demo-result]").innerText.includes("Проверено 3 из 6")'), 'повторный расчёт');
  await clickAt('#defense [data-next]');
  assert.equal(await evaluate('document.querySelector("#defense nav output").value'), '5 из 7');
  assert.equal(await evaluate('document.querySelector("#defense video")'), null);
  for (const step of [2, 3, 4, 5]) {
    await clickAt(`#defense [data-step="${step}"]`);
    assert.equal(await evaluate(`document.querySelector('#defense [data-step="${step}"]').getAttribute('aria-pressed')`), 'true');
  }
  await viewport(1024, 768);
  assert.deepEqual(await evaluate('[document.querySelector("#defense main").clientWidth, document.querySelector("#defense main").clientHeight]'), [1024, 768]);
  await viewport(1366, 768);
  await clickAt('#defense [data-next]');
  await clickAt('#defense [data-next]');
  assert.equal(await evaluate('document.querySelector("#defense nav output").value'), '7 из 7');
  assert.equal(await evaluate('localStorage.getItem("first-office-studio-v1")'), saved);
  console.log('Презентация: автоматический расчёт и неизменность сохранения проверены.');

  for (const asset of ['src/scene.js', 'src/style.css', 'assets/paper.png', 'assets/rubik.ttf']) {
    assert.ok(paths.has(base + asset), asset);
  }
  assert.deepEqual(failures, []);
  assert.deepEqual(external, []);
  assert.deepEqual(exceptions, []);
  console.log('Вложенный адрес, локальные ресурсы и размеры 1280 × 720, 1366 × 768 проверены.');
} finally {
  socket?.close();
  browser.kill();
  server.kill();
}
