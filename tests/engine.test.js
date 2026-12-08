import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bellman, investmentLesson, lessonModel, simplexDirections, solveSimplex } from '../src/optimization.js';
import {
  acceptGrant, actionsFor, bestProduction, commitInvestment, finishAnimation, inspectPlan, investmentForecast,
  launch, newGame, nextPeriod, prepare, resolveEvent,
} from '../src/engine.js';
import { foreignExample, scenarios } from '../src/scenarios.js';
import { exchangeOffers, exchangePoint, startingPlans } from '../src/meeting.js';
import { chooseStageGoal } from '../src/stages.js';
import { crewPose, officeObstacles } from '../src/scene.js';
import { extraEvents } from '../src/events.js';

const start = (scenario = 'studio', director = 'lera') => acceptGrant(newGame(scenario, director));
const run = (state, point) => finishAnimation(launch(state, point));
const balance = state => state.ledger.reduce((sum, item) => sum + item.amount, 0);

test('Симплекс принимает обе траектории и находит новую границу при трёх часах', () => {
  const model = lessonModel();
  assert.deepEqual(solveSimplex(model), { point: [4, 2], margin: 26 });
  const startOptions = simplexDirections(model, [0, 0]);
  assert.deepEqual(startOptions.find(option => option.next[1] === 4).stops, ['role1']);
  for (const option of startOptions) {
    assert.ok(simplexDirections(model, option.next).some(move => move.next[0] === 4 && move.next[1] === 2));
  }
  assert.deepEqual(solveSimplex(lessonModel(3)), { point: [0, 3], margin: 15 });
  assert.deepEqual(simplexDirections(lessonModel(3), [0, 0]).find(option => option.next[1] === 3).stops, ['role0']);
});

test('Беллман учитывает горизонт, ожидание и недоступную покупку', () => {
  assert.equal(investmentLesson(1).value, 25);
  const three = investmentLesson(3);
  assert.equal(three.value, 42);
  assert.deepEqual(three.branches.map(branch => branch.value), [35, 36, 42]);
  assert.equal(investmentLesson(3, 10).branches.find(branch => branch.action.id === 'big').value, null);
  const repeated = bellman({ cash: 20 }, 2, () => [0, 1], state => ({ state }), state => state.cash);
  assert.equal(repeated.branches[0].child, repeated.branches[1].child);
});

test('Контрольный период студии: $5200 против $5800, недопустимый план заблокирован', () => {
  const state = commitInvestment(start(), 'hold');
  const manual = run(state, [0, 4]);
  const simplex = run(state, [4, 2]);
  assert.deepEqual(manual.history.map(item => [item.plan.sales, item.plan.consumables, item.profit, item.cash]), [[3200, 1200, 200, 5200]]);
  assert.deepEqual(simplex.history.map(item => [item.plan.sales, item.plan.consumables, item.plan.cashBeforeSales, item.profit, item.cash]),
    [[4000, 1400, 1800, 800, 5800]]);
  assert.equal(launch(state, [5, 2]), state);
  assert.equal(launch(state, [3.5, 1]), state);
  assert.equal(balance(simplex), simplex.cash);
});

test('Прогноз использует оптимальный выпуск после вложения, а утверждение списывает деньги один раз', () => {
  const initial = start();
  const forecast = investmentForecast(initial, 3);
  const upgraded = forecast.branches.find(branch => branch.action.id === 'upgrade');
  assert.ok(upgraded.outcome.plan.valid);
  assert.deepEqual(upgraded.outcome.plan, bestProduction(upgraded.outcome.work));
  assert.ok(upgraded.value > forecast.branches[0].value);
  const short = investmentForecast(initial, 1);
  assert.ok(short.branches[0].value > short.branches[1].value);
  const approved = commitInvestment(initial, 'upgrade');
  assert.equal(approved.cash, 1550);
  assert.deepEqual(approved.current.work.roles.map(role => role.capacity), [14, 11]);
  assert.deepEqual(approved.current.work.jobs.map(job => job.cost), [120, 220]);
  assert.equal(initial.cash, 5000);
  assert.equal(commitInvestment(approved, 'upgrade'), approved);
  const poor = { ...initial, cash: 1900 };
  assert.equal(commitInvestment(poor, 'upgrade'), poor);
  assert.equal(launch(commitInvestment(poor, 'hold'), [1, 0]).phase, 'production');
});

