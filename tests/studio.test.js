import assert from 'node:assert/strict';
import test from 'node:test';
import { catalog, collection, studioAwards } from '../src/achievements.js';
import { activateEvent, canConsultAnalyst, continueWithPlatform, controlExample, declineOrder, deferChange, flowerGrowth, forecastStudio, hasProjectAnalysis, hiringGroup, inboxOffers, invest, newStudio, offers, orderCatalog, orderDeadlineShift, orderShiftsLeft,
  projectBaseline, projectHistory, restoreStudio, runStudioShift, seatWorker, settleStudioShift, shiftDuration, signBrief,
  staffChange, startStudioShift, waterFlower } from '../src/studio-campaign.js';
import { bellmanView, shiftAnalysis, simplexView } from '../src/studio-analysis.js';
import { pickStudioEvent, randomFor, studioEvents } from '../src/studio-events.js';
import { officeActivityPoint, officeObstacles, stationPosition, studioCrewScene, studioExitRoutes, studioWalkRoute } from '../src/scene.js';
import { heroNameError, resolveHero } from '../src/studio-hero.js';
import { availableShiftPlans, finalShiftChoices, forecastProject, initialProgress, projectHours, projectReserve, shiftPlans,
  shiftResources } from '../src/studio-planning.js';
import { analystShiftPay, bench, clientOffers, crewCandidates, extraDesk, makeBrief, maxProjectDeadline, officeCapacity, officeDesks, officeRooms,
  offices, platformFunding, platformProjects, roundToTen, studioWorker } from '../src/studio-projects.js';
import { canPlaceFurniture, dragFurniture, studioFloor, studioFurniture, studioFurniturePositions, studioSafe, studioServer } from '../src/studio-layout.js';
import { newPostalGame, postalAnalysis, postalMoves, restartPostalGame, sailPostalGame, shortestPostalRoute } from '../src/studio-postal.js';

const start = () => ({ ...newStudio('misha'), phase: 'office' });
const hire = (studio, id) => staffChange(studio, 'hire', id);
const pair = () => hire(hire(start(), 'dev'), 'qa');
function legacyFair(studio, deadline, terms) {
  const signed = signBrief(studio, 'fair', terms);
  const brief = { ...signed.active.brief, deadline };
  delete brief.clientDeadline;
  return { ...signed, active: { ...signed.active, brief, progress: initialProgress(brief, signed.cash) } };
}
const recommend = studio => forecastStudio(studio).route[0].action;
function finish(studio) {
  while (studio.active) studio = runStudioShift(studio, recommend(studio).id);
  return studio;
}

test('Контрольный пример: симплекс и Беллман учитывают момент найма и час приёмки', () => {
  const cases = [
    ['base', [2, 1], 3, 0, 778],
    ['early', [3, 3], 6, 1080, 1738],
    ['late', [2, 3], 5, 0, 718],
  ];
  for (const [strategy, schedule, ready, payment, cash] of cases) {
    const { route, result } = controlExample(strategy);
    assert.deepEqual(route.map(branch => branch.action.ready), schedule);
    assert.deepEqual(route.map(branch => branch.action.accept), [false, true]);
    assert.equal(result.ready, ready);
    assert.equal(result.payment, payment);
    assert.equal(result.cash, cash);
  }
});

test('Линейная модель соблюдает очередь, навыки, часы универсала и лимит стенда', () => {
  const team = hire(hire(start(), 'dev'), 'generalist');
  const brief = makeBrief('fair', { required: 6, hours: 4 });
  const progress = initialProgress(brief, team.cash);
  const plans = shiftPlans(brief, progress, shiftResources(team, brief.hours));
  assert.ok(plans.some(plan => plan.qa % 1 !== 0));
  for (const plan of plans) {
    const universal = plan.load.find(worker => worker.id === 'generalist');
    const developer = plan.load.find(worker => worker.id === 'dev');
    assert.ok(universal.dev + universal.qa <= universal.available + 1e-6);
    assert.equal(developer.qa, 0);
    assert.ok(plan.tested <= plan.developed + 1e-6);
    assert.ok(plan.model.limits.every(({ a, max }) => a[0] * plan.dev + a[1] * plan.qa <= max + 2e-6));
  }
  const last = { ...progress, dev: 6, left: 1 };
  const restricted = shiftResources({ ...team, staff: ['generalist'], assigned: ['generalist'] }, 6);
  const calc = shiftPlans(brief, last, { ...restricted, bench: 2 });
  const review = calc.find(plan => plan.accept);
  assert.equal(review.qa, 1);
  assert.ok(review.binding.includes('Стенд для тестирования'));
});

test('Бюджет часов учитывает срок, остаток блоков, приёмку и общий резерв', () => {
  const brief = { ...makeBrief('fair', { required: 6, hours: 8 }), deadline: 3 };
  const studio = pair();
  const resources = shiftResources(studio, brief.hours);
  assert.deepEqual(projectHours(brief, null, resources), {
    dev: { required: 12, available: 18 }, qa: { required: 7, available: 6 }, shared: 0, speedBonus: 0,
  });
  const expanded = hire(invest({ ...studio, contracts: [{ id: 'fair' }] }, 'office'), 'generalist');
  const remaining = { ...initialProgress(brief, expanded.cash), left: 2, dev: 3, qa: 2 };
  assert.deepEqual(projectHours(brief, remaining, shiftResources(expanded, brief.hours)), {
    dev: { required: 6, available: 12 }, qa: { required: 5, available: 4 }, shared: 10, speedBonus: 0,
  });
  const senior = hire(staffChange(expanded, 'fire', 'dev'), 'senior');
  assert.equal(projectHours(brief, remaining, shiftResources(senior, brief.hours)).dev.available, 16);
  assert.equal(projectHours(brief, remaining, shiftResources(senior, brief.hours)).speedBonus, 8);
});

test('Сохранённая ярмарка на 4 смены сдаётся по прежним условиям', () => {
  let studio = restoreStudio(legacyFair(pair(), 4, { required: 6, hours: 3 }));
  const { brief } = studio.active;
  const resources = shiftResources(studio, brief.hours);
  assert.deepEqual(projectHours(brief, null, resources).qa, { required: 7, available: 8 });
  assert.equal(shiftPlans(brief, studio.active.progress, { ...resources, bench: 1.5 })[0].reviewPrep, 0);
  assert.equal(forecastStudio(studio).result.requiredMet, true);

  for (const [index, reviewPrep] of [0.5, 0, 0, 0].entries()) {
    const plan = shiftPlans(brief, studio.active.progress, resources)
      .find(plan => plan.mode === 'both' && plan.accept === (index === 3));
    assert.deepEqual([plan.dev, plan.qa, plan.reviewPrep], [1.5, 1.5, reviewPrep]);
    assert.equal(plan.model.reviewHours, index === 3 ? 0.5 : 0);
    assert.equal(plan.load.find(worker => worker.id === 'qa').qa, 1.5 + plan.model.reviewHours + reviewPrep);
    const pending = startStudioShift({ ...studio, reportDue: false }, plan.id, 1000);
    studio = settleStudioShift(restoreStudio(JSON.parse(JSON.stringify(pending))), 1000 + shiftDuration);
    if (studio.active) {
      assert.equal(studio.active.progress.reviewPrep, 0.5);
      assert.equal(projectHours(brief, studio.active.progress, resources).qa.required, 6.5 - (index + 1) * 1.5);
    }
  }
  assert.equal(studio.contracts[0].result.ready, 6);
  assert.equal(studio.contracts[0].result.payment, 1080);
  assert.equal(studio.cash, 1572);
});

test('С готовыми блоками можно пустить часы на обе работы или на одну', () => {
  const signed = legacyFair(pair(), 4, { required: 6 });
  const second = runStudioShift(signed, recommend(signed).id);
  const { brief, progress } = second.active;
  assert.deepEqual([progress.dev, progress.qa, progress.left], [3, 2, 3]);
  const plans = shiftPlans(brief, progress, shiftResources(second, brief.hours));
  assert.deepEqual(plans.map(({ dev, qa }) => [dev, qa]), [[3, 2], [3, 0], [0, 1]]);
  const testing = runStudioShift(second, plans[2].id);
  assert.deepEqual([testing.active.progress.dev, testing.active.progress.qa], [3, 3]);
});

test('Общие часы дают выигрыш обоим приоритетам относительно смешанного плана', () => {
  const studio = hire(hire(start(), 'dev'), 'generalist');
  const brief = makeBrief('fair', { required: 6, deadline: 4, hours: 4 });
  const opening = initialProgress(brief, studio.cash);
  const resources = shiftResources(studio, brief.hours);
  const plans = shiftPlans(brief, opening, resources);
  const [mix, development, testing] = ['both', 'dev', 'qa'].map(mode => plans.find(plan => plan.mode === mode));
  assert.equal(plans.length, 3);
  assert.ok(development.dev > mix.dev && development.qa < mix.qa);
  assert.ok(testing.qa > mix.qa && testing.dev < mix.dev);
  const numbered = availableShiftPlans(brief, opening, resources, false);
  assert.deepEqual(numbered.map(({ number, mode }) => [number, mode]), [[1, 'both'], [2, 'dev'], [3, 'qa']]);
  const html = simplexView(numbered);
  const graph = JSON.parse(html.match(/data-plot='([^']+)'/)[1]);
  assert.deepEqual(graph.paths, [[[0, 0], [testing.dev, testing.qa]],
    [[0, 0], [mix.dev, 0], [mix.dev, mix.qa]], [[0, 0], [development.dev, 0]]]);
  const pairPlans = availableShiftPlans(brief, opening, shiftResources(pair(), 6), false);
  const pairGraph = JSON.parse(simplexView(pairPlans).match(/data-plot='([^']+)'/)[1]);
  assert.deepEqual(pairGraph.paths[0], [[0, 0], [2, 2], [3, 2]]);
  for (const plan of plans) {
    const shared = plan.load.find(worker => worker.id === 'generalist');
    assert.ok(shared.dev + shared.qa <= 4 + 1e-7);
  }
  const archived = forecastProject(brief, opening, studio, '0-0-3');
  const previous = archived.node.branches.find(branch => branch.action.id === '0-0-3').action;
  assert.deepEqual([previous.dev, previous.qa], [4, 0]);
});

