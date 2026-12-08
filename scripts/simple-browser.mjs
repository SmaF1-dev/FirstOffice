import assert from 'node:assert/strict';
import { preferredPivot } from '../src/tableau.js';

export async function checkSimpleGame({ evaluate, clickAt, send, until, capture, viewport, page }) {
  const state = () => evaluate('JSON.parse(localStorage.getItem("first-office-simple-v1"))');
  const action = (name, value) => clickAt(`[data-simple="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}`);
  const dialogText = () => evaluate('document.querySelector("dialog").innerText');
  const awaitOpen = () => until(() => evaluate('document.querySelector("dialog").open'), 'открыто окно игры');
  const active = (name, value) => evaluate(`!!document.querySelector(${JSON.stringify(
    `dialog [data-simple="${name}"]${value === undefined ? '' : `[data-value="${value}"]`}:enabled`,
  )})`);
  async function openShift(rental = 'hold') {
    await action('inspect', rental);
    await action('invest', rental);
    await action('work');
    await awaitOpen();
  }
  async function solve(wrong = false) {
    for (let i = 0; i < 8; i += 1) {
      const { work } = (await state()).campaign;
      const next = preferredPivot(work.tableau);
      if (!next) return;
      const column = work.column ?? next.column;
      if (work.column === null) await action('column', column);
      if ((await state()).campaign.work.row === null) {
        if (wrong && i === 0) {
          await action('row', 1 - next.row);
          assert.match(await dialogText(), /Нужен минимум/);
        }
        await action('row', next.row);
      }
      if (!(await state()).campaign.work.pivot) await action('pivot', `${next.row}:${column}`);
      await action('apply');
      await until(async () => (await state()).campaign.work.turns === work.turns + 1, 'новая симплекс-таблица');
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
  await action('motion');
  await action('setup');
  await action('start');
  assert.match(await dialogText(), /одинаковую прибыль|Сравните одну смену/);
  const results = await evaluate('[...document.querySelectorAll(".investment-choices b")].map(item => item.textContent)');
  assert.equal(results[1], results[2]);
  await action('horizon', 1);
  assert.match(await dialogText(), /за это время|За это время/);
  assert.notEqual(
    await evaluate('document.querySelector("[data-simple=inspect][data-value=hold] b").textContent'),
    await evaluate('document.querySelector("[data-simple=inspect][data-value=maker] b").textContent'),
  );
  await action('horizon', 3);
  await action('inspect', 'maker');
  await capture('simplified-bellman-1280x720');
  await openShift();
  assert.equal((await state()).campaign.demos, 3);
  await action('demo');
  assert.equal((await state()).campaign.demos, 2);
  await send('Page.reload', { ignoreCache: true });
  await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после перезагрузки');
  await action('work');
  await until(async () => (await state()).campaign.work.column !== null, 'выбор столбца в показе');
  await capture('simplex-demo-1280x720');
  await until(() => active('launch'), 'автопоказ решён');
  assert.equal((await state()).campaign.work.mode, 'demo');
  await action('launch');
  assert.equal((await state()).tokens, 0);
  assert.equal((await state()).campaign.cash, 5800);
  assert.equal(await evaluate('document.querySelector("#laptop-pin").hidden'), false);
  await action('event');
  await action('take-event');
  await action('next');
  await action('development');
  await openShift();
  await solve(true);
  await capture('simplex-manual-1280x720');
  await action('launch');
  assert.equal((await state()).tokens, 1);
  await action('close');
  await action('store');
  const before = (await state()).campaign.cash;
  await action('exchange');
  assert.equal((await state()).campaign.cash, before - 450);
  assert.equal((await state()).tokens, 3);
  assert.equal(await active('exchange'), false);
  await action('buy', 'column');
  assert.deepEqual((await state()).upgrades, ['column']);
  await capture('simplex-shop-1280x720');
  await action('close');
  await action('report');
  await action('next');
  await action('development');
  await openShift();
  assert.notEqual((await state()).campaign.work.column, null);
  assert.equal((await state()).campaign.work.row, null);
  await solve();
  await action('launch');
  assert.equal((await state()).tokens, 2);
  await action('next');
  assert.equal((await state()).campaign.chapter, 1);

  await action('restart');
  await action('reset');
  assert.equal((await state()).campaign, null);
  assert.deepEqual((await state()).upgrades, ['column']);
  await send('Page.navigate', { url: page });
  await until(() => evaluate('!!document.querySelector(".brand")'), 'офис после перезапуска');
  assert.equal((await state()).tokens, 2);
  console.log('Новая кампания: горизонт Беллмана, автопоказ с перезагрузкой, ручной симплекс, магазин, следующий этап и сохранение прогресса.');

  for (const company of ['studio', 'social', 'lab']) {
    await action('setup');
    await action('company', company);
    await action('start');
    for (let turn = 0; turn < 9; turn += 1) {
      const { campaign } = await state();
      if (campaign.phase === 'development') {
        if (turn > 0) await action('development');
        await openShift('maker');
      } else {
        await action('work');
      }
      await solve();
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
    await action('restart');
    await action('reset');
    await action('close');
  }
  console.log('Все три новые кампании пройдены до финала, оборудование действует до конца этапа.');
}
