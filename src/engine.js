import { countries, globalLaunch, growth, national, scenarios } from './scenarios.js';
import { bellman, bestInteger, feasible, marginAt } from './optimization.js';
import { advanceStage, lastStagePeriod, requiredReviews, stageGoalReached, stageIdOf, stageOf, stageOfferOf, stageUnits } from './stages.js';
import { extraEvents } from './events.js';
import { equipment, equipmentHours } from './equipment.js';

const record = (code, title, amount) => ({ code, title, amount: amount || 0 });
const total = entries => entries.reduce((sum, item) => sum + item.amount, 0);
const scalar = (a, b) => a.reduce((sum, item, i) => sum + item * b[i], 0);
const reserve = { id: 'hold', title: 'Сохранить резерв', price: 0 };

export function newGame(scenario, director, eventSeed = 0) {
  return {
    scenario, director, eventSeed, rules: 2, cash: 0, index: 0, phase: 'letter', level: 1, market: 'Локальный',
    upgraded: false, branch: null, contract: null, shift: null, delivery: 0, product: 0, internationalPaid: false,
    stageId: 'university', stageGoal: null, stageCounts: [0, 0], stageReviews: 0, stageHistory: [],
    equipment: null, helper: null,
    ledger: [], history: [], current: null, result: null,
  };
}

export function acceptGrant(state) {
  if (state.phase !== 'letter') return state;
  return { ...state, cash: 5000, phase: 'development', ledger: [record('grant', 'Стартовый грант', 5000)] };
}

const scenarioOf = state => scenarios[state.scenario];
export const periodOf = state => scenarioOf(state).periods[state.index];
export const staffCount = state => 2 + Number(state.level >= 2) + Number(state.level >= 3) + Number(Boolean(state.branch));

export function actionsFor(state) {
  const scenario = scenarioOf(state);
  const actions = [reserve];
  if (!state.upgraded) actions.push({ ...scenario.upgrade, id: 'upgrade' });
  if (state.level === 1 && state.delivery >= growth.minimum) actions.push({ ...growth, id: 'expand' });
  if (state.level === 2 && state.product >= national.minimum && state.index >= national.from) actions.push({ ...national, id: 'national' });
  const sites = stageOf(state).sites;
  const canOpen = sites || (state.level >= 3 && state.product >= globalLaunch.minimum && state.index >= globalLaunch.from && !state.stageId);
  if (canOpen && !state.branch) {
    actions.push(...countries.filter(country => !sites || sites.includes(country.id))
      .map(country => ({ ...country, title: `Открыть офис · ${country.title}`, country })));
  }
  return actions;
}

