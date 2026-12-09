import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { campaignEnding, classicEnding } from '../src/endings.js';
import { campaignEvents } from '../src/campaign-events.js';
import { developmentProblems, productionProblems } from '../src/exercise-bank.js';
import { developmentProblem, productionProblem, variantCount } from '../src/exercise-variants.js';
import { test } from 'node:test';
import { allocationScore, allocationTable, continuationPairs, pairAnswered } from '../src/bellman.js';
import {
  buyLesson, developmentDetails, exchangeTokens, finishShift, forecastDevelopment, forecastPrice, launchPlan, newCampaign, newProfile, nextShift, openDevelopmentPlan, settleShift,
  restoreShiftPrices, shiftDetails, stageEvent, startShift, takeEvent, useDemo,
} from '../src/campaign.js';
import { bestShift, canEnter, enteringColumns, leavingRows, makeTableau, pivotFrames, preferredPivot, shortestPivotPath, tableauPlan } from '../src/tableau.js';
import { storyEnding, storyFirstRoute, storyStage, worldReserve } from '../src/story.js';

function solve(game) {
  let { tableau, turns } = game.work;
  let next;
  while ((next = preferredPivot(tableau))) {
    tableau = pivotFrames(tableau, next.row, next.column).at(-1).tableau;
    turns += 1;
  }
  return { ...game, work: { ...game.work, tableau, turns } };
}

function bestAllocation(game) {
  let remaining = 4;
  return allocationTable(developmentDetails(game).rewards).slice(0, 3).map(stage => {
    const units = stage[remaining].best[0];
    remaining -= units;
    return units;
  });
}

test('Беллман переносит отдачу последнего направления назад и сохраняет равные продолжения', () => {
  const game = newCampaign('studio', 'lera');
  const { rewards } = developmentDetails(game);
  const table = allocationTable(rewards);
  assert.deepEqual(table[2].map(state => state.value), [0, 3, 8, 13, 17]);
  assert.deepEqual(table[1].map(state => state.value), [null, 5, 9, 13, 18]);
  assert.deepEqual(table[0][4].choices.map(choice => [choice.units, choice.value]), [[0, 18], [2, 16], [3, 17]]);
  assert.deepEqual(bestAllocation(game), [0, 1, 3]);
  assert.equal(allocationScore(rewards, [0, 2, 2]), 17);
  assert.equal(startShift(game, [1, 1, 2]), game);
  assert.equal(startShift(game, [0, 0, 4]), game);
  assert.equal(startShift(game, [3, 1, 0]).cash, 6030);
  assert.equal(startShift(game, [0, 1, 3]).cash, 6220);
  const city = { ...game, location: 'city' };
  assert.deepEqual(allocationTable(developmentDetails(city).rewards)[0][4].best, [0, 3]);
});

test('Беллман рассчитывает суммы автоматически и требует исключить недопустимые пары', () => {
  const { rewards } = developmentDetails(newCampaign('studio', 'lera'));
  const pairs = continuationPairs(rewards, 4);
  assert.deepEqual(pairs.map(pair => [pair.units, pair.rest, pair.total, pair.allowed]), [
    [0, 4, 17, false], [1, 3, 18, true], [2, 2, 17, true], [3, 1, 15, true], [4, 0, 14, true],
  ]);
  assert.equal(continuationPairs(rewards, 1).length, 2);
  assert.equal(pairAnswered(pairs[0], 17), false);
  assert.equal(pairAnswered(pairs[0], 'excluded'), true);
  assert.equal(pairAnswered(pairs[1], 'excluded'), false);
  assert.equal(pairAnswered(pairs[1]), true);
  assert.deepEqual(continuationPairs(rewards, 0).map(pair => pair.allowed), [false]);
  assert.deepEqual(allocationTable(rewards)[1][4].best, [1]);
});