test('Срок, объём, загрузка и деньги влияют на закрытие первого заказа', () => {
  const studio = pair();
  const sensible = finish(signBrief(studio, 'fair', {}));
  const overpromised = finish(signBrief(studio, 'fair', { required: 6 }));
  assert.equal(sensible.cash, 1148);
  assert.equal(overpromised.cash, 608);
  assert.equal(overpromised.contracts[0].result.ready, 3);
  assert.equal(overpromised.contracts[0].result.payment, 0);
  assert.equal(finish(signBrief(overpromised, 'museum', { hours: 4 })).cash, 1198);
  const extended = signBrief(studio, 'fair', { required: 6, deadline: 4 });
  assert.equal(extended.active.brief.deadline, 4);
  assert.equal(finish(extended).contracts[0].result.ready, 6);
  const adjusted = signBrief(studio, 'fair', { required: 4 });
  assert.equal(signBrief(adjusted, 'fair', { deadline: 4 }), adjusted);
  assert.equal(finish(adjusted).contracts[0].result.payment, 0);
  const flexible = hire(hire(start(), 'dev'), 'generalist');
  assert.equal(finish(signBrief(flexible, 'fair', { required: 4 })).contracts[0].result.payment, 720);
  assert.ok(shiftResources(hire(studio, 'generalist'), 6).shared === 0);
});

test('Оплата зависит от числа блоков, а зарплата списывается по выбранным часам', () => {
  const studio = pair();
  const short = makeBrief('fair', { hours: 5, deadline: 2 });
  const long = makeBrief('fair', { hours: 6, deadline: 3 });
  assert.equal(short.payment, long.payment);
  assert.equal(makeBrief('fair', { required: 4 }).payment - short.payment, 180);
  assert.equal(shiftResources(studio, 6).cost, 196);
  const signed = signBrief(studio, 'fair', short);
  const first = runStudioShift(signed, recommend(signed).id);
  assert.equal(first.cash, 827);
  assert.equal(first.reports[0].cost, 173);
  assert.equal(first.reports[0].brief.deadline, 2);
});

test('Новая экономика применяется к новым и сохранённым сотрудникам один раз', () => {
  const fresh = newStudio('misha', 0x123456);
  assert.equal(fresh.cash, 1000);
  assert.deepEqual(offices.map(office => office.price), [0, 560, 1080, 3600, 9600]);
  assert.deepEqual(offices.map(office => office.seats), [2, 5, 10, 25, 50]);
  for (const [office, config] of offices.entries()) {
    for (const extraDesk of [false, true]) {
      const rooms = officeRooms({ office, extraDesk });
      assert.deepEqual(rooms.flatMap(({ start, desks }) => Array.from({ length: desks }, (_, index) => start + index)),
        Array.from({ length: config.seats }, (_, index) => index));
      assert.ok(rooms.every(room => room.desks <= 5 && room.desks > 0));
    }
  }
  assert.deepEqual(officeRooms({ office: 1 }), [{ start: 0, desks: 5 }]);
  assert.deepEqual([bench.price, extraDesk.price], [480, 720]);
  const previous = { ...fresh, cash: 675, candidates: fresh.candidates.map((worker, index) => ({
    ...worker, wage: [18, 22, 23 + (4 % 3), 26, 36 + (2 % 3), 18][index],
  })) };
  delete previous.economyVersion;
  const restored = restoreStudio(previous);
  assert.equal(restored.cash, 675);
  assert.deepEqual(restored.candidates, fresh.candidates);
  const decimalSave = { ...previous, cash: 877.5, economyVersion: 2,
    candidates: previous.candidates.map(worker => ({ ...worker, wage: worker.wage * 13 / 10 })),
  };
  const migrated = restoreStudio(decimalSave);
  assert.equal(migrated.cash, 877.5);
  assert.deepEqual(migrated.candidates, fresh.candidates);
  assert.deepEqual(restoreStudio(migrated).candidates, fresh.candidates);
  assert.deepEqual(restoreStudio(JSON.parse(JSON.stringify(restored))).candidates, fresh.candidates);
});

test('Учебный заказ можно подписать на одну смену и час, выплаты учитывают лимиты и аренду', () => {
  const studio = { ...pair(), office: 1, assigned: ['dev'] };
  const signed = signBrief(studio, 'fair', { deadline: 1, hours: 1 });
  assert.equal(signed.active.brief.hours, 1);
  assert.equal(signed.active.brief.deadline, 1);
  assert.equal(makeBrief('fair', { hours: 9 }), null);
  assert.equal(makeBrief('fair', { deadline: 5 }), null);
  const cost = length => shiftResources(studio, length).cost;
  assert.deepEqual([cost(1), cost(2), cost(6), cost(8)], [92, 144, 236, 236]);
  const completed = finish(signed);
  const { payroll, wages, rent } = completed.reports[0];
  assert.deepEqual(payroll.map(worker => [worker.id, worker.time, worker.pay]), [['dev', 1, 23], ['qa', 1, 29]]);
  assert.deepEqual([wages, rent, studio.cash - completed.cash], [52, 40, 92]);
});

test('История проекта хранит фактический выбор и восстанавливает его из предыдущего формата', () => {
  const signed = signBrief(pair(), 'fair', { deadline: 3, required: 6 });
  const played = runStudioShift(signed, '0-0-3');
  const restored = JSON.parse(JSON.stringify(played));
  const [project] = projectHistory(restored);
  const { forecast, reports } = projectBaseline(restored, project);
  assert.notEqual(forecast.route[0].action.id, reports[0].planId);
  assert.deepEqual(shiftAnalysis(reports[0]).played.trace, restored.reports[0].plan.trace);
  const { plan, payroll, ...legacyReport } = reports[0];
  assert.deepEqual(shiftAnalysis(legacyReport).played.trace, plan.trace);
});

test('После перезагрузки прогноз и очередь продолжаются с сохранённой смены', () => {
  const signed = signBrief(hire(hire(start(), 'dev'), 'generalist'), 'fair', { required: 6, deadline: 3, hours: 4 });
  const first = runStudioShift(signed, recommend(signed).id);
  assert.ok(first.active.progress.qa % 1 !== 0 || first.active.progress.dev % 1 !== 0);
  const restored = JSON.parse(JSON.stringify(first));
  assert.deepEqual(restored.staff, ['dev', 'generalist']);
  assert.deepEqual(restored.active.brief, signed.active.brief);
  assert.deepEqual(finish(restored), finish(first));
});

function throughDemo() {
  let studio = finish(signBrief(pair(), 'fair'));
  studio = hire(staffChange(studio, 'fire', 'qa'), 'generalist');
  studio = finish(signBrief(studio, 'museum'));
  assert.deepEqual(offers(studio).map(project => project.id), ['festival', 'rail']);
  studio = hire(staffChange(studio, 'fire', 'generalist'), 'qa');
  studio = declineOrder(declineOrder(studio, 'rail'), 'garden');
  studio = hire(invest(studio, 'office'), 'generalist');
  studio = finish(signBrief(studio, 'festival', { required: 5, hours: 5 }));
  studio = staffChange(studio, 'fire', 'qa');
  assert.ok(canConsultAnalyst(studio));
  studio = finish(signBrief(studio, 'harbor', { hours: 8, deadline: 3 }));
  const demo = signBrief(studio, 'demo');
  const calc = forecastStudio(demo);
  assert.ok(calc.route.some(branch => branch.action.express));
  const rush = calc.node.branches.find(branch => branch.action.express);
  const focus = calc.node.branches.find(branch => !branch.action.express);
  assert.equal(rush.child.state.cash - focus.child.state.cash, 190);
  assert.ok(rush.child.state.qa < focus.child.state.qa);
  return finish(demo);
}

test('Резерв покрывает зарплату перед выручкой и стоимость размещения', () => {
  const team = hire(hire({ ...start(), office: 1 }, 'dev'), 'generalist');
  for (const [id, expected] of [['demo', 822], ['independent', 1062], ['publisher', 822]]) {
    const brief = makeBrief(id);
    const reserve = projectReserve(brief, team);
    assert.equal(reserve, expected, id);
    assert.equal(forecastProject(brief, initialProgress(brief, reserve), team).result.requiredMet, true, id);
    assert.equal(forecastProject(brief, initialProgress(brief, reserve - 1), team).result.requiredMet, false, id);
  }
  assert.equal(projectReserve(makeBrief('demo', { hours: 1 }), team), null);
});

test('Аналитик занимает место, открывает разбор всех ТЗ и получает фиксированную зарплату за смену', () => {
  const first = finish(signBrief(pair(), 'fair'));
  assert.equal(hire(invest(first, 'office'), 'analyst').staff.includes('analyst'), false);
  const second = invest(finish(signBrief(first, 'museum')), 'office');
  const active = signBrief(second, 'rail');
  const staffed = hire(active, 'analyst');
  assert.equal(staffed.cash, active.cash);
  assert.deepEqual(staffed.seats, ['dev', 'qa', 'analyst', null, null]);
  assert.ok(hasProjectAnalysis(staffed, 'rail'));
  assert.ok(hasProjectAnalysis(staffed, 'museum'));
  assert.ok(studioAwards(staffed).includes('analyst'));
  for (const hours of [1, 8]) {
    const before = shiftResources(active, hours);
    const withAnalyst = shiftResources(staffed, hours);
    assert.deepEqual([withAnalyst.dev, withAnalyst.qa, withAnalyst.shared], [before.dev, before.qa, before.shared]);
    assert.equal(withAnalyst.wages - before.wages, analystShiftPay);
  }
  const pending = startStudioShift(staffed, recommend(staffed).id, 1000);
  assert.equal(pending.pending.report.payroll.find(worker => worker.id === 'analyst').pay, analystShiftPay);
  const former = staffChange({ ...staffed, analyzedProjects: ['museum'] }, 'fire', 'analyst');
  assert.ok(!hasProjectAnalysis(former, 'rail'));
  assert.ok(hasProjectAnalysis(former, 'museum'));
});

