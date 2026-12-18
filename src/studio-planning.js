import { bellman, solveSimplex, vertices } from './optimization.js';
import { bench, expressJob, offices, studioWorker, supportWork, workerShiftPay } from './studio-projects.js';

const epsilon = 1e-7;
const clean = value => Math.round(value * 1e9) / 1e9;
export const roundCash = value => Math.round(value * 100) / 100;
export const completeBlocks = value => Math.floor(value + epsilon);
export const rushPayment = brief => brief.expressPayment ?? 225;
export const acceptanceHoursLeft = (brief, progress) => clean(brief.acceptance - (progress?.reviewPrep ?? 0));
export const projectTarget = brief => brief.required + (brief.optionalBlocks ?? Number(brief.extra));
export const serverBenchRate = .5;
const supportLeft = (brief, progress, id) => clean(Math.max(0, (brief.support?.[id] ?? 0) - (progress?.support?.[id] ?? 0)));
const targetOf = projectTarget;
export const deliveredBlocks = (brief, dev, qa) => completeBlocks(brief.qa ? qa : dev);
const planModes = [
  { weights: [1, 8] },
  { weights: [8, 1] },
  { weights: [1, 1] },
  { weights: [1, 0], cap: { a: [0, 1], max: 0 } },
  { weights: [0, 1], cap: { a: [1, 0], max: 0 } },
];

export function shiftResources(studio, hours) {
  const people = studio.staff.map(id => studioWorker(studio, id)).map(worker => {
    const time = Math.min(hours, worker.hours);
    return { ...worker, time, pay: roundCash(workerShiftPay(worker, hours)), assigned: studio.assigned.includes(worker.id) };
  });
  const capacity = { dev: 0, qa: 0, shared: 0, analysis: 0, design: 0, infra: 0 };
  const scheduled = { ...capacity };
  for (const worker of people) {
    if (!worker.assigned) continue;
    scheduled[worker.skill] += worker.time;
    capacity[worker.skill] += worker.time * worker.rate;
  }
  const wages = roundCash(people.reduce((sum, worker) => sum + worker.pay, 0));
  const office = offices[studio.office];
  return { people, ...capacity, scheduled, wages, rent: office.rent, cost: roundCash(wages + office.rent),
    bench: office.qa + Number(studio.bench) * bench.qa };
}

export const initialProgress = (brief, cash) => ({
  left: brief.deadline, dev: brief.clientBuild ? targetOf(brief) : 0, qa: 0, cash,
  accepted: false, reviewPrep: 0, express: brief.express, broke: false,
});

export function projectHours(brief, progress, resources) {
  const shifts = progress?.left ?? brief.deadline;
  const { scheduled } = resources;
  const required = brief.optionalBlocks ? brief.required : targetOf(brief);
  return {
    dev: { required: clean(Math.max(0, required - (progress?.dev ?? 0)) * brief.dev), available: scheduled.dev * shifts },
    qa: { required: clean(Math.max(0, required - (progress?.qa ?? 0)) * brief.qa + acceptanceHoursLeft(brief, progress)), available: scheduled.qa * shifts },
    shared: scheduled.shared * shifts,
    speedBonus: clean((resources.dev - scheduled.dev) * shifts),
    ...(brief.support ? { support: Object.fromEntries(Object.keys(brief.support).map(id =>
      [id, { required: supportLeft(brief, progress, id), available: scheduled[id] * shifts }])) } : {}),
  };
}

function modelFor(brief, progress, resources, accept, express, infrastructure) {
  const { dev, qa } = brief;
  const fixedDev = express ? expressJob.dev : 0;
  const reviewHours = accept ? acceptanceHoursLeft(brief, progress) : 0;
  const fixedQA = (express ? expressJob.qa : 0) + reviewHours;
  const serverBench = infrastructure * serverBenchRate;
  const limit = (title, a, max) => ({ title, a, max: clean(max) });
  const limits = [
    limit('Часы разработки', [dev, 0], resources.dev + resources.shared - fixedDev),
    limit('Часы тестирования', [0, qa], resources.qa + resources.shared - fixedQA),
    limit('Общие часы команды', [dev, qa], resources.dev + resources.qa + resources.shared - fixedDev - fixedQA),
    limit('Стенд для тестирования', [0, qa], resources.bench - fixedQA - serverBench),
    limit('Осталось разработать', [1, 0], targetOf(brief) - progress.dev),
    limit('Осталось протестировать', [0, 1], brief.qa ? targetOf(brief) - progress.qa : 0),
    limit('Тестирование только после разработки', [-1, 1], progress.dev - progress.qa),
    limit('Разработка от нуля', [-1, 0], 0),
    limit('Тестирование от нуля', [0, -1], 0),
  ];
  if (limits.some(row => row.max < -epsilon)) return null;
  return { limits, fixedDev, fixedQA, reviewHours, serverBench };
}