export function prepare(state, action) {
  const period = periodOf(state);
  const scenario = scenarioOf(state);
  const stage = stageOf(state);
  const upgraded = state.upgraded || action.id === 'upgrade';
  const level = action.id === 'expand' ? 2 : action.id === 'national' ? 3 : state.level;
  const branch = action.country ? { id: action.country.id, opened: state.index } : state.branch;
  const country = countries.find(item => item.id === branch?.id);
  const branchAge = country ? state.index - branch.opened : null;
  const fees = branchAge !== null && country.flows[Math.min(branchAge, country.flows.length - 1)] < 0
    ? -country.flows[branchAge] : 0;
  const foreign = country && branchAge >= country.delay
    ? { price: country.flows[Math.min(branchAge, country.flows.length - 1)], requirement: country.requirement, requiresReview: !!state.rules } : null;
  const salaries = period.salaries + (level >= 2 ? growth.salary : 0) + (level >= 3 ? national.salary : 0);
  const rent = period.rent + (level >= 2 ? growth.rent : 0) + (level >= 3 ? national.rent : 0);
  const payments = [record('salaries', 'Зарплаты', -salaries), record('rent', 'Аренда', -rent)];
  if (stage.entryFee && state.index % 3 === 0) payments.push(record('stage-entry', 'Расходы на вход на рынок', -stage.entryFee));
  if (fees) payments.push(record('branch-fee', 'Обслуживание зарубежного офиса', -fees));
  if (action.price) payments.push(record('investment', action.title, -action.price));
  const available = state.cash + total(payments);
  let runningCash = state.cash;
  const overdue = payments.find(payment => {
    runningCash += payment.amount;
    return runningCash < 0;
  });
  const shortfall = overdue ? -runningCash : 0;
  const shift = state.shift?.due === state.index ? state.shift : null;
  const hours = equipmentHours(state);
  const roles = period.roles.map((role, i) => ({
    title: role.title, capacity: Math.max(0, role.capacity + (upgraded ? scenario.upgrade.hours[i] : 0) +
      (level >= 2 ? growth.hours[i] : 0) + (level >= 3 ? national.hours[i] : 0) + (shift?.hours[i] ?? 0) + hours[i]),
  }));
  const jobs = period.jobs.map((job, i) => ({ ...job, cost: job.cost - (upgraded ? scenario.upgrade.saving : 0), demand: job.demand + (stage.demand?.[i] ?? 0) }));
  const offer = stageOfferOf(state);
  const goal = offer ? {
    ...offer, left: Math.max(0, offer.minimum - stageUnits(state, offer.job)), periods: 3 - (state.index % 3),
    reviewLeft: Math.max(0, requiredReviews(state, offer) - (state.stageReviews ?? 0)),
  } : null;
  const model = {
    margin: jobs.map(job => job.price - job.cost),
    limits: [
      { id: 'x0', title: 'Объём первой работы', a: [-1, 0], max: 0 },
      { id: 'y0', title: 'Объём второй работы', a: [0, -1], max: 0 },
      ...roles.map((role, i) => ({ id: `role${i}`, title: role.title, a: jobs.map(job => job.hours[i]), max: role.capacity })),
      { id: 'cash', title: 'Бюджет закупки', a: jobs.map(job => job.cost), max: available },
      ...jobs.map((job, i) => ({ id: `demand${i}`, title: `Спрос · ${job.title}`, a: jobs.map((_, j) => Number(i === j)), max: job.demand })),
    ],
  };
  return {
    action, period, jobs, roles, model, opening: state.cash, available, payments,
    overdue, shortfall, market: branch ? 'Мировой' : level >= 3 ? 'Национальный' : level === 2 ? 'Региональный' : state.market,
    level, branch, upgraded, foreign, salaries, rent,
    fees: fees + (stage.entryFee && state.index % 3 === 0 ? stage.entryFee : 0),
    goal, shift, review: false, contract: state.contract?.due === state.index ? state.contract : null,
  };
}

export function inspectPlan(work, point) {
  const whole = point.length === 2 && point.every(Number.isInteger);
  const reviewed = !!work.review && point[0] >= 2;
  const valid = whole && !work.overdue && feasible(work.model, point) && (!work.review || reviewed);
  const consumables = scalar(work.jobs.map(job => job.cost), point);
  const sales = scalar(work.jobs.map(job => job.price), point);
  const bonus = work.period.bonus && point[work.period.bonus.job] >= work.period.bonus.minimum ? work.period.bonus.amount : 0;
  const foreign = work.foreign && point[0] >= work.foreign.requirement && (!work.foreign.requiresReview || reviewed) ? work.foreign.price : 0;
  const commission = work.contract ? (point[work.contract.job] >= work.contract.minimum ? work.contract.payout : -work.contract.penalty) : 0;
  const goalReward = work.goal?.periods === 1 && point[work.goal.job] >= work.goal.left &&
    (work.goal.reviewLeft ?? 0) <= Number(reviewed) ? work.goal.bonus : 0;
  const operating = sales + bonus + foreign + commission + goalReward - consumables - work.salaries - work.rent - work.fees;
  const tax = Math.floor(Math.max(0, operating) * work.period.tax);
  const cashBeforeSales = work.available - consumables;
  return {
    point, valid, consumables, sales, bonus, foreign, commission, goalReward, reviewed, tax, margin: marginAt(work.model, point),
    profit: operating - tax, cashBeforeSales, cash: cashBeforeSales + sales + bonus + foreign + commission + goalReward - tax,
    violated: work.model.limits.filter(limit => scalar(limit.a, point) > limit.max + 1e-8),
    usage: work.roles.map((role, i) => scalar(work.jobs.map(job => job.hours[i]), point) + (i === 1 && work.review ? 2 : 0)),
  };
}