test('Загрузка сохраняет место аналитика и уже рассчитанную зарплату смены', () => {
  const startOfProject = signBrief(pair(), 'fair');
  const old = { ...startOfProject, office: 1, staff: ['dev', 'qa', 'analyst'],
    assigned: ['dev', 'qa', 'analyst'], seats: ['dev', 'qa', 'analyst'] };
  const pending = startStudioShift(old, recommend(old).id, 1000);
  const restored = restoreStudio(JSON.parse(JSON.stringify(pending)));
  assert.deepEqual(restored.staff, ['dev', 'qa', 'analyst']);
  assert.deepEqual(restored.seats, ['dev', 'qa', 'analyst', null, null]);
  assert.ok(hasProjectAnalysis(restored, 'fair'));
  assert.equal(restored.cash, pending.cash);
  assert.deepEqual(restored.pending.report, pending.pending.report);
  const settled = settleStudioShift(restored, 1000 + shiftDuration);
  assert.equal(settled.cash, pending.pending.report.cash);
  assert.equal(shiftResources(settled, 6).wages, 296);
});

test('Кампания выходит на самостоятельный релиз и на издателя, возможна задержка', () => {
  const studio = throughDemo();
  assert.deepEqual(offers(studio).map(project => project.id), ['independent', 'publisher']);
  const independent = finish(signBrief(studio, 'independent'));
  assert.equal(independent.ending.id, 'independent');
  assert.equal(independent.ending.report.result.launchFee, 240);
  assert.equal(independent.cash, 488);
  assert.equal(independent.reports.length, 17);
  const publisher = finish(signBrief(studio, 'publisher'));
  assert.equal(publisher.ending.id, 'publisher');
  assert.equal(publisher.ending.report.result.payment, 1190);
  const understaffed = staffChange(studio, 'fire', 'generalist');
  assert.equal(finish(signBrief(understaffed, 'independent')).ending.id, 'delayed');
  assert.equal(finish(signBrief(understaffed, 'publisher')).ending.id, 'awaits-build');
});

test('Расчёт кассы различает зарплату до смены, оплату правки после смены и плату за размещение', () => {
  const studio = throughDemo();
  const project = signBrief(studio, 'independent');
  const options = forecastStudio(project).node.branches;
  assert.ok(options.some(branch => branch.action.express));
  const insolvent = { ...project, cash: 100 };
  const unpaid = runStudioShift(insolvent, recommend(insolvent).id);
  assert.equal(unpaid.ending.id, 'bankrupt');
  assert.equal(unpaid.ending.report.obligation, 'Зарплата и аренда');
  assert.equal(unpaid.ending.report.released, 0);
  assert.equal(unpaid.cash, 100);
  const brief = makeBrief('independent');
  const agency = { ...start(), staff: ['qa'], assigned: ['qa'] };
  const progress = { ...initialProgress(brief, 150), left: 1, dev: 6, qa: 6 };
  const calc = forecastProject(brief, progress, agency);
  const review = calc.node.branches.find(branch => branch.action.accept);
  assert.equal(review.outcome.obligation, 'Размещение игры');
  assert.equal(review.outcome.state.cash, 92);
  assert.equal(review.value.broke, true);
});

test('Смена 10 секунд сохраняется, зарплата списывается один раз, изменения применяются после неё', () => {
  const signed = signBrief(pair(), 'fair');
  const opened = startStudioShift(signed, recommend(signed).id, 1000);
  assert.equal(opened.pending.endsAt, 1000 + shiftDuration);
  assert.equal(shiftDuration, 10_000);
  assert.equal(opened.cash, 804);
  assert.equal(opened.active.progress.dev, 0);
  assert.equal(opened.reports.length, 0);
  const changed = deferChange(opened, 'fire', 'qa');
  assert.deepEqual(changed.staff, ['dev', 'qa']);
  const restored = restoreStudio(JSON.parse(JSON.stringify(changed)));
  const legacy = { ...changed, pending: { ...changed.pending, endsAt: 31_000 } };
  delete legacy.pending.duration;
  assert.deepEqual(restoreStudio(legacy).pending, restored.pending);
  assert.equal(settleStudioShift(restored, 10_999), restored);
  const finished = settleStudioShift(restored, 11_000);
  assert.equal(finished.reportDue, true);
  assert.equal(finished.cash, opened.cash);
  assert.equal(finished.reports[0].qa, 2);
  assert.deepEqual(finished.staff, ['dev']);
  assert.equal(settleStudioShift(finished, 80_000), finished);
  assert.equal(finished.cashHistory.filter(entry => entry.amount === -196).length, 1);
});

test('Рассадка, лимит найма и профиль сотрудника переживают сохранение и переезд', () => {
  const initial = newStudio('lera', 0x9fe0b375);
  assert.equal(initial.candidates.length, 6);
  assert.notDeepEqual(initial.candidates, newStudio('lera').candidates);
  const team = hire(hire(initial, 'dev'), 'qa');
  assert.equal(hire(team, 'generalist'), team);
  assert.deepEqual(team.seats, ['dev', 'qa']);
  const swapped = seatWorker(team, 0, 'qa');
  assert.deepEqual(restoreStudio(swapped).seats, ['qa', 'dev']);
  assert.deepEqual(swapped.assigned, team.assigned);
  assert.deepEqual(team.assigned, ['dev', 'qa']);
  const moved = invest({ ...team, contracts: [{ id: 'fair' }] }, 'office');
  const restored = restoreStudio(JSON.parse(JSON.stringify(moved)));
  assert.deepEqual(restored.seats, ['dev', 'qa', null, null, null]);
  assert.deepEqual(restored.candidates, initial.candidates);
  const arranged = restoreStudio({ ...restored, furniture: { 1: { safe: [5.6, .5] } } });
  const expandedFurniture = studioFurniture(3, false, 5);
  assert.deepEqual(arranged.furniture[1].safe, [5.6, .5]);
  assert.ok(canPlaceFurniture(3, expandedFurniture, arranged.furniture[1], 'desk3', arranged.furniture[1].desk3));
  assert.deepEqual(restoreStudio(arranged), arranged);
  assert.deepEqual(staffChange(restored, 'fire', 'qa').seats, ['dev', null, null, null, null]);
  const prior = { ...team }; delete prior.seats; delete prior.candidates;
  assert.deepEqual(restoreStudio(prior).seats, ['dev', 'qa']);
  assert.deepEqual(restoreStudio({ ...team, seats: [null, 'dev'] }).seats, ['qa', 'dev']);
});

test('К дедлайну остаются полезные варианты, а при доступной приёмке она обязательна', () => {
  const brief = makeBrief('museum', { required: 6, hours: 4 });
  const studio = hire(hire(start(), 'dev'), 'generalist');
  const progress = { ...initialProgress(brief, 500), left: 1, dev: 32 / 7, qa: 32 / 7 };
  const all = shiftPlans(brief, progress, shiftResources(studio, brief.hours));
  assert.ok(all.some(plan => plan.accept && plan.mode === 'dev'));
  const choices = finalShiftChoices(brief, all);
  assert.deepEqual(choices.map(plan => [plan.accept, plan.mode]), [[true, 'both']]);
  assert.deepEqual(finalShiftChoices(brief, all.filter(plan => !plan.accept)).map(plan => [plan.accept, plan.mode]), [[false, 'both']]);
  const incomplete = shiftPlans(brief, { ...progress, dev: 2, qa: 1 }, shiftResources(studio, 1));
  assert.ok(incomplete.some(plan => plan.accept && plan.tested < brief.required));
  assert.ok(finalShiftChoices(brief, incomplete).some(plan => !plan.accept));
  const tradeoff = finalShiftChoices(brief, [
    { accept: true, express: false, dev: 2, qa: 1 },
    { accept: true, express: false, dev: 1, qa: 2 },
    { accept: true, express: true, dev: 0, qa: 1 },
  ]);
  assert.equal(tradeoff.length, 3);
});

test('Ожидающие заказы теряют смены по календарю, выбранный срок подписанного ТЗ сохраняется', () => {
  const first = finish(signBrief(pair(), 'fair'));
  assert.deepEqual(first.knownOffers, ['museum', 'festival']);
  assert.deepEqual(['museum', 'festival'].map(id => orderShiftsLeft(first, id)), [4, 5]);
  const museum = signBrief(first, 'museum', { deadline: 3 });
  assert.equal(signBrief(museum, 'festival'), museum);
  assert.equal(declineOrder(museum, 'museum'), museum);
  const pending = startStudioShift(museum, recommend(museum).id, 1000);
  assert.equal(orderShiftsLeft(pending, 'festival'), 5);
  const restored = restoreStudio(JSON.parse(JSON.stringify(pending)));
  const second = settleStudioShift(restored, 1000 + shiftDuration);
  assert.equal(orderShiftsLeft(second, 'festival'), 4);
  assert.equal(second.active.brief.deadline, 3);
  const next = finish(second);
  assert.equal(orderShiftsLeft(next, 'festival'), 2);
  assert.equal(signBrief(next, 'festival', { deadline: 3 }), next);
  assert.equal(signBrief(next, 'festival', { deadline: 2 }).active.brief.deadline, 2);
  assert.equal(signBrief(next, 'festival', { deadline: 1 }).active.brief.deadline, 1);
  assert.deepEqual(inboxOffers(next).map(project => project.id), ['festival', 'rail']);
  assert.equal(orderShiftsLeft(next, 'rail'), 2);
});

test('Заявки принимают срок от одной смены до верхней границы заказа и календаря', () => {
  for (const project of clientOffers) {
    const max = project.urgentRate ? 2 : project.maxDeadline;
    assert.ok(project.urgentRate ? max <= 2 : max >= 3 && max <= 5, project.id);
    for (let available = 0; available <= 6; available += 1) {
      for (let deadline = 0; deadline <= 6; deadline += 1) {
        assert.equal(!!makeBrief(project.id, { deadline }, available),
          deadline >= 1 && deadline <= Math.min(max, available), `${project.id}, срок ${deadline}, остаток ${available}`);
      }
    }
  }
});