function prepareReview(brief, progress, resources, devHours, qaHours, serverBench) {
  return clean(Math.max(0, Math.min(
    brief.acceptance / 2 - (progress.reviewPrep ?? 0),
    resources.qa + resources.shared - qaHours,
    resources.dev + resources.qa + resources.shared - devHours - qaHours,
    resources.bench - qaHours - serverBench,
  )));
}

function allocateHours(resources, demandDev, demandQA, support) {
  const needs = { dev: demandDev, qa: demandQA, ...support };
  return [...resources.people].sort((a, b) => Number(a.skill === 'shared') - Number(b.skill === 'shared')).map(worker => {
    let remaining = worker.time;
    const work = { dev: 0, qa: 0, ...(support ? { design: 0, infra: 0 } : {}) };
    if (worker.assigned) {
      const skills = worker.skill === 'shared' ? ['dev', 'qa'] : [worker.skill];
      for (const skill of skills) {
        if (!(skill in needs)) continue;
        const used = Math.min(remaining, Math.max(0, needs[skill]) / worker.rate);
        work[skill] = clean(used);
        remaining -= used;
        needs[skill] -= used * worker.rate;
      }
    }
    const analysis = worker.assigned && worker.skill === 'analysis' ? remaining : 0;
    return { id: worker.id, name: worker.name, ...work, analysis,
      free: clean(remaining - analysis), available: worker.time };
  });
}

function solveOption(model, index, mode, title, balancedCap) {
  const { weights, cap = balancedCap } = planModes[index] ?? planModes[0];
  const trace = [];
  const limits = cap ? [...model.limits, cap] : model.limits;
  const { point } = solveSimplex({ limits, margin: weights }, trace);
  const [dev, qa] = point.map(clean);
  return { index, mode, title, trace, dev, qa };
}

function shiftOptions(model, recordedIndex, statistics) {
  const solve = (index, mode, title, balancedCap) => {
    const option = solveOption(model, index, mode, title, balancedCap);
    if (statistics) {
      statistics.simplexSolves += 1;
      statistics.simplexIterations += option.trace.length - 1;
    }
    return option;
  };
  const testing = solve(0, 'qa', 'Больше тестирования');
  const development = solve(1, 'dev', 'Больше разработки');
  const tradeoff = development.dev > testing.dev + epsilon && testing.qa > development.qa + epsilon;
  if (!tradeoff) {
    testing.mode = testing.dev && testing.qa ? 'both' : testing.dev ? 'dev' : testing.qa ? 'qa' : null;
    testing.title = testing.mode === 'both' ? 'Разработка и тестирование'
      : testing.mode === 'dev' ? 'Только разработка' : testing.mode === 'qa' ? 'Только тестирование' : 'Без работ по блокам';
  }
  const alternatives = tradeoff
    ? [development, solve(5, 'both', 'Разработка и тестирование',
      { a: [-1, 0], max: -(development.dev + testing.dev) / 2 })]
    : [solve(3, 'dev', 'Только разработка'), solve(4, 'qa', 'Только тестирование')];
  const options = [testing, ...alternatives.filter(option => option.dev || option.qa)];
  if (planModes[recordedIndex] && !options.some(option => option.index === recordedIndex)) {
    options.push(solve(recordedIndex, null, 'План сыгранной смены'));
  }
  return options;
}

function supportOptions(brief, progress, resources, accept, express) {
  if (!brief.support) return [undefined];
  const designLeft = supportLeft(brief, progress, 'design');
  const infraLeft = supportLeft(brief, progress, 'infra');
  const reservedBench = (accept ? acceptanceHoursLeft(brief, progress) : 0) + (express ? expressJob.qa : 0);
  const design = Math.min(designLeft, resources.design);
  const infra = clean(Math.max(0, Math.min(infraLeft, resources.infra, (resources.bench - reservedBench) / serverBenchRate)));
  if (accept) return design < designLeft || infra < infraLeft ? [] : [{ design, infra }];
  const evenPace = Math.min(infra, Math.ceil(infraLeft / progress.left));
  const competingTests = brief.qa && progress.qa < targetOf(brief) &&
    (resources.qa + resources.shared > resources.bench - infra * serverBenchRate - reservedBench);
  return [...new Set(competingTests ? [0, evenPace, infra] : [infra])].map(infra => ({ design, infra }));
}

