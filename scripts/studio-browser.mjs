import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { forecastStudio, newStudio, projectProgress, signBrief, staffChange, startStudioShift } from '../src/studio-campaign.js';
import { studioFloor, studioSeats } from '../src/studio-layout.js';
import { availableShiftPlans, shiftResources } from '../src/studio-planning.js';
import { crewCandidates, offices, platformProjects } from '../src/studio-projects.js';

export async function checkStudioGame({ evaluate, clickAt, send, until, capture, viewport, checkEnding }) {
  const action = (name, value, scope = '') => clickAt(`${scope}[data-studio="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}`);
  const inDialog = (name, value) => action(name, value, '#dialog ');
  const control = async () => clickAt(await evaluate('!!document.querySelector("#control button:enabled")')
    ? '#control button:enabled' : '#laptop-pin');
  const scope = '#dialog';
  const state = () => evaluate('JSON.parse(localStorage.getItem("first-office-studio-v1"))');
  const dialogText = () => evaluate('document.querySelector("#dialog").innerText');
  const range = (name, value) => evaluate(`(() => {
    const slider = document.querySelector('#dialog [data-brief-term="${name}"]');
    slider.value = ${value};
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    return slider.isConnected && Number(slider.parentElement.querySelector('output').value) === ${value};
  })()`).then(changed => assert.equal(changed, true));
  const openView = async name => {
    await until(() => evaluate(`document.querySelector('#dialog[open][data-view="studio-${name}"]') !== null`), 'окно ' + name);
    assert.doesNotMatch(await dialogText(), /[·•]/);
  };
  const setMotion = async enabled => {
    await until(() => evaluate('!document.querySelector("#app").inert'), 'настройки доступны после перехода');
    await clickAt('#app[data-studio-title] #studio-title [data-studio=settings], #app:not([data-studio-title]) #footer [data-studio=settings]');
    await openView('settings');
    const pressed = await evaluate('document.querySelector("#dialog [data-studio=motion]").getAttribute("aria-pressed") === "true"');
    if (enabled === undefined || enabled !== pressed) await inDialog('motion');
    await inDialog('close');
  };
  const laptop = async () => { await clickAt('#laptop-pin'); await openView('orders'); };
  const rushPin = () => evaluate('document.querySelector("#board-pin").classList.contains("has-rush")');
  const titleReady = () => until(() => evaluate('!!document.querySelector("#studio-title-actions button")'), 'титульный экран');
  async function ready() {
    await titleReady();
    if (!(await state())) return;
    await action('title-continue');
    await until(() => evaluate('!document.querySelector("#app").inert && !document.querySelector("#app").hasAttribute("data-studio-title")'),
      'титул закрыт');
  }
  const guideNavBelowText = () => evaluate(`(() => {
    const tip = document.querySelector('.studio-tip');
    const text = tip.querySelector('[aria-live]').getBoundingClientRect();
    const nav = tip.querySelector('.studio-guide-nav').getBoundingClientRect();
    return nav.top > text.bottom && nav.left === text.left;
  })()`);
  const advanceClock = async (ms = 11_000) => evaluate(`(() => {
    window.testRealNow ??= Date.now.bind(Date);
    window.testClockOffset = (window.testClockOffset ?? 0) + ${ms};
    Date.now = () => window.testRealNow() + window.testClockOffset;
  })()`);

  async function begin(director, fullIntro = false) {
    await openView('setup');
    await until(() => evaluate('document.activeElement?.id === "hero-name"'), 'фокус имени');
    assert.ok(await evaluate('document.querySelector("#hero-preview").width > 200'));
    for (const [width, height] of [[1280, 720], [1167, 1012], [390, 844], [320, 568]]) {
      await viewport(width, height);
      assert.deepEqual(await evaluate(`(() => {
        const dialog = document.querySelector('#dialog');
        const body = dialog.querySelector('.dialog-body');
        const preview = dialog.querySelector('#hero-preview').getBoundingClientRect();
        const name = dialog.querySelector('#hero-name').getBoundingClientRect();
        const gender = dialog.querySelector('[name=gender]').getBoundingClientRect();
        return [dialog, body, document.documentElement].map(element =>
          [Math.max(0, element.scrollHeight - element.clientHeight), Math.max(0, element.scrollWidth - element.clientWidth)]
        ).concat(preview.bottom <= name.top && name.bottom <= gender.top);
      })()`), [[0, 0], [0, 0], [0, 0], true], `Редактор героя при ${width}×${height}`);
    }
    await viewport(1280, 720);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    assert.equal(await evaluate('document.activeElement.name'), 'gender');
    const name = director === 'misha' ? 'Миша-Север' : 'Лера <К>';
    const gender = director === 'misha' ? 'male' : 'female';
    const appearance = director === 'misha' ? 'bald' : 'long';
    await evaluate(`(() => {
      const field = document.querySelector('#hero-name');
      const setName = value => { field.value = value; field.dispatchEvent(new Event('input',{bubbles:true})); };
      setName('   ');
      document.querySelector('#hero-form').requestSubmit();
      if (field.getAttribute('aria-invalid') !== 'true') throw new Error('Пустое имя принято');
      setName(${JSON.stringify(name)});
      field.setSelectionRange(2, 2);
      for (const option of document.querySelectorAll('input[name=hairstyle]')) option.click();
      document.querySelector('[name=hairstyle][value=' + ${JSON.stringify(appearance)} + ']').click();
      document.querySelector('[name=gender][value=' + ${JSON.stringify(gender)} + ']').click();
      document.querySelector('[name=hair][value="#62ef2c"]').click();
      document.querySelector('[name=trousers][value="#754054"]').click();
      if (field.selectionStart !== 2 || field.value !== ${JSON.stringify(name)}) throw new Error('Имя сбросилось при смене формы');
    })()`);
    await capture('studio-hero-' + director);
    await clickAt('#dialog button[form="hero-form"]');
    await until(async () => (await state())?.phase === 'intro', 'кампания сохранена');
    assert.equal((await state()).profile.name, name);
    assert.equal((await state()).profile.hairstyle, appearance);
    assert.equal((await state()).profile.hair, '#62ef2c');
    assert.equal((await state()).profile.trousers, '#754054');
    assert.equal((await state()).director, director);
    const introScene = scene => until(() => evaluate(`document.querySelector("#app").dataset.introScene === "${scene}"`), scene, 16_000);
    await introScene('bed');
    await until(() => evaluate('!document.querySelector("#app").inert'), 'переход во вступление');
    if (fullIntro) {
      await evaluate(`(() => {
        const app = document.querySelector('#app');
        const cover = document.querySelector('#studio-cover');
        const office = document.querySelector('#office');
        window.introTransitions = [];
        const observer = new MutationObserver(() => {
          window.introTransitions.push([app.dataset.introScene, !!office.querySelector('.studio-intro-frame'), cover.hidden, app.inert]);
          if (!app.dataset.introScene) observer.disconnect();
        });
        observer.observe(app, { attributeFilter: ['data-intro-scene'] });
      })()`);
      await capture('studio-bedroom');
      await introScene('dream');
      const dreamStarted = performance.now();
      await capture('studio-dream');
      await introScene('forum');
      assert.ok(performance.now() - dreamStarted > 8100);
      assert.equal(await evaluate('document.querySelectorAll(".studio-forum article").length'), 3);
      await until(() => evaluate('Number(getComputedStyle(document.querySelector("#office-outcome")).opacity) > .99'), 'форум открылся');
      await capture('studio-forum');
      await introScene('wake');
      await until(() => evaluate('!document.querySelector("#office-speech").hidden'), 'реплика над персонажем');
      assert.match(await evaluate('document.querySelector("#office-speech").textContent'), /Сегодня открою студию/);
      await capture('studio-wake-speech');
      await introScene('savings');
      assert.match(await evaluate('document.querySelector("#announcement").textContent'), /из ящика стола/);
      await delay(3150);
      await capture('studio-savings');
      await introScene('depart');
      assert.match(await evaluate('document.querySelector("#announcement").textContent'), /выходит из дома/);
      await delay(2120);
      await capture('studio-depart');
      await introScene('purchase');
      await until(() => evaluate('document.querySelector(".studio-purchase img")?.naturalWidth > 0'), 'иллюстрация покупки гаража');
      assert.match(await evaluate('document.querySelector(".studio-purchase img").src'), /\/FirstOffice\/assets\/garage-purchase\.png$/);
      assert.match(await evaluate('document.querySelector(".studio-purchase figcaption").textContent'), /\$1\s?000/);
      await until(() => evaluate('Number(getComputedStyle(document.querySelector("#office-outcome")).opacity) > .99'), 'кадр покупки открылся');
      const purchaseCaptionFits = () => evaluate(`(() => {
        const picture = document.querySelector('.studio-purchase img').getBoundingClientRect();
        const caption = document.querySelector('.studio-purchase figcaption').getBoundingClientRect();
        const panel = document.querySelector('#office-outcome').getBoundingClientRect();
        return caption.left - picture.left >= 8 && picture.right - caption.right >= 8 &&
          picture.bottom - caption.bottom >= 8 && caption.top > picture.top && caption.bottom <= panel.bottom;
      })()`);
      assert.ok(await purchaseCaptionFits());
      await capture('studio-garage-purchase');
      await viewport(390, 844);
      assert.equal(await evaluate('getComputedStyle(document.querySelector(".workspace-heading")).visibility'), 'hidden');
      assert.ok(await evaluate('document.querySelector(".studio-purchase img").getBoundingClientRect().width <= innerWidth'));
      assert.ok(await purchaseCaptionFits());
      await capture('studio-garage-purchase-mobile');
      await viewport(1280, 720);
      await until(async () => (await state()).phase === 'office', 'переход в гараж после покупки');
      assert.deepEqual(await evaluate('window.introTransitions'), [
        ['dream', true, true, false], ['forum', false, true, false], ['wake', true, true, false],
        ['savings', false, true, false], ['depart', false, true, false], ['purchase', false, true, false],
        ['', true, true, false],
      ]);
      await until(() => evaluate('!document.querySelector(".studio-intro-frame")'), 'предыдущий кадр освобождён');
    } else {
      await action('skip-intro');
    }
    assert.equal((await state()).phase, 'office');
    assert.equal((await state()).cash, 1000);
    assert.equal(await evaluate('document.querySelector("#office").dataset.level'), '1');
    assert.equal(await evaluate('document.querySelector(".studio-hero-name").textContent'), name);
    assert.equal(await evaluate('!!document.querySelector(".studio-hero-name k")'), false);
  }

  async function person(change, id) {
    await inDialog('staff-check', change + '/' + id);
    assert.match(await dialogText(), /Зарплата за смену/);
    await inDialog('staff-commit', change + '/' + id);
    await openView('team');
  }

  async function project(id) {
    await laptop();
    const typography = selector => evaluate(`(() => {
      const style = getComputedStyle(document.querySelector(${JSON.stringify(selector)}));
      return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.color];
    })()`);
    const card = `#dialog article:has([data-studio="select-project"][data-value="${id}"])`;
    const before = await Promise.all(['.studio-order-meta', '.studio-order-description'].map(selector => typography(card + ' ' + selector)));
    await inDialog('select-project', id);
    await openView('brief');
    const after = await Promise.all(['.studio-order-meta', '.studio-order-description'].map(selector => typography('#dialog ' + selector)));
    assert.deepEqual(after, before);
    assert.ok(await evaluate('!!document.querySelector("#dialog #terms-deadline")'));
  }

  async function run(express = false, planId, exercise = false) {
    const { active } = await state();
    if (express) {
      await inDialog('close');
      assert.equal(await rushPin(), true);
      await clickAt('#board-pin');
      await openView('problems');
      assert.match(await dialogText(), /Срочная клиентская правка/);
      assert.match(await dialogText(), /перед запуском смены/);
      await inDialog('rush');
      assert.equal(await rushPin(), false);
      await inDialog('close');
      await control();
      await openView('shift');
    }
    const accept = active.progress.left === 1;
    const wanted = planId ?? `${Number(express)}-${Number(accept)}-0`;
    const pick = await evaluate(`(() => {
      const options = [...document.querySelectorAll("#dialog [data-studio=choose-plan]:enabled")];
      return (options.find(item => item.dataset.value === "${wanted}") ?? options[0]).dataset.value;
    })()`);
    await inDialog('choose-plan', pick);
    await inDialog('run');
    assert.ok((await state()).pending);
    if (exercise) {
      const current = await state();
      assert.deepEqual(current.seats, ['dev', 'qa']);
      assert.equal(current.active.progress.dev, 0);
      assert.equal(current.reports.length, 0);
      assert.equal(current.cash, 804);
      assert.match(await evaluate('document.querySelector("#shift-time").innerText'), /10 с/);
      assert.ok(await evaluate(`(() => {
        const hud = document.querySelector('#control').getBoundingClientRect();
        return hud.top > innerHeight / 2 && hud.left > innerWidth / 2 && hud.width >= 300;
      })()`));
      assert.match(await evaluate('document.querySelector(".studio-tip").innerText'), /Смена идёт/);
      assert.equal(await evaluate('document.querySelector("#monitor-pin").hidden'), true);
      await send('Page.reload', { ignoreCache: true });
      await ready();
      assert.deepEqual(await state(), current);
      await setMotion();
      await evaluate(`(() => {
        const canvas = document.querySelector('#scene'), bounds = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: bounds.width * .49, clientY: bounds.height * .64 }));
      })()`);
      await until(() => evaluate('document.querySelector("#scene").dataset.walking === "true"'), 'директор идёт по офису');
      await until(() => evaluate('!document.querySelector("#monitor-pin").hidden'), 'первый блок сборки');
      assert.match(await evaluate('document.querySelector("#shift-developed").getAttribute("aria-label")'), /^Было 0, стало [123]$/);
      await clickAt('#monitor-pin');
      await openView('build');
      await viewport(600, 740);
      assert.ok(await evaluate(`(() => {
        const board = document.querySelector('.studio-postal').getBoundingClientRect();
        const controls = document.querySelector('.studio-postal-controls').getBoundingClientRect();
        const body = document.querySelector('#dialog .dialog-body');
        return controls.left > board.right && controls.top < board.bottom && body.scrollHeight === body.clientHeight;
      })()`));
      await viewport(390, 844);
      assert.ok(await evaluate(`(() => {
        const map = document.querySelector('.studio-postal-map').getBoundingClientRect();
        const controls = document.querySelector('.studio-postal-controls').getBoundingClientRect();
        return controls.top > map.bottom;
      })()`));
      await viewport(1280, 720);
      const route = await evaluate(`(() => {
        const dialog = document.querySelector('#dialog');
        const reefs = dialog.querySelectorAll('.reef').length;
        const direction = reefs > 1 ? ['Down', 'Down'] : reefs ? ['Up'] : [];
        const finish = reefs > 1 ? ['Up', 'Up'] : reefs ? ['Down'] : [];
        dialog.querySelector('#dialog-title').focus();
        return [...direction, ...new Array(6).fill('Right'), ...finish];
      })()`);
      const arrowCodes = { Left: 37, Up: 38, Right: 39, Down: 40 };
      for (const direction of route) {
        const key = 'Arrow' + direction;
        const params = { key, code: key, windowsVirtualKeyCode: arrowCodes[direction] };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...params });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
      }
      assert.match(await dialogText(), /Доставлено 1 из/);
      await capture('studio-working-build');
      if (await evaluate('document.querySelector(".postal-review")?.open === false')) {
        await clickAt('.postal-review summary');
        assert.match(await dialogText(), /Кратчайший путь/);
        await capture('studio-postal-review');
      }
      await inDialog('close');
      assert.equal(await evaluate('document.querySelector("#board-pin").hidden'), true);
      await capture('studio-shift-running');
      await laptop();
      await until(() => evaluate('document.querySelector("#control button").dataset.studio === "shift-result"'), 'смена завершена', 12_000);
      assert.ok(await evaluate('Date.now()') >= current.pending.endsAt);
      await inDialog('close');
      await clickAt('#board-pin');
      await openView('problems');
      assert.equal(await evaluate('document.querySelector("#shift-developed").getAttribute("aria-label")'), 'Было 0, стало 3');
      assert.equal(await evaluate('document.querySelector("#shift-tested").getAttribute("aria-label")'), 'Было 0, стало 2');
      assert.match(await dialogText(), /В очереди на тестирование 1 бл\./);
      await inDialog('close');
      await send('Page.reload', { ignoreCache: true });
      await ready();
      assert.equal((await state()).reportDue, true);
      assert.equal((await state()).cash, 804);
      await setMotion();
    } else await advanceClock();
    await until(() => evaluate('document.querySelector("#control button").dataset.studio === "shift-result"'), 'итоги ждут нажатия');
    await control();
    if (!(await state()).ending) await openView('report');
  }

  async function finishProject(expressFromSecond = false) {
    let turns = 0;
    while ((await state()).active) {
      await run(expressFromSecond && turns > 0);
      turns += 1;
      if ((await state()).active) await inDialog('shift');
    }
  }

  await ready();
  const savedBeforePractice = await state();
  await action('practice');
  await openView('practice');
  assert.ok(await evaluate('!!document.querySelector("#dialog [data-plot]") && !document.querySelector("#dialog [data-tree]")'));
  await inDialog('simplex-practice-plan', '0-0-1');
  assert.match(await dialogText(), /не хватило тестирования/);
  await inDialog('practice-retry');
  await inDialog('simplex-practice-plan', '0-0-5');
  assert.match(await dialogText(), /Цель выполнена/);
  await capture('studio-simplex-practice');
  await inDialog('practice-mode', 'bellman');
  assert.ok(await evaluate('document.querySelector(\'#dialog [data-value="bellman"]\').getAttribute("aria-pressed") === "true"'));
  assert.match(await dialogText(), /Смена 1 из 3/);
  assert.ok(await evaluate('!document.querySelector("#dialog [data-plot]")'));
  await inDialog('bellman-practice-move', 'hold');
  assert.match(await dialogText(), /В кассе \$25/);
  await inDialog('practice-mode', 'simplex');
  assert.match(await dialogText(), /Цель выполнена/);
  await inDialog('practice-mode', 'bellman');
  assert.match(await dialogText(), /Смена 2 из 3/);
  await inDialog('bellman-practice-move', 'big');
  assert.match(await dialogText(), /В кассе \$23/);
  await inDialog('bellman-practice-move', 'hold');
  assert.match(await dialogText(), /Твой остаток в кассе — \$35\. Максимум — \$42/);
  await inDialog('practice-retry');
  assert.match(await dialogText(), /В кассе \$20/);
  await inDialog('bellman-practice-move', 'big');
  await inDialog('bellman-practice-move', 'hold');
  await inDialog('bellman-practice-move', 'hold');
  assert.match(await dialogText(), /Твой остаток в кассе — \$42\. Максимум — \$42/);
  assert.deepEqual(await state(), savedBeforePractice);
  await capture('studio-bellman-practice');
  await inDialog('close');
  await until(() => evaluate('[...document.fonts].some(font => font.family === "Rubik" && font.status === "loaded")'), 'локальный Rubik');
  assert.ok(await evaluate('document.querySelector("canvas").width > 400'));
  assert.ok(await evaluate('!document.querySelector("[data-studio=sound]")'));
  await setMotion(true);
  await viewport(1366, 768);
  await capture('studio-title');
  await viewport(390, 844);
  assert.ok(await evaluate('document.querySelector("#studio-title-actions").getBoundingClientRect().bottom <= innerHeight'));
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#control")).visibility'), 'hidden');
  await capture('studio-title-mobile');
  await action('achievements');
  await openView('achievements');
  assert.match(await dialogText(), /Получено 0 из 26/);
  assert.match(await dialogText(), /Все заказы выполнены/);
  assert.doesNotMatch(await dialogText(), /Гусь переманил/);
  assert.equal(await evaluate('document.querySelectorAll(".award-card.locked").length'), 26);
  await inDialog('close');
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await action('settings');
  await openView('settings');
  assert.deepEqual(await evaluate('[...document.querySelectorAll("#dialog [data-audio-volume]")].map(slider => slider.getAttribute("aria-valuetext"))'), ['100%', '50%']);
  for (const pressed of ['false', 'true']) {
    const [x, y] = await evaluate(`(() => {
      const {x, y, width, height} = document.querySelector('#dialog [data-studio=motion]').getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    })()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(() => evaluate(`document.querySelector('#dialog [data-studio=motion]').getAttribute('aria-pressed') === '${pressed}'`),
      'переключатель обработал касание');
  }
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  const musicVolume = '[data-audio-volume="music"]';
  const effectsVolume = '[data-audio-volume="click-sounds"]';
  const scale = '[data-studio-scale]';
  const slider = selector => `document.querySelector(${JSON.stringify('#dialog ' + selector)})`;
  const wheel = async (selector, deltaY, percent) => {
    const [x, y] = await evaluate(`(() => {
      const {x, y, width, height} = ${slider(selector)}.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
    await until(() => evaluate(`${slider(selector)}.getAttribute('aria-valuetext') === '${percent}%'`),
      `ползунок ${selector} изменился колесом до ${percent}%`);
  };
  const pressed = name => evaluate(`document.querySelector('#dialog [data-studio="${name}"]').getAttribute('aria-pressed')`);
  await wheel(musicVolume, 100, 95);
  await inDialog('music');
  assert.equal(await pressed('music'), 'false');
  assert.equal(await evaluate(`${slider(musicVolume)}.nextElementSibling.value`), '0%');
  await inDialog('music');
  assert.equal(await pressed('music'), 'true');
  assert.equal(await evaluate(`${slider(musicVolume)}.nextElementSibling.value`), '95%');

  await evaluate(`${slider(effectsVolume)}.focus()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Home', windowsVirtualKeyCode: 36 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Home', windowsVirtualKeyCode: 36 });
  assert.equal(await pressed('click-sounds'), 'false');
  await wheel(effectsVolume, -100, 1);
  assert.equal(await pressed('click-sounds'), 'true');
  await wheel(effectsVolume, 100, 0);
  assert.equal(await pressed('click-sounds'), 'false');
  assert.deepEqual(await evaluate(`(() => {
    const { clickSounds, clickVolume } = JSON.parse(localStorage.getItem('first-office-options-v1'));
    return [clickSounds, clickVolume];
  })()`), [false, 1]);
  await inDialog('click-sounds');
  assert.equal(await evaluate(`${slider(effectsVolume)}.nextElementSibling.value`), '1%');
  await wheel(musicVolume, -100, 100);
  await wheel(scale, -100, 105);
  await wheel(scale, 100, 100);
  await inDialog('close');
  await viewport(1280, 720);
  await evaluate(`(() => {
    const button = document.querySelector('[data-studio=title-new]');
    button.click(); button.click();
  })()`);
  const started = performance.now();
  await begin('misha', true);
  await setMotion();
  assert.equal(await evaluate('document.querySelectorAll("[data-guide-focus]").length'), 1);
  assert.equal(await evaluate('document.querySelector("#laptop-pin").hasAttribute("data-guide-focus")'), true);
  await capture('studio-garage');
  await viewport(390, 844);
  assert.equal(await evaluate('document.documentElement.scrollWidth'), 390);
  assert.ok(await evaluate(`(() => {
    const cue = document.querySelector('[data-guide-focus]'), rect = cue.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
  })()`));
  assert.ok(await evaluate(`(() => {
    const team = document.querySelector('#team-pin');
    const bounds = team.getBoundingClientRect();
    return document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest('button') === team;
  })()`));
  await capture('studio-garage-mobile');
  await project('fair');
  assert.doesNotMatch(await dialogText(), /ТЗ выполнено|Кассовый разрыв/);
  const highlightedTerm = () => evaluate('document.querySelector("[data-guide-focus]")?.dataset.guideTerm');
  assert.equal(await highlightedTerm(), 'required');
  await inDialog('guide-next');
  assert.equal(await highlightedTerm(), 'deadline');
  await inDialog('guide-back');
  await inDialog('guide-toggle');
  assert.equal(await evaluate('document.querySelectorAll("[data-guide-focus]").length'), 0);
  assert.match(await dialogText(), /Показать подсказку/);
  await inDialog('guide-toggle');
  assert.ok(await evaluate(`(() => {
    const tip = document.querySelector('#dialog .studio-helper').getBoundingClientRect();
    const tools = document.querySelector('#dialog .studio-helper-tools').getBoundingClientRect();
    const body = document.querySelector('#dialog .dialog-body').getBoundingClientRect();
    return tools.bottom <= tip.bottom && body.bottom <= tip.top;
  })()`));
  assert.ok(await guideNavBelowText());
  await capture('studio-helper-mobile');
  await viewport(1280, 720);
  assert.ok(await evaluate(`(() => {
    const body = document.querySelector('#dialog .dialog-body').getBoundingClientRect();
    const tip = document.querySelector('#dialog .studio-helper').getBoundingClientRect();
    return body.bottom <= tip.top && body.left === tip.left;
  })()`));
  assert.ok(await guideNavBelowText());
  await capture('studio-helper-desktop');
  const hourRows = () => evaluate('[...document.querySelectorAll(".studio-project-hours tbody tr")].map(row => [...row.cells].map(cell => cell.textContent))');
  const highlightedAction = () => evaluate(`(() => {
    const target = document.querySelector('[data-guide-focus]');
    return target && [target.dataset.studio, target.dataset.value];
  })()`);
  assert.deepEqual(await hourRows(), [['Разработка', '6 ч', '0 ч'], ['Тестирование', '4 ч', '0 ч']]);
  assert.match(await dialogText(), /В «Нужно» уже учтена приёмка.*1 ч на приёмку/);
  await inDialog('team');
  assert.match(await dialogText(), /Найми программиста/);
  assert.match(await dialogText(), /Аналитик\. Доступен для найма после двух закрытых заказов/);
  assert.deepEqual(await highlightedAction(), ['staff-check', 'hire/dev']);
  await inDialog('staff-check', 'hire/qa');
  assert.match(await dialogText(), /У стартового тестировщика до двух часов/);
  assert.deepEqual(await highlightedAction(), ['staff-commit', 'hire/qa']);
  await inDialog('team');
  await inDialog('staff-check', 'hire/generalist');
  assert.doesNotMatch(await dialogText(), /У стартового тестировщика/);
  assert.deepEqual(await highlightedAction(), ['staff-commit', 'hire/generalist']);
  await inDialog('close');
  assert.ok(await evaluate(`(() => {
    const button = document.querySelector('[data-studio="guide-resume"]'), wrapper = button.parentElement;
    return wrapper.children.length === 1 && wrapper.getBoundingClientRect().width === button.getBoundingClientRect().width &&
      getComputedStyle(wrapper).boxShadow === 'none';
  })()`));
  await capture('studio-guide-resume');
  await project('fair');
  assert.equal(await highlightedTerm(), 'required');
  await inDialog('team');
  await inDialog('close');
  await evaluate(`(() => {
    const saved = JSON.parse(localStorage.getItem('first-office-studio-v1'));
    saved.guide = { ...saved.guide, step: 7, reached: 7, byView: { ...saved.guide.byView, team: 7 } };
    localStorage.setItem('first-office-studio-v1', JSON.stringify(saved));
  })()`);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  await action('guide-resume');
  await openView('team');
  assert.deepEqual(await highlightedAction(), ['staff-check', 'hire/dev']);
  await person('hire', 'dev');
  assert.match(await dialogText(), /Найми тестировщика/);
  assert.deepEqual(await highlightedAction(), ['staff-check', 'hire/qa']);
  await person('hire', 'qa');
  assert.match(await dialogText(), /Все места заняты/);
  assert.match(await dialogText(), /Команда готова/);
  assert.deepEqual(await highlightedAction(), ['brief', '']);
  await capture('studio-team-return-to-brief');
  await inDialog('brief');
  await openView('brief');
  assert.deepEqual(await highlightedAction(), ['sign', '']);
  await inDialog('close');
  await capture('studio-team-hairstyles');
  await clickAt('#desk0-pin');
  await openView('desk');
  assert.match(await dialogText(), /Паша — Программист/);
  assert.doesNotMatch(await dialogText(), /Декор стола/);
  assert.ok(await evaluate(`(() => {
    const choices = document.querySelector('.studio-desk-assignment');
    return choices.getBoundingClientRect().top - choices.previousElementSibling.getBoundingClientRect().bottom >= 8;
  })()`));
  await inDialog('seat-worker', 'qa');
  assert.deepEqual((await state()).seats, ['qa', 'dev']);
  await inDialog('seat-worker', 'dev');
  await inDialog('close');
  await clickAt('#team-pin');
  await inDialog('brief');
  assert.match(await dialogText(), /Утверди ТЗ/);
  assert.deepEqual(await hourRows(), [['Разработка', '6 ч', '12 ч'], ['Тестирование', '4 ч', '4 ч']]);
  assert.doesNotMatch(await dialogText(), /Риск:/);
  await range('required', 6);
  await range('deadline', 3);
  await range('hours', 8);
  assert.deepEqual(await hourRows(), [['Разработка', '12 ч', '18 ч'], ['Тестирование', '7 ч', '6 ч']]);
  assert.doesNotMatch(await dialogText(), /Риск:/);
  await range('required', 3);
  await range('deadline', 1);
  await range('hours', 1);
  assert.match(await dialogText(), /Расход: \$52 за 1 см\./);
  await clickAt('#dialog .studio-payroll summary');
  assert.match(await dialogText(), /Соня\s+1\s+\$29\/ч\s+\$29/);
  await range('deadline', 2);
  await range('hours', 6);
  assert.match(await dialogText(), /Расход: \$392 за 2 см\./);
  await range('hours', 5);
  assert.match(await dialogText(), /Расход: \$346 за 2 см\./);
  assert.match(await dialogText(), /\$540/);
  await range('hours', 6);
  assert.equal(await evaluate('document.querySelector("#office").dataset.staff'), '2');
  await capture('studio-first-brief');
  await inDialog('sign');
  assert.ok(await evaluate('document.querySelector(".studio-shift-cards").hasAttribute("data-guide-focus")'));
  assert.ok(await evaluate('!document.querySelector("#dialog [data-studio=orders]")'));
  assert.equal(await evaluate('!!document.querySelector("#dialog [data-studio=analytics]")'), false);
  assert.equal(await evaluate('document.querySelector("#dialog [data-studio=run]").disabled'), true);
  assert.equal(await evaluate('document.querySelectorAll("#dialog [data-studio=choose-plan]").length'), 3);
  assert.match(await evaluate('document.querySelector("#dialog [data-studio=choose-plan]:disabled").innerText'), /Нет собранных блоков/);
  await inDialog('choose-plan', '0-0-3');
  assert.equal(await evaluate('document.querySelector("#dialog [data-studio=run]").dataset.value'), '0-0-3');
  assert.match(await dialogText(), /Только разработка/);
  assert.doesNotMatch(await dialogText(), /Свободно|Тесты блоков/);
  await capture('studio-shift-specialists');
  await run(false, undefined, true);
  assert.match(await dialogText(), /Что получилось за смену/);
  const first = await state();
  assert.equal(first.cash, 804);
  assert.equal(first.active.progress.qa, 2);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.deepEqual(await state(), first);
  await clickAt('#board-pin');
  await inDialog('brief');
  assert.match(await dialogText(), /Сдать до начала смены 3/);
  assert.equal(await evaluate('document.querySelector("#metrics small").textContent'), 'Сдать до начала смены 3');
  assert.deepEqual(await hourRows(), [['Разработка', '0 ч', '6 ч'], ['Тестирование', '2 ч', '2 ч']]);
  await inDialog('close');
  await control();
  assert.match(await dialogText(), /Осталось смен: 1/);
  assert.match(await dialogText(), /Разработано 3 из 3 блоков\.\s*Протестировано 2 из 3 блоков/);
  assert.match(await dialogText(), /ТЗ будет принято/);
  assert.ok(await evaluate('!document.querySelector("#dialog [data-accept=false]:enabled")'));
  await capture('studio-final-shift-plans');
  await run();
  assert.equal((await state()).cash, 1148);
  assert.equal((await state()).contracts[0].result.payment, 540);
  assert.match(await dialogText(), /\+\$148/);
  assert.match(await dialogText(), /После двух закрытых заказов можно нанять аналитика/);
  assert.match(await dialogText(), /Обзор офиса/);
  await clickAt('#dialog .dialog-foot [data-studio="close"]');
  const tourHighlights = selector => evaluate(`!!document.querySelector(${JSON.stringify(selector + '[data-guide-focus]')})`);
  assert.ok(await tourHighlights('#shop-pin'));
  assert.ok(await evaluate(`(() => {
    const team = document.querySelector('#team-pin').getBoundingClientRect();
    const reports = document.querySelector('#archive-pin').getBoundingClientRect();
    return team.left >= reports.right || reports.left >= team.right ||
      team.top >= reports.bottom || reports.top >= team.bottom;
  })()`));
  await capture('studio-office-tour');
  await action('guide-next');
  const secondSignal = (await state()).signal;
  assert.equal(secondSignal.day, 2);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.deepEqual((await state()).signal, secondSignal);
  assert.ok(await evaluate('document.querySelector(".studio-event-toast").hidden'));
  assert.ok(await tourHighlights('#monitor-pin'));
  assert.ok(await guideNavBelowText());
  await action('guide-back');
  assert.ok(await tourHighlights('#shop-pin'));
  for (const selector of ['#monitor-pin', '#board-pin', '#archive-pin', '#team-pin', '#desk0-pin', '#laptop-pin',
    '[data-studio="settings"]', '[data-studio="restart"]', '#rearrange-pin']) {
    await action('guide-next');
    assert.ok(await tourHighlights(selector), selector);
  }
  assert.match(await evaluate('document.querySelector("[data-studio=guide-next]").textContent'), /Готово/);
  await action('guide-next');
  assert.ok(!(await tourHighlights('#shop-pin')));
  await clickAt('#rearrange-pin');
  await openView('rearrange');
  assert.ok(await evaluate('!!document.querySelector(".studio-floor-plan [data-value=desk0]")'));
  await evaluate(`document.querySelector('.studio-floor-plan [data-value="safe"]').dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))`);
  assert.match(await dialogText(), /Сейф перемещён/);
  const [safeX, safeY] = await evaluate(`(() => {
    const box = document.querySelector('.studio-floor-plan [data-value="safe"]').getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: safeX, y: safeY, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: safeX + 10, y: safeY, button: 'left', buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: safeX + 10, y: safeY, button: 'left', clickCount: 1 });
  assert.match(await dialogText(), /Сейф перемещён/);
  await capture('studio-floor-plan');
  await inDialog('save-layout');
  const safe = (await state()).furniture[0].safe;
  assert.ok(safe[0] > 2.34 && safe[1] < -1.12);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.deepEqual((await state()).furniture[0].safe, safe);
  assert.equal((await state()).cash, 1148);
  await laptop();
  assert.match(await dialogText(), /Случайное событие/);
  await inDialog('event');
  await openView('event');
  assert.match(await dialogText(), /Активировать случайное событие/);
  assert.deepEqual((await state()).signal, secondSignal);
  await inDialog('orders');
  await inDialog('event');
  await inDialog('activate-event');
  await until(() => evaluate('!document.querySelector(".studio-event-reveal")'), 'исход события открыт');
  assert.match(await dialogText(), /Свободная полка|Арендодатель разрешил/);
  assert.match(await dialogText(), /Касса не изменится/);
  assert.doesNotMatch(await dialogText(), /Входящие/);
  assert.equal((await state()).eventReceipt.id, secondSignal.id);
  await capture('studio-laptop');
  await inDialog('close');
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.equal((await state()).eventReceipt.id, secondSignal.id);
  await laptop();
  assert.doesNotMatch(await dialogText(), /Случайное событие/);
  assert.match(await dialogText(), /Ознакомиться/);
  assert.doesNotMatch(await dialogText(), /приоритет|расход|итог при сдаче|риск/i);
  assert.deepEqual((await state()).knownOffers, ['museum', 'festival']);
  await inDialog('select-project', 'museum');
  assert.deepEqual(await evaluate(`(({ min, max }) => [min, max])(document.querySelector('#terms-deadline'))`), ['1', '4']);
  await range('deadline', 1);
  await range('deadline', 3);
  await inDialog('close');

  await clickAt('#team-pin');
  await person('fire', 'qa');
  await person('hire', 'generalist');
  await inDialog('close');
  await project('museum');
  await inDialog('sign');
  await inDialog('close');
  await laptop();
  await inDialog('select-project', 'festival');
  assert.match(await dialogText(), /В кассе/);
  await range('hours', 5);
  assert.equal(await evaluate('document.querySelector("#dialog [data-studio=sign]").disabled'), true);
  assert.equal((await state()).active.brief.id, 'museum');
  await inDialog('orders');
  await openView('orders');
  assert.equal(await evaluate('document.activeElement.dataset.value'), 'festival');
  await inDialog('close');
  await control();
  await run();
  await inDialog('shift');
  assert.match(await dialogText(), /Досрочная сдача/);
  await run(false, '0-1-0');
  assert.equal((await state()).cash, 1572);
  assert.ok((await state()).signal == null || (await state()).signal.id !== secondSignal.id);
  await inDialog('close');
  await clickAt('#team-pin');
  await person('fire', 'generalist');
  await person('hire', 'qa');
  await inDialog('close');
  await laptop();
  assert.deepEqual((await state()).knownOffers, ['museum', 'festival', 'rail']);
  const orderStyle = id => evaluate(`(() => {
    const card = document.querySelector('[data-studio=select-project][data-value="${id}"]').closest('article');
    const css = getComputedStyle(card);
    return [card.querySelector('.studio-offer-deadline').textContent, css.backgroundColor, css.borderTopColor];
  })()`);
  assert.equal((await orderStyle('festival'))[0], 'Сдать до начала смены 8');
  assert.doesNotMatch(await dialogText(), /Осталось|Фиксированный срок/);
  assert.deepEqual(await orderStyle('rail'), ['Сдать до начала смены 7', 'rgb(255, 243, 204)', 'rgb(179, 135, 36)']);
  assert.equal((await state()).orderDeadlines.rail - (await state()).day + 1, 2);
  assert.equal(await evaluate('document.querySelector(".studio-orders-shift").textContent'), `Смена ${(await state()).day}`);
  assert.ok(await evaluate(`(() => {
    const day = document.querySelector('.studio-orders-shift');
    return day.nextElementSibling.dataset.studio === 'close' &&
      day.getBoundingClientRect().right <= day.nextElementSibling.getBoundingClientRect().left;
  })()`));
  await inDialog('select-project', 'rail');
  assert.deepEqual(await evaluate(`(() => {
    const { min, max, value, disabled } = document.querySelector('#terms-deadline');
    return [min, max, value, disabled];
  })()`), ['1', '2', '2', false]);
  await range('deadline', 1);
  assert.equal((await state()).draftTerms.rail.deadline, 1);
  await range('deadline', 2);
  assert.match(await dialogText(), /доплата за срочность \$250/);
  await range('required', 6);
  assert.match(await dialogText(), /доплата за срочность \$300/);
  await capture('balance-urgent-order');
  await evaluate('document.querySelector("#dialog .studio-terms-money").scrollIntoView({ block: "end", behavior: "instant" }); void 0;');
  await capture('balance-urgent-payment');
  await inDialog('decline-order');
  await openView('orders');
  await inDialog('select-project', 'garden');
  const plannedExpense = async () => evaluate('document.querySelector("#dialog .studio-payroll summary").textContent');
  const oldExpense = await plannedExpense();
  await range('hours', 3);
  assert.notEqual(await plannedExpense(), oldExpense);
  assert.equal((await state()).cash, 1572);
  await capture('studio-inspect-order');
  await inDialog('decline-order');
  await openView('orders');
  assert.ok(await evaluate('!document.querySelector(\'#dialog [data-value="garden"]\')'));
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.deepEqual((await state()).declinedOrders, ['rail', 'garden']);
  assert.equal((await state()).draftTerms.festival.hours, 5);
  await clickAt('#shop-pin');
  assert.match(await dialogText(), /\$560/);
  assert.match(await dialogText(), /\$480/);
  await capture('balance-upgrades');
  await inDialog('invest', 'office');
  assert.deepEqual((await state()).seats, ['dev', 'qa', null, null, null]);
  assert.equal(await evaluate('document.querySelector("#office").dataset.level'), '2');
  await inDialog('close');
  assert.equal(await evaluate('document.querySelectorAll(".scene-pin[id^=desk]:not([hidden])").length'), 5);
  assert.match(await evaluate('document.querySelector("#desk4-pin").textContent'), /Стол 5/);
  await capture('studio-workshop-five');
  await clickAt('#team-pin');
  assert.equal(await evaluate('document.querySelector("#dialog .studio-cards").firstElementChild.classList.contains("studio-employed")'), true);
  await person('hire', 'generalist');
  await inDialog('close');
  await project('festival');
  assert.deepEqual(await evaluate(`(() => {
    const { min, max, value, disabled } = document.querySelector('#terms-deadline');
    return [min, max, value, disabled];
  })()`), ['1', '3', '3', false]);
  await range('hours', 6);
  await range('required', 5);
  await range('hours', 5);
  await inDialog('sign');
  const festivalFirstDay = (await state()).day;
  await run(false, '0-0-1');
  await inDialog('shift');
  assert.match(await dialogText(), /Досрочная сдача/);
  await run(false, '0-1-0');
  assert.equal((await state()).contracts[2].result.ready, 5);
  assert.equal((await state()).cash, 1496);
  await inDialog('close');
  await clickAt('#team-pin');
  await person('fire', 'qa');
  await inDialog('close');
  await clickAt('#archive-pin');
  await openView('archive');
  await inDialog('archive-project', 'festival');
  assert.match(await dialogText(), /Нанять аналитика/);
  assert.ok(await evaluate('!document.querySelector("#dialog [data-tree]")'));
  await inDialog('team');
  assert.match(await dialogText(), /\$100\s*\/смена/);
  await person('hire', 'analyst');
  assert.equal((await state()).cash, 1496);
  await inDialog('close');
  await clickAt('#archive-pin');
  await inDialog('archive-project', 'festival');
  const tree = await evaluate(`(() => {
    const positions = kind => [...document.querySelectorAll('.studio-tree-node.' + kind)].map(node =>
      [node.getBoundingClientRect().left, node.querySelector('strong').innerText]);
    return [positions('optimal'), positions('played'), document.querySelectorAll('[data-tree] svg path').length];
  })()`);
  assert.equal(tree[0].length, 2);
  assert.equal(tree[1].length, 2);
  assert.ok(tree[0][0][0] < tree[0][1][0]);
  assert.notEqual(tree[0][0][1], tree[1][0][1]);
  assert.ok(tree[2] >= 4);
  await inDialog('tree-inspect', `played:${festivalFirstDay}`);
  assert.match(await dialogText(), /Прогноз к сроку/);
  assert.ok(await evaluate('document.querySelectorAll(".studio-tree-node.alternative").length > 0'));
  const treeFits = () => evaluate(`[...document.querySelectorAll('.studio-tree-node')].every(node =>
    [...node.children].every(child => child.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom - 2))`);
  assert.ok(await treeFits());
  await viewport(390, 844);
  assert.ok(await treeFits());
  await viewport(1366, 768);
  await capture('studio-bellman-history');
  await inDialog('archive-shift', festivalFirstDay);
  assert.match(await dialogText(), /Сыгранный план/);
  assert.ok(await evaluate('!document.querySelector("#dialog .studio-simplex select")'));
  const plotData = () => evaluate('JSON.parse(document.querySelector("#dialog [data-plot]").dataset.plot)');
  const recorded = await plotData();
  assert.equal(recorded.paths.length, 3);
  const actual = (await state()).reports.find(report => report.day === festivalFirstDay).plan;
  assert.deepEqual(recorded.paths[1].at(-1), [actual.dev, actual.qa]);
  assert.equal(await evaluate('document.querySelectorAll("#dialog .studio-legend .reference").length'), 1);
  await capture('studio-simplex-history');
  await inDialog('control-example', 'base');
  assert.match(await dialogText(), /К отчётам/);
  await inDialog('control-example-back');
  await openView('archive');
  assert.ok(await evaluate(`!!document.querySelector('#dialog [data-studio=archive-shift][data-value="${festivalFirstDay}"][aria-pressed=true]')`));
  await inDialog('close');
  await clickAt('#team-pin');
  await person('fire', 'analyst');
  await inDialog('close');
  await laptop();
  assert.ok(await evaluate(`!!document.querySelector('.studio-story-order [data-value="demo"]') &&
    !!document.querySelector('#dialog [data-studio="select-project"][data-value="radio"]')`));
  await capture('studio-laptop-with-demo');
  await inDialog('select-project', 'radio');
  assert.ok(await evaluate('!document.querySelector("#dialog [data-studio=sign]").disabled'));
  await inDialog('decline-order');
  await inDialog('select-project', 'guide-qa');
  assert.match(await dialogText(), /Сборку предоставил клиент/);
  assert.match(await dialogText(), /Из 11 ч тестирования/);
  assert.ok(await evaluate('!!document.querySelector("#terms-deadline")'));
  await inDialog('decline-order');
  await inDialog('select-project', 'save-patch');
  assert.match(await dialogText(), /На блок требуется 5 ч разработки/);
  assert.equal(await evaluate('document.querySelector("#terms-deadline").max'), '2');
  await inDialog('close');
  await project('harbor');
  await range('hours', 8);
  await inDialog('sign');
  await finishProject();
  assert.equal((await state()).contracts.at(-1).result.payment, 1920);
  await inDialog('close');
  await setMotion();
  await project('demo');
  assert.match(await dialogText(), /Резерв до подписания: \$822/);
  assert.match(await dialogText(), /Прогноз кассы после демо/);
  await range('hours', 1);
  assert.match(await dialogText(), /Команда не успевает выполнить ТЗ/);
  await range('hours', 6);
  assert.match(await dialogText(), /Резерв до подписания: \$822/);
  assert.equal(await rushPin(), false);
  await inDialog('sign');
  assert.equal(await rushPin(), true);
  await inDialog('team');
  await person('hire', 'analyst');
  await inDialog('brief');
  await inDialog('shift');
  assert.match(await evaluate('document.querySelector("#board-pin").textContent'), /Срочная правка/);
  assert.equal(await evaluate('document.querySelector("#dialog [data-studio=run]").disabled'), true);
  assert.doesNotMatch(await dialogText(), /Касса к дедлайну|Предложение Беллмана/);
  assert.match(await dialogText(), /Больше разработки/);
  assert.match(await dialogText(), /Больше тестирования/);
  const comparisonText = id => evaluate(`document.querySelector('#dialog [data-value="${id}"] .studio-plan-comparison').innerText`);
  assert.match(await comparisonText('0-0-1'), /К плану 1:\s*– Разработать \+[\d,]+ бл\.\s*– Протестировать -[\d,]+ бл\./);
  assert.match(await comparisonText('0-0-0'), /К плану 1:\s*– Разработать -[\d,]+ бл\.\s*– Протестировать \+[\d,]+ бл\./);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('#dialog [data-studio=choose-plan]:enabled strong')]
    .map(title => title.textContent.split(':')[0])`), ['План 1', 'План 2', 'План 3']);
  const planBlocks = await evaluate(`[...document.querySelectorAll('#dialog [data-studio=choose-plan]:enabled > span')]
    .filter(span => span.querySelector('b')?.textContent === 'Работы за смену').map(span => span.innerText)`);
  assert.equal(planBlocks.length, 3);
  for (const text of planBlocks) assert.match(text, /Разработать [\d,]+ бл\. \([\d,]+ ч\)\nПротестировать [\d,]+ бл\. \([\d,]+ ч\)/);
  await capture('studio-shift-shared');
  await inDialog('choose-plan', '0-0-1');
  const beforeAnalysis = (await state()).cash;
  await inDialog('analytics');
  await openView('analytics');
  assert.deepEqual((await state()).analyzedProjects, []);
  assert.equal((await state()).cash, beforeAnalysis);
  assert.ok(await evaluate(`(() => {
    const example = document.querySelector('#dialog .dialog-foot [data-studio="control-example"]');
    const back = example.nextElementSibling;
    return back.dataset.studio === 'analytics-back' && back.classList.contains('primary') &&
      back.textContent === 'К плану смены' &&
      example.getBoundingClientRect().right <= back.getBoundingClientRect().left;
  })()`));
  assert.match(await dialogText(), /Эталон/);
  assert.ok(await evaluate('!document.querySelector("#dialog .studio-simplex select")'));
  assert.ok(await evaluate('document.querySelector("#dialog canvas").getBoundingClientRect().width > 0'));
  const graph = await plotData();
  assert.equal(graph.paths.length, 3);
  assert.ok(graph.paths[0][1].every(value => value > 0));
  assert.ok(graph.paths.slice(1).every(path => path[1][1] === 0));
  assert.ok(graph.paths.every(path => path.every(([x, y], i) => !i || (x >= path[i - 1][0] && y >= path[i - 1][1]))));
  assert.ok(await evaluate(`(() => {
    const canvas = document.querySelector('#dialog [data-plot]');
    const notes = document.querySelector('#dialog .studio-plot-notes');
    const colors = [...notes.querySelectorAll('i')].map(dot => getComputedStyle(dot).backgroundColor);
    return canvas.getBoundingClientRect().right <= notes.getBoundingClientRect().left && new Set(colors).size === 3;
  })()`));
  await inDialog('replay-plot');
  assert.equal(await evaluate('document.querySelector("#dialog [data-plot]").dataset.playing'), 'true');
  await until(() => evaluate('document.querySelector("#dialog [data-plot]").dataset.playing === "false"'), 'анимация графика');
  await capture('studio-simplex');
  await clickAt('#dialog .studio-bellman-details > summary');
  await clickAt('#dialog [data-tree] .studio-tree-node.alternative');
  await until(() => evaluate('!!document.querySelector("#dialog [data-tree] .studio-tree-node.alternative[aria-pressed=true]")'), 'ветви следующей смены');
  await inDialog('control-example', 'base');
  assert.match(await dialogText(), /3 из 6/);
  await inDialog('control-example', 'early');
  assert.match(await dialogText(), /6 из 6/);
  await inDialog('control-example', 'late');
  assert.match(await dialogText(), /5 из 6/);
  const values = await evaluate('[...document.querySelector("#dialog .studio-table tbody").rows].map(row => row.cells[3].textContent)');
  assert.deepEqual(values, ['3 из 6', '6 из 6', '5 из 6']);
  await capture('studio-control-example');
  await inDialog('control-example-back');
  assert.match(await dialogText(), /Аналитика проекта/);
  await inDialog('analytics-back');
  await openView('shift');
  assert.equal(await evaluate('document.querySelector("#dialog [data-studio=run]").dataset.value'), '0-0-1');
  await inDialog('analytics');
  assert.equal((await state()).cash, beforeAnalysis);
  await inDialog('analytics-back');
  await inDialog('team');
  await person('fire', 'analyst');
  await inDialog('close');
  await setMotion();
  await control();
  await finishProject(true);
  assert.ok((await state()).reports.some(report => report.id === 'demo' && report.income === 190));
  await inDialog('close');
  await project('independent');
  assert.match(await dialogText(), /Резерв до подписания: \$1\s?062/);
  await viewport(390, 844);
  assert.equal(await evaluate('document.documentElement.scrollWidth'), 390);
  await capture('studio-brief-mobile');
  await viewport(1366, 768);
  assert.ok(await evaluate('document.querySelector("#laptop-pin").getBoundingClientRect().bottom <= 768'));
  await inDialog('sign');
  await finishProject(true);
  await checkEnding('island-independent-release');
  assert.match(await dialogText(), /Игра вышла/);
  assert.equal((await state()).cash, 488);
  assert.equal((await state()).reports.length, 17);
  console.log(`Студия: самостоятельный релиз за ${(await state()).reports.length} смен, браузерный маршрут ${Math.round((performance.now() - started) / 1000)} с.`);

  await inDialog('close');
  await setMotion();
  await control();
  await openView('ending');
  const previousCampaign = await state();
  await inDialog('main-menu');
  assert.deepEqual(await state(), previousCampaign);
  assert.equal(await evaluate('document.querySelector("#app").inert'), true);
  assert.equal(await evaluate('document.querySelector("#office").classList.contains("restarting")'), true);
  await until(() => evaluate('document.querySelector("#app[data-studio-title]:not([inert])") !== null'), 'главное меню после прыжка');
  assert.equal(await evaluate('document.querySelector("#dialog").open'), false);
  assert.deepEqual(await state(), previousCampaign);
  assert.equal(await evaluate('document.activeElement.dataset.studio'), 'title-continue');
  await action('achievements');
  await openView('achievements');
  assert.match(await dialogText(), /Выпустить игру самостоятельно/);
  assert.ok(await evaluate('JSON.parse(localStorage.getItem("first-office-achievements-v1")).first'));
  await inDialog('close');
  await action('title-new');
  await begin('lera');
  await setMotion();
  await project('fair');
  await inDialog('team');
  await person('hire', 'dev');
  await person('hire', 'qa');
  await inDialog('brief');
  await range('required', 6);
  assert.match(await dialogText(), /\$1\s?080/);
  assert.doesNotMatch(await dialogText(), /3 из 6/);
  await inDialog('sign');
  await run();
  await inDialog('shift');
  assert.ok(await evaluate('!!document.querySelector("#dialog [data-accept=false]:enabled")'));
  assert.match(await dialogText(), /На весь объём работ и приёмку времени не хватает/);
  await run();
  assert.equal((await state()).cash, 608);
  assert.equal((await state()).contracts[0].result.payment, 0);
  assert.match(await dialogText(), /меньший объём/);
  await inDialog('close');
  await project('museum');
  await range('hours', 4);
  await inDialog('sign');
  await finishProject();
  assert.equal((await state()).cash, 1198);
  await inDialog('close');
  await clickAt('#shop-pin');
  await inDialog('invest', 'office');
  await inDialog('invest', 'bench');
  await inDialog('close');
  await clickAt('#team-pin');
  await person('hire', 'generalist');
  await inDialog('close');
  await project('festival');
  await range('required', 8);
  await range('hours', 5);
  await inDialog('sign');
  await finishProject();
  await checkEnding('island-bankruptcy', { bankrupt: true });
  assert.match(await dialogText(), /Зарплата и аренда/);
  assert.equal((await state()).cash, 158);
  console.log('Студия: завышенное ТЗ, убыток $392, восстановление на меньшем заказе и отдельный кассовый разрыв.');

  for (const [office, seed, amount, message, screenshot] of [
    [2, 6, -560, 'Списание $560.', 'balance-late-event-cost'],
    [2, 10, 480, 'Награда $480.', 'balance-late-event-reward'],
    [0, 1, -110, 'Списание $110.'],
    [0, 5, 110, 'Награда $110.'],
  ]) {
    const saved = JSON.stringify(JSON.stringify({ ...first, office, seed }));
    await evaluate(`localStorage.setItem('first-office-studio-v1', ${saved})`);
    await send('Page.reload', { ignoreCache: true });
    await ready();
    await setMotion(false);
    await control();
    await inDialog('choose-plan', '0-1-0');
    await inDialog('run');
    assert.ok(await evaluate('!document.querySelector(".studio-event-toast").hidden'));
    await capture('studio-new-event');
    await laptop();
    await inDialog('event');
    await inDialog('activate-event');
    await until(() => evaluate('!document.querySelector(".studio-event-reveal")'), 'исход события открыт');
    const reading = await state();
    assert.ok(reading.pending && reading.eventPending);
    assert.ok(await evaluate('document.querySelector(".studio-event-toast").hidden'));
    assert.ok((await dialogText()).includes(message));
    await advanceClock();
    await until(async () => (await state()).eventReceipt?.amount === amount, 'событие применилось после смены');
    assert.equal((await state()).cash, Math.round((reading.pending.report.cash + amount) * 100) / 100);
    if (screenshot) await capture(screenshot);
  }
  await inDialog('close');
  const safeMarker = () => evaluate('document.querySelector("#shop-pin").style.cssText');
  await until(() => evaluate('!!document.querySelector("#shop-pin").style.left'), 'плашка сейфа размещена');
  const beforeBench = await safeMarker();
  await capture('studio-investment-safe');
  await clickAt('#shop-pin');
  await openView('investments');
  await inDialog('invest', 'bench');
  assert.equal((await state()).bench, true);
  await inDialog('close');
  assert.equal(await safeMarker(), beforeBench);
  await capture('studio-safe-and-server');

  const team = ['dev', 'qa'].reduce((studio, id) => staffChange(studio, 'hire', id), { ...newStudio('misha'), phase: 'office' });
  const legacy = signBrief(team, 'fair', { required: 6, hours: 3 });
  delete legacy.active.brief.clientDeadline;
  legacy.active.brief.deadline = legacy.active.progress.left = 4;
  const savedTeam = JSON.stringify(JSON.stringify(legacy));
  await evaluate(`localStorage.setItem('first-office-studio-v1', ${savedTeam})`);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  await control();
  await inDialog('team');
  await inDialog('brief');
  await openView('brief');
  assert.match(await dialogText(), /На один блок нужно 2 ч разработки и 1 ч тестирования/);
  assert.deepEqual(await hourRows(), [['Разработка', '12 ч', '12 ч'], ['Тестирование', '7 ч', '8 ч']]);
  await inDialog('shift');
  assert.match(await dialogText(), /Подготовка к приёмке/);
  await run();
  assert.match(await dialogText(), /На подготовку к приёмке ушло 0,5 ч/);
  for (let shift = 2; shift <= 4; shift += 1) {
    await inDialog('shift');
    if (shift === 4) {
      assert.match(await dialogText(), /Протестировать 1,5/);
      assert.match(await dialogText(), /ТЗ будет принято/);
      await capture('studio-fair-acceptance-prep');
    }
    await run();
  }
  assert.equal((await state()).contracts[0].result.payment, 1080);
  console.log('Ярмарка: 6 блоков за 4 смены по 3 часа, полчаса подготовки к приёмке, выплата $1080.');

  const officeSave = { ...team, office: 2, cash: 1000, contracts: (await state()).contracts,
    knownOffers: ['rail', 'harbor'], orderDeadlines: { rail: 1, harbor: 5 } };
  await evaluate(`localStorage.setItem('first-office-studio-v1', ${JSON.stringify(JSON.stringify(officeSave))})`);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  await laptop();
  assert.deepEqual(await orderStyle('rail'), ['Сдать до начала смены 2', 'rgb(250, 227, 225)', 'rgb(189, 88, 81)']);
  await viewport(390, 844);
  assert.equal(await evaluate('document.querySelector(".studio-orders-shift").textContent'), 'Смена 1');
  await inDialog('select-project', 'rail');
  assert.deepEqual(await evaluate(`(() => {
    const { min, max, value, disabled } = document.querySelector('#terms-deadline');
    return [min, max, value, disabled];
  })()`), ['1', '1', '1', true]);
  assert.match(await dialogText(), /Фиксированный срок в сменах\s+1/);
  await inDialog('orders');
  await inDialog('select-project', 'harbor');
  assert.deepEqual(await evaluate(`(() => {
    const { min, max, disabled } = document.querySelector('#terms-deadline');
    return [min, max, disabled];
  })()`), ['1', '5', false]);
  await range('deadline', 1);
  await range('deadline', 5);
  await inDialog('close');
  await viewport(1280, 720);
  await clickAt('#shop-pin');
  await inDialog('invest', 'extra-desk');
  assert.equal((await state()).seats.length, 10);
  assert.equal((await state()).cash, 280);
  assert.match(await dialogText(), /Пятый стол на первом этаже установлен/);
  await inDialog('close');
  await clickAt('#desk4-pin');
  await openView('desk');
  assert.match(await dialogText(), /Стол 5/);
  await inDialog('seat-worker', 'dev');
  assert.equal((await state()).seats[4], 'dev');
  await inDialog('close');
  await action('room', 1);
  assert.equal(await evaluate('document.querySelector("#office").dataset.room'), '2');
  assert.equal(await evaluate('document.querySelectorAll(".scene-pin[id^=desk]:not([hidden])").length'), 3);
  await action('room', 2);
  await until(() => evaluate('!document.querySelector("#scene").hasAttribute("data-lift")'), 'приезд на третий этаж');
  await clickAt('#rearrange-pin');
  await openView('rearrange');
  assert.match(await dialogText(), /Стол 9/);
  await inDialog('close');
  await action('room', 1);
  await until(() => evaluate('!document.querySelector("#scene").hasAttribute("data-lift")'), 'приезд на второй этаж');
  await clickAt('#desk0-pin');
  await openView('desk');
  assert.match(await dialogText(), /Стол 6/);
  await inDialog('close');
  await action('room', 0);

  const layout = { sofa: [-3.92, .02], desk0: [-3.54, 2.31], desk1: [5.85, -.55], desk2: [-2.42, -.55],
    desk3: [.40, 2.16], laptop: [1.94, -.02], plant0: [-3.06, .89], plant1: [-1.30, 1.38],
    cabinet: [-2.20, 1.03], safe: [-2.12, 1.87], tools: [-1.54, 2.75], studioRug: [2.78, 1.94] };
  const savedStudio = JSON.stringify(JSON.stringify({ ...team, office: 2, furniture: { 2: layout } }));
  await evaluate(`localStorage.setItem('first-office-studio-v1', ${savedStudio})`);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  await clickAt('#rearrange-pin');
  await openView('rearrange');
  const [left, back, right, front] = studioFloor(offices[2].room);
  const [floorX, floorY, width, depth] = await evaluate(`(() => {
    const plan = document.querySelector('[data-floor-plan]');
    const rect = plan.getBoundingClientRect();
    return [rect.left + plan.clientLeft, rect.top + plan.clientTop, rect.width - 2 * plan.clientLeft, rect.height - 2 * plan.clientTop];
  })()`);
  const floorMouse = (type, x, z) => send('Input.dispatchMouseEvent', { type, x: floorX + (x - left) / (right - left) * width,
    y: floorY + (z - back) / (front - back) * depth, button: 'left', buttons: Number(type !== 'mouseReleased'), clickCount: 1 });
  const desk = () => evaluate(`(() => {
    const marker = document.querySelector('[data-floor-plan] [data-value=desk1]');
    return [parseFloat(marker.style.left), marker.classList.contains('blocked')];
  })()`);
  await floorMouse('mousePressed', ...layout.desk1);
  await floorMouse('mouseMoved', 2.60, -.55);
  const [stopped, blocked] = await desk();
  assert.ok(blocked && stopped > (2.60 - left) / (right - left) * 100);
  await floorMouse('mouseMoved', -.45, -.55);
  const [arrived, arrivedBlocked] = await desk();
  assert.equal(arrivedBlocked, false);
  assert.ok(Math.abs(arrived - (-.45 - left) / (right - left) * 100) < .1);
  await floorMouse('mouseReleased', -.45, -.55);
  await floorMouse('mousePressed', ...layout.desk2);
  await floorMouse('mouseMoved', -3.15, -2.25);
  await floorMouse('mouseMoved', -3.15, -1.59);
  assert.ok(await evaluate(`(() => {
    const desk = document.querySelector('[data-floor-plan] [data-value=desk2]');
    const sofa = document.querySelector('[data-floor-plan] [data-value=sofa]');
    return desk.classList.contains('blocked') && desk.getBoundingClientRect().bottom <= sofa.getBoundingClientRect().top + .1;
  })()`));
  await floorMouse('mouseReleased', -3.15, -1.59);
  assert.match(await dialogText(), /Предмет остановился у препятствия/);
  await capture('studio-furniture-clearance');
  await inDialog('save-layout');
  const movedDesk = (await state()).furniture[2].desk1;
  const stoppedDesk = (await state()).furniture[2].desk2;
  assert.ok(Math.abs(movedDesk[0] + .45) < .02 && Math.abs(movedDesk[1] + .55) < .02);
  assert.ok(Math.abs(stoppedDesk[1] + 2.13) < .02);
  await send('Page.reload', { ignoreCache: true });
  await ready();
  assert.deepEqual((await state()).furniture[2].desk1, movedDesk);
  await setMotion(true);
  await clickAt('#laptop-pin');
  assert.equal(await evaluate('document.querySelector("#scene").dataset.walking'), 'true');
  await openView('orders');
  await inDialog('close');
  assert.match(await evaluate('document.querySelector(".studio-hero-name").textContent'), /Миша/);
  assert.equal(await evaluate('/[·•]/.test(document.querySelector("#app").innerText + document.querySelector("#dialog").innerText)'), false);
  console.log('Перестановка: стол останавливается у мебели, перескакивает на свободное место и сохраняется.');

  const active = signBrief(team, 'fair');
  const plan = availableShiftPlans(active.active.brief, projectProgress(active), shiftResources(active, active.active.brief.hours))[0];
  const timed = startStudioShift(active, plan.id, await evaluate('Date.now()'));
  async function loadFixture(fixture, motion) {
    const data = JSON.stringify(JSON.stringify(fixture));
    await evaluate(`localStorage.setItem('first-office-studio-v1', ${data});
      localStorage.setItem('first-office-options-v1', JSON.stringify({ motion: ${motion} })); void 0;`);
    await send('Page.reload', { ignoreCache: true });
    await titleReady();
    assert.deepEqual(await state(), JSON.parse(JSON.stringify(fixture)));
  }
  await loadFixture({ ...timed, pending: { ...timed.pending, endsAt: Date.now() - 500 } }, false);
  assert.equal((await state()).reports.length, 0);
  await action('title-continue');
  await until(async () => (await state()).reportDue, 'смена рассчиталась при продолжении');
  assert.equal((await state()).reports.length, 1);
  assert.equal((await state()).cash, timed.pending.report.cash);
  await until(() => evaluate('document.querySelector("#control button")?.dataset.studio === "shift-result"'), 'итоги после титула');

  const chairShiftEnd = Date.now() + 10_000;
  await loadFixture({ ...timed, pending: { ...timed.pending, endsAt: chairShiftEnd } }, true);
  await action('title-continue');
  await until(() => evaluate('!document.querySelector("#app").inert && !document.querySelector("#flower-pin").hidden'), 'смена со стульями');
  await evaluate(`window.chairClock = ${chairShiftEnd - 6400}; Date.now = () => window.chairClock; void 0;`);
  const clickChair = async (seat = 0) => {
    const chairClick = await evaluate(`(() => {
      const canvas = document.querySelector('#scene');
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const [sx, sz] = ${JSON.stringify(studioSeats[seat])};
      const zoom = Math.min(width / 12.6, height / 9.8);
      const x = left + width * .495 + (.83 * sx - .56 * sz) * zoom;
      const y = top + height * .62 - (-.29 * sx + .854 * .75 - .43 * sz) * zoom;
      if (document.elementFromPoint(x, y) !== canvas) throw new Error('Стул закрыт интерфейсом');
      return { x, y };
    })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, ...chairClick, button: 'left', clickCount: 1 });
    }
  };
  const sitDuringShift = async () => {
    await evaluate(`window.chairClock = ${chairShiftEnd - 6400}`);
    await clickChair();
    await until(() => evaluate('document.querySelector("#scene").dataset.walking === "true"'), 'герой подходит к стулу');
    await until(() => evaluate('!document.querySelector("#scene").hasAttribute("data-walking")'), 'герой дошёл до стула');
  };
  const chairLine = () => evaluate(`(() => {
    const speech = document.querySelector('#office-speech');
    return speech.hidden ? '' : speech.textContent;
  })()`);
  const chairAward = () => evaluate('JSON.parse(localStorage.getItem("first-office-achievements-v1") ?? "{}")["ousted-from-chair"] ?? null');
  await sitDuringShift();
  const returnTime = await evaluate(`window.chairClock = ${chairShiftEnd - 500}; performance.now()`);
  await delay(1000);
  assert.equal(await chairLine(), '');
  await until(async () => (await chairLine()) === 'Освободишь мой стул, пожалуйста?', 'сотрудник вежливо попросил освободить стул');
  assert.ok(await evaluate(`performance.now() - ${returnTime}`) >= 3000);
  await evaluate('document.querySelector("#scene").focus(); void 0;');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
  await until(async () => (await chairLine()) === '', 'герой освободил стул после первой просьбы');
  await until(() => evaluate('!document.querySelector("#scene").hasAttribute("data-walking")'), 'герой отошёл от стула');
  assert.equal(await chairAward(), null);

  await sitDuringShift();
  await evaluate(`window.chairClock = ${chairShiftEnd + 500}`);
  await until(async () => (await state()).reportDue, 'смена закончилась, герой ещё на стуле');
  for (const line of ['Можно мне обратно на стул?', 'Это мой стул. Освободи место.', 'Встань с моего стула!']) {
    await until(async () => (await chairLine()) === line, line);
  }
  const sceneFrame = () => evaluate('document.querySelector("#scene").toDataURL()');
  const finalWarning = await evaluate('performance.now()');
  await delay(4000);
  assert.equal(await chairLine(), 'Встань с моего стула!');
  assert.equal(await chairAward(), null);
  const beforePush = await sceneFrame();
  await until(async () => (await chairLine()) === '', 'сотрудник освободил свой стул');
  assert.ok(await evaluate(`performance.now() - ${finalWarning}`) >= 4700);
  await until(async () => (await sceneFrame()) !== beforePush, 'началась анимация отталкивания');
  const earnedChair = await until(() => chairAward(), 'достижение за стул сохранено');
  assert.notEqual(await sceneFrame(), beforePush);
  await until(() => evaluate('document.querySelector(".award-toast")?.textContent.includes("Это мой стул!")'), 'показано достижение за стул');
  await capture('balance-chair-achievement');

  await loadFixture({ ...team, staff: ['dev'], assigned: ['dev'], seats: ['dev', null] }, false);
  assert.equal(await chairAward(), earnedChair);
  await action('title-continue');
  await until(() => evaluate('!document.querySelector("#app").inert && getComputedStyle(document.querySelector("#desk1-pin")).left !== "auto"'), 'свободный стул вне смены');
  const beforeSitting = await sceneFrame();
  await clickChair(1);
  const seated = await until(async () => {
    const frame = await sceneFrame();
    return frame !== beforeSitting && frame;
  }, 'герой сел на свободный стул');
  await clickChair(1);
  await until(async () => (await sceneFrame()) !== seated, 'герой встал со свободного стула');
  assert.equal(await chairLine(), '');

  await loadFixture({ ...timed, furniture: { 0: { plant0: [-4.17, -.75] } },
    pending: { ...timed.pending, endsAt: Date.now() + 10_000 } }, false);
  await action('title-continue');
  await until(() => evaluate('!document.querySelector("#flower-pin").hidden'), 'смена с загороженным окном');
  assert.ok(await evaluate('document.querySelector("#window-view-pin").hidden'));

  const future = { ...timed, flowerWaterings: 2, furniture: { 0: { plant0: [-4.17, -1.35] } },
    pending: { ...timed.pending, endsAt: Date.now() + 10_000 } };
  await loadFixture(future, true);
  await action('title-continue');
  await until(() => evaluate('!document.querySelector("#app").inert && !document.querySelector("#flower-pin").hidden'), 'занятия во время смены');
  await clickAt('#flower-pin');
  await clickAt('#team-pin');
  await openView('team');
  assert.equal((await state()).wateredShift, undefined);
  assert.equal((await state()).flowerWaterings, 2);
  await inDialog('close');
  await clickAt('#flower-pin');
  await until(() => evaluate('document.querySelector("#flower-pin").disabled'), 'цветок полит');
  assert.equal((await state()).wateredShift, timed.day);
  assert.equal((await state()).flowerWaterings, 3);
  assert.match(await evaluate('document.querySelector("#announcement").textContent'), /Стадия 2 из 5/);
  assert.equal((await state()).cash, timed.cash);
  await capture('studio-flower');
  const laptopProjection = () => evaluate('document.querySelector("#laptop-pin").style.cssText');
  const beforeWindow = await laptopProjection();
  await clickAt('#window-view-pin');
  await until(() => evaluate('document.querySelector("#announcement").textContent === "Герой выглянул в окно."'), 'осмотр окна');
  assert.equal(await laptopProjection(), beforeWindow);
  await capture('studio-window');
  await advanceClock();
  await until(() => evaluate('document.querySelector("#window-view-pin").hidden && document.querySelector("#flower-pin").hidden'), 'занятия закончились');
  assert.equal((await state()).cash, timed.pending.report.cash);
  await send('Page.reload', { ignoreCache: true });
  await titleReady();
  assert.equal((await state()).flowerWaterings, 3);

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await loadFixture({ ...future, flowerWaterings: 11, pending: { ...future.pending, endsAt: Date.now() + 10000 } }, true);
  await action('title-continue');
  assert.ok(await evaluate('document.querySelector("#app").classList.contains("no-motion")'));
  await clickAt('#flower-pin');
  assert.equal((await state()).wateredShift, timed.day);
  assert.equal((await state()).flowerWaterings, 12);
  assert.match(await evaluate('document.querySelector("#flower-pin").textContent'), /Цветёт/);
  assert.ok(await evaluate('document.querySelector("#flower-pin").disabled'));
  await send('Emulation.setEmulatedMedia', { features: [] });

  for (const [outcome, sceneId, heading, automatic] of [
    ['publisher', 'island-publisher-contract', /Релиз с издателем/, true],
    ['delayed', 'island-release-delayed', /Релиз отложен/, false],
    ['awaits-build', 'island-publisher-awaits-build', /Издатель ждёт сборку/, false],
  ]) {
    const report = { ...previousCampaign.ending.report, id: outcome === 'delayed' ? 'independent' : 'publisher' };
    const ending = { ...previousCampaign, reportDue: true, ending: { id: outcome, report } };
    await loadFixture(ending, automatic);
    await action('title-continue');
    await until(() => evaluate('!document.querySelector("#app").inert'), 'титул закрыт');
    await control();
    await checkEnding(sceneId, { automatic });
    assert.match(await dialogText(), heading);
  }

  await send('Network.setBlockedURLs', { urls: ['*island-independent-release.webp'] });
  await loadFixture({ ...previousCampaign, reportDue: true }, false);
  await action('title-continue');
  await control();
  await until(() => evaluate('document.querySelector(".ending-screen").open'), 'сцена без иллюстрации открылась');
  await clickAt('[data-ending-next]');
  assert.equal(await evaluate('document.querySelector(".ending-screen").dataset.shot'), 'office');
  await evaluate(`(() => {
    const screen = document.querySelector('.ending-screen');
    screen.querySelector('[data-ending-skip]').click();
    screen.dispatchEvent(new Event('cancel', { cancelable: true }));
  })()`);
  await openView('ending');
  assert.match(await dialogText(), /Игра вышла/);
  assert.equal(await evaluate('document.activeElement.id'), 'dialog-title');
  await send('Network.setBlockedURLs', { urls: [] });

  // CSS viewport of a 1366 × 768 window at 200% zoom.
  await send('Emulation.setDeviceMetricsOverride', { width: 683, height: 384, deviceScaleFactor: 2, mobile: false });
  assert.ok(await evaluate(`(() => {
    const body = document.querySelector('#dialog .dialog-body');
    const heading = document.querySelector('#dialog-title').getBoundingClientRect();
    return heading.left >= 0 && heading.right <= innerWidth && body.scrollWidth <= body.clientWidth;
  })()`));
  await capture('studio-summary-200');
  await viewport(1366, 768);
  await inDialog('platform');
  await openView('orders');
  assert.equal((await state()).release, 'independent');
  assert.match(await dialogText(), /Этапов Ruby Games завершено 0 из 10/);
  await inDialog('select-project', 'ruby-catalog');
  assert.match(await dialogText(), /Геймдизайн/);
  assert.match(await dialogText(), /6 обязательных блоков/);
  assert.ok(await evaluate('document.querySelector("#dialog [data-studio=sign]").disabled'));
  await inDialog('team');
  await inDialog('team-skill', 'design');
  assert.deepEqual(await evaluate(`['design-1','design-13'].map(id =>
    document.querySelector('#dialog [data-candidate="' + id + '"] h3').textContent)`), ['Кирилл', 'Кирилл']);
  await inDialog('staff-check', 'hire-group/design');
  assert.match(await dialogText(), /Нанять отдел/);
  await inDialog('staff-commit', 'hire-group/design');
  assert.equal((await state()).staff.length, 5);
  await person('fire', 'design-14');
  await inDialog('team-skill', 'qa');
  await person('hire', 'qa-13');
  await inDialog('brief');
  assert.ok(await evaluate('!document.querySelector("#dialog [data-studio=sign]").disabled'));
  await inDialog('sign');
  await openView('shift');
  assert.match(await dialogText(), /Геймдизайн\s*\d+ ч/);
  await capture('studio-ruby-catalog');

  const stages = platformProjects.slice(0, -1).map(({ id }) => ({ id, result: { requiredMet: true, payment: 1 } }));
  let company = { ...newStudio('misha'), phase: 'office', release: 'independent', office: 4, bench: true, cash: 70_000,
    contracts: [...previousCampaign.contracts, ...stages] };
  for (const [skill, count] of [['dev', 15], ['qa', 14], ['shared', 4], ['design', 6], ['infra', 11]]) {
    const candidates = crewCandidates(company).filter(worker => worker.skill === skill)
      .toSorted((left, right) => right.hours * right.rate - left.hours * left.rate);
    for (const worker of candidates.slice(0, count)) company = staffChange(company, 'hire', worker.id);
  }
  assert.equal(company.staff.length, 50);
  const launch = signBrief(company, 'ruby-launch');
  const { route } = forecastStudio(launch);
  await loadFixture(launch, false);
  await ready();
  for (let room = 1; room < 10; room += 1) {
    await action('room', room);
    assert.equal(await evaluate('document.querySelector("#office").dataset.room'), String(room + 1));
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll(".scene-pin[id^=desk]:not([hidden])"), pin => Number(pin.dataset.value))`),
      Array.from({ length: 5 }, (_, seat) => room * 5 + seat));
  }
  await evaluate(`(() => {
    const select = document.querySelector('[data-office-room]');
    select.value = '0';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  assert.equal(await evaluate('document.querySelector("#office").dataset.room'), '1');
  await evaluate(`(() => {
    const select = document.querySelector('[data-office-room]');
    select.value = '9';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await viewport(390, 844);
  assert.equal(await evaluate('document.documentElement.scrollWidth'), 390);
  assert.ok(await evaluate(`(() => {
    const select = document.querySelector('[data-office-room]');
    const bounds = select.getBoundingClientRect();
    const measure = document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(select);
    measure.font = style.font;
    return bounds.right <= innerWidth && measure.measureText(select.selectedOptions[0].textContent).width + 18 <= select.clientWidth;
  })()`));
  await viewport(1366, 768);
  await clickAt('#desk4-pin');
  await openView('desk');
  assert.match(await dialogText(), /Стол 50/);
  await inDialog('close');
  await action('room', 8);
  await control();
  await openView('shift');
  assert.match(await dialogText(), /Настройка серверов\s*\d+ ч/);
  for (const { action } of route) {
    await run(false, action.id);
    if ((await state()).active) await inDialog('shift');
  }
  await openView('ending');
  assert.match(await dialogText(), /Ruby Games открыт/);
  assert.match(await dialogText(), /из 50 человек/);
  assert.match(await dialogText(), /дополнительных бл. остались за рамками сдачи/);
  await inDialog('close');
  assert.match(await evaluate('document.querySelector("#office-caption").innerText'), /50 из 50/);
  assert.ok(await evaluate('document.querySelector(".studio-event-toast").hidden'));
  assert.ok(await evaluate('document.querySelector("#archive-pin").hidden && !!document.querySelector("#footer [data-studio=archive]")'));
  await until(() => evaluate('!document.querySelector(".award-toast")'), 'достижения скрылись');
  await capture('studio-ruby-headquarters');
  console.log('Титул, редактор, касание, 200% масштаб, занятия в офисе, сокращённое движение и запасной кадр финала проверены.');
}
