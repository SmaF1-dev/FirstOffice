import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const candidates = [
  process.env.FIRST_OFFICE_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const executable = candidates.find(path => path && existsSync(path));
if (!executable) throw new Error('Укажите путь к Chrome или Edge в FIRST_OFFICE_BROWSER.');

const useDist = process.argv.includes('--dist');
const studioOnly = process.argv.includes('--studio-only');
const screenshots = process.argv.find(item => item.startsWith('--screenshots='))?.slice(14);
const port = '5187';
const base = '/FirstOffice/';
const page = `http://127.0.0.1:${port}${base}`;
const profile = await mkdtemp(join(tmpdir(), 'first-office-browser-'));
const server = spawn(process.execPath, ['scripts/serve.mjs', `--base=${base}`, ...(useDist ? ['--dist'] : [])],
  { env: { ...process.env, FIRST_OFFICE_PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] });
const browser = spawn(executable, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', 'about:blank'],
{ stdio: ['ignore', 'ignore', 'pipe'] });

async function until(task, label) {
  for (let i = 0; i < 100; i += 1) {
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
  const element = (action, value) => `[data-action="${action}"]${value === undefined ? '' : `[data-value="${value}"]`}`;
  const clickAt = selector => evaluate(`(() => {
    const item = ${query(selector)};
    if (!item || item.disabled) throw Error(${JSON.stringify('Кнопка недоступна: ' + selector)});
    item.click();
    return true;
  })()`);
  const click = (action, value) => clickAt(element(action, value));
  const scope = (action, value) => clickAt(`dialog ${element(action, value)}`);
  const state = () => evaluate('JSON.parse(localStorage.getItem("first-office-campaign-v1"))');
  async function ready() { await until(() => evaluate('!!document.querySelector(".brand")'), 'главный экран'); }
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
  async function release(expect, screenshot = false) {
    await scope('launch');
    let active = await state();
    if (active.phase === 'running') {
      assert.equal(active.cash, expect);
      if (screenshot) await capture('team-working-1280x720');
      await click('finish');
      active = await state();
    }
    assert.equal(active.cash, expect);
    return active;
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await viewport(1280, 720);
  await send('Page.navigate', { url: page });
  await ready();
  assert.match(await evaluate('document.body.innerText'), /Островная почта/);
  await until(() => evaluate('document.querySelector("canvas").width > 400'), 'отрисовка офиса');
  await delay(400);
  const scenePixel = await evaluate(`(() => {
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl');
    if (!gl) return null;
    const pixel = new Uint8Array(4);
    gl.readPixels(canvas.width / 2, canvas.height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return { pixel: [...pixel], error: gl.getError() };
  })()`);
  assert.ok(scenePixel === null || scenePixel.pixel[3], JSON.stringify(scenePixel));
  await capture('first-office-1280x720');
  const screenshotLayout = () => evaluate(`(() => {
    const action = document.querySelector('.control-foot button').getBoundingClientRect();
    return [document.documentElement.scrollHeight, action.bottom, window.innerHeight];
  })()`);
  assert.ok((await screenshotLayout()).every(value => value <= 720), JSON.stringify(await screenshotLayout()));
  await viewport(1366, 768);
  assert.ok((await screenshotLayout()).every(value => value <= 768));
  await viewport(1280, 720);
  await click('sound');
  await click('director', 'misha');
  await click('start');
  assert.equal((await state()).phase, 'letter');
  await click('grant');
  assert.equal((await state()).cash, 5000);
  await capture('development-board-1280x720');
  await scope('practice');
  await scope('exercise', 'bellman');
  await scope('horizon', '1');
  await scope('pick-branch', 'hold');
  await scope('fold');
  assert.match(await evaluate('document.querySelector("dialog").innerText'), /записан: 25/);
  await scope('horizon', '3');
  await scope('descend', 'big');
  await scope('descend', 'hold');
  await scope('pick-branch', 'hold');
  await scope('fold');
  assert.match(await evaluate('document.querySelector("dialog").innerText'), /записан: 42/);
  await scope('board');
  await scope('pick-branch', 'hold');
  await scope('approve');
  await evaluate(`${query('#job-0')}.focus()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  assert.equal(await evaluate(`${query('output[for="job-0"]')}.value`), '1');
  await scope('origin');
  await scope('direction', '1');
  await scope('stop', 'role0');
  await scope('step');
  assert.match(await evaluate('document.querySelector("dialog").innerText'), /заканчивается/);
  await scope('stop', 'role1');
  await scope('step');
  await scope('direction', '0');
  await scope('stop', 'role0');
  await scope('step');
  assert.match(await evaluate('document.querySelector("dialog").innerText'), /\(4; 2\)/);
  await capture('production-board-1280x720');
  const launchBottom = await evaluate(`${query('dialog [data-action="launch"]')}.getBoundingClientRect().bottom`);
  assert.ok(launchBottom <= 720);
  const beforeLaunch = await state();
  await delay(350);
  assert.deepEqual(await state(), beforeLaunch);
  assert.equal((await release(5800, true)).phase, 'report');
  await click('next');
  await click('board');
  await scope('pick-branch', 'expand');
  await scope('approve');
  for (const [job, units] of [[0, 3], [1, 4]]) {
    for (let i = 0; i < units; i += 1) await scope('quantity', `${job}:1`);
  }
  await scope('launch');
  const suspended = await state();
  await send('Page.reload', { ignoreCache: true });
  await ready();
  await until(async () => (await state()).phase === 'event', 'возврат к событию');
  assert.equal((await state()).cash, suspended.cash);
  for (const choice of [1, 2, 0]) await scope('event-order', choice);
  await scope('event-confirm');
  await click('next');
  await click('board');
  await scope('pick-branch', 'poland');
  await scope('approve');
  for (let i = 0; i < 2; i += 1) await scope('quantity', '0:1');
  await scope('launch');
  await click('finish');
  await scope('event-offer', '0');
  await scope('event-confirm');
  await click('next');
  assert.equal((await state()).result.id, 'world');
  assert.equal((await state()).ledger.filter(item => item.code === 'grant').length, 1);
  await capture('company-ending-1280x720');
  await click('history');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(() => evaluate('!document.querySelector("dialog").open'), 'закрытие по Escape');
  console.log('Студия: симплекс, Беллман, события, международный финал, повторная загрузка и фокус.');

  if (!studioOnly) {
    for (const scenarioId of ['social', 'lab']) {
      await evaluate('localStorage.removeItem("first-office-campaign-v1")');
      await send('Page.reload', { ignoreCache: true });
      await ready();
      await click('scenario', scenarioId);
      await click('director', 'lera');
      await capture(scenarioId + '-office-1280x720');
      await click('start');
      await click('grant');
      for (let period = 0; period < 3; period += 1) {
        if (period) await click('board');
        await scope('pick-branch', 'hold');
        await scope('approve');
        for (const i of [0, 1]) for (let count = 0; count < 2; count += 1) await scope('quantity', `${i}:1`);
        await scope('launch');
        if (period === 0 && scenarioId === 'lab') {
          await until(async () => (await state()).phase !== 'running', 'анимация без пропуска');
        } else {
          await click('finish');
        }
        const campaign = await state();
        if (campaign.phase === 'event') {
          if (campaign.current.event.type === 'offer') await scope('event-skip');
          else {
            for (const choice of campaign.current.event.correct) await scope('event-order', choice);
            await scope('event-confirm');
          }
        }
        await click('next');
      }
      assert.equal((await state()).result.id, 'stable');
      console.log(`${scenarioId}: три периода, оба события и внутренний финал.`);
    }
    await evaluate('localStorage.removeItem("first-office-campaign-v1")');
    await send('Page.reload', { ignoreCache: true });
    await ready();
    await click('start');
    await click('grant');
    for (let period = 0; period < 2; period += 1) {
      if (period) await click('board');
      await scope('pick-branch', 'hold');
      await scope('approve');
      await scope('launch');
      await click('finish');
      if (period) {
        for (const choice of [0, 1, 2]) await scope('event-order', choice);
        await scope('event-confirm');
      }
      await click('next');
    }
    await click('board');
    await scope('pick-branch', 'hold');
    await scope('approve');
    assert.equal((await state()).result.id, 'bankrupt');
    assert.match(await evaluate('document.querySelector("#control").innerText'), /Банкротство/);
    console.log('Банкротство: обязательный платёж после двух слабых периодов, сумма разрыва на экране.');
  }
  for (const asset of ['src/scene.js', 'src/style.css', 'assets/paper.png', 'assets/confirm.wav']) {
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
