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
  async function release(expect, showAnimation = false, reload = false) {
    await scope('launch');
    const running = await state();
    assert.equal(running.phase, 'running');
    if (expect !== undefined) assert.equal(running.cash, expect);
    if (showAnimation) {
      await until(() => evaluate('!document.querySelector("#office-speech").hidden'), 'сотрудники дошли до обсуждения');
      await capture('team-working-1280x720');
    }
    if (reload) {
      await send('Page.reload', { ignoreCache: true });
      await ready();
      await until(async () => (await state()).phase === 'event', 'возврат к событию');
      assert.equal((await state()).cash, running.cash);
    } else {
      await click('finish');
    }
    return state();
  }
  async function resolve() {
    const campaign = await state();
    if (campaign.phase !== 'event') return;
    const event = campaign.current.event;
    if (event.type !== 'order') {
      await scope('event-skip');
    } else {
      for (const choice of event.correct) await scope('event-order', choice);
      await scope('event-confirm');
    }
  }
  async function grantFor(scenario, setupIsOpen = false) {
    if (!setupIsOpen) await click('setup');
    await scope('scenario', scenario);
    await scope('director', scenario === 'studio' ? 'misha' : 'lera');
    await scope('start');
    assert.equal((await state()).phase, 'letter');
    await scope('grant');
    assert.equal((await state()).cash, 5000);
  }
  async function beginPeriod(investment = 'hold', goal = 'clients', open = true) {
    if (open) await clickAt('#control button');
    if (!(await state()).stageGoal) await scope('stage-goal', goal);
    await scope('pick-branch', investment);
    await scope('approve');
  }
  async function reset() {
    await evaluate('localStorage.removeItem("first-office-campaign-v1")');
    await send('Page.reload', { ignoreCache: true });
    await ready();
  }
  const dialogText = () => evaluate('document.querySelector("dialog").innerText');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'Object.defineProperty(crypto, "getRandomValues", { value: values => values.fill(0) });',
  });
  await viewport(1280, 720);
  await send('Page.navigate', { url: page });
  await ready();
  assert.match(await evaluate('document.body.innerText'), /Островная почта/);
  await until(() => evaluate('document.querySelector("canvas").width > 400'), 'отрисовка офиса');
  await until(() => evaluate('[...document.fonts].some(font => font.family === "Rubik" && font.status === "loaded")'), 'кириллический Rubik');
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
    const action = document.querySelector('#control button').getBoundingClientRect();
    const canvas = document.querySelector('canvas').getBoundingClientRect();
    return [document.documentElement.scrollHeight, action.bottom, canvas.height];
  })()`);
  assert.ok((await screenshotLayout()).every(value => value <= 720), JSON.stringify(await screenshotLayout()));
  await viewport(1366, 768);
  assert.ok((await screenshotLayout()).every(value => value <= 768));
  await viewport(1280, 720);
  await click('sound');

  await clickAt('#control button');
  assert.match(await dialogText(), /Как работает ваш офис/);
  await scope('tutorial-next');
  await scope('tutorial-answer', '10');
  assert.ok(await evaluate('document.querySelector("[data-action=tutorial-next]").disabled'));
  await scope('tutorial-answer', '4');
  await scope('tutorial-next');
  await scope('tutorial-answer', 'buy');
  await scope('tutorial-next');
  await scope('tutorial-complete');

  await grantFor('studio', true);
  await capture('stage-offers-1280x720');
  await scope('stage-goal', 'pilot');
  await capture('development-board-1280x720');
  await scope('practice');
  await scope('exercise', 'bellman');
  await scope('horizon', '1');
  await scope('pick-branch', 'hold');
  assert.match(await dialogText(), /25 мон/);
  await scope('horizon', '3');
  await scope('pick-branch', 'big');
  assert.match(await dialogText(), /42 мон/);
  assert.ok(await evaluate('document.querySelectorAll(".decision-children").length > 1'));
  await scope('board');
  await scope('pick-branch', 'hold');
  await scope('approve');
  assert.equal(await evaluate('document.querySelectorAll("input[type=range]").length'), 0);
  await scope('meeting-draft', '1');
  assert.match(await dialogText(), /\$5\s*200/);
  await scope('meeting-proposal', '0');
  await capture('exchange-offer-1280x720');
  await scope('meeting-exchange', '3');
  assert.match(await dialogText(), /Столько обменов не поместится/);
  await scope('meeting-exchange', '1');
  assert.match(await dialogText(), /\$5\s*500/);
  await scope('meeting-exchange', '1');
  assert.match(await dialogText(), /\$5\s*800/);
  await capture('planning-meeting-1280x720');
  assert.ok(await evaluate('document.querySelector("dialog [data-action=launch]").getBoundingClientRect().bottom <= 720'));
  const beforeLaunch = await state();
  await delay(300);
  assert.deepEqual(await state(), beforeLaunch);
  assert.equal((await release(5800, true)).phase, 'report');
  assert.match(await dialogText(), /Показать расчёт планёрки/);
  await scope('next');
  await beginPeriod('upgrade');
  await scope('meeting-draft', '0');
  await release(undefined, false, true);
  await resolve();
  await scope('next');
  await beginPeriod();
  await scope('meeting-draft', '0');
  await release();
  assert.match(await dialogText(), /Открылся этап «Европа»/);
  assert.match(await dialogText(), /Показать расчёт Беллмана/);
  await capture('stage-route-1280x720');
  await scope('next');
  assert.equal((await state()).stageId, 'europe');
  for (let period = 0; period < 3; period += 1) {
    await beginPeriod(period === 0 ? 'poland' : 'hold', 'demo');
    await scope('meeting-draft', '0');
    await release();
    await resolve();
    await scope('next');
  }
  assert.equal((await state()).result.id, 'world');
  assert.equal((await state()).ledger.filter(item => item.code === 'grant').length, 1);
  await capture('company-ending-1280x720');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(() => evaluate('!document.querySelector("dialog").open'), 'закрытие по Escape');
  console.log('Студия: обучение, обмены задач, касса, расчёты Беллмана, развилка этапа, анимация, перезагрузка и международный финал.');

  if (!studioOnly) {
    for (const scenario of ['social', 'lab']) {
      await reset();
      await grantFor(scenario);
      for (let period = 0; period < 12; period += 1) {
        await beginPeriod(period === 0 ? 'upgrade' : 'hold', 'clients', period > 0);
        const latest = await state();
        const draft = latest.current.work.jobs[1].price >= latest.current.work.jobs[0].price ? '1' : '0';
        await scope('meeting-draft', draft);
        await release();
        await resolve();
        await scope('next');
      }
      const final = await state();
      assert.equal(final.result.id, 'stable');
      assert.equal(final.history.length, 12);
      assert.equal(final.stageHistory.length, 4);
      console.log(scenario + ': полный маршрут из 12 ходов и внутренний финал.');
    }
    await reset();
    await grantFor('studio');
    for (let period = 0; period < 2; period += 1) {
      await beginPeriod('hold', 'clients', period > 0);
      await scope('meeting-draft', '2');
      await release();
      await resolve();
      await scope('next');
    }
    await clickAt('#control button');
    await scope('pick-branch', 'hold');
    await scope('approve');
    assert.equal((await state()).result.id, 'bankrupt');
    assert.match(await dialogText(), /Банкротство/);
    console.log('Банкротство: обязательный платёж после двух слабых ходов.');
  }

  for (const asset of ['src/scene.js', 'src/style.css', 'assets/paper.png', 'assets/confirm.wav', 'assets/rubik.ttf']) {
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