test('Списание происходит при открытии результата, а обновление прогноза бесплатно', () => {
  const plan = [0, 1, 3];
  const start = newCampaign('studio', 'lera');
  assert.equal(forecastDevelopment(start, plan), start);
  assert.equal(openDevelopmentPlan(start, [0, 0, 4]), start);
  const first = openDevelopmentPlan(start, [0, 2, 2]);
  const second = openDevelopmentPlan(first, [2, 1, 1]);
  assert.equal(second.forecastCount, 2);
  assert.equal(second.cash, 5000);
  assert.equal(forecastPrice(second), 50);
  const third = openDevelopmentPlan(JSON.parse(JSON.stringify(second)), plan);
  assert.equal(third.cash, 4950);
  assert.deepEqual(third.cashForecast, { plan, opening: 5000, revenue: 3420, cost: 2200, fee: 50, balance: 6170 });
  assert.equal(forecastDevelopment(third, plan), third);
  assert.equal(forecastDevelopment(third, [0, 2, 2]), third);
  const refreshed = forecastDevelopment({ ...third, cash: 4500 }, plan);
  assert.equal(refreshed.cash, 4500);
  assert.equal(refreshed.cashForecast.balance, 5720);
  assert.equal(refreshed.forecastCount, 3);
  assert.equal(third.development.length, 0);
  const poor = { ...third, cash: 49 };
  assert.equal(openDevelopmentPlan(poor, plan), poor);
  const production = startShift(third, plan);
  assert.equal(production.cash, 6170);
  assert.equal(forecastDevelopment(production, plan), production);
  const report = { ...third, phase: 'report', shift: 2, development: [{ plan }] };
  const moved = nextShift(report);
  assert.equal(forecastPrice(moved), 0);
  assert.equal(moved.cashForecast, null);
});

test('Симплекс проверяет минимум отношения и находит максимум', () => {
  const initial = makeTableau([10, 8], [400, 500]);
  assert.deepEqual(enteringColumns(initial), [0, 1]);
  assert.deepEqual(leavingRows(initial, 1), [1]);
  assert.deepEqual(pivotFrames(initial, 0, 1), []);
  const frames = pivotFrames(initial, 1, 1);
  assert.equal(frames[0].tableau.rows[1][1], 1);
  assert.equal(frames[1].tableau.rows[0][1], 0);
  assert.deepEqual(tableauPlan(frames.at(-1).tableau).quantities, [0, 4]);
  assert.deepEqual(bestShift([10, 8], [400, 500]), { quantities: [4, 2], revenue: 2600, optimal: true });
});

test('Ручной симплекс принимает допустимое ухудшение и сохраняет ограничение ресурсов', () => {
  const game = startShift(newCampaign('studio', 'lera'), [0, 1, 3]);
  const solved = solve(game);
  const optimal = solved.work.tableau;
  assert.equal(preferredPivot(optimal), null);
  const column = 2;
  assert.equal(canEnter(optimal, column), true);
  assert.ok(optimal.rows[2][column] > 0);
  const [row] = leavingRows(optimal, column);
  assert.deepEqual(pivotFrames(optimal, 1 - row, column), []);
  const worse = pivotFrames(optimal, row, column).at(-1).tableau;
  assert.equal(tableauPlan(worse).revenue, 2200);
  assert.ok(worse.rows.slice(0, 2).every(line => line[4] >= 0));
  const pending = { ...solved, work: { ...solved.work, column, row, pivot: true, pivotStep: 1 } };
  const profile = { ...newProfile(), campaign: pending };
  assert.equal(settleShift(profile), profile);
  assert.equal(useDemo(pending), pending);
  const launched = settleShift({ ...profile, campaign: { ...solved, work: { ...solved.work, tableau: worse } } });
  assert.equal(launched.campaign.history[0].sales, 2200);
  assert.equal(launched.tokens, 0);
});

test('Симплекс учитывает кратчайший путь и списывает $100 за каждый завершённый лишний шаг', () => {
  const corner = makeTableau([4, 10], [100, 500]);
  assert.deepEqual(shortestPivotPath(corner), [{ row: 0, column: 1 }]);
  assert.equal(preferredPivot(corner).column, 0);

  const first = startShift(newCampaign('studio', 'lera'), [0, 1, 3]);
  const optimal = solve(first);
  assert.equal(launchPlan(optimal).minimumSteps, 2);
  assert.equal(launchPlan(optimal).penalty, 0);
  const column = 2;
  const [row] = leavingRows(optimal.work.tableau, column);
  const detour = { ...optimal, work: { ...optimal.work, turns: 3,
    tableau: pivotFrames(optimal.work.tableau, row, column).at(-1).tableau } };
  assert.equal(launchPlan(detour).penalty, 100);

  const campaign = JSON.parse(JSON.stringify(solve(detour)));
  const plan = launchPlan(campaign);
  assert.equal(plan.steps, 4);
  assert.equal(plan.extraSteps, 2);
  assert.equal(plan.penalty, 200);
  assert.equal(plan.sales, 2900);
  assert.equal(plan.profit, 150);
  const settled = settleShift({ ...newProfile(), campaign });
  assert.equal(settled.campaign.cash, campaign.cash + 150);
  assert.equal(settled.campaign.history[0].penalty, 200);
  assert.equal(settleShift(settled), settled);
});