test('При сроке до смены 6 оба типа заказов можно сдать в смену 5, а в смену 6 заявки исчезают', () => {
  const first = finish(signBrief(pair(), 'fair'));
  const team = { ...first, day: 5, office: 2, cash: 3000, staff: ['dev', 'senior', 'qa', 'generalist'],
    assigned: ['dev', 'senior', 'qa', 'generalist'], knownOffers: ['museum', 'radio'], orderDeadlines: { museum: 5, radio: 5 } };
  for (const id of team.knownOffers) {
    assert.equal(orderDeadlineShift(team, id), 6);
    const signed = signBrief(team, id, { deadline: 1, hours: 8 });
    const completed = finish(signed);
    assert.equal(completed.contracts.at(-1).day, 5);
    assert.equal(completed.contracts.at(-1).result.requiredMet, true);
    const expired = { ...team, day: 6 };
    assert.ok(!orderCatalog(expired).some(({ project }) => project.id === id));
    assert.equal(signBrief(expired, id, { deadline: 1 }), expired);
  }
});

test('Просроченная заявка заменяется новой, срочные и старые сохранения соблюдают календарь', () => {
  const first = finish(signBrief(pair(), 'fair'));
  const late = finish(signBrief(first, 'festival', { deadline: 5, hours: 1 }));
  const ids = studio => inboxOffers(studio).map(project => project.id);
  assert.equal(orderShiftsLeft(late, 'museum'), 0);
  assert.equal(signBrief(late, 'museum'), late);
  assert.deepEqual(ids(late), ['rail', 'garden']);
  assert.equal(orderShiftsLeft(late, 'rail'), 2);
  for (const [id, window] of [['rail', 2], ['garden', 3]]) {
    const deadline = orderDeadlineShift(late, id);
    assert.equal(deadline, late.day + window);
    assert.equal(orderShiftsLeft({ ...late, day: deadline - 1 }, id), 1);
    assert.equal(orderShiftsLeft({ ...late, day: deadline }, id), 0);
  }
  const railLastDay = { ...late, day: orderDeadlineShift(late, 'rail') - 1 };
  assert.equal(signBrief(railLastDay, 'rail', { deadline: 2 }), railLastDay);
  const rail = signBrief(railLastDay, 'rail').active.brief;
  assert.deepEqual([rail.deadline, rail.fixedDeadline], [1, true]);
  assert.equal(orderShiftsLeft(late, 'fair'), Infinity);
  assert.equal(orderShiftsLeft(late, 'demo'), Infinity);

  const previousSave = { ...late, orderDeadlines: undefined, knownOffers: ['museum', 'festival', 'rail'], declinedOrders: ['museum'] };
  const updated = restoreStudio(previousSave);
  assert.deepEqual(ids(updated), ['rail', 'garden']);
  assert.equal(updated.orderDeadlines.rail, late.day + 1);
  assert.deepEqual(restoreStudio(updated).orderDeadlines, updated.orderDeadlines);
});

test('Отказ сохраняется, освобождает список и оставляет путь к демо', () => {
  let studio = finish(signBrief(pair(), 'fair'));
  const cash = studio.cash;
  const garageOrders = clientOffers.filter(project => !project.minOffice);
  for (const { id } of garageOrders) {
    assert.ok(inboxOffers(studio).some(project => project.id === id));
    const declined = declineOrder(studio, id);
    studio = restoreStudio(JSON.parse(JSON.stringify(declined)));
    assert.ok(!inboxOffers(studio).some(project => project.id === id));
    assert.equal(signBrief(studio, id), studio);
  }
  assert.deepEqual(studio.declinedOrders, garageOrders.map(project => project.id));
  assert.equal(studio.cash, cash);
  assert.deepEqual(offers(studio).map(project => project.id), ['demo']);
  assert.equal(declineOrder(studio, 'demo'), studio);
  assert.equal(signBrief(studio, 'demo').active.brief.id, 'demo');
});

test('Первые шесть заявок окупаются в мастерской, подписанная оплата сохраняется', () => {
  const studio = hire({ ...pair(), office: 1, cash: 2000 }, 'generalist');
  const profits = clientOffers.slice(0, 6).map(({ id }) => {
    const brief = makeBrief(id);
    const { result } = forecastProject(brief, initialProgress(brief, studio.cash), studio);
    assert.ok(result.requiredMet, id);
    return result.cash - studio.cash;
  });
  assert.deepEqual(profits, [228, 438, 384, 397, 702, 518]);

  const museum = signBrief(finish(signBrief(pair(), 'fair')), 'museum');
  const previous = { ...museum, active: { ...museum.active, brief: { ...museum.active.brief, payment: 760 } } };
  assert.equal(finish(restoreStudio(previous)).contracts.at(-1).result.payment, 760);
});

test('Заказы на тестирование и срочную разработку требуют разных составов команды', () => {
  const testing = { ...start(), office: 1, bench: true, staff: ['qa', 'qa-extra', 'generalist'], assigned: ['qa', 'qa-extra', 'generalist'] };
  const development = { ...start(), office: 1, staff: ['senior', 'dev', 'qa'], assigned: ['senior', 'dev', 'qa'] };
  const profiles = [
    ['guide-qa', 0, 11, 0, 1040],
    ['shop-qa', 0, 10, 0, 840],
    ['tournament-qa', 0, 12, 500, 1500],
    ['save-patch', 25, 1, 730, 1700],
    ['matchmaking-module', 25, 1.8, 740, 1730],
    ['map-converter', 24, 1.6, 610, 1490],
  ];
  for (const [id, dev, qa, urgencyBonus, payout] of profiles) {
    const brief = makeBrief(id);
    const progress = initialProgress(brief, 2500);
    const team = dev ? development : testing;
    const hours = projectHours(brief, progress, shiftResources(team, brief.hours));
    assert.deepEqual([hours.dev.required, hours.qa.required, brief.urgencyBonus, brief.clientBuild], [dev, qa, urgencyBonus, !dev], id);
    const forecast = forecastProject(brief, progress, team);
    assert.deepEqual([forecast.result.requiredMet, forecast.result.payment], [true, payout], id);
    assert.ok(forecast.result.cash > progress.cash, id);
    assert.equal(forecastProject(brief, progress, dev ? testing : development).result.requiredMet, false, id);

    const largestScope = clientOffers.find(project => project.id === id).scope.at(-1);
    const largest = makeBrief(id, { required: largestScope, hours: 8 });
    const highest = forecastProject(largest, initialProgress(largest, 2500), team);
    assert.deepEqual([highest.result.requiredMet, highest.result.payment], [true, largest.payment], id);
  }
});

test('Срочные заказы дают выбор из 1 и 2 смен и платят надбавку после приёмки', () => {
  for (const project of clientOffers.filter(project => project.urgentRate)) {
    const { id, price, urgentRate } = project;
    assert.equal(maxProjectDeadline(project), 2);
    assert.equal(maxProjectDeadline({ ...project, maxDeadline: 1 }), 1);
    const short = makeBrief(id, { deadline: 1 });
    const long = makeBrief(id, { deadline: 2 });
    assert.deepEqual([short.deadline, long.deadline, long.fixedDeadline, long.urgencyBonus], [1, 2, false, roundToTen((price + urgentRate) * long.required / 1.5) - roundToTen(price * long.required / 1.5)], id);
    assert.deepEqual([makeBrief(id, {}, 1).deadline, makeBrief(id, {}, 1).fixedDeadline], [1, true], id);
    assert.equal(makeBrief(id, { deadline: 3 }), null, id);
    assert.equal(makeBrief(id, {}, 0), null, id);
  }
  const rail = makeBrief('rail');
  const testers = { ...start(), office: 1, staff: ['qa', 'qa-extra', 'generalist'], assigned: ['qa', 'qa-extra', 'generalist'] };
  const access = initialProgress(rail, 1250);
  assert.deepEqual([access.dev, access.qa, rail.clientBuild, rail.deadline, rail.fixedDeadline], [5, 0, true, 2, false]);
  const railForecast = forecastProject(rail, access, testers);
  assert.ok(railForecast.route[0].action.qa > 0);
  assert.ok(railForecast.route.every(({ action }) => action.dev === 0));
  assert.deepEqual([railForecast.route.length, railForecast.result.ready, railForecast.result.payment, rail.urgencyBonus], [2, 5, 1150, 250]);
  const radio = makeBrief('radio');
  const developers = { ...start(), staff: ['senior', 'qa'], assigned: ['senior', 'qa'] };
  const component = forecastProject(radio, initialProgress(radio, 1250), developers);
  assert.equal(radio.deadline, 2);
  assert.ok(component.route.every(({ action }) => action.qa === 0));
  assert.deepEqual([component.route.at(-1).action.accept, component.result.ready, component.result.payment, radio.urgencyBonus],
    [true, 4, 1330, 640]);
  for (const urgent of [rail, radio]) {
    const weak = forecastProject(urgent, initialProgress(urgent, 1250), pair());
    assert.deepEqual([weak.result.requiredMet, weak.result.payment], [false, 0]);
    assert.ok(urgent.urgencyBonus > 0);
  }
  assert.equal(makeBrief('harbor', { deadline: 5 }).deadline, 5);
  assert.equal(makeBrief('harbor', { deadline: 6 }), null);
  assert.equal(makeBrief('garden', { deadline: 1 }).deadline, 1);
  assert.equal(makeBrief('radio', { required: 6 }).payment, 2000);
});

