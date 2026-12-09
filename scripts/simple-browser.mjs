import assert from 'node:assert/strict';
import { allocationTable, continuationPairs } from '../src/bellman.js';
import { developmentDetails } from '../src/campaign.js';
import { canEnter, leavingRows, preferredPivot } from '../src/tableau.js';

export async function checkSimpleGame({ evaluate, clickAt, send, until, capture, viewport, page }) {
  const state = () => evaluate('JSON.parse(localStorage.getItem("first-office-simple-v1"))');
  const action = (name, value) => clickAt(`[data-simple="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}`);
  const dialogText = () => evaluate('document.querySelector("dialog").innerText');
  const awaitOpen = () => until(() => evaluate('document.querySelector("dialog").open'), 'открыто окно игры');
  const active = (name, value) => evaluate(`!!document.querySelector(${JSON.stringify(
    `dialog [data-simple="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}:enabled`,
  )})`);

  async function develop(check = false) {
    const { campaign } = await state();
    const { rewards } = developmentDetails(campaign);
    const table = allocationTable(rewards);
    await action('development-step');
    for (const { units } of table[0][4].choices) {
      const remaining = 4 - units;
      const pairs = continuationPairs(rewards, remaining);
      assert.equal(await active('check-development'), false);
      if (check && remaining === 4) {
        assert.equal(await evaluate('document.querySelectorAll(".bellman-answer").length'), 5);
        await action('check-sums');
        assert.match(await dialogText(), /Отметьте пару крестиком/);
      }
      for (const pair of pairs) {
        if (pair.allowed) await evaluate(`document.querySelector("#bellman-answer-${pair.units}").value = ${pair.total}`);
        else await action('exclude-pair', pair.units);
      }
      await action('check-sums');
      if (check && remaining === 4) {
        await action('check-development', 2);
        assert.match(await dialogText(), /большей суммой/);
      }
      await action('check-development', table[1][remaining].best[0]);
    }
    let left = 4;
    for (let i = 0; i < 3; i += 1) {
      const units = table[i][left].best[0];
      await action('allocate', `${i}:${units}`);
      left -= units;
    }
    if (check) {
      assert.match(await dialogText(), /18 очк/);
      assert.equal((await state()).campaign.forecastCount, 1);
      await action('allocate', '1:2');
      await action('forecast-cash');
      assert.doesNotMatch(await dialogText(), /План: \d+ очк/);
      assert.equal((await state()).campaign.forecastCount, 1);
      await action('allocate', '2:2');
      assert.equal((await state()).campaign.cash, 5000);
      assert.equal((await state()).campaign.forecastCount, 2);
      await send('Page.reload', { ignoreCache: true });
      await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после расчёта кассы');
      await clickAt('#board-pin');
      assert.match(await dialogText(), /Ожидаемый остаток/);
      await action('allocate', '1:1');
      assert.match(await dialogText(), /3 пак\. · \$50/);
      await action('allocate', '2:3');
      assert.equal((await state()).campaign.cash, 4950);
      await action('forecast-cash');
      assert.equal((await state()).campaign.cash, 4950);
      assert.equal((await state()).campaign.cashForecast.balance, 6170);
      await capture('bellman-plan-1280x720');
    }
    await action('invest');
    await action('work');
    await awaitOpen();
  }

  async function recalculate({ automatic = false, resume = false } = {}) {
    const { work } = (await state()).campaign;
    await action(automatic ? 'apply-auto' : 'apply');
    if (!automatic) {
      if (resume) {
        assert.equal((await state()).campaign.work.pivotStep, 1);
        await send('Page.reload', { ignoreCache: true });
        await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после пересчёта строки');
        await action('work');
        assert.equal((await state()).campaign.work.pivotStep, 1);
      }
      for (let i = 0; i < 2; i += 1) {
        await until(() => active('next-row'), 'кнопка следующей строки');
        assert.equal((await state()).campaign.work.turns, work.turns);
        assert.equal(await active('launch'), false);
        await action('next-row');
      }
    }
    await until(async () => (await state()).campaign.work.turns === work.turns + 1, 'новая симплекс-таблица');
  }

  async function solve({ wrong = false, seeCalculation = false, automatic = false } = {}) {
    for (let i = 0; i < 8; i += 1) {
      const { work } = (await state()).campaign;
      const next = preferredPivot(work.tableau);
      if (!next) return;
      const column = work.column ?? next.column;
      if (work.column === null) await action('column', column);
      if ((await state()).campaign.work.row === null) {
        if (wrong && i === 0) {
          await action('row', 1 - next.row);
          assert.match(await dialogText(), /Ход отклонён/);
        }
        await action('row', next.row);
      }
      if (!(await state()).campaign.work.pivot) await action('pivot', `${next.row}:${column}`);
      await recalculate({ automatic, resume: seeCalculation && i === 0 });
      if (seeCalculation && i === 0) {
        assert.match(await dialogText(), /опорную строку/);
        await capture('simplex-calculation-1280x720');
      }
    }
    assert.fail('Не достигнут оптимум.');
  }

  await until(() => evaluate('!!document.querySelector(".brand")'), 'новый офис');
  const bottom = () => evaluate('document.querySelector("#control button").getBoundingClientRect().bottom');
  assert.ok(await bottom() <= 720);
  await viewport(1366, 768);
  assert.ok(await bottom() <= 768);
  await viewport(1280, 720);
  await action('sound');
  if (await evaluate('document.querySelector("[data-simple=motion]").getAttribute("aria-pressed") === "true"')) await action('motion');
  await action('setup');
  assert.equal(await evaluate('document.querySelectorAll(".simple-persons .portrait").length'), 2);
  await action('director', 'misha');
  assert.equal(await evaluate('document.querySelector("[data-simple=director][aria-pressed=true]").dataset.value'), 'misha');
  await capture('director-cards-1280x720');
  await action('start');
  assert.equal((await state()).campaign.introPending, true);
  assert.equal(await evaluate('document.querySelector("#office-speech").hidden'), false);
  assert.match(await evaluate('document.querySelector("#office-speech").textContent'), /Миша.*Два года.*Островная почта/s);
  assert.equal(await evaluate('document.querySelector("#board-pin").hidden'), true);
  assert.equal(await evaluate('document.querySelector("dialog").open'), false);
  await send('Page.reload', { ignoreCache: true });
  await until(() => evaluate('document.querySelector("#app").dataset.prologue === "thought"'), 'вступление возобновилось');
  await action('skip-prologue');
  assert.equal((await state()).campaign.introPending, false);
  assert.equal(await evaluate('document.querySelector("dialog").open'), false);
  assert.equal(await evaluate('document.querySelector("#board-pin .development-alert").textContent'), '!');
  await clickAt('#board-pin');
  assert.match(await dialogText(), /Начните с конца/);
  assert.match(await dialogText(), /Первое демо/);
  await develop(true);
  assert.equal((await state()).campaign.demos, 3);
  assert.match(await dialogText(), /улучшить финансовый результат смены/);
  await action('demo');
  assert.equal((await state()).campaign.demos, 2);
  await send('Page.reload', { ignoreCache: true });
  await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после перезагрузки');
  await action('work');
  await until(async () => (await state()).campaign.work.column !== null, 'выбор столбца в показе');
  await until(() => active('launch'), 'автопоказ решён');
  assert.equal((await state()).campaign.work.mode, 'demo');
  await action('launch');
  assert.equal((await state()).tokens, 0);
  assert.equal((await state()).campaign.cash, 6520);
  assert.equal(await evaluate('document.querySelector("#laptop-pin").hidden'), false);
  await action('event');
  await action('take-event');
  await action('next');
  await action('work');
  assert.doesNotMatch(await dialogText(), /улучшить финансовый результат смены/);
  assert.equal(await active('launch'), true);
  await solve({ wrong: true, seeCalculation: true });
  const optimum = (await state()).campaign.work.tableau;
  const backtrack = [0, 1, 2, 3].find(column => canEnter(optimum, column) && optimum.rows[2][column] > 0);
  assert.notEqual(backtrack, undefined);
  const leaving = leavingRows(optimum, backtrack)[0];
  await action('column', backtrack);
  assert.match(await dialogText(), /Выручка за смену снизится/);
  await action('row', leaving);
  await action('pivot', `${leaving}:${backtrack}`);
  await recalculate();
  await solve();
  await action('launch');
  assert.equal((await state()).tokens, 0);
  await action('next');
  await action('work');
  await action('column', 1);
  await action('row', 1);
  await action('pivot', '1:1');
  await recalculate();
  await action('launch');
  assert.equal((await state()).campaign.history.at(-1).profit, -350);
  await action('close');
  await action('archive');
  assert.match(await dialogText(), /Упущенная выручка/);
  await action('close');
  await action('store');
  assert.equal(await active('exchange'), true);
  const cashBeforePurchase = (await state()).campaign.cash;
  await action('exchange');
  assert.equal((await state()).tokens, 1);
  assert.equal((await state()).campaign.cash, cashBeforePurchase - 3000);
  assert.equal(await active('exchange'), false);
  await action('close');
  await action('report');
  assert.match(await dialogText(), /Переезд стоит/);
  assert.match(await dialogText(), /Следующий этап: Первый показ/);
  await action('next');
  assert.equal((await state()).campaign.chapter, 1);
  assert.match(await evaluate('document.querySelector(".workspace-period").innerText'), /Этап 2 из 3 · Первый показ/);
  assert.equal((await state()).campaign.exchangeUsed, true);
  assert.equal(await evaluate('document.querySelector("#office").dataset.level'), '2');

  await action('restart');
  await action('reset');
  assert.deepEqual(await state(), { tokens: 0, upgrades: [], campaign: null });
  await send('Page.navigate', { url: page });
  await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после перезапуска');

  for (const company of ['studio', 'social', 'lab']) {
    await action('setup');
    await action('company', company);
    await action('start');
    await action('skip-prologue');
    assert.equal((await state()).tokens, 0);
    assert.deepEqual((await state()).upgrades, []);
    assert.equal((await state()).campaign.exchangeUsed, false);
    for (let turn = 0; turn < 9; turn += 1) {
      const { campaign } = await state();
      if (campaign.phase === 'development') {
        await action('development');
        await develop();
      } else {
        await action('work');
      }
      if (turn === 6 && company === 'studio') {
        await action('close');
        assert.equal(await evaluate('document.querySelector("#office").dataset.level'), '3');
        await capture('office-expanded-1280x720');
        await action('store');
        assert.match(await dialogText(), /Купить 1 жетон за/);
        await action('buy', 'recalculate');
        assert.deepEqual((await state()).upgrades, ['recalculate']);
        await capture('simplex-shop-1280x720');
        await action('close');
        await action('work');
      }
      await solve({ automatic: (await state()).upgrades.includes('recalculate') });
      assert.equal(await active('launch'), true, company + ', смена ' + (turn + 1));
      await action('launch');
      if ((await state()).campaign.phase === 'event') {
        await action('event');
        await action('take-event');
      }
      await action('next');
    }
    assert.equal((await state()).campaign.phase, 'end');
    assert.equal((await state()).campaign.history.length, 9);
    assert.equal((await state()).campaign.bankrupt, undefined);
    await action('close');
    await action('restart');
    await action('reset');
    assert.deepEqual(await state(), { tokens: 0, upgrades: [], campaign: null });
    await action('close');
  }
  console.log('Три кампании: Беллман, автопоказ с перезагрузкой, ручной симплекс, ранний запуск, расширение офиса и магазин.');
}