test('Автопоказ списывается один раз, точный ручной расчёт даёт два жетона', () => {
  const game = startShift(newCampaign('studio', 'lera'), [0, 1, 3]);
  const shown = useDemo(game);
  assert.equal(shown.demos, 2);
  assert.equal(useDemo(shown), shown);
  const profile = newProfile();
  const automatic = settleShift({ ...profile, campaign: solve(shown) });
  assert.equal(automatic.tokens, 0);
  assert.equal(automatic.campaign.cash, 6570);
  const manual = settleShift({ ...profile, campaign: solve(game) });
  assert.equal(manual.tokens, 2);
  assert.equal(settleShift(JSON.parse(JSON.stringify(manual))).tokens, 2);
  assert.equal(useDemo({ ...game, demos: 0 }).demos, 0);
});

test('После обучения можно запустить неполный план, потерять выручку и обанкротиться', () => {
  const first = startShift(newCampaign('studio', 'lera'), [0, 1, 3]);
  const profile = { ...newProfile(), campaign: first };
  assert.equal(settleShift(profile), profile);
  const trained = settleShift({ ...profile, campaign: solve(first) });
  const second = nextShift(takeEvent(finishShift(trained.campaign), true));
  const early = settleShift({ ...trained, campaign: second });
  assert.equal(early.campaign.history.at(-1).missed, 2900);
  assert.equal(early.campaign.history.at(-1).profit, -2550);
  assert.equal(early.tokens, trained.tokens);
  const third = nextShift(finishShift(early.campaign));
  const report = finishShift(settleShift({ ...early, campaign: third }).campaign);
  const later = nextShift(report);
  assert.equal(startShift(later, bestAllocation(later)).bankrupt, true);
});

test('Магазин продаёт один жетон за кампанию, улучшения открываются на третьем этапе', () => {
  const game = newCampaign('studio', 'lera');
  const early = { ...newProfile(), tokens: 12, campaign: game };
  assert.equal(exchangeTokens(early), early);
  assert.equal(buyLesson(early, 'column'), early);
  const affordable = { ...early, campaign: { ...game, cash: 5550 } };
  const credit = exchangeTokens(affordable);
  assert.equal(credit.tokens, 13);
  assert.equal(credit.campaign.cash, 2550);
  assert.equal(exchangeTokens(credit), credit);
  const beforeMove = { ...credit.campaign, phase: 'report', shift: 2, cash: 9000 };
  const afterMove = { ...credit, campaign: nextShift(beforeMove) };
  assert.equal(afterMove.campaign.chapter, 1);
  assert.equal(exchangeTokens(afterMove), afterMove);
  const final = { ...credit, campaign: { ...afterMove.campaign, chapter: 2, location: 'world' } };
  const upgraded = buyLesson(final, 'column');
  assert.deepEqual(upgraded.upgrades, ['column']);
  assert.equal(upgraded.tokens, 1);
  assert.equal(buyLesson(upgraded, 'column'), upgraded);
  const withTokens = { ...upgraded, tokens: 8 };
  const automatic = buyLesson(withTokens, 'recalculate');
  assert.deepEqual(automatic.upgrades, ['column', 'recalculate']);
  assert.equal(automatic.tokens, 0);
  assert.equal(buyLesson(automatic, 'recalculate'), automatic);
});