test('Прогноз и расчёт досрочной сдачи останавливаются сразу и платят один раз', () => {
  const team = hire(hire(start(), 'dev'), 'generalist');
  const signed = signBrief(team, 'fair', { hours: 5 });
  const saved = startStudioShift(signed, recommend(signed).id, 1000);
  assert.equal(saved.cash, 715);
  const restored = restoreStudio(JSON.parse(JSON.stringify(saved)));
  const now = 1000 + shiftDuration;
  const completed = settleStudioShift(restored, now);
  assert.equal(settleStudioShift(completed, now), completed);
  assert.equal(completed.cash, 1255);
  assert.deepEqual([completed.contracts[0].result.early, completed.contracts[0].result.shiftsUsed, completed.active], [true, 1, null]);
  assert.equal(completed.cashHistory.filter(entry => entry.amount === 540).length, 1);
  const forecast = forecastStudio(signed);
  assert.equal(forecast.result.cash, completed.cash);
  assert.equal(forecast.route.length, 1);
  assert.equal(forecast.route[0].child.branches.length, 0);
  assert.ok(signBrief({ ...completed, reportDue: false }, 'museum').active);
  const bankrupt = runStudioShift({ ...signed, cash: 0 }, recommend(signed).id);
  assert.equal(bankrupt.ending.id, 'bankrupt');
});

test('Универсал выгоден на небольшом смешанном заказе, профильная пара на крупном', () => {
  const specialists = pair();
  const flexible = hire(start(), 'generalist');
  const hybrid = hire(hire(start(), 'dev'), 'generalist');
  const senior = { ...start(), staff: ['senior', 'qa'], assigned: ['senior', 'qa'] };
  const cost = (id, studio, hours) => {
    const brief = makeBrief(id, { hours });
    const { route, result } = forecastProject(brief, initialProgress(brief, 1250), studio);
    return [result.requiredMet, route.length, route.reduce((sum, { action }) => sum + action.cost, 0)];
  };
  assert.deepEqual(cost('garden', flexible), [true, 2, 340]);
  assert.deepEqual(cost('garden', specialists), [true, 3, 519]);
  assert.deepEqual(cost('garden', hybrid), [true, 2, 570]);
  assert.deepEqual(cost('harbor', specialists), [true, 4, 784]);
  assert.deepEqual(cost('harbor', flexible), [false, 4, 680]);
  assert.deepEqual(cost('harbor', hybrid), [true, 3, 924]);
  assert.deepEqual(cost('fair', hybrid, 3), [true, 2, 342]);
  assert.deepEqual(cost('fair', hybrid, 5), [true, 1, 285]);
  assert.deepEqual(cost('harbor', senior, 4), [true, 4, 984]);
  assert.deepEqual(cost('harbor', senior, 5), [true, 4, 1172]);
});

test('События имеют 54 сюжета, редкие группы и сохраняемый одноразовый эффект', () => {
  const counts = Object.groupBy(studioEvents, event => event.group);
  assert.deepEqual(Object.fromEntries(Object.entries(counts).map(([group, list]) => [group, list.length])),
    { income: 17, loss: 17, jackpot: 5, absurd: 5, choice: 10 });
  assert.equal(new Set(studioEvents.map(event => event.id)).size, 54);
  for (const events of [counts.income, counts.loss]) {
    const amounts = events.filter(event => !event.minTier).map(event => Math.abs(event.amount));
    const small = amount => amount >= 50 && amount <= 70;
    const standard = amount => amount >= 100 && amount <= 150;
    assert.ok(amounts.some(small) && amounts.some(standard));
    assert.ok(amounts.every(amount => amount % 10 === 0 && (small(amount) || standard(amount))));
  }
  assert.deepEqual(Object.fromEntries(counts.jackpot.map(({ id, amount }) => [id, amount])),
    { jam: 5000, grant: 8000, 'museum-prize': 2000, bundle: 2250, sponsor: 2500 });
  for (const [id, amount] of [['jam', 5000], ['grant', 8000]]) {
    const before = { ...start(), signal: { id, day: 1 } };
    const rewarded = activateEvent(before);
    assert.equal(rewarded.cash, before.cash + amount);
    assert.equal(rewarded.cashHistory.at(-1).amount, amount);
    assert.equal(activateEvent(rewarded), rewarded);
  }
  const rng = randomFor(23);
  const sample = Array.from({ length: 20_000 }, () => pickStudioEvent(rng, [], { staff: ['dev'] }));
  const fraction = group => sample.filter(event => event.group === group).length / sample.length;
  assert.ok(fraction('absurd') >= .01 && fraction('absurd') <= .02);
  assert.ok(fraction('jackpot') > .025 && fraction('jackpot') < .045);
  let studio = signBrief(pair(), 'fair');
  studio = { ...runStudioShift(studio, recommend(studio).id), day: 2, seats: ['dev', 'qa'] };
  const started = startStudioShift(studio, recommend(studio).id, 0);
  const replay = restoreStudio(JSON.parse(JSON.stringify(started)));
  assert.deepEqual(replay.signal, started.signal);
  assert.ok(started.signal);
  const sealed = { ...started, signal: { id: 'open-day', day: 2 } };
  const accepted = activateEvent(sealed);
  assert.equal(accepted.cash, started.cash);
  assert.equal(activateEvent(accepted), accepted);
  const done = settleStudioShift(accepted, shiftDuration);
  assert.ok(done.cash > started.pending.report.cash);
  assert.equal(done.cashHistory.at(-1).title, 'День открытых дверей');
  const ordinaryLoss = activateEvent({ ...done, signal: { id: 'bank-fee', day: 2 } });
  assert.ok(ordinaryLoss.cash < done.cash);
  const loss = activateEvent({ ...done, signal: { id: 'balloon', day: 2 } });
  assert.deepEqual(loss.seats, ['dev', null]);
  const catastrophe = activateEvent({ ...done, signal: { id: 'meteor', day: 2 } });
  assert.equal(catastrophe.ending.id, 'disaster');
  const missed = settleStudioShift(sealed, shiftDuration);
  assert.equal(missed.signal.id, 'open-day');
  const next = signBrief({ ...missed, reportDue: false }, 'museum');
  assert.equal(startStudioShift(next, recommend(next).id, 40_000).signal, null);
});

test('С ростом студии меняются суммы и сюжеты, а выпавшая сумма переживает переезд и загрузку', () => {
  const only = (id, studio) => pickStudioEvent(() => 0,
    studioEvents.filter(event => event.id !== id).map(event => event.id), studio);
  for (const [id, base] of [['open-day', 120], ['office-utilities', -110]]) {
    assert.deepEqual([0, 1, 2].map(office => only(id, { office }).amount), [base, 2 * base, 4 * base]);
  }
  for (const [id, amount] of [['regional-showcase', 700], ['compatibility-audit', -650]]) {
    assert.notEqual(only(id, {}).id, id);
    assert.deepEqual([only(id, { office: 2 }).id, only(id, { office: 2 }).amount], [id, amount]);
    assert.equal(only(id, { contracts: [{ id: 'demo', result: { requiredMet: true } }] }).id, id);
  }

  const first = signBrief(pair(), 'fair');
  const second = runStudioShift(first, recommend(first).id);
  const pending = startStudioShift({ ...second, office: 2, seed: 10 }, recommend(second).id, 1000);
  assert.deepEqual(pending.signal, { id: 'open-day', amount: 480, day: 2 });
  const saved = restoreStudio(JSON.parse(JSON.stringify(activateEvent(pending))));
  const done = settleStudioShift(saved, 1000 + shiftDuration);
  assert.equal(done.eventReceipt.amount, 480);
  assert.equal(done.cash, pending.pending.report.cash + 480);
  assert.equal(done.cashHistory.filter(entry => entry.amount === 480).length, 1);
});

test('Маршруты в новом офисе обходят мебель и границы помещения', () => {
  for (const level of [1, 2, 3]) {
    const route = studioWalkRoute(level, [.12, -1.77], [4.15, 2.92], true);
    assert.ok(route.length >= 2);
    const furniture = officeObstacles('studio', level, { studioCampaign: true, bench: true });
    for (let leg = 1; leg < route.length; leg += 1) {
      for (let i = 1; i <= 30; i += 1) {
        const [x, z] = route[leg - 1].map((value, axis) => value + (route[leg][axis] - value) * i / 30);
        assert.ok(x >= -4.43 && z >= -3.12 && z <= 3.19);
        assert.ok(furniture.every(([a, b, w, d]) => Math.abs(x - a) > w / 2 || Math.abs(z - b) > d / 2));
      }
    }
    const boardX = level === 1 ? -1.15 : -.25;
    const nearBoard = studioWalkRoute(level, [.12, -1.77], [boardX, -3.12]);
    assert.ok(nearBoard.at(-1)[1] >= -2.705);
    const nearWindow = studioWalkRoute(level, [.12, -1.77], [-4.26, -.5]);
    assert.ok(nearWindow.at(-1)[0] >= -3.8);
  }
});

test('Сейф и сервер стоят в разных местах и остаются раздельными на экране', () => {
  const [safe, server] = [studioSafe, studioServer];
  assert.ok(safe[0] + safe[2] / 2 < server[0] - server[2] / 2);
  const projectedX = ([x, z, width, depth], edge) => .83 * (x + edge * width / 2) - .56 * (z - edge * depth / 2);
  assert.ok(projectedX(safe, 1) < projectedX(server, -1));
  const space = studioFurniture(1, false);
  const occupied = server.slice(0, 2);
  assert.ok(canPlaceFurniture(1, space, {}, 'safe', occupied));
  assert.ok(!canPlaceFurniture(1, space, {}, 'safe', [-3.12, 1.94]));
  const studio = { ...start(), contracts: [{ id: 'fair' }], furniture: { 0: { safe: occupied } } };
  const installed = invest(studio, 'bench');
  assert.ok(installed.bench);
  assert.deepEqual(installed.furniture[0].safe, occupied);
  assert.ok(canPlaceFurniture(1, studioFurniture(1, true), installed.furniture[0], 'server', installed.furniture[0].server));
});