export function shiftPlans(brief, progress, resources, recordedPlanId, statistics) {
  const orders = progress.express ? [false, true] : [false];
  const reviews = progress.left === 1 || brief.clientDeadline ? [true, false] : [false];
  const plans = [];
  for (const express of orders) {
    for (const [accept, support] of reviews.flatMap(accept =>
      supportOptions(brief, progress, resources, accept, express).map(support => [accept, support]))) {
      const model = modelFor(brief, progress, resources, accept, express, support?.infra ?? 0);
      if (!model) continue;
      const seen = new Set();
      const prefix = [Number(express), Number(accept)].join('-') + '-';
      const suffix = support ? '~' + support.infra : '';
      const recordedIndex = recordedPlanId?.startsWith(prefix) && recordedPlanId.endsWith(suffix)
        ? Number(recordedPlanId.slice(prefix.length).split('~')[0]) : -1;
      for (const { index, mode, title: focus, trace, dev, qa } of shiftOptions(model, recordedIndex, statistics)) {
        const key = [dev, qa].join('/');
        if (seen.has(key) && index !== recordedIndex) continue;
        seen.add(key);
        const developed = progress.dev + dev;
        const tested = progress.qa + qa;
        const ready = deliveredBlocks(brief, developed, tested);
        if (accept && ready < (progress.left === 1 ? 1 : brief.required)) continue;
        const production = support?.infra ? `Серверы ${support.infra} ч${dev || qa ? ', ' + focus.toLowerCase() : ''}`
          : support?.design && !dev && !qa ? 'Геймдизайн' : focus;
        const title = express ? (dev || qa ? 'Срочная правка: ' + production.toLowerCase() : 'Срочная правка') : production;
        const binding = model.limits.slice(0, -2).filter(({ a, max }) => Math.abs(max - a[0] * dev - a[1] * qa) <= 2 * epsilon);
        const devHours = dev * brief.dev + model.fixedDev;
        const qaHours = qa * brief.qa + model.fixedQA;
        const reviewPrep = progress.left > 1 && mode !== 'dev' ? prepareReview(brief, progress, resources, devHours, qaHours, model.serverBench) : 0;
        plans.push({
          id: prefix + index + suffix, mode, title: title + (accept ? ' и приёмка' : ''),
          dev, qa, ready: ready - deliveredBlocks(brief, progress.dev, progress.qa), developed: clean(developed), tested: clean(tested),
          ...(support ? { support } : {}),
          accept, express, income: express ? rushPayment(brief) : 0, cost: resources.cost, wages: resources.wages, rent: resources.rent,
          binding: binding.map(row => row.title), model, trace, reviewPrep,
          load: allocateHours(resources, devHours, qaHours + reviewPrep, support),
        });
      }
    }
  }
  return plans;
}

export function finalShiftChoices(brief, plans) {
  const accepting = plans.filter(plan => plan.accept);
  const choices = accepting.some(plan => deliveredBlocks(brief, plan.developed, plan.tested) >= brief.required) ? accepting : plans;
  return choices.filter(plan => !choices.some(other => other.accept === plan.accept && other.express === plan.express &&
    other.dev >= plan.dev - epsilon && other.qa >= plan.qa - epsilon && (other.support?.infra ?? 0) >= (plan.support?.infra ?? 0) &&
    (other.dev > plan.dev + epsilon || other.qa > plan.qa + epsilon)));
}

const modeOrder = { both: 0, dev: 1, qa: 2 };

export function numberShiftPlans(plans) {
  return plans.toSorted((a, b) => Number(a.express) - Number(b.express) || Number(b.accept) - Number(a.accept) ||
    (modeOrder[a.mode] ?? 3) - (modeOrder[b.mode] ?? 3))
    .map((plan, index) => ({ ...plan, number: index + 1 }));
}

export function shiftPlanLabel(plan) {
  const title = plan.accept && !plan.dev && !plan.qa && !plan.express && !plan.support?.infra && !plan.support?.design
    ? 'Только приёмка' : plan.title;
  return `План ${plan.number}: ${title}`;
}

export function availableShiftPlans(brief, progress, resources, rushAccepted) {
  const plans = shiftPlans(brief, progress, resources).filter(plan => !plan.express || rushAccepted);
  return numberShiftPlans(progress.left === 1 ? finalShiftChoices(brief, plans) : plans);
}