export function bestProduction(work, prioritizeGoal = false) {
  if (work.overdue) return null;
  const demands = work.jobs.map(job => job.demand);
  const restrictions = [];
  if (work.foreign) restrictions.push({ a: [-1, 0], max: -work.foreign.requirement });
  for (const deal of [work.period.bonus, work.contract]) {
    if (deal) restrictions.push({ a: [0, 1].map(index => -Number(index === deal.job)), max: -deal.minimum });
  }
  const goalRestriction = work.goal?.left ? { a: [0, 1].map(index => -Number(index === work.goal.job)), max: -Math.ceil(work.goal.left / work.goal.periods) } : null;
  if (goalRestriction && (prioritizeGoal || work.goal.periods === 1)) restrictions.push(goalRestriction);
  const combinations = restrictions.reduce((all, limit) => [...all, ...all.map(items => [...items, limit])], [[]]);
  const plans = combinations.map(limits => {
    const measures = work.review ? [...limits, { a: [-1, 0], max: -2 }] : limits;
    const best = bestInteger({ ...work.model, limits: [...work.model.limits, ...measures] }, demands);
    return best ? inspectPlan(work, best.point) : null;
  }).filter(Boolean);
  if (prioritizeGoal && goalRestriction) {
    const pursuing = plans.filter(plan => plan.point[work.goal.job] >= -goalRestriction.max);
    if (pursuing.length) return pursuing.sort((a, b) => b.cash - a.cash)[0];
  }
  return plans.sort((a, b) => b.cash - a.cash)[0] ?? null;
}

function progress(state, work, plan) {
  return {
    ...state, upgraded: work.upgraded, level: work.level, market: work.market, branch: work.branch,
    contract: work.contract ? null : state.contract,
    shift: work.shift ? null : state.shift ?? null,
    stageReviews: (state.stageReviews ?? 0) + Number(plan.reviewed),
    stageCounts: (state.stageCounts ?? [0, 0]).map((count, i) => count + plan.point[i]),
    delivery: state.delivery + totalUnits(plan.point), product: state.product + plan.point[0],
    internationalPaid: state.internationalPaid || !!plan.foreign, cash: plan.cash,
  };
}

const totalUnits = point => point[0] + point[1];

export function investmentForecast(state, horizon) {
  return bellman(state, Math.min(horizon, scenarioOf(state).periods.length - state.index), actionsFor,
    (current, action) => {
      const baseline = prepare(current, action);
      const reviewed = (baseline.goal?.reviewLeft > 0 || baseline.foreign?.requiresReview) && !baseline.overdue
        ? withReview(baseline, true) : null;
      const certified = reviewed && bestProduction(reviewed, true);
      const work = certified ? reviewed : baseline;
      const plan = certified || bestProduction(baseline, true);
      if (!plan) return { work, error: `${work.overdue.title}: не хватает $${work.shortfall}.` };
      if (plan.cash <= 0) return { work, plan, error: 'Касса исчерпана после расчёта.' };
      return { work, plan, state: advanceStage(progress(current, work, plan)) };
    }, current => [
      current.index, current.cash, current.upgraded, current.level, current.branch?.id, current.branch?.opened,
      current.delivery, current.product, current.internationalPaid,
      current.contract?.title, current.contract?.due, current.shift?.title, current.shift?.due,
      stageIdOf(current), current.stageGoal, current.stageCounts?.join(','), current.stageReviews,
    ].join('/'));
}

function bankrupt(state, obligation, shortfall, cash = state.cash) {
  return { ...state, phase: 'end', result: { id: 'bankrupt', obligation, shortfall, cash, index: state.index } };
}

export function commitInvestment(state, id, calculation = null) {
  if (state.phase !== 'development') return state;
  const action = actionsFor(state).find(item => item.id === id);
  if (!action) return state;
  const work = prepare(state, action);
  if (work.overdue) {
    if (id !== 'hold') return state;
    const paid = work.payments.slice(0, work.payments.indexOf(work.overdue));
    const cash = state.cash + total(paid);
    return bankrupt({ ...state, cash, ledger: [...state.ledger, ...paid] }, work.overdue.title, work.shortfall, cash);
  }
  const choices = actionsFor(state).filter(choice => !prepare(state, choice).overdue).map(choice => choice.title);
  return {
    ...state, phase: 'production', cash: work.available, level: work.level, upgraded: work.upgraded,
    market: work.market, branch: work.branch, developmentDraft: null, current: { work, choices, calculation },
    ledger: [...state.ledger, ...work.payments],
  };
}

export function equipmentStatus(state, item) {
  if (state.phase !== 'production') return 'Магазин работает во время открытой смены.';
  if (item.permanent && state.equipment) return 'Единственное место под оборудование занято.';
  if (!item.permanent && state.helper === state.index) return 'Помощник уже работает в эту смену.';
  if (item.price > state.cash) return 'Не хватает денег в кассе.';
  return '';
}