test('Стол можно поставить у соседнего стола и перенести через мебель на свободное место', () => {
  const items = studioFurniture(3, false);
  const layout = { desk0: [-3.55, 2.25], desk2: [-2.42, -.55], desk3: [.5, 2.24], laptop: [1.94, -.02] };
  const free = [-.45, -.55], touching = [-.57, -.55], farSide = [5.85, -.55];
  assert.ok(canPlaceFurniture(3, items, layout, 'desk1', free));
  assert.ok(canPlaceFurniture(3, items, layout, 'desk1', touching));
  assert.ok(!canPlaceFurniture(3, items, layout, 'desk1', [-.58, -.55]));

  const stopped = dragFurniture(3, items, layout, 'desk1', farSide, [2.60, -.55]);
  assert.ok(stopped.blocked);
  assert.ok(stopped.position[0] > 2.60 && stopped.position[0] < farSide[0]);
  assert.ok(canPlaceFurniture(3, items, layout, 'desk1', stopped.position));
  assert.deepEqual(dragFurniture(3, items, layout, 'desk1', stopped.position, free), { position: free, blocked: false });

  const edge = dragFurniture(3, items, layout, 'desk1', free, layout.desk2);
  assert.ok(edge.blocked);
  assert.ok(Math.abs(edge.position[0] - touching[0]) < 1e-6);
  assert.ok(canPlaceFurniture(3, items, layout, 'desk1', edge.position));
});

test('Стол останавливается у дивана по краю видимой карточки', () => {
  const items = studioFurniture(3, false);
  const layout = { sofa: [-3.92, .02], desk0: [-3.54, 2.31] };
  const aboveSofa = [-3.15, -2.25], overlap = [-3.15, -1.59];
  assert.ok(!canPlaceFurniture(3, items, layout, 'desk2', overlap));
  const edge = dragFurniture(3, items, layout, 'desk2', aboveSofa, overlap);
  assert.ok(edge.blocked && canPlaceFurniture(3, items, layout, 'desk2', edge.position));
  assert.ok(Math.abs(edge.position[1] + 2.13) < .02);
  const restored = dragFurniture(3, items, layout, 'desk2', overlap, [-3.25, -1.59]);
  assert.ok(restored.blocked && canPlaceFurniture(3, items, layout, 'desk2', restored.position));
});

test('Островная почта открывает новые доставки и рифы после разработки блоков', () => {
  const first = Array.from({ length: 6 }).reduce(game => sailPostalGame(game, 'right'), newPostalGame(1));
  assert.equal(first.status, 'won');
  const second = Array.from({ length: 3 }).reduce(game => sailPostalGame(game, 'right'), newPostalGame(2));
  assert.equal(second.destinations.length, 2);
  assert.deepEqual(second.position, [3, 3]);
  assert.equal(second.turns, 3);
  assert.equal(second.bumped, true);
  const delivered = ['up', 'right', 'right', 'right', 'right', 'down']
    .reduce(sailPostalGame, second);
  assert.equal(delivered.delivered, 1);
  assert.equal(delivered.loaded, false);
  assert.equal(delivered.status, 'sailing');
});

test('Отчёт показывает записанный ход и его развилку к другим вариантам', () => {
  const studio = signBrief(pair(), 'fair', { required: 6 });
  const choices = shiftPlans(studio.active.brief, studio.active.progress, shiftResources(studio, studio.active.brief.hours));
  const choice = choices.find(plan => plan.id !== recommend(studio).id && plan.qa === 0);
  const next = settleStudioShift(startStudioShift(studio, choice.id, 0), shiftDuration);
  const report = next.reports[0];
  const { plans, played } = shiftAnalysis(report);
  assert.deepEqual(plans.map(plan => plan.id).sort(), report.optionIds.toSorted());
  assert.equal(played.id, choice.id);
  const graph = simplexView(plans, played);
  assert.match(graph, /Сыгранный план/);
  assert.equal((graph.match(/class="reference"/g) ?? []).length, 1);
  assert.doesNotMatch(graph, /<select/);
  const tree = bellmanView(projectBaseline(next, projectHistory(next)[0]), 'played:1');
  assert.match(tree, /data-value="played:1" aria-pressed="true"/);
  assert.match(tree, /Прогноз к сроку/);
});

test('Профиль героя восстанавливает повреждённое поле и сохраняет старые кампании', () => {
  const appearance = { name: '  Лёва <К>-Север  ', gender: 'male', hairstyle: 'bob', hair: '#a35437', skin: '#915e46', shirt: '#56749d' };
  const saved = newStudio('misha', 16, appearance);
  const old = { ...pair(), day: 4, cash: 541, reports: [], office: 1 };
  for (const [director, name, hairstyle] of [['misha', 'Миша', 'short'], ['lera', 'Лера', 'bun']]) {
    const restored = restoreStudio({ ...old, director });
    assert.equal(restored.cash, 541);
    assert.deepEqual(restored.staff, ['dev', 'qa']);
    assert.equal(restored.day, 4);
    assert.equal(resolveHero(restored.director, restored.profile).name, name);
    assert.equal(resolveHero(restored.director, restored.profile).hairstyle, hairstyle);
  }
  const restored = restoreStudio({ ...saved, profile: { ...appearance, hair: 'red; invalid' } });
  const { hair, trousers } = resolveHero('misha');
  assert.deepEqual(restored.profile, { ...appearance, name: 'Лёва <К>-Север', hair, trousers });
  const updated = newStudio('misha', 16, { ...appearance, hairstyle: 'long', hair: '#75caff', trousers: '#754054' });
  assert.deepEqual(restoreStudio(updated).profile, updated.profile);
  assert.ok(heroNameError(' '.repeat(21)));
  assert.ok(heroNameError('я'.repeat(21)));
  assert.equal(heroNameError('я'.repeat(20)), '');
});

test('Единый список заказов различает просмотр и подпись и сохраняет отказы', () => {
  const ids = list => list.map(({ project }) => project.id);
  let studio = pair();
  assert.deepEqual(ids(orderCatalog(studio)), ['fair']);
  studio = signBrief(studio, 'fair');
  assert.deepEqual(orderCatalog({ ...studio, signal: { id: 'shelf', day: 2 } }), []);
  studio = finish(studio);
  assert.deepEqual(ids(orderCatalog(studio)), ['museum', 'festival']);
  const working = signBrief(studio, 'museum');
  const before = JSON.stringify(working);
  const proposal = orderCatalog(working).find(({ project }) => project.id === 'festival');
  assert.equal(proposal.canSign, false);
  assert.equal(proposal.canDecline, true);
  assert.equal(signBrief(working, 'festival'), working);
  assert.equal(JSON.stringify(working), before);
  studio = restoreStudio(declineOrder(working, 'festival'));
  assert.ok(!ids(orderCatalog(studio)).includes('festival'));
  studio = { ...studio, contracts: [...studio.contracts, { id: 'rail' }, { id: 'radio' }] };
  const demo = orderCatalog(studio).find(({ project }) => project.id === 'demo');
  assert.equal(demo.canSign, false);
  assert.equal(demo.canDecline, false);
  studio = { ...studio, active: null, contracts: [...studio.contracts, { id: 'demo' }] };
  assert.deepEqual(ids(orderCatalog(studio)), ['independent', 'publisher']);
});

test('Пауза для титула не продлевает смену, активированное событие применяется один раз', () => {
  let studio = finish(signBrief(pair(), 'fair'));
  studio = signBrief({ ...studio, day: 4, seed: 5 }, 'museum');
  const working = startStudioShift(studio, recommend(studio).id, 1100);
  assert.ok(working.signal && working.pending);
  const queued = activateEvent(working);
  assert.equal(activateEvent(queued), queued);
  assert.equal(settleStudioShift(queued, 1100 + shiftDuration - 1), queued);
  const settled = settleStudioShift(restoreStudio(queued), 1100 + shiftDuration * 2);
  assert.equal(settled.day, studio.day + 1);
  assert.equal(settled.reports.length, studio.reports.length + 1);
  assert.equal(settled.eventReceipt.id, working.signal.id);
  assert.equal(settleStudioShift(settled, 40000), settled);
});

test('Три сценария смены учитывают свободные места и текущую расстановку', () => {
  const crew = ['dev', null, 'qa', 'generalist'].map(id => id ? { id } : null);
  const state = { level: 3, upgraded: true, deskCrew: crew,
    furniture: { desk0: [-1.57, -.56], desk2: [3.80, 2.48] } };
  const scenes = [1, 2, 3, 4].map(day => studioCrewScene(day, state));
  assert.deepEqual(scenes.map(({ scenario }) => scenario), ['meeting', 'monitor', 'board', 'meeting']);
  for (const { crew: cast } of scenes) {
    assert.deepEqual(cast.map(member => member.worker), [0, 1, 3, 4]);
    assert.ok(cast[0].route.distance > 0);
    assert.equal(cast[1].route.distance, 0);
    assert.equal(cast[1].occupied, false);
    assert.deepEqual(cast[0].route.path[0], cast[0].position);
    assert.ok(cast[0].route.path[0][0] > -1.7);
  }
  assert.ok(scenes[1].crew[2].guest);
  assert.notDeepEqual(scenes[0].crew[0].route.path.at(-1), scenes[2].crew[0].route.path.at(-1));
  assert.ok(studioCrewScene(2, { level: 1, deskCrew: [{ id: 'qa' }, null] }).crew[0].route.distance > 0);
});

test('Окно и горшок доступны разными маршрутами во всех офисах', () => {
  for (const level of [1, 2, 3]) {
    const origin = stationPosition('board');
    const window = stationPosition('window-view'), flower = stationPosition('flower');
    assert.notDeepEqual(window, flower);
    assert.deepEqual(studioWalkRoute(level, origin, window, true).at(-1), window);
    assert.deepEqual(studioWalkRoute(level, origin, flower, true).at(-1), flower);
  }
});

