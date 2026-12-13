import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { simplexCandidates } from '../src/learning.js';
import { checkSimpleGame } from './simple-browser.mjs';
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
const studioOnly = process.argv.includes('--studio-only');
const classic = process.argv.includes('--classic');
const simple = process.argv.includes('--simple');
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
  const openDialog = () => until(() => evaluate('document.querySelector("dialog").open'), 'окно офиса');
  const allocate = (index, count) => evaluate(`(() => {
    const slider = document.querySelector('[data-allocation="${index}"]');
    slider.value = ${count};
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    slider.dispatchEvent(new Event('change', { bubbles: true }));
    return [...document.querySelectorAll('[data-allocation]')].map(input => +input.value);
  })()`);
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
    assert.equal(await evaluate('document.querySelector("#laptop-pin").hidden'), false);
    await capture('event-laptop-1280x720');
    await clickAt('#laptop-pin');
    await openDialog();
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
    if (open) { await clickAt('#control button'); await openDialog(); }
    if (!(await state()).stageGoal) await scope('stage-goal', goal);
    await solveBellman();
    await scope('pick-branch', investment);
    await scope('approve');
    await clickAt('#team-pin');
    await openDialog();
  }
  async function solveBellman(wrongFirst = false) {
    const endings = await evaluate('document.querySelectorAll(".reverse-endings button").length');
    if (!endings) return;
    await clickAt('.reverse-endings button');
    for (let depth = 0; depth < 3; depth += 1) {
      if (!await evaluate('!!document.querySelector(".reverse-columns section:first-child [data-action=reverse-parent]:not([aria-pressed=true])")')) break;
      await clickAt('.reverse-columns section:first-child [data-action=reverse-parent]:not([aria-pressed=true])');
    }
    assert.ok(await evaluate('!!document.querySelector(".bellman-sheet")'));
    if (wrongFirst) await capture('reverse-bellman-1280x720');
    for (let turn = 0; turn < 100; turn += 1) {
      const options = await evaluate(`[...document.querySelectorAll('.worksheet-node[open] [data-action=bellman-select]:enabled')].map(button => {
        const text = button.parentElement.querySelector('span')?.textContent ?? '';
        const score = text.includes('$') ? Number(text.replace(/[^0-9]/g, '')) : -1;
        return { id: button.dataset.value, score };
      })`);
      if (!options.length) return;
      options.sort((a, b) => b.score - a.score);
      if (wrongFirst && options.length > 1 && options[0].score > options.at(-1).score) {
        await scope('bellman-select', options.at(-1).id);
        assert.match(await dialogText(), /Выбрано \$/);
        wrongFirst = false;
      }
      await scope('bellman-select', options[0].id);
    }
    throw new Error('Расчёт Беллмана не закончился.');
  }
  async function solveShift(bad = false) {
    await scope('simplex-begin');
    for (let turn = 0; turn < 15; turn += 1) {
      const { work, draft } = (await state()).current;
      if (draft.simplex.finished) return;
      const moves = simplexCandidates(work.model, draft.simplex.point);
      const orderMove = bad && turn === 0 ? moves.findIndex(move => move.next[0] === 0) : -1;
      const index = orderMove >= 0 ? orderMove : moves.findIndex(move => move.gain > 1e-8);
      const move = moves[index];
      assert.ok(move);
      await scope('simplex-direction', index);
      if (bad && turn === 0) {
        const wrong = move.bounds.find(bound => !move.stops.includes(bound.id));
        assert.ok(wrong);
        await scope('simplex-limit', wrong.id);
        await scope('simplex-step');
        assert.match(await dialogText(), /Раньше остановит/);
      }
      await scope('simplex-limit', move.stops[0]);
      await scope('simplex-step');
    }
    throw new Error('Расчёт симплекса не закончился.');
  }
  async function reset() {
    await evaluate('localStorage.removeItem("first-office-campaign-v1")');
    await send('Page.reload', { ignoreCache: true });
    await ready();
  }
  const dialogText = () => evaluate('document.querySelector("dialog").innerText');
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
  const gamePage = classic ? page + '?version=classic' : simple ? page + '?version=simple' : page;
  await send('Page.navigate', { url: gamePage });
  if (!classic) {
    const check = simple ? checkSimpleGame : checkStudioGame;
    await check({ evaluate, clickAt, send, until, capture, viewport, page: gamePage, checkEnding });
  } else {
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
  assert.ok(await evaluate('!document.querySelector("[data-action=sound]")'));

  await click('tutorial');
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
  assert.match(await dialogText(), /Премия/);
  await scope('stage-goal', 'pilot');
  await capture('development-board-1280x720');
  await click('close');
  await click('practice');
  await scope('exercise', 'bellman');
  await scope('horizon', '1');
  assert.match(await dialogText(), /25 мон/);
  await scope('horizon', '3');
  assert.match(await dialogText(), /42 мон/);
  await clickAt('.reverse-endings button');
  assert.ok(await evaluate('document.querySelectorAll(".reverse-columns section").length > 1'));
  await scope('board');
  await scope('development-horizon', '3');
  await solveBellman(true);
  await scope('pick-branch', 'hold');
  await scope('approve');
  await clickAt('#team-pin');
  await openDialog();
  assert.equal(await evaluate('document.querySelectorAll("input[type=range]").length'), 2);
  assert.ok(await evaluate('document.querySelector("[data-action=launch]").disabled'));
  await solveShift(true);
  await scope('lock-hours', 'role1');
  assert.deepEqual(await allocate(1, 4), [0, 4]);
  assert.deepEqual(await allocate(0, 2), [2, 3]);
  assert.deepEqual(await allocate(0, 9), [4, 2]);
  assert.match(await dialogText(), /\$5\s*800/);
  await capture('allocation-1280x720');
  assert.ok(await evaluate('document.querySelector("dialog [data-action=launch]").getBoundingClientRect().bottom <= 720'));
  const beforeLaunch = await state();
  await delay(300);
  assert.deepEqual(await state(), beforeLaunch);
  assert.equal((await release(5800, true)).phase, 'report');
  assert.match(await dialogText(), /Показать расчёт планёрки/);
  await scope('next');
  await beginPeriod('upgrade');
  await scope('close');
  await clickAt('#shop-pin');
  await until(() => evaluate('document.querySelector("#shop-pin").getAttribute("aria-busy") === "true"'), 'директор идёт к магазину');
  await openDialog();
  await scope('buy-equipment', 'bench');
  assert.equal((await state()).equipment.ready, 2);
  assert.equal((await state()).current.work.roles[1].capacity, 13);
  await capture('office-shop-1280x720');
  await scope('close');
  await clickAt('#archive-pin');
  await openDialog();
  assert.match(await dialogText(), /Стенд приёмки/);
  assert.match(await dialogText(), /Смена 3/);
  await scope('close');
  await clickAt('#team-pin');
  await openDialog();
  await scope('calendar');
  assert.match(await dialogText(), /Календарь смен/);
  await scope('board');
  await openDialog();
  await scope('review');
  await solveShift();
  await allocate(1, 0);
  assert.deepEqual(await allocate(0, 6), [6, 0]);
  await release(undefined, false, true);
  await resolve();
  await scope('next');
  await beginPeriod();
  assert.equal((await state()).current.work.roles[1].capacity, 16);
  await scope('review');
  await solveShift();
  await allocate(1, 0);
  assert.deepEqual(await allocate(0, 7), [7, 0]);
  await release();
  assert.match(await dialogText(), /Открылся этап «Европа»/);
  assert.match(await dialogText(), /Показать расчёт Беллмана/);
  await capture('stage-route-1280x720');
  await scope('next');
  assert.equal((await state()).stageId, 'europe');
  for (let period = 0; period < 3; period += 1) {
    await beginPeriod(period === 1 ? 'poland' : 'hold', 'demo');
    assert.doesNotMatch(await dialogText(), /Выберите направление, в котором/);
    await scope('review');
    await solveShift();
    await allocate(1, 0);
    await allocate(0, 25);
    await release();
    await resolve();
    await scope('next');
  }
  assert.equal((await state()).result.id, 'world');
  assert.equal((await state()).ledger.filter(item => item.code === 'grant').length, 1);
  await checkEnding('classic-international-company', { automatic: true });
  await capture('company-ending-1280x720');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(() => evaluate('!document.querySelector("dialog").open'), 'закрытие по Escape');
  console.log('Студия: обучение, связанные ползунки, приёмки, покупка и запуск стенда, обход офиса, дерево этапа, перезагрузка и международный финал.');

  if (!studioOnly) {
    for (const scenario of ['social', 'lab']) {
      await reset();
      await grantFor(scenario);
      for (let period = 0; period < 12; period += 1) {
        await beginPeriod(period === 0 ? 'upgrade' : 'hold', 'clients', period > 0);
        const latest = await state();
        await solveShift();
        await allocate(0, 0);
        await allocate(1, latest.current.work.jobs[1].demand);
        await release();
        await resolve();
        await scope('next');
      }
      const final = await state();
      assert.equal(final.result.id, 'stable');
      assert.equal(final.history.length, 12);
      assert.equal(final.stageHistory.length, 4);
      await checkEnding('classic-stable-company');
      console.log(scenario + ': полный маршрут из 12 ходов и внутренний финал.');
    }
    await reset();
    await grantFor('studio');
    for (let period = 0; period < 2; period += 1) {
      await beginPeriod('hold', 'clients', period > 0);
      await solveShift();
      await allocate(0, 0);
      await allocate(1, 0);
      await release();
      await resolve();
      await scope('next');
    }
    await clickAt('#control button');
    await openDialog();
    await scope('pick-branch', 'hold');
    await scope('approve');
    assert.equal((await state()).result.id, 'bankrupt');
    await checkEnding('classic-bankruptcy', { bankrupt: true });
    assert.match(await dialogText(), /Банкротство/);
    console.log('Банкротство: обязательный платёж после двух слабых ходов.');
  }

  await reset();
  await grantFor('studio');
  await beginPeriod('hold', 'clients', false);
  await scope('close');
  const beforeRestart = await state();
  const optionsBefore = await evaluate('localStorage.getItem("first-office-options-v1")');
  await click('restart');
  assert.match(await dialogText(), /Начать заново\?/);
  await scope('close');
  assert.deepEqual(await state(), beforeRestart);
  await clickAt('#control button');
  await openDialog();
  await solveShift();
  await scope('launch');
  await click('restart');
  await until(async () => (await state()).phase === 'report', 'выпуск завершился за окном сброса');
  assert.match(await dialogText(), /Начать заново\?/);
  await scope('reset-campaign');
  assert.equal(await state(), null);
  assert.equal(await evaluate('document.querySelector("#app").inert && document.querySelector("#office").classList.contains("restarting")'), true);
  await delay(970);
  await capture('restart-jump-1280x720');
  await openDialog();
  assert.match(await dialogText(), /Откройте свой/);
  assert.equal(await evaluate('document.querySelector("#app").inert'), false);
  assert.equal(await evaluate('localStorage.getItem("first-office-options-v1")'), optionsBefore);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.equal(await state(), null);
  await click('motion');
  await grantFor('lab');
  await scope('close');
  await click('restart');
  await scope('reset-campaign');
  assert.match(await dialogText(), /Откройте свой/);
  assert.equal(await evaluate('document.querySelector("#office").classList.contains("restarting")'), false);
  console.log('Начать заново: отмена, сброс во время выпуска, прыжок, сохранение настроек и режим без анимации.');
  }

  for (const asset of ['src/scene.js', 'src/style.css', 'assets/paper.png', 'assets/rubik.ttf']) {
    assert.ok(paths.has(base + asset), asset);
  }
  assert.ok(!paths.has(base + 'assets/confirm.wav'));
  assert.deepEqual(failures, []);
  assert.deepEqual(external, []);
  assert.deepEqual(exceptions, []);
  console.log('Вложенный адрес, локальные ресурсы и размеры 1280 × 720, 1366 × 768 проверены.');
} finally {
  socket?.close();
  browser.kill();
  server.kill();
}