export function buyEquipment(state, id) {
  const item = equipment.find(option => option.id === id);
  if (!item || equipmentStatus(state, item)) return state;
  const purchased = item.permanent
    ? { ...state, equipment: { id, ready: state.index + item.delay } }
    : { ...state, helper: state.index };
  const entry = record('equipment', item.name, -item.price);
  const work = state.current.work;
  const extra = item.delay ? [0, 0] : item.hours;
  const roles = work.roles.map((role, i) => ({ ...role, capacity: role.capacity + extra[i] }));
  const limits = work.model.limits.map(limit => {
    const index = roles.findIndex((_, i) => limit.id === `role${i}`);
    if (index >= 0) return { ...limit, max: roles[index].capacity - (index === 1 && work.review ? 2 : 0) };
    return limit.id === 'cash' ? { ...limit, max: limit.max - item.price } : limit;
  });
  return {
    ...purchased, cash: state.cash - item.price, ledger: [...state.ledger, entry],
    current: { ...state.current, work: {
      ...work, available: work.available - item.price, roles, model: { ...work.model, limits }, payments: [...work.payments, entry],
    } },
  };
}

export function setReview(state, enabled) {
  if (state.phase !== 'production' || !!state.current.work.review === enabled) return state;
  const work = withReview(state.current.work, enabled);
  return work ? { ...state, current: { ...state.current, work } } : state;
}

function withReview(work, enabled) {
  if (enabled && work.roles[1].capacity < 2 + 2 * work.jobs[0].hours[1]) return null;
  const limits = work.model.limits.map(limit => {
    if (limit.id === 'role1') return { ...limit, max: work.roles[1].capacity - (enabled ? 2 : 0) };
    if (limit.id === 'x0' && enabled) return { ...limit, max: -2, title: 'Минимум продукта для приёмки' };
    return limit.id === 'x0' ? { ...limit, max: 0, title: 'Объём первой работы' } : limit;
  });
  return { ...work, review: enabled, model: { ...work.model, limits } };
}

export function scheduleForecast(start) {
  const turns = 3 - start.index % 3;
  const open = state => state.phase === 'production' ? state : commitInvestment(state, 'hold');
  return bellman(start, turns, state => {
    const opened = open(state);
    if (opened.phase !== 'production') return [];
    return [null, ...equipment.filter(item => !equipmentStatus(opened, item))].flatMap(item =>
      [false, true].map(review => ({ id: (item?.id ?? 'hold') + (review ? '-review' : ''), title: item?.name, item, review })));
  }, (state, action) => {
    let opened = open(state);
    if (action.item) opened = buyEquipment(opened, action.item.id);
    opened = setReview(opened, action.review);
    if (!!opened.current.work.review !== action.review) return {};
    const work = opened.current.work;
    const plan = bestProduction(work, true);
    if (!plan || plan.cash <= 0) return {};
    const after = progress(opened, work, plan);
    const outcome = { work, plan };
    if (lastStagePeriod(state)) return { ...outcome, state: after };
    return { ...outcome, state: { ...after, phase: 'development', index: state.index + 1, current: null } };
  }, state => [state.index, state.cash, state.stageCounts?.join(','), state.stageReviews,
    state.equipment?.id, state.equipment?.ready, state.helper, state.current?.work.review].join('/'),
  state => Number(stageGoalReached(state)));
}

export function launch(state, point, meeting = []) {
  if (state.phase !== 'production') return state;
  const { work } = state.current;
  const plan = inspectPlan(work, point);
  if (!plan.valid || plan.consumables > state.cash) return state;
  const entries = [
    record('purchase', scenarioOf(state).resource, -plan.consumables),
    record('sales', 'Оплата за выпуск', plan.sales),
    ...(plan.bonus ? [record('bonus', 'Доплата за полный пакет заказа', plan.bonus)] : []),
    ...(plan.foreign ? [record('foreign', scenarioOf(state).outlet, plan.foreign)] : []),
    ...(plan.commission ? [record('commission', work.contract.title, plan.commission)] : []),
    ...(plan.goalReward ? [record('stage-reward', work.goal.title, plan.goalReward)] : []),
    record('tax', 'Налог', -plan.tax),
  ];
  return {
    ...progress(state, work, plan), phase: 'running', ledger: [...state.ledger, ...entries],
    current: { work, plan, meeting, choices: state.current.choices, calculation: state.current.calculation,
      entries: [...work.payments, ...entries], event: eventFor(state) },
  };
}