test('При перезапуске вся команда обходит переставленную мебель на пути к окну', () => {
  for (const level of [1, 2, 3]) {
    const state = { level, upgraded: true, deskCrew: Array(level + 1).fill({}), furniture: { plant1: [-.4, -2.05] } };
    const poses = [];
    poses[2] = { position: stationPosition('board') };
    for (const { worker, position } of studioCrewScene(1, state).crew) poses[worker] = { position, sitting: true };
    const runners = studioExitRoutes(state, poses);
    assert.equal(runners.length, level + 2);
    for (const { worker, route, lane } of runners) {
      assert.deepEqual(route.path[0], poses[worker].position);
      assert.deepEqual(route.path.at(-1), [-3.61, lane]);
      assert.ok(lane - .24 > -1.11 && lane + .24 < .14);
      for (const [i, [x, z]] of route.path.slice(1).entries()) {
        const [a, b] = route.path[i];
        for (let t = 0; t <= 1; t += .02) {
          assert.ok(Math.abs(a + (x - a) * t + .4) >= .44 || Math.abs(b + (z - b) * t + 2.05) >= .44);
        }
      }
    }
  }
});

test('Мебель между окном и героем блокирует осмотр даже при свободной точке подхода', () => {
  const window = stationPosition('window-view');
  const flower = stationPosition('flower');
  for (const level of [1, 2, 3]) {
    const obstruction = [-4.17, window[1]];
    const movedAside = [-4.17, -1.35];
    assert.ok(canPlaceFurniture(level, studioFurniture(level, true), {}, 'plant0', obstruction));
    const blocked = { plant0: obstruction };
    assert.deepEqual(studioWalkRoute(level, stationPosition('board'), window, true, blocked).at(-1), window);
    assert.equal(officeActivityPoint(level, true, blocked, 'window-view'), null);
    assert.deepEqual(officeActivityPoint(level, true, blocked, 'flower'), flower);
    assert.deepEqual(officeActivityPoint(level, true, { plant0: movedAside }, 'window-view'), window);
  }
});

test('Цветок растёт после каждого третьего полива до пятой стадии', () => {
  let studio = start();
  const cash = studio.cash;
  assert.deepEqual(flowerGrowth(studio), { stage: 0, remaining: 3 });
  assert.equal(waterFlower(studio, 1_000), studio);
  const stages = [];
  for (let day = 1; day <= 13; day += 1) {
    const pending = { endsAt: 11_000, duration: shiftDuration };
    studio = { ...studio, day, pending };
    assert.equal(waterFlower(studio, pending.endsAt), studio);
    studio = waterFlower(studio, 1_000);
    assert.equal(waterFlower(studio, 2_000), studio);
    assert.equal(studio.cash, cash);
    studio = restoreStudio(JSON.parse(JSON.stringify(studio)));
    stages.push(flowerGrowth(studio).stage);
  }
  assert.deepEqual(stages, [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4]);
  assert.equal(studio.flowerWaterings, 12);
  assert.deepEqual(flowerGrowth(studio), { stage: 4, remaining: 0 });
});

test('Из старого сохранения засчитывается последний известный полив', () => {
  const legacy = start();
  delete legacy.flowerWaterings;
  assert.equal(restoreStudio(legacy).flowerWaterings, 0);
  const restored = restoreStudio({ ...legacy, wateredShift: 2, day: 2, pending: { endsAt: 11_000, duration: shiftDuration } });
  assert.deepEqual(flowerGrowth(restored), { stage: 0, remaining: 2 });
  assert.equal(waterFlower(restored, 1_000), restored);
});

test('Разбор почтового маршрута использует карту, столкновения и последний допустимый ход', () => {
  const blocks = [1, 2, 4, 7, 10, 14, 19, 25];
  assert.deepEqual(blocks.map(count => shortestPostalRoute(newPostalGame(count))), [6, 24, 39, 49, 60, 70, 84, 95]);
  const first = newPostalGame(1);
  const sail = (game, moves) => moves.reduce(sailPostalGame, game);
  const direct = sail({ ...first, limit: 6 }, Array(6).fill('right'));
  assert.equal(direct.status, 'won');
  assert.deepEqual(postalAnalysis(direct), { minimum: 6, excess: 0, collisions: 0, detours: 0 });
  const slower = sail(first, ['left', ...Array(7).fill('right')]);
  assert.deepEqual(postalAnalysis(slower), { minimum: 6, excess: 2, collisions: 0, detours: 2 });
  const boundary = sail(first, ['left', 'left', ...Array(7).fill('right')]);
  assert.deepEqual(postalAnalysis(boundary), { minimum: 6, excess: 3, collisions: 1, detours: 2 });
  const reef = sail(newPostalGame(2), ['right', 'right', 'right']);
  assert.ok(reef.bumped);
  assert.equal(reef.collisions, 1);
  const lost = sail(first, Array(10).fill('left'));
  assert.equal(lost.status, 'lost');
  assert.deepEqual(postalAnalysis(lost), { minimum: 6, excess: null, collisions: 9, detours: null });
  assert.equal(postalAnalysis(restartPostalGame(lost)), null);
  assert.deepEqual([1, 2, 5, 11, 21].map(postalMoves), ['1 ход', '2 хода', '5 ходов', '11 ходов', '21 ход']);
});

test('Достижения учитывают только совершённые действия и все финалы студии', () => {
  const state = newStudio('lera');
  assert.deepEqual(studioAwards({ ...state, pending: { ending: { id: 'bankrupt' } },
    eventPending: { id: 'jam' }, deferred: [{ action: 'hire', id: 'analyst' }] }), []);
  assert.deepEqual(studioAwards({ ...state, analyzedProjects: ['fair'], office: 2 }), ['analyst', 'workshop', 'studio']);
  for (const id of ['independent', 'publisher', 'ruby-games', 'delayed', 'awaits-build', 'bankrupt']) {
    assert.deepEqual(studioAwards({ ...state, ending: { id } }), [id, 'first']);
  }
  for (const event of studioEvents) {
    const next = activateEvent({ ...state, staff: ['dev'], signal: { id: event.id, day: 1 } });
    const expected = ['jackpot', 'absurd'].includes(event.group) ? [event.id] : [];
    if (event.effect === 'end') expected.push('first');
    assert.deepEqual(studioAwards(next), expected);
  }
});

test('Штаб-квартира расширяется до 60 мест без пересадки людей между помещениями', () => {
  let state = restoreStudio({ ...newStudio('misha'), office: 4, contracts: [{ id: 'fair' }],
    phase: 'office', cash: extraDesk.price * 10, bench: true, extraDesk: true });
  const people = crewCandidates(state).filter(worker => worker.unlock === 1).map(worker => worker.id);
  state = people.slice(0, 50).reduce(hire, state);
  assert.equal(state.staff.length, 50);
  assert.equal(hire(state, people[50]), state);
  assert.equal(invest(state, 'extra-desk-10'), state);
  const poor = { ...state, cash: extraDesk.price - 1 };
  assert.equal(invest(poor, 'extra-desk-0'), poor);
  for (const room of [9, 0, 4, 1, 7, 6, 8, 2, 5, 3]) {
    const id = 'extra-desk-' + room;
    state = invest(state, id);
    assert.equal(invest(state, id), state);
    assert.equal(officeRooms(state).length, 10);
    const { start, desks } = officeRooms(state)[room];
    assert.equal(desks, 6);
    assert.equal(state.seats[start + 5], null);
    const positions = state.furniture[room ? '4-' + room : 4];
    const items = studioFurniture(6, room === 0, desks);
    assert.ok(canPlaceFurniture(6, items, positions, 'desk5', positions.desk5));
    state = hire(state, people[50 + room]);
  }
  state = restoreStudio(JSON.parse(JSON.stringify(state)));
  assert.equal(state.cash, 0);
  assert.equal(officeCapacity(state), 60);
  assert.equal(state.staff.length, 60);
  for (const [room, { start }] of officeRooms(state).entries()) {
    assert.deepEqual(state.seats.slice(start, start + 6), [...people.slice(room * 5, room * 5 + 5), people[50 + room]]);
  }
});

test('Дополнительный стол оплачивается после смены и сохраняется', () => {
  const office = { ...pair(), office: 2, cash: 4000 };
  const first = finish(signBrief(office, 'fair'));
  const equipped = invest(first, 'bench');
  assert.equal(equipped.cash, first.cash - bench.price);
  const signed = signBrief(equipped, 'museum');
  const pending = startStudioShift(signed, recommend(signed).id, 1000);
  const queued = deferChange(pending, 'invest', 'extra-desk');
  assert.equal(officeCapacity(queued), 10);
  assert.equal(officeDesks(queued), 4);
  assert.equal(deferChange(queued, 'invest', 'extra-desk').deferred.length, 0);
  const settled = settleStudioShift(queued, 1000 + shiftDuration);
  assert.equal(officeCapacity(settled), 10);
  assert.equal(officeDesks(settled), 5);
  assert.equal(settled.cash, pending.pending.report.cash - extraDesk.price);
  assert.equal(settleStudioShift(settled, 1000 + shiftDuration), settled);
  assert.equal(invest({ ...equipped, cash: extraDesk.price - 1 }, 'extra-desk').extraDesk, false);
  assert.equal(invest(settled, 'extra-desk'), settled);
  const crew = ['generalist', 'senior', 'qa-extra'].reduce(hire, settled);
  const team = restoreStudio(JSON.parse(JSON.stringify(crew)));
  assert.deepEqual(team.seats.slice(0, 5), ['dev', 'qa', 'generalist', 'senior', 'qa-extra']);
  const level = offices[team.office].room;
  const items = studioFurniture(level, true, officeDesks(team));
  assert.ok(canPlaceFurniture(level, items, team.furniture[2], 'desk4', team.furniture[2].desk4));
  const scene = studioCrewScene(team.day, { level, upgraded: true, deskCrew: team.seats,
    furniture: team.furniture[2], workstations: officeDesks(team) });
  assert.equal(scene.crew.find(member => member.seat === 4).occupied, true);
});

test('У больших офисов разные планы помещений без пересечений мебели', () => {
  const largeOffices = offices.slice(2);
  assert.equal(new Set(largeOffices.map(office => office.room)).size, 3);
  for (const [index, office] of largeOffices.entries()) {
    const level = office.room;
    const items = studioFurniture(level, true, 5);
    const positions = studioFurniturePositions(level, items);
    assert.ok(items.some(item => item.id === ['prototype', 'conference', 'reception'][index]));
    assert.ok(studioFloor(level)[2] > studioFloor(level - 1)[2]);
    for (const item of items) {
      assert.ok(canPlaceFurniture(level, items, positions, item.id, positions[item.id] ?? item.bounds.slice(0, 2)), item.id);
    }
  }
});

