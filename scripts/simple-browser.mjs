import assert from 'node:assert/strict';
import { allocationTable, continuationPairs } from '../src/bellman.js';
import { developmentDetails, launchPlan, shiftDetails, stageEvent } from '../src/campaign.js';
import { campaignEnding } from '../src/endings.js';
import { canEnter, leavingRows, shortestPivotPath } from '../src/tableau.js';

export async function checkSimpleGame({ evaluate, clickAt, send, until, capture, viewport, page, checkEnding }) {
  const state = () => evaluate('JSON.parse(localStorage.getItem("first-office-simple-v1"))');
  const action = (name, value) => clickAt(`[data-simple="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}`);
  const dialogText = () => evaluate('document.querySelector("dialog").innerText');
  const awaitOpen = () => until(() => evaluate('document.querySelector("dialog").open'), 'открыто окно игры');
  const active = (name, value) => evaluate(`!!document.querySelector(${JSON.stringify(
    `dialog [data-simple="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}:enabled`,
  )})`);

  async function develop(check = false) {
    const { campaign } = await state();
    const { rewards, rules } = developmentDetails(campaign);
    const table = allocationTable(rewards, 4, rules);
    await action('development-step');
    for (const units of rules[0]) {
      const remaining = 4 - units;
      const pairs = continuationPairs(rewards, remaining, rules);
      assert.equal(await active('check-development'), false);
      if (check && remaining === 4) {
        assert.match(await dialogText(), /4 команды на развитие/);
        assert.equal(await evaluate('document.querySelectorAll("dialog input[type=number]").length'), 0);
        assert.match(await dialogText(), /5 \+ 13 = 18/);
        await action('check-pairs');
        assert.match(await dialogText(), /Отметьте крестиком: \(Б: 0, В: 4\)/);
      }
      const limited = remaining === 4 && rules[1].at(-1) === 2;
      if (limited) {
        const marks = await evaluate('[...document.querySelectorAll(".bellman-table")].map(table => table.querySelectorAll("[aria-label=Недопустимо]").length)');
        assert.deepEqual(marks, [rewards.flat().length - rules.flat().length, 3]);
        await action('exclude-pair', 0);
        await action('check-pairs');
        assert.match(await dialogText(), /Отметьте крестиком: \(Б: 3, В: 1\), \(Б: 4, В: 0\)/);
      }
      for (const pair of pairs) if (!pair.allowed && !(limited && pair.units === 0)) await action('exclude-pair', pair.units);
      await action('check-pairs');
      if (check && remaining === 4) {
        await action('check-development', 2);
        assert.match(await dialogText(), /большей суммой/);
      }
      await action('check-development', table[1][remaining].best[0] ?? 'none');
    }
    const summary = await evaluate('[...document.querySelectorAll(".bellman-summary tbody tr")].map(row => row.children[1].textContent)');
    assert.deepEqual(summary, ['4', '2', '1', '0']);
    assert.match(await dialogText(), /Нет допустимой пары/);
    if (check) await capture('bellman-continuations-1280x720');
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
      assert.match(await dialogText(), /3 ком\. · \$50/);
      await action('allocate', '2:3');
      assert.equal((await state()).campaign.cash, 4950);
      await action('forecast-cash');
      assert.equal((await state()).campaign.cash, 4950);
      assert.equal((await state()).campaign.cashForecast.balance, 6170);
      await capture('bellman-plan-1280x720');
    }
    await action('invest');
    if ((await state()).campaign.phase === 'end') return;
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
      const { work, history } = (await state()).campaign;
      const next = shortestPivotPath(work.tableau)?.[0];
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
      if (!history.length) assert.doesNotMatch(await dialogText(), /улучшить финансовый результат смены/);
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
  assert.ok(await evaluate('!document.querySelector("[data-simple=sound]")'));
  if (await evaluate('document.querySelector("[data-simple=motion]").getAttribute("aria-pressed") === "true"')) await action('motion');
  await action('setup');
  assert.equal(await evaluate('document.querySelectorAll(".simple-persons .portrait").length'), 2);
  await action('director', 'misha');
  assert.equal(await evaluate('document.querySelector("[data-simple=director][aria-pressed=true]").dataset.value'), 'misha');
  await capture('director-cards-1280x720');
  await action('start');
  assert.equal((await state()).campaign.introPending, true);
  await until(() => evaluate('!document.querySelector("#office-speech").hidden'), 'первый кадр вступления');
  assert.match(await evaluate('document.querySelector("#office-speech").textContent'), /Миша.*Два года.*Островная почта/s);
  assert.equal(await evaluate('document.querySelector("#board-pin").hidden'), true);
  assert.equal(await evaluate('document.querySelector("dialog").open'), false);
  const legacy = await state();
  delete legacy.campaign.exerciseBank;
  await evaluate(`localStorage.setItem('first-office-simple-v1', ${JSON.stringify(JSON.stringify(legacy))})`);
  await send('Page.reload', { ignoreCache: true });
  await until(() => evaluate('document.querySelector("#app").dataset.prologue === "thought"'), 'вступление возобновилось');
  await action('skip-prologue');
  assert.equal((await state()).campaign.introPending, false);
  assert.equal(await evaluate('document.querySelector("dialog").open'), false);
  assert.equal(await evaluate('document.querySelector("#board-pin .development-alert").textContent'), '!');
  await clickAt('#board-pin');
  assert.match(await dialogText(), /Начните с конца/);
  assert.match(await dialogText(), /Первое демо/i);
  const unavailable = await evaluate('[...document.querySelectorAll(".bellman-table [aria-label=Недопустимо]")].map(cell => cell.textContent)');
  assert.deepEqual(unavailable, ['×', '×']);
  await develop(true);
  assert.equal((await state()).campaign.demos, 3);
  assert.match(await dialogText(), /улучшить финансовый результат смены/);
  await action('demo');
  assert.equal((await state()).campaign.demos, 2);
  await send('Page.reload', { ignoreCache: true });
  await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после перезагрузки');
  await action('work');
  await until(async () => (await state()).campaign.work.column !== null, 'выбор столбца в показе');
  await until(async () => (await state()).campaign.work.turns >= 1, 'первый обучающий пересчёт');
  assert.doesNotMatch(await dialogText(), /выберите ресурс|нажмите ячейку|улучшить финансовый результат смены/i);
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
  const second = (await state()).campaign;
  assert.notEqual(shiftDetails(second).variant, 0);
  assert.notEqual(await evaluate('document.querySelector(".simple-tableau thead").innerText.split(/\\s+/).slice(1, 3).join(" ")'), 'Продукт Заказы');
  assert.doesNotMatch(await dialogText(), /улучшить финансовый результат смены/);
  assert.equal(await active('launch'), true);
  await solve({ wrong: true, seeCalculation: true });
  const optimum = (await state()).campaign.work.tableau;
  const backtrack = [0, 1, 2, 3].find(column => canEnter(optimum, column) && optimum.rows[2][column] > 0);
  assert.notEqual(backtrack, undefined);
  const leaving = leavingRows(optimum, backtrack)[0];
  await action('column', backtrack);
  assert.doesNotMatch(await dialogText(), /Выручка за смену снизится|наименьшее/);
  await action('row', leaving);
  await action('pivot', `${leaving}:${backtrack}`);
  await recalculate();
  assert.match(await dialogText(), /Штраф: \$100/);
  await solve();
  assert.match(await dialogText(), /Штраф: \$200/);
  const beforePenalty = (await state()).campaign.cash;
  await action('launch');
  const penalized = (await state()).campaign;
  assert.equal(penalized.history.at(-1).penalty, 200);
  assert.equal(penalized.cash, beforePenalty + penalized.history.at(-1).sales - penalized.history.at(-1).salary - 200);
  assert.match(await dialogText(), /Штраф за лишние шаги: \$200/);
  await capture('simplex-penalty-1280x720');
  assert.equal((await state()).tokens, 0);
  await action('next');
  await action('work');
  const third = (await state()).campaign;
  const [thirdRow] = leavingRows(third.work.tableau, 0);
  await action('column', 0);
  await action('row', thirdRow);
  await action('pivot', thirdRow + ':0');
  await recalculate();
  const early = launchPlan((await state()).campaign);
  await action('launch');
  assert.equal((await state()).campaign.history.at(-1).profit, early.profit);
  assert.ok(early.missed > 0);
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
  await action('development');
  await develop();
  assert.equal((await state()).campaign.bankrupt, true);
  assert.equal((await state()).campaign.obligation, 'Вход на рынок');
  await checkEnding('island-bankruptcy', { bankrupt: true });
  assert.match(await dialogText(), /Касса.*Вход на рынок.*Не хватило/s);
  await action('close');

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
    const developmentNumbers = new Set();
    const simplexNumbers = new Set();
    const events = [];
    for (let turn = 0; turn < 9; turn += 1) {
      const { campaign } = await state();
      if (campaign.phase === 'development') {
        await action('development');
        const { number } = developmentDetails(campaign);
        developmentNumbers.add(number);
        assert.match(await dialogText(), new RegExp(`Задача ${number} из 30`));
        await develop();
      } else {
        await action('work');
      }
      const { number } = shiftDetails((await state()).campaign);
      simplexNumbers.add(number);
      assert.match(await dialogText(), new RegExp(`Задача ${number} из 30`));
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
        const event = stageEvent((await state()).campaign);
        events.push(event);
        await action('event');
        assert.ok((await dialogText()).includes(event.title));
        await action('take-event');
      }
      await action('next');
    }
    assert.equal(developmentNumbers.size, 3);
    assert.equal(simplexNumbers.size, 9);
    assert.equal(new Set(events.map(event => event.id)).size, 3);
    assert.ok(events.some(event => event.amount < 0));
    assert.ok(events.some(event => event.amount > 0));
    assert.equal((await state()).campaign.phase, 'end');
    assert.equal((await state()).campaign.history.length, 9);
    assert.equal((await state()).campaign.bankrupt, undefined);
    const ending = campaignEnding((await state()).campaign, value => '$' + value);
    await checkEnding(ending.id);
    assert.match(await dialogText(), /Цель финального этапа/);
    assert.match(await dialogText(), new RegExp(ending.goal.produced + ' из ' + ending.goal.output));
    if (company === 'studio') {
      await capture('campaign-ending-report');
      await action('ending-replay');
      await checkEnding(ending.id, { skip: true });
      await viewport(390, 844);
      await action('ending-replay');
      await checkEnding(ending.id);
      assert.equal(await evaluate('document.documentElement.scrollWidth'), 390);
      await viewport(1280, 720);
    }
    await action('close');
    await action('restart');
    await action('reset');
    assert.deepEqual(await state(), { tokens: 0, upgrades: [], campaign: null });
    await action('close');
  }
  console.log('Три кампании: Беллман, автопоказ с перезагрузкой, ручной симплекс, ранний запуск, расширение офиса и магазин.');
}