test('Все сюжетные маршруты проходят девять смен и три события', () => {
  const starts = {
    studio: { city: [0, 1, 3], region: [3, 1, 0] },
    social: { city: [0, 1, 3], region: [3, 1, 0] },
    lab: { city: [0, 1, 3], region: [0, 2, 2] },
  };
  for (const [company, plans] of Object.entries(starts)) {
    for (const [middle, first] of Object.entries(plans)) {
      for (const ending of ['home', 'world']) {
        const path = `${company}/${middle}/${ending}`;
        let profile = { ...newProfile(), campaign: newCampaign(company, 'lera') };
        let opportunities = 0;
        for (let turn = 0; turn < 9; turn += 1) {
          let game = profile.campaign;
          if (game.phase === 'development') {
            const plan = game.chapter === 0 ? first :
              game.chapter === 1 && ending === 'home' ? [0, 4, 0] : bestAllocation(game);
            game = startShift(game, plan);
          }
          assert.equal(game.phase, 'production', path);
          const extraPrototype = company === 'lab' && middle === 'city' && ending === 'world' && turn === 3;
          if (extraPrototype) {
            const tableau = pivotFrames(game.work.tableau, 0, 0).at(-1).tableau;
            game = { ...game, work: { ...game.work, tableau, turns: 1 } };
          } else {
            game = solve(game);
          }
          profile = settleShift({ ...profile, campaign: game });
          assert.equal(profile.campaign.phase, 'running', path);
          let after = finishShift(profile.campaign);
          if (after.phase === 'event') {
            after = takeEvent(after, true);
            opportunities += 1;
          }
          profile = { ...profile, campaign: nextShift(after) };
        }
        const { campaign } = profile;
        assert.equal(profile.tokens, company === 'lab' && middle === 'city' && ending === 'world' ? 16 : 18, path);
        assert.equal(opportunities, 3, path);
        assert.equal(campaign.history.length, 9, path);
        assert.equal(campaign.development[1].location, middle, path);
        assert.equal(campaign.phase, 'end', path);
        assert.equal(campaign.location, ending, path);
        assert.equal(campaign.bankrupt, undefined, path);
        const stage = storyStage(campaign);
        assert.deepEqual(storyEnding(campaign), stage.success, path);
        const totals = [...campaign.totals];
        totals[stage.goal.job] = stage.goal.output - 1;
        assert.deepEqual(storyEnding({ ...campaign, totals }), stage.partial, path);
      }
    }
  }
});

test('Выручка от 90% оптимума покрывает зарплату и возможное списание по событию', () => {
  const markets = ['university', 'city', 'region', 'home', 'world'];
  const chapters = [0, 1, 1, 2, 2];
  for (const company of ['studio', 'social', 'lab']) {
    for (const [index, location] of markets.entries()) {
      const game = { ...newCampaign(company, 'lera'), chapter: chapters[index], location };
      for (const rental of [null, 'maker', 'check']) {
        const { prices, hours, salary } = shiftDetails({ ...game, rental });
        const [development, testing] = hours;
        const revenues = [];
        for (let product = 0; product * 2 <= development; product += 1) {
          for (let orders = 0; orders * 2 + product <= testing && orders + product * 2 <= development; orders += 1) {
            revenues.push(product * prices[0] + orders * prices[1]);
          }
        }
        const bestRevenue = Math.max(...revenues);
        const plan = bestShift(hours, prices);
        const payable = plan.quantities.reduce((sales, units, job) => sales + Math.floor(units + 1e-8) * prices[job], 0);
        const costs = salary - Math.min(0, stageEvent(game).amount);
        const path = `${company}/${location}/${rental ?? 'base'}`;
        assert.equal(payable, bestRevenue, path);
        assert.ok(bestRevenue * 0.9 > costs, path);
        assert.ok(revenues.filter(sales => sales >= bestRevenue * 0.9).every(sales => sales > costs), path);
      }
      const { rewards, cost, rate } = developmentDetails(game);
      const bestScore = allocationTable(rewards)[0][4].value;
      assert.ok(Math.ceil(bestScore * 0.9) * rate > cost, `${company}/${location}`);
    }
  }
});

test('Старая открытая смена получает новые расценки и сохраняет незавершённый пересчёт', () => {
  const game = startShift(newCampaign('studio', 'lera'), [0, 1, 3]);
  const original = pivotFrames(makeTableau([10, 8], [400, 500]), 1, 1).at(-1).tableau;
  const old = { ...game, work: { ...game.work, tableau: original, column: 0, row: 0, pivot: true, pivotStep: 1, turns: 1 } };
  const migrated = restoreShiftPrices(JSON.parse(JSON.stringify(old)));
  assert.equal(migrated.work.pivotStep, 1);
  assert.deepEqual(migrated.work.tableau.rows.slice(0, 2), original.rows.slice(0, 2));
  assert.equal(tableauPlan(migrated.work.tableau).revenue, 2200);
  assert.equal(tableauPlan(solve(migrated).work.tableau).revenue, 2900);
});

