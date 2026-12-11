import { bellman, solveSimplex, vertices } from './optimization.js';
import { bench, expressJob, offices, workerById } from './studio-projects.js';

const epsilon = 1e-7;
const clean = value => Math.round(value * 1e9) / 1e9;
export const completeBlocks = value => Math.floor(value + epsilon);
export const rushPayment = brief => brief.expressPayment ?? 225;
const targetOf = brief => brief.required + Number(brief.extra);
const priorities = [
  { title: 'Проверить сборку', weights: [1, 8] },
  { title: 'Собрать новые блоки', weights: [8, 1] },
  { title: 'Распределить часы', weights: [1, 1] },
];

export function shiftResources(studio, hours) {
  const people = studio.staff.map(id => workerById[id]).map(worker => ({
    ...worker, time: Math.min(hours, worker.hours), assigned: studio.assigned.includes(worker.id),
  }));
  const capacity = { dev: 0, qa: 0, shared: 0, analysis: 0 };
  for (const worker of people) if (worker.assigned) capacity[worker.skill] += worker.time * worker.rate;
  const wages = people.reduce((sum, worker) => sum + worker.time * worker.wage, 0);
  const office = offices[studio.office];
  return { people, ...capacity, wages, rent: office.rent, cost: wages + office.rent, bench: office.qa + Number(studio.bench) * bench.qa };
}

export const initialProgress = (brief, cash) => ({
  left: brief.deadline, dev: 0, qa: 0, cash, accepted: false, express: brief.express, broke: false,
});

function modelFor(brief, progress, resources, accept, express) {
  const { dev, qa } = brief;
  const fixedDev = express ? expressJob.dev : 0;
  const fixedQA = (express ? expressJob.qa : 0) + (accept ? brief.acceptance : 0);
  const limit = (title, a, max) => ({ title, a, max: clean(max) });
  const limits = [
    limit('Часы разработки', [dev, 0], resources.dev + resources.shared - fixedDev),
    limit('Часы тестирования', [0, qa], resources.qa + resources.shared - fixedQA),
    limit('Общие часы команды', [dev, qa], resources.dev + resources.qa + resources.shared - fixedDev - fixedQA),
    limit('Стенд для проверки', [0, qa], resources.bench - fixedQA),
    limit('Осталось разработать', [1, 0], targetOf(brief) - progress.dev),
    limit('Осталось проверить', [0, 1], targetOf(brief) - progress.qa),
    limit('Проверка только после разработки', [-1, 1], progress.dev - progress.qa),
    limit('Разработка от нуля', [-1, 0], 0),
    limit('Проверка от нуля', [0, -1], 0),
  ];
  if (limits.some(row => row.max < -epsilon)) return null;
  return { limits, fixedDev, fixedQA };
}

function allocateHours(resources, demandDev, demandQA) {
  const needs = { dev: demandDev, qa: demandQA };
  return [...resources.people].sort((a, b) => Number(a.skill === 'shared') - Number(b.skill === 'shared')).map(worker => {
    let remaining = worker.time;
    const work = { dev: 0, qa: 0 };
    if (worker.assigned) {
      for (const skill of ['dev', 'qa']) {
        if (worker.skill !== skill && worker.skill !== 'shared') continue;
        const used = Math.min(remaining, Math.max(0, needs[skill]) / worker.rate);
        work[skill] = used;
        remaining -= used;
        needs[skill] -= used * worker.rate;
      }
    }
    const analysis = worker.assigned && worker.skill === 'analysis' ? remaining : 0;
    return { id: worker.id, name: worker.name, dev: clean(work.dev), qa: clean(work.qa), analysis,
      free: clean(remaining - analysis), available: worker.time };
  });
}