test('Перезагрузка и пропуск исполнения не повторяют операции', () => {
  const ready = commitInvestment(start(), 'hold');
  const running = launch(ready, [4, 2]);
  const restored = JSON.parse(JSON.stringify(running));
  assert.equal(launch(restored, [4, 2]), restored);
  const report = finishAnimation(restored);
  assert.deepEqual(report, run(ready, [4, 2]));
  assert.equal(finishAnimation(report), report);
  assert.equal(balance(report), report.cash);
  for (const director of ['lera', 'misha']) {
    const granted = start('studio', director);
    assert.equal(granted.director, director);
    assert.equal(acceptGrant(granted), granted);
    assert.equal(granted.ledger.length, 1);
  }
});

test('Три периода студии, ручной план и оба вида события', () => {
  let state = nextPeriod(run(commitInvestment(start(), 'hold'), [4, 2]));
  const expanded = commitInvestment(state, 'expand');
  assert.equal(expanded.level, 2);
  assert.equal(expanded.market, 'Региональный');
  assert.deepEqual(expanded.current.work.roles.map(role => role.capacity), [10, 13]);
  state = commitInvestment(state, 'upgrade');
  const event = run(state, [4, 4]);
  assert.equal(event.phase, 'event');
  const saved = JSON.parse(JSON.stringify(event));
  const success = resolveEvent(saved, [1, 2, 0]);
  const failed = resolveEvent(saved, [0, 1, 2]);
  assert.equal(success.cash - failed.cash, 450);
  assert.equal(resolveEvent(success, [0, 1, 2]), success);
  state = commitInvestment(nextPeriod(success), 'hold');
  const third = run(state, [4, 4]);
  assert.equal(third.phase, 'report');
  const alternate = { ...state, eventSeed: 1 };
  const offer = run(alternate, [4, 4]);
  assert.equal(resolveEvent(offer, 0).cash - offer.cash, 500);
  assert.equal(resolveEvent(offer, 1).cash - offer.cash, -150);
  const next = nextPeriod(resolveEvent(offer, 'skip'));
  assert.equal(next.stageId, 'city');
  assert.equal(next.cash, balance(next));
  assert.equal(next.history.length, 3);
});

test('Убыток допускает следующий период, а наступивший непокрытый платёж завершает игру', () => {
  const loss = run(commitInvestment(start(), 'hold'), [0, 0]);
  assert.equal(loss.history[0].profit, -1800);
  assert.equal(nextPeriod(loss).phase, 'development');
  const poor = { ...start(), cash: 800 };
  const broken = commitInvestment(poor, 'hold');
  assert.deepEqual(broken.result, { id: 'bankrupt', obligation: 'Зарплаты', shortfall: 600, cash: 800, index: 0 });
  const rentArrears = commitInvestment({ ...start(), cash: 1500 }, 'hold');
  assert.equal(rentArrears.cash, 100);
  assert.deepEqual(rentArrears.result, { id: 'bankrupt', obligation: 'Аренда', shortfall: 300, cash: 100, index: 0 });
  assert.equal(rentArrears.ledger.at(-1).code, 'salaries');
  const empty = run(commitInvestment({ ...start(), cash: 1800 }, 'hold'), [0, 0]);
  assert.equal(nextPeriod(empty).result.id, 'bankrupt');
});

test('Польша выигрывает на коротком горизонте, Сингапур на длинном', () => {
  const short = foreignExample(15000, 2);
  const long = foreignExample(15000, 4);
  assert.deepEqual(short.map(option => option.cash), [19000, 20000, 19100, 15200]);
  assert.deepEqual(long.map(option => option.cash), [23000, 29000, 30700, 31600]);
  assert.equal(foreignExample(5000, 4).find(option => option.id === 'singapore').cash, null);
});

test('Филиал и первая оплаченная зарубежная поставка нужны вместе', () => {
  const ready = { ...start(), index: 11, stageId: 'europe', cash: 15000, level: 2, market: 'Региональный', delivery: 10, product: 6 };
  assert.ok(actionsFor(ready).some(action => action.id === 'poland'));
  for (const [site, point, result] of [['poland', [2, 0], 'world'], ['poland', [1, 0], 'stable']]) {
    const invested = commitInvestment(ready, site);
    const model = prepare(ready, actionsFor(ready).find(action => action.id === site));
    assert.equal(Boolean(inspectPlan(model, point).foreign), result === 'world');
    const final = nextPeriod(resolveEvent(run(invested, point), 'skip'));
    assert.equal(final.result.id, result);
  }
  const asia = { ...ready, stageId: 'asia' };
  assert.equal(nextPeriod(run(commitInvestment(asia, 'singapore'), [2, 0])).result.id, 'stable');
});

