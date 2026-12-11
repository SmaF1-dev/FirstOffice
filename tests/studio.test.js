import assert from 'node:assert/strict';
import test from 'node:test';
import { controlExample, forecastStudio, hasAnalyst, invest, newStudio, offers, projectBaseline, projectHistory,
  runStudioShift, signBrief, staffChange } from '../src/studio-campaign.js';
import { shiftAnalysis } from '../src/studio-analysis.js';
import { forecastProject, initialProgress, projectHours, shiftPlans, shiftResources } from '../src/studio-planning.js';
import { makeBrief } from '../src/studio-projects.js';

const start = () => ({ ...newStudio('misha'), phase: 'office' });
const hire = (studio, id) => staffChange(studio, 'hire', id);
const pair = () => hire(hire(start(), 'dev'), 'qa');
const recommend = studio => forecastStudio(studio).route[0].action;
function finish(studio) {
  while (studio.active) studio = runStudioShift(studio, recommend(studio).id);
  return studio;
}

test('Контрольный пример: симплекс и Беллман учитывают момент найма и час приёмки', () => {
  const cases = [
    ['base', [2, 1], 3, 0, 870],
    ['early', [3, 3], 6, 1080, 1858],
    ['late', [2, 3], 5, 0, 824],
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
  const brief = makeBrief('fair', { required: 6, deadline: 3, hours: 8 });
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

test('С готовыми блоками можно пустить часы на обе работы или на одну', () => {
  const signed = signBrief(pair(), 'fair', { required: 6, deadline: 4 });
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
  assert.equal(sensible.cash, 911);
  assert.equal(overpromised.cash, 371);
  assert.equal(overpromised.contracts[0].result.ready, 3);
  assert.equal(overpromised.contracts[0].result.payment, 0);
  assert.equal(finish(signBrief(overpromised, 'museum', { hours: 4 })).cash, 783);
  assert.equal(finish(signBrief(studio, 'fair', { required: 6, deadline: 4 })).contracts[0].result.ready, 6);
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
  assert.equal(shiftResources(studio, 6).cost - shiftResources(studio, 5).cost, 18);
  const signed = signBrief(studio, 'fair', short);
  const first = runStudioShift(signed, recommend(signed).id);
  assert.equal(first.cash, 541);
  assert.equal(first.reports[0].cost, 134);
  assert.equal(first.reports[0].brief.deadline, 2);
});

test('Можно подписать ТЗ на одну смену и час, выплаты учитывают личные лимиты и аренду', () => {
  const studio = { ...pair(), office: 1, assigned: ['dev'] };
  const signed = signBrief(studio, 'fair', { deadline: 1, hours: 1 });
  assert.equal(signed.active.brief.hours, 1);
  assert.equal(signed.active.brief.deadline, 1);
  assert.equal(makeBrief('fair', { hours: 9 }), null);
  assert.equal(makeBrief('fair', { deadline: 5 }), null);
  const cost = length => shiftResources(studio, length).cost;
  assert.deepEqual([cost(1), cost(2), cost(6), cost(8)], [78, 118, 190, 190]);
  const completed = finish(signed);
  const { payroll, wages, rent } = completed.reports[0];
  assert.deepEqual(payroll.map(worker => [worker.id, worker.time, worker.pay]), [['dev', 1, 18], ['qa', 1, 22]]);
  assert.deepEqual([wages, rent, studio.cash - completed.cash], [40, 38, 78]);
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
  studio = finish(signBrief(studio, 'museum'));
  assert.deepEqual(offers(studio).map(project => project.id), ['festival']);
  studio = hire(invest(studio, 'office'), 'generalist');
  studio = finish(signBrief(studio, 'festival', { required: 8, hours: 5 }));
  studio = hire(staffChange(studio, 'fire', 'qa'), 'analyst');
  assert.ok(hasAnalyst(studio));
  const demo = signBrief(studio, 'demo');
  const calc = forecastStudio(demo);
  assert.ok(calc.route.some(branch => branch.action.express));
  const rush = calc.node.branches.find(branch => branch.action.express);
  const focus = calc.node.branches.find(branch => !branch.action.express);
  assert.equal(rush.child.state.cash - focus.child.state.cash, 185);
  assert.ok(rush.child.state.qa < focus.child.state.qa);
  return finish(demo);
}

test('Кампания выходит на самостоятельный релиз и на издателя, возможна задержка', () => {
  const studio = throughDemo();
  assert.deepEqual(offers(studio).map(project => project.id), ['independent', 'publisher']);
  const independent = finish(signBrief(studio, 'independent'));
  assert.equal(independent.ending.id, 'independent');
  assert.equal(independent.ending.report.result.launchFee, 240);
  assert.equal(independent.cash, 163);
  assert.equal(independent.reports.length, 16);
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
  assert.equal(review.outcome.state.cash, 106);
  assert.equal(review.value.broke, true);
});