export function shiftPlans(brief, progress, resources) {
  const orders = progress.express ? [false, true] : [false];
  const reviews = progress.left === 1 ? [true, false] : [false];
  const plans = [];
  for (const express of orders) {
    for (const accept of reviews) {
      const model = modelFor(brief, progress, resources, accept, express);
      if (!model) continue;
      const seen = new Set();
      for (const [index, priority] of priorities.entries()) {
        const trace = [];
        const { point } = solveSimplex({ ...model, margin: priority.weights }, trace);
        const [dev, qa] = point.map(clean);
        const key = [dev, qa].join('/');
        if (seen.has(key)) continue;
        seen.add(key);
        const developed = progress.dev + dev;
        const tested = progress.qa + qa;
        // Final review can accept a partial delivery, but only after its tested blocks form a build.
        if (accept && completeBlocks(tested) < 1) continue;
        const title = express ? 'Срочная правка: ' + priority.title.toLowerCase() : priority.title;
        const binding = model.limits.slice(0, -2).filter(({ a, max }) => Math.abs(max - a[0] * dev - a[1] * qa) <= 2 * epsilon);
        plans.push({
          id: [Number(express), Number(accept), index].join('-'), title: title + (accept ? ' и приёмка' : ''),
          dev, qa, ready: completeBlocks(tested) - completeBlocks(progress.qa), developed: clean(developed), tested: clean(tested),
          accept, express, income: express ? rushPayment(brief) : 0, cost: resources.cost, wages: resources.wages, rent: resources.rent,
          binding: binding.map(row => row.title), model, trace,
          load: allocateHours(resources, dev * brief.dev + model.fixedDev, qa * brief.qa + model.fixedQA),
        });
      }
    }
  }
  return plans;
}

export function settlement(brief, progress) {
  const ready = completeBlocks(progress.qa);
  const requiredMet = progress.accepted && ready >= brief.required;
  const complete = requiredMet && ready >= targetOf(brief);
  const payment = requiredMet ? brief.payment + (complete ? brief.bonus : 0) : 0;
  const launchFee = requiredMet ? brief.launchFee : 0;
  return { ready, requiredMet, complete, payment, launchFee, broke: progress.broke,
    cash: progress.cash, profit: payment - launchFee };
}

export function advanceShift(brief, progress, plan) {
  if (progress.cash < plan.cost) return {
    state: { ...progress, left: 0, broke: true }, due: plan.cost, obligation: 'Зарплата и аренда',
  };
  const state = {
    left: progress.left - 1, dev: plan.developed, qa: plan.tested,
    cash: progress.cash - plan.cost + plan.income,
    accepted: plan.accept, express: progress.express - Number(plan.express), broke: false,
  };
  if (state.left) return { state };
  const result = settlement(brief, state);
  if (state.cash + result.payment < result.launchFee) {
    state.broke = true;
    return { state, due: result.launchFee, obligation: 'Размещение игры', result };
  }
  state.cash += result.profit;
  return { state, result };
}

function compareResults(a, b) {
  return Number(!a.broke) - Number(!b.broke)
    || Number(a.complete) - Number(b.complete)
    || Number(a.requiredMet) - Number(b.requiredMet)
    || (a.requiredMet ? a.cash - b.cash : Number(a.accepted) - Number(b.accepted) || a.ready - b.ready || a.cash - b.cash);
}

export function bestBranch(node) {
  return node.branches.find(branch => branch.value === node.value);
}

export function forecastProject(brief, start, studio) {
  const resources = shiftResources(studio, brief.hours);
  const cache = new Map();
  const node = bellman(start, start.left,
    state => {
      if (state.broke) return [null];
      const key = [state.left, state.dev, state.qa, state.express].join('/');
      if (!cache.has(key)) cache.set(key, shiftPlans(brief, state, resources));
      return cache.get(key);
    },
    (state, plan) => plan ? advanceShift(brief, state, plan) : { state },
    state => [state.left, state.dev, state.qa, state.cash, state.accepted, state.express, state.broke].join('/'),
    state => ({ ...settlement(brief, state), accepted: state.accepted }), compareResults);
  const route = [];
  for (let step = bestBranch(node); step?.action; step = bestBranch(step.child)) route.push(step);
  return { node, route, resources, result: node.value };
}

export function planGraph(plan) {
  return vertices({ ...plan.model, margin: [0, 0] });
}