function settlement(brief, progress) {
  const ready = deliveredBlocks(brief, progress.dev, progress.qa);
  const supportDone = supportWork.every(({ id }) => supportLeft(brief, progress, id) === 0);
  const requiredMet = progress.accepted && ready >= brief.required && supportDone;
  const complete = requiredMet && ready >= targetOf(brief);
  const payment = requiredMet ? brief.payment + (complete ? brief.bonus : 0) : 0;
  const launchFee = requiredMet ? brief.launchFee : 0;
  return { ready, requiredMet, complete, payment, launchFee, accepted: progress.accepted, broke: progress.broke,
    cash: progress.cash, profit: payment - launchFee };
}

export function advanceShift(brief, progress, plan) {
  if (progress.cash < plan.cost) return {
    state: { ...progress, left: 0, broke: true }, due: plan.cost, obligation: 'Зарплата и аренда',
  };
  const state = {
    left: progress.left - 1, dev: plan.developed, qa: plan.tested,
    cash: roundCash(progress.cash - plan.cost + plan.income),
    accepted: plan.accept, reviewPrep: clean((progress.reviewPrep ?? 0) + (plan.reviewPrep ?? 0)),
    express: progress.express - Number(plan.express), broke: false,
  };
  if (brief.support) state.support = Object.fromEntries(Object.keys(brief.support).map(id =>
    [id, clean((progress.support?.[id] ?? 0) + (plan.support?.[id] ?? 0))]));
  if (state.left && !plan.accept) return { state };
  const result = settlement(brief, state);
  result.shiftsUsed = brief.deadline - state.left;
  result.early = state.left > 0;
  state.left = 0;
  if (roundCash(state.cash + result.payment) < result.launchFee) {
    state.broke = true;
    return { state, due: result.launchFee, obligation: 'Размещение игры', result };
  }
  state.cash = roundCash(state.cash + result.profit);
  return { state, result };
}

export function compareProjectResults(a, b) {
  return Number(!a.broke) - Number(!b.broke)
    || Number(a.requiredMet) - Number(b.requiredMet)
    || (a.requiredMet ? a.cash - b.cash || Number(a.complete) - Number(b.complete) || a.ready - b.ready
      : Number(a.accepted) - Number(b.accepted) || a.ready - b.ready || a.cash - b.cash);
}

export function bestBranch(node) {
  return node.branches.find(branch => branch.value === node.value);
}

export function forecastProject(brief, start, studio, recordedPlanId, statistics) {
  const resources = shiftResources(studio, brief.hours);
  const cache = new Map();
  const workKey = state => [state.left, state.dev, state.qa, state.reviewPrep, state.express, state.support?.design, state.support?.infra].join('/');
  const node = bellman(start, start.left,
    state => {
      const key = workKey(state);
      if (!cache.has(key)) {
        cache.set(key, shiftPlans(brief, state, resources, state === start ? recordedPlanId : undefined, statistics));
      }
      return cache.get(key);
    },
    (state, plan) => advanceShift(brief, state, plan),
    state => [workKey(state), state.cash, state.accepted, state.broke].join('/'),
    state => ({ ...settlement(brief, state), accepted: state.accepted }), compareProjectResults,
    state => state.left === 0 || state.broke);
  const route = [];
  for (let step = bestBranch(node); step?.action; step = bestBranch(step.child)) route.push(step);
  return { node, route, resources, result: node.value };
}

export function projectReserve(brief, studio) {
  const { cost } = shiftResources(studio, brief.hours);
  const budget = roundCash(cost * brief.deadline + brief.launchFee);
  const { node } = forecastProject(brief, initialProgress(brief, budget), studio);
  const reserves = new WeakMap();
  function required(node) {
    if (reserves.has(node)) return reserves.get(node);
    const reserve = node.branches.reduce((best, { action, outcome, child }) => {
      if (outcome.state.broke || (outcome.result && !outcome.result.requiredMet)) return best;
      const later = outcome.result ? outcome.result.launchFee - outcome.result.payment : required(child);
      // Payroll is due before income from the same shift.
      return Math.min(best, Math.max(action.cost, action.cost - action.income + later));
    }, Infinity);
    reserves.set(node, reserve);
    return reserve;
  }
  const reserve = required(node);
  return Number.isFinite(reserve) ? Math.max(0, roundCash(reserve - brief.advance)) : null;
}

export function planGraph(plan) {
  return vertices({ ...plan.model, margin: [0, 0] });
}