function eventFor(state) {
  const start = state.index - state.index % 3;
  const candidates = scenarioOf(state).periods.slice(start, start + 3)
    .flatMap((period, i) => period.event ? [{ event: period.event, index: start + i }] : []);
  const { group, sites } = stageOf(state);
  for (const [i, event] of extraEvents.entries()) {
    if ((!event.foreign || sites) && event.groups.includes(group) && (!event.variants || event.variants.includes(state.scenario))) {
      candidates.push({ event, index: start + (i % 2) });
    }
  }
  const selected = candidates[((state.eventSeed ?? 0) * (group + 1)) % candidates.length];
  return selected?.index === state.index ? selected.event : null;
}

function fileReport(state, amount = 0, eventResult = null) {
  const { work, plan, entries } = state.current;
  const eventEntry = eventResult ? [record('event', eventResult.title, amount)] : [];
  const cash = state.cash + amount;
  const optimum = bestProduction(work);
  const report = {
    index: state.index, title: work.period.title, investment: work.action.title, plan,
    opening: work.opening, cash, entries: [...entries, ...eventEntry], event: eventResult,
    profit: plan.profit + amount, opportunity: optimum.cash - plan.cash, roles: work.roles,
    jobs: work.jobs, meeting: state.current.meeting ?? [], stage: stageIdOf(state),
    choices: state.current.choices ?? [], calculation: state.current.calculation ?? null,
  };
  return {
    ...state, phase: 'report', cash, history: [...state.history, report], current: null,
    ledger: [...state.ledger, ...eventEntry],
  };
}

export function finishAnimation(state) {
  if (state.phase !== 'running') return state;
  return state.current.event ? { ...state, phase: 'event' } : fileReport(state);
}

export function resolveEvent(state, selection) {
  if (state.phase !== 'event') return state;
  const event = state.current.event;
  if (event.type === 'decision') {
    if (selection === 'skip') return fileReport(state, 0, { title: event.title, text: 'Предложение пропущено.' });
    if (selection !== 'accept' || state.cash + event.amount < 0) return state;
    const shift = { title: event.title, due: state.index + 1, hours: event.hours };
    return { ...fileReport(state, event.amount, { title: event.title, text: 'Следующая смена пересчитана.' }), shift };
  }
  if (event.type === 'commission') {
    if (selection === 'skip') return fileReport(state, 0, { title: event.title, text: 'Договор отклонён. Следующий выпуск остаётся свободным.' });
    if (selection !== 'accept') return state;
    const contract = { ...event, due: state.index + 1 };
    const report = fileReport(state, event.advance, { title: event.title, text: 'Договор принят. Аванс поступил, срок поставки в следующем периоде.' });
    return { ...report, contract };
  }
  if (event.type === 'order') {
    if (!Array.isArray(selection) || selection.length !== event.correct.length ||
      new Set(selection).size !== selection.length || selection.some(value => !event.items[value])) return state;
    const success = event.correct.every((value, i) => value === selection[i]);
    return fileReport(state, success ? 0 : -Math.min(state.current.plan.sales, event.loss),
      { title: event.title, text: success ? 'Работа восстановлена, выручка сохранена.' : 'Сбой не устранён вовремя. Штраф внесён в журнал.' });
  }
  if (selection === 'skip') return fileReport(state, 0, { title: event.title, text: 'Предложение пропущено.' });
  const offer = event.offers[selection];
  if (!offer || state.cash < event.stake) return state;
  const success = offer.hours.every((hours, i) => hours <= event.capacity[i]);
  return fileReport(state, success ? event.reward - event.stake : -event.stake,
    { title: event.title, text: success ? 'Команда выполнила условия и получила оплату.' : 'Часов не хватило. Потерян только взнос.' });
}

export function nextPeriod(state) {
  if (state.phase !== 'report') return state;
  if (state.cash <= 0) return bankrupt(state, 'Касса после расчёта', Math.max(0, -state.cash));
  const advanced = advanceStage(state);
  if (lastStagePeriod(state) && state.index + 1 === scenarioOf(state).periods.length) {
    return { ...advanced, phase: 'end', result: { id: state.branch && state.internationalPaid ? 'world' : 'stable' } };
  }
  return { ...advanced, phase: 'development' };
}
