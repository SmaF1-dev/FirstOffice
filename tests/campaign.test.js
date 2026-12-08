import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buyLesson, developmentTree, exchangeTokens, finishShift, newCampaign, newProfile, nextShift, settleShift,
  shiftDetails, startShift, takeEvent, useDemo,
} from '../src/campaign.js';
import { bestShift, enteringColumns, leavingRows, makeTableau, pivotFrames, preferredPivot, tableauPlan } from '../src/tableau.js';

function solve(game) {
  let { tableau, turns } = game.work;
  let next;
  while ((next = preferredPivot(tableau))) {
    tableau = pivotFrames(tableau, next.row, next.column).at(-1).tableau;
    turns += 1;
  }
  return { ...game, work: { ...game.work, tableau, turns } };
}

test('Одна смена оставляет резерв, за три смены два разных пути дают одинаковую прибыль', () => {
  const game = newCampaign('studio', 'lera');
  assert.deepEqual(developmentTree(game, 1).branches.map(item => item.value), [5800, 5600, 5000]);
  const horizon = developmentTree(game, 3);
  assert.deepEqual(horizon.branches.map(item => item.value), [7500, 7800, 7800]);
  assert.equal(horizon.branches[1].child.branches[0].child.branches[0].child.state.rental, 'maker');
  assert.equal(horizon.branches[2].child.branches[0].child.branches[0].child.state.rental, 'check');
});

test('Симплекс выбирает столбец, минимум отношения и проводит преобразования таблицы', () => {
  const initial = makeTableau([10, 8], [400, 500]);
  assert.deepEqual(enteringColumns(initial), [0, 1]);
  assert.deepEqual(leavingRows(initial, 1), [1]);
  assert.deepEqual(pivotFrames(initial, 0, 1), []);
  const frames = pivotFrames(initial, 1, 1);
  assert.equal(frames[0].tableau.rows[1][1], 1);
  assert.equal(frames[1].tableau.rows[0][1], 0);
  const first = frames.at(-1).tableau;
  assert.deepEqual(tableauPlan(first).quantities, [0, 4]);
  assert.equal(tableauPlan(first).revenue, 2000);
  assert.deepEqual(bestShift([10, 8], [400, 500]), { quantities: [4, 2], revenue: 2600, optimal: true });
});

test('Автопоказ списывается один раз за запуск и ручной финиш даёт один жетон', () => {
  const game = startShift(newCampaign('studio', 'lera'), 'hold');
  const shown = useDemo(game);
  assert.equal(shown.demos, 2);
  assert.equal(useDemo(shown), shown);
  const profile = newProfile();
  const automatic = settleShift({ ...profile, campaign: solve(shown) });
  assert.equal(automatic.tokens, 0);
  assert.equal(automatic.campaign.cash, 5800);
  const manual = settleShift({ ...profile, campaign: solve(game) });
  assert.equal(manual.tokens, 1);
  assert.equal(settleShift(JSON.parse(JSON.stringify(manual))).tokens, 1);
  assert.equal(useDemo({ ...game, demos: 0 }).demos, 0);
});

test('Магазин берёт оплату один раз и сохраняет приобретения после перезапуска', () => {
  const start = { ...newProfile(), campaign: newCampaign('studio', 'lera') };
  const credit = exchangeTokens(start);
  assert.equal(credit.tokens, 2);
  assert.equal(credit.campaign.cash, 4550);
  assert.equal(exchangeTokens(credit), credit);
  const upgraded = buyLesson(credit, 'column');
  assert.deepEqual(upgraded.upgrades, ['column']);
  assert.equal(upgraded.tokens, 0);
  assert.equal(buyLesson(upgraded, 'column'), upgraded);
  assert.deepEqual({ ...upgraded, campaign: newCampaign('lab', 'misha') }.upgrades, ['column']);
});

test('Компании доходят до финала, оборудование освобождается между этапами', () => {
  for (const company of ['studio', 'social', 'lab']) {
    let profile = { ...newProfile(), campaign: newCampaign(company, 'lera') };
    let opportunities = 0;
    while (profile.campaign.phase !== 'end') {
      const game = profile.campaign;
      const shift = solve(startShift(game, game.shift === 0 ? 'maker' : 'hold'));
      assert.ok(shiftDetails(shift).hours[0] > shiftDetails(game).hours[0] || game.shift !== 0);
      profile = settleShift({ ...profile, campaign: shift });
      assert.equal(profile.campaign.phase, 'running');
      let after = finishShift(profile.campaign);
      if (after.phase === 'event') {
        after = takeEvent(after, true);
        opportunities += 1;
      }
      profile = { ...profile, campaign: nextShift(after) };
    }
    assert.equal(profile.tokens, 9);
    assert.equal(opportunities, 3);
    assert.equal(profile.campaign.history.length, 9);
  }
});