test('Для международного этапа нужны одновременно план, выпуск и денежный резерв', () => {
  for (const [company, score, totals] of [['studio', 18, [9, 0]], ['social', 17, [0, 9]], ['lab', 19, [10, 0]]]) {
    const report = { ...newCampaign(company, 'lera'), chapter: 1, shift: 2, phase: 'report', location: 'city',
      cash: worldReserve, totals, development: [{ score }] };
    assert.equal(nextShift(report).location, 'world');
    assert.equal(nextShift({ ...report, development: [{ score: score - 1 }] }).location, 'home');
    assert.equal(nextShift({ ...report, totals: totals.map(value => Math.max(0, value - 1)) }).location, 'home');
    assert.equal(nextShift({ ...report, cash: worldReserve - 1 }).location, 'home');
  }
});

test('Для каждого исхода загружается своя иллюстрация WebP', async () => {
  const money = value => '$' + value;
  const byCompany = {
    studio: ['island-independent-release', 'island-release-delayed', 'island-publisher-contract', 'island-publisher-awaits-build', 'island-bankruptcy'],
    social: ['ryad-citywide-launch', 'ryad-district-service', 'ryad-second-city-launch', 'ryad-second-city-pilot', 'ryad-bankruptcy'],
    lab: ['kontur-factory-accepted', 'kontur-repeat-acceptance', 'kontur-foreign-pilot-accepted', 'kontur-pilot-extended', 'kontur-bankruptcy'],
  };
  const assets = [];
  for (const [company, ids] of Object.entries(byCompany)) {
    const game = { ...newCampaign(company, 'lera'), phase: 'end' };
    const outcomes = ['home', 'world'].flatMap(location => {
      const current = { ...game, location };
      const { job, output } = storyStage(current).goal;
      return [output, output - 1].map(value => {
        const totals = [0, 0];
        totals[job] = value;
        const ending = campaignEnding({ ...current, totals }, money);
        assert.equal(ending.goal.produced, value);
        assert.equal(ending.goal.met, value === output);
        return ending;
      });
    });
    const bankrupt = campaignEnding({ ...game, bankrupt: true, cash: 300, due: 500, obligation: 'Переезд офиса' }, money);
    assert.equal(bankrupt.goal, null);
    assert.equal(bankrupt.shortfall, 200);
    assert.match(bankrupt.beats[0], /Переезд офиса.*\$500.*\$300.*\$200/);
    outcomes.push(bankrupt);
    assert.deepEqual(outcomes.map(ending => ending.id), ids);
    assets.push(...outcomes);
  }
  const classic = ['world', 'stable', 'bankrupt'].map(id => classicEnding({ id, obligation: 'Аренда', cash: 100, shortfall: 200 }, money));
  assert.deepEqual(classic.map(ending => ending.id), ['classic-international-company', 'classic-stable-company', 'classic-bankruptcy']);
  assets.push(...classic);
  for (const ending of assets) {
    const image = await readFile(new URL(ending.url));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
  }
});

function numericSignature(values) {
  return values.flat(Infinity).sort((a, b) => a - b).join(',');
}

