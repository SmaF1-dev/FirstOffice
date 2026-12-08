import { bellman } from './optimization.js';
import { bestShift, makeTableau, tableauPlan } from './tableau.js';

export const demosPerCampaign = 3;
export const shiftsPerStage = 3;
export const stageCount = 3;
export const lessons = [
  { id: 'column', title: 'Входящая переменная', price: 2, detail: 'Выбирает опорный столбец.' },
  { id: 'row', title: 'Выходящая переменная', price: 3, detail: 'Выбирает строку с наименьшим отношением.' },
  { id: 'pivot', title: 'Опорный элемент', price: 2, detail: 'Выбирает ячейку на пересечении.' },
];
export const rentals = [
  { id: 'hold', title: 'Сохранить деньги', cost: 0, hours: [0, 0] },
  { id: 'maker', title: 'Стол разработки', cost: 500, hours: [3, 0] },
  { id: 'check', title: 'Стол проверки', cost: 1400, hours: [0, 3] },
];

const wages = [1800, 2150, 2600];
const pay = { studio: [400, 500], social: [500, 400], lab: [460, 480] };
const stock = {
  university: [10, 8], city: [11, 13], region: [13, 11], home: [13, 14], world: [14, 13],
};

export const locationNames = {
  university: 'Университет', city: 'Город', region: 'Регион', home: 'Свой рынок', world: 'Мировой рынок',
};

export const newProfile = () => ({ tokens: 0, upgrades: [], campaign: null });
export const remainingShifts = game => shiftsPerStage - game.shift;

export function newCampaign(company, director) {
  return {
    company, director, cash: 5000, chapter: 0, shift: 0, location: 'university',
    phase: 'development', rental: null, demos: demosPerCampaign, exchangeUsed: false,
    totals: [0, 0], history: [], work: null, event: null,
  };
}

export function shiftDetails(game) {
  const lease = rentals.find(item => item.id === game.rental);
  return {
    hours: stock[game.location].map((amount, i) => amount + (lease?.hours[i] ?? 0)),
    prices: pay[game.company], salary: wages[game.chapter],
  };
}

export function availableRentals(game) {
  return game.rental ? rentals.slice(0, 1) : rentals;
}

function selectRental(game, action) {
  return { ...game, rental: action.id === 'hold' ? game.rental : action.id, cash: game.cash - action.cost };
}

export function developmentTree(game, horizon) {
  return bellman(game, Math.min(horizon, remainingShifts(game)), availableRentals, (current, action) => {
    const changed = selectRental(current, action);
    const { hours, prices, salary } = shiftDetails(changed);
    if (changed.cash < salary) return { missing: salary - changed.cash };
    const shift = bestShift(hours, prices);
    const profit = Math.round(shift.revenue) - salary;
    const state = { ...changed, cash: changed.cash + profit, shift: changed.shift + 1 };
    return { state, profit, pay: action.cost };
  }, current => [current.shift, current.cash, current.rental].join('/'));
}

export function startShift(game, id) {
  if (game.phase !== 'development') return game;
  const action = availableRentals(game).find(item => item.id === id);
  if (!action) return game;
  const changed = selectRental(game, action);
  const { hours, prices, salary } = shiftDetails(changed);
  if (changed.cash < salary) {
    return id === 'hold' ? { ...game, phase: 'end', bankrupt: true } : game;
  }
  return { ...changed, phase: 'production', work: {
    tableau: makeTableau(hours, prices), column: null, row: null, pivot: false,
    mode: 'manual', turns: 0, trace: [[0, 0]], investment: action.cost,
  } };
}

export function useDemo(game) {
  if (game.phase !== 'production' || !game.demos || game.work.mode === 'demo' || tableauPlan(game.work.tableau).optimal) return game;
  return { ...game, demos: game.demos - 1, work: { ...game.work, mode: 'demo', column: null, row: null, pivot: false } };
}

export function settleShift(profile) {
  const game = profile.campaign;
  if (game?.phase !== 'production') return profile;
  const { quantities, revenue, optimal } = tableauPlan(game.work.tableau);
  const point = quantities.map(Math.round);
  if (!game.work.turns || point.some((value, i) => Math.abs(value - quantities[i]) >= 1e-8)) return profile;
  const salary = shiftDetails(game).salary;
  if (game.cash < salary) return profile;
  const profit = Math.round(revenue) - salary;
  const manual = optimal && game.work.mode === 'manual';
  const report = { point, profit, salary, sales: Math.round(revenue), manual, investment: game.work.investment };
  return {
    ...profile, tokens: profile.tokens + Number(manual),
    campaign: { ...game, cash: game.cash + profit, phase: 'running',
      totals: game.totals.map((value, i) => value + point[i]), history: [...game.history, report] },
  };
}

export function finishShift(game) {
  if (game?.phase !== 'running') return game;
  return { ...game, phase: game.shift === 0 ? 'event' : 'report' };
}

export function takeEvent(game, accept) {
  if (game?.phase !== 'event') return game;
  const bonus = accept ? 200 : 0;
  return { ...game, cash: game.cash + bonus, phase: 'report', event: bonus };
}

export function nextShift(game) {
  if (game?.phase !== 'report') return game;
  if (game.shift + 1 < shiftsPerStage) {
    const next = { ...game, phase: 'development', work: null, shift: game.shift + 1, event: null };
    return game.rental ? startShift(next, 'hold') : next;
  }
  if (game.chapter + 1 >= stageCount) return { ...game, phase: 'end' };
  const location = game.chapter === 0 ? (game.totals[0] >= game.totals[1] ? 'region' : 'city') : (game.cash >= 8000 ? 'world' : 'home');
  return {
    ...game, chapter: game.chapter + 1, shift: 0, location, totals: [0, 0], rental: null,
    exchangeUsed: false, event: null, work: null, phase: 'development',
  };
}

export function buyLesson(profile, id) {
  const lesson = lessons.find(option => option.id === id);
  if (!lesson || profile.upgrades.includes(id) || profile.tokens < lesson.price) return profile;
  return { ...profile, tokens: profile.tokens - lesson.price, upgrades: [...profile.upgrades, id] };
}

export const tokenPackCost = 450;
export function exchangeTokens(profile) {
  const game = profile.campaign;
  if (!game || !['development', 'production', 'report'].includes(game.phase) || game.exchangeUsed ||
    game.cash - tokenPackCost < shiftDetails(game).salary) return profile;
  return { ...profile, tokens: profile.tokens + 2, campaign: { ...game, exchangeUsed: true, cash: game.cash - tokenPackCost } };
}