test('Каждая компания проходит полный маршрут с одним событием на этап', () => {
  for (const scenario of Object.keys(scenarios)) {
    let state = start(scenario);
    let events = 0;
    while (state.phase !== 'end') {
      state = commitInvestment(state, 'hold');
      state = run(state, bestProduction(state.current.work).point);
      if (state.phase === 'event') {
        events += 1;
        state = resolveEvent(state, state.current.event.correct ?? 'skip');
      }
      state = nextPeriod(state);
      assert.equal(balance(state), state.cash);
    }
    assert.equal(state.result.id, 'stable');
    assert.equal(state.history.length, 12);
    assert.equal(events, 4);
  }
});

test('Планёрка принимает один и два обмена, отклоняет третий и показывает эффект в кассе', () => {
  const state = commitInvestment(start(), 'hold');
  const work = state.current.work;
  const [, orders] = startingPlans(work.model);
  const [offer] = exchangeOffers(work.model, orders);
  assert.deepEqual(offer.step, [2, -1]);
  assert.equal(offer.count, 2);
  assert.ok(offer.stops.some(limit => limit.id === 'role0'));
  assert.deepEqual([0, 1, 2].map(count => inspectPlan(work, count ? exchangePoint(work.model, orders, offer, count) : orders).cash),
    [5200, 5500, 5800]);
  assert.equal(exchangePoint(work.model, orders, offer, 3), null);
  const reduced = lessonModel(7);
  assert.equal(exchangeOffers(reduced, [0, 4])[0].count, 1);
});

test('Цель этапа открывает реальное ответвление и сохраняет кассу при пропуске рынков', () => {
  const base = { ...start(), index: 2, stageCounts: [8, 4] };
  for (const [goal, point, stage] of [['clients', [0, 2], 'city'], ['demo', [0, 0], 'region'], ['pilot', [4, 0], 'europe'], ['pilot', [1, 0], 'city']]) {
    const choice = chooseStageGoal(base, goal);
    const report = run(commitInvestment(choice, 'hold'), point);
    const next = nextPeriod(report);
    assert.equal(next.stageId, stage);
    assert.equal(next.index, stage === 'europe' ? 9 : 3);
    assert.equal(next.cash, report.cash);
    assert.deepEqual(next.stageCounts, [0, 0]);
    assert.equal(next.stageHistory[0].destination, stage);
  }
});

test('Подписанный договор платит аванс один раз, учитывает сдачу или штраф', () => {
  const state = { ...start(), cash: 9000, index: 4, stageId: 'city' };
  const offer = run(commitInvestment(state, 'hold'), [2, 2]);
  const accepted = resolveEvent(offer, 'accept');
  assert.equal(accepted.cash - offer.cash, 320);
  const work = commitInvestment(nextPeriod(accepted), 'hold');
  assert.equal(inspectPlan(work.current.work, [4, 0]).commission, 1450);
  assert.equal(inspectPlan(work.current.work, [0, 0]).commission, -850);
  assert.equal(run(work, [4, 0]).contract, null);
});

test('В пуле 30 событий, оплата смены меняет часы только в следующем ходу', () => {
  const titles = [...extraEvents, ...Object.values(scenarios).flatMap(scenario => scenario.periods.map(period => period.event).filter(Boolean))];
  assert.equal(new Set(titles.map(event => event.title)).size, 30);
  const initial = { ...start(), eventSeed: 2 };
  const first = run(commitInvestment(initial, 'hold'), [4, 2]);
  assert.equal(first.current.event.title, 'Вечер в университетской лаборатории');
  const accepted = resolveEvent(first, 'accept');
  assert.equal(accepted.cash, 5710);
  const next = commitInvestment(nextPeriod(accepted), 'hold');
  assert.equal(next.current.work.roles[1].capacity, 12);
  const following = run(next, [3, 2]);
  assert.equal(following.phase, 'report');
  assert.equal(following.shift, null);
});

test('Маршруты обходят мебель во всех офисах, в обе стороны и после расширения', () => {
  for (const variant of Object.keys(scenarios)) {
    for (const level of [1, 2, 3]) {
      for (let frame = 0; frame <= 600; frame += 1) {
        for (let worker = 0; worker < (level >= 2 ? 4 : 3); worker += 1) {
          const [x, z] = crewPose(worker, frame / 600, frame * 10).position;
          assert.ok(Math.abs(x) < 4.35 && Math.abs(z) < 3.12);
          for (const [a, b, width, depth] of officeObstacles(variant, level)) {
            const distance = Math.hypot(Math.max(0, Math.abs(x - a) - width / 2), Math.max(0, Math.abs(z - b) - depth / 2));
            assert.ok(distance >= .4, `${variant}, уровень ${level}, сотрудник ${worker}, кадр ${frame}`);
          }
        }
      }
    }
  }
});