test('В банках по 30 численно разных задач, в каждой задаче Беллмана есть запрещённая ячейка', () => {
  assert.equal(developmentProblems.length, variantCount);
  assert.equal(productionProblems.length, variantCount);
  for (const location of ['university', 'city', 'region', 'home', 'world']) {
    const development = new Map();
    const simplex = new Map();
    for (let seed = 0; seed < 1000 && (development.size < variantCount || simplex.size < variantCount); seed += 1) {
      const bellman = developmentProblem(seed, 0, location);
      const shift = productionProblem(seed, 0, location, 'studio');
      development.set(bellman.number, bellman);
      simplex.set(shift.number, shift);
    }
    const rewardsSignatures = new Set();
    for (const { rewards, rules } of development.values()) {
      const table = allocationTable(rewards, 4, rules);
      const counts = [0, 1, 2, 3, 4];
      assert.ok(rewards.some((row, i) => row.some((_, units) => !rules[i].includes(units))));
      rewardsSignatures.add(numericSignature(rewards.map((row, i) => row.filter((_, units) => rules[i].includes(units)))));
      const valid = [];
      for (const a of counts) for (const b of counts) for (const c of counts) {
        const plan = [a, b, c];
        const score = allocationScore(rewards, plan, rules);
        if (score !== null) valid.push({ plan, score });
      }
      assert.ok(valid.length > 1);
      assert.equal(table[0][4].value, Math.max(...valid.map(candidate => candidate.score)));
      for (const company of ['studio', 'social', 'lab']) {
        const destinations = new Set(valid.map(({ plan }) => storyFirstRoute({ company }, plan).location));
        assert.deepEqual([...destinations].sort(), ['city', 'region']);
      }
    }
    assert.equal(rewardsSignatures.size, variantCount);
    const tableauSignatures = new Set();
    const optimalPlans = new Set();
    const sales = new Set();
    const pathLengths = new Set();
    for (const { hours, prices, coefficients } of simplex.values()) {
      const tableau = makeTableau(hours, prices, coefficients);
      tableauSignatures.add(numericSignature(tableau.rows));
      const path = shortestPivotPath(tableau);
      const plan = bestShift(hours, prices, coefficients);
      assert.ok(path.length > 0);
      assert.ok(plan.quantities.every(value => Math.abs(value - Math.round(value)) < 1e-8));
      optimalPlans.add(plan.quantities.map(Math.round).join(','));
      sales.add(Math.round(plan.revenue));
      pathLengths.add(path.length);
    }
    assert.equal(tableauSignatures.size, variantCount);
    assert.ok(optimalPlans.size > 10);
    assert.ok(sales.size > 15);
    assert.deepEqual([...pathLengths].sort(), [1, 2]);
  }
});

test('Новая кампания выбирает случайный порядок без повторов и восстанавливает его из сохранения', () => {
  const decks = new Set();
  for (let seed = 0; seed < 60; seed += 1) {
    const game = newCampaign('studio', 'lera', seed);
    const restored = JSON.parse(JSON.stringify(game));
    const developments = [];
    const shifts = [];
    for (let chapter = 0; chapter < 3; chapter += 1) {
      const details = developmentDetails({ ...game, chapter });
      assert.deepEqual(developmentDetails({ ...restored, chapter }), details);
      developments.push(details.number);
      for (let shift = 0; shift < 3; shift += 1) {
        const details = shiftDetails({ ...game, chapter, shift });
        assert.deepEqual(shiftDetails({ ...restored, chapter, shift }), details);
        shifts.push(details.number);
      }
    }
    assert.equal(new Set(developments).size, developments.length);
    assert.equal(new Set(shifts).size, shifts.length);
    decks.add(JSON.stringify([developments, shifts]));
  }
  assert.equal(decks.size, 60);
  const game = newCampaign('studio', 'lera', 127);
  const production = startShift(game, [0, 1, 3]);
  const { hours, coefficients, prices } = shiftDetails(production);
  assert.deepEqual(restoreShiftPrices(JSON.parse(JSON.stringify(production))).work.tableau, makeTableau(hours, prices, coefficients));
});

test('Все 50 событий выпадают, суммы доходов и расходов применяются один раз', () => {
  assert.equal(campaignEvents.length, 50);
  assert.equal(new Set(campaignEvents.map(event => event.id)).size, 50);
  assert.equal(new Set(campaignEvents.map(event => event.title)).size, 50);
  assert.equal(campaignEvents.filter(event => event.amount > 0).length, 25);
  assert.equal(campaignEvents.filter(event => event.amount < 0).length, 25);
  const drawn = new Set();
  const lossChapters = new Set();
  for (const company of ['studio', 'social', 'lab']) for (let seed = 0; seed < 150; seed += 1) {
    const game = newCampaign(company, 'lera', seed);
    const selected = [0, 1, 2].map(chapter => {
      const before = { ...game, phase: 'event', chapter };
      const event = stageEvent(before);
      const restored = JSON.parse(JSON.stringify(before));
      assert.deepEqual(stageEvent(restored), event);
      assert.ok(!event.company || event.company === company);
      assert.ok(event.fromChapter <= chapter);
      const closed = takeEvent(restored, true);
      assert.equal(closed.cash, before.cash + event.amount);
      assert.equal(takeEvent(closed, true), closed);
      drawn.add(event.id);
      if (event.amount < 0) lossChapters.add(chapter);
      return event;
    });
    assert.equal(new Set(selected.map(event => event.id)).size, 3);
    assert.ok(selected.some(event => event.amount > 0));
    assert.ok(selected.some(event => event.amount < 0));
  }
  assert.equal(drawn.size, 50);
  assert.equal(lossChapters.size, 3);
});