test('Достижение выдаётся после последнего несрочного заказа без выполнения срочных', () => {
  let team = { ...start(), office: 2, cash: 4000 };
  for (const id of ['dev', 'qa', 'generalist', 'senior']) team = hire(team, id);
  team = invest(finish(signBrief(team, 'fair')), 'bench');
  for (const project of clientOffers) {
    if (project.urgentRate) continue;
    if (project.id === 'shop-qa') break;
    if (project.infra) team = hire(team, 'infra-1');
    if (project.design) team = hire(team, 'design-1');
    team = finish(signBrief(team, project.id, { hours: project.minOffice ? 6 : 5 }));
    assert.equal(team.contracts.at(-1).id, project.id);
    assert.ok(team.contracts.at(-1).result.requiredMet, project.id);
  }

  assert.ok(team.knownOffers.includes('rail') && !inboxOffers(team).some(({ id }) => id === 'rail'));
  assert.ok(!studioAwards(team).includes('all-orders'));
  const failed = finish(signBrief(team, 'shop-qa', { deadline: 1, hours: 1 }));
  assert.equal(failed.contracts.at(-1).result.requiredMet, false);
  assert.ok(!studioAwards(failed).includes('all-orders'));
  const last = signBrief(team, 'shop-qa', { hours: 5 });
  const pending = startStudioShift(last, recommend(last).id, 1000);
  assert.ok(!studioAwards(pending).includes('all-orders'));
  const completed = finish(settleStudioShift(pending, 1000 + shiftDuration));
  assert.equal(completed.contracts.at(-1).id, 'shop-qa');
  assert.ok(completed.contracts.at(-1).result.requiredMet);
  assert.ok(completed.contracts.every(contract => !clientOffers.find(project => project.id === contract.id)?.urgentRate));
  assert.ok(studioAwards(restoreStudio(JSON.parse(JSON.stringify(completed)))).includes('all-orders'));
  const demo = { id: 'demo', result: { requiredMet: true } };
  assert.ok(studioAwards({ ...completed, contracts: [...completed.contracts, demo] }).includes('all-orders'));
  assert.ok(!studioAwards({ ...completed, contracts: [...team.contracts, demo, completed.contracts.at(-1)] }).includes('all-orders'));
});

test('Коллекция скрывает секретные события и условия закрытых концовок', () => {
  assert.equal(catalog.size, 26);
  assert.match(collection({}), /Получено 0 из 26/);
  assert.match(collection({}), /Все заказы выполнены/);
  assert.doesNotMatch(collection({}), /Гусь переманил|Выпустить игру самостоятельно/);
  const html = collection({ goose: 1, independent: 2 });
  assert.match(html, /Получено 2 из 26/);
  assert.match(html, /Гусь переманил/);
  assert.match(html, /Выпустить игру самостоятельно/);
});

test('Секретные достижения за полив, цветение и окно скрыты до получения', () => {
  for (const flowerWaterings of [1, 11]) assert.deepEqual(studioAwards({ ...start(), flowerWaterings }), ['water']);
  assert.deepEqual(studioAwards({ ...start(), flowerWaterings: 12 }), ['water', 'bloom']);
  const hidden = collection({ windowViews: 9 });
  assert.match(hidden, /Получено 0 из 26/);
  assert.doesNotMatch(hidden, /Не забыть полить|Офисный ботаник|А что там на улице/);
  const html = collection({ water: 1, bloom: 2, window: 3, windowViews: 10 });
  assert.match(html, /Получено 3 из 26/);
  assert.match(html, /Выглянуть в окно 10 раз/);
});

test('Ruby Games проходит от релиза до штата из 50 человек, а без инженеров запуск срывается', () => {
  const released = throughDemo();
  const afterRelease = finish(signBrief(released, 'independent'));
  let studio = continueWithPlatform(afterRelease);
  assert.equal(studio.cash, afterRelease.cash + platformFunding);
  assert.equal(continueWithPlatform(studio), studio);
  assert.deepEqual(orderCatalog(studio).map(({ project, canSign }) => [project.id, canSign]), [['ruby-catalog', false]]);

  const staffing = [
    [1, 1, 1, 1, 0], [1, 1, 1, 1, 1], [2, 2, 1, 1, 2], [3, 2, 1, 2, 2], [4, 4, 1, 2, 3],
    [5, 4, 1, 2, 4], [6, 5, 1, 3, 5], [9, 7, 2, 4, 7], [11, 10, 3, 4, 9], [15, 14, 4, 6, 11],
  ];
  for (const [index, project] of platformProjects.entries()) {
    while (studio.office < project.minOffice) {
      const moved = invest(studio, 'office');
      assert.notEqual(moved, studio, project.id);
      studio = moved;
    }
    if (studio.office === 2 && !studio.bench) studio = invest(studio, 'bench');
    for (const [column, skill] of ['dev', 'qa', 'shared', 'design', 'infra'].entries()) {
      while (studio.staff.filter(id => studioWorker(studio, id).skill === skill).length < staffing[index][column]) {
        const [candidate] = hiringGroup(studio, skill).toSorted((left, right) => right.hours * right.rate - left.hours * left.rate);
        assert.ok(candidate, `${project.id}: ${skill}`);
        studio = hire(studio, candidate.id);
      }
    }
    assert.deepEqual(offers(studio).map(({ id }) => id), [project.id]);
    studio = signBrief(studio, project.id);
    if (project.id === 'ruby-launch') {
      const reduced = staffChange(studio, 'fire', studio.staff.at(-1));
      assert.equal(runStudioShift(reduced, recommend(studio).id), reduced);
      let greedy = { ...studio, assigned: studio.assigned.filter(id => studioWorker(studio, id).skill !== 'infra') };
      while (greedy.active) {
        const { brief, progress } = greedy.active;
        const [plan] = availableShiftPlans(brief, progress, shiftResources(greedy, brief.hours), false)
          .toSorted((left, right) => right.qa - left.qa || right.dev - left.dev);
        greedy = runStudioShift(greedy, plan.id);
      }
      assert.equal(greedy.contracts.at(-1).result.requiredMet, false);
      assert.equal(offers(greedy)[0].id, project.id);
      assert.equal(projectHistory(signBrief(greedy, project.id)).filter(({ brief }) => brief.id === project.id).length, 2);
    }
    studio = finish(studio);
    assert.ok(studio.contracts.at(-1).result.requiredMet, project.id);
  }
  assert.equal(studio.staff.length, 50);
  assert.equal(studio.ending.id, 'ruby-games');
  const launch = studio.contracts.at(-1).result;
  assert.equal(launch.complete, launch.ready >= 68 + 16);
  assert.ok(studioAwards(studio).includes('ruby-games'));
  assert.deepEqual(restoreStudio(JSON.parse(JSON.stringify(studio))), studio);
});

test('Серверы занимают стенд, а время специалистов сохраняется после расчёта смены', () => {
  let studio = { ...pair(), office: 1, cash: 3000, contracts: [{ id: 'fair' }],
    knownOffers: ['coop-servers'], orderDeadlines: { 'coop-servers': 4 } };
  studio = ['generalist', 'infra-1', 'infra-13'].reduce(hire, studio);
  studio = signBrief(studio, 'coop-servers', { deadline: 3 });
  const { brief, progress } = studio.active;
  const resources = shiftResources(studio, brief.hours);
  const plans = availableShiftPlans(brief, progress, resources, false);
  const serverPlan = plans.find(plan => plan.support.infra === 10);
  assert.ok(serverPlan);
  assert.ok(plans.some(plan => plan.support.infra === 0 && plan.qa > serverPlan.qa));
  assert.equal(serverPlan.model.serverBench, 5);
  assert.equal(serverPlan.load.reduce((hours, worker) => hours + worker.infra, 0), 10);
  assert.ok(serverPlan.qa * brief.qa + serverPlan.reviewPrep + serverPlan.model.serverBench <= resources.bench);
  const pending = startStudioShift(studio, serverPlan.id, 1000);
  const legacyPlan = pending.pending.report.plan;
  const savedNames = legacyPlan.load.map(row => row.id === 'infra-13' ? { ...row, name: 'Тая (13)' } : row);
  const { plans: legacyPlans, played } = shiftAnalysis({ ...pending.pending.report, plan: { ...legacyPlan, load: savedNames } });
  const oldReport = simplexView(legacyPlans, played);
  assert.match(oldReport, /<td>Тая<\/td>/);
  assert.doesNotMatch(oldReport, /Тая \(13\)/);
  const saved = restoreStudio(JSON.parse(JSON.stringify(pending)));
  const next = settleStudioShift(saved, 1000 + shiftDuration);
  assert.equal(next.reports.at(-1).support.infra, 10);
  assert.equal(next.active.progress.support.infra, 10);
  assert.equal(projectHours(brief, next.active.progress, resources).support.infra.required, 0);
});

test('Помещения имеют разные расстановки без пересечений и сохраняют перестановку', () => {
  for (const office of [2, 3, 4]) {
    const level = offices[office].room;
    const plans = new Set();
    for (const [room, { desks }] of officeRooms({ office }).entries()) {
      const items = studioFurniture(level, !room, desks);
      const positions = studioFurniturePositions(level, items, undefined, room);
      const plan = JSON.stringify(items.filter(item => item.id.startsWith('desk')).map(item => positions[item.id]));
      assert.ok(!plans.has(plan));
      plans.add(plan);
      for (const { id } of items) {
        assert.ok(canPlaceFurniture(level, items, positions, id, positions[id]), [office, room, id].join('/'));
      }
      const saved = { plant0: positions.plant1, plant1: positions.plant0 };
      assert.deepEqual(studioFurniturePositions(level, items, saved, room), { ...positions, ...saved });
    }
  }
});
