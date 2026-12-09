import { allocationScore, allocationTable } from './bellman.js';
import { bestShift, makeTableau, repriceTableau, tableauPlan } from './tableau.js';
import { storyDestination } from './story.js';

export const demosPerCampaign = 3;
export const shiftsPerStage = 3;
export const stageCount = 3;
export const manualTokens = 2;
export const tokenPackCost = 3000;
export const lessons = [
  { id: 'column', title: 'Опорный столбец', price: 12, detail: 'Выбирает входящую переменную.' },
  { id: 'row', title: 'Опорная строка', price: 14, detail: 'Выбирает выходящую переменную.' },
  { id: 'pivot', title: 'Опорная ячейка', price: 16, detail: 'Выбирает ячейку на пересечении.' },
  { id: 'recalculate', title: 'Автопересчёт строк', price: 8, detail: 'Пересчитывает все строки после выбора опорной ячейки.' },
];

const wages = [2550, 3700, 4100];
const pay = { studio: [400, 500], social: [500, 400], lab: [460, 480] };
const marketPremium = { university: 50, city: 100, region: 125, home: 110, world: 125 };
const stock = {
  university: [10, 8], city: [11, 13], region: [13, 11], home: [13, 14], world: [14, 13],
};
const moveCosts = { city: 700, region: 500, home: 500, world: 1400 };
const openingCosts = { university: 2200, city: 2600, region: 2600, home: 2800, world: 3350 };
const revenues = {
  university: [[0, 2, 7, 12, 16], [0, 5, 9, 12, 14], [0, 3, 8, 13, 17]],
  city: [[0, 4, 10, 14, 16], [0, 6, 9, 12, 14], [0, 3, 8, 14, 17]],
  region: [[0, 4, 10, 15, 17], [0, 5, 10, 12, 15], [0, 3, 7, 14, 19]],
  home: [[0, 4, 12, 17, 20], [0, 6, 11, 13, 17], [0, 3, 8, 15, 18]],
  world: [[0, 5, 13, 18, 22], [0, 7, 12, 17, 19], [0, 4, 9, 16, 20]],
};
const directions = {
  studio: ['Своя игра', 'Контракты', 'Фестиваль'],
  social: ['Функции', 'Партнёры', 'Реклама'],
  lab: ['Прототип', 'Заказчики', 'Выставка'],
};

export const locationNames = {
  university: 'Университет', city: 'Город', region: 'Регион', home: 'Свой рынок', world: 'Мировой рынок',
};
const events = {
  university: { title: 'День открытых дверей', detail: 'Университет оплатил показ проекта.', amount: 200 },
  city: { title: 'Городской фестиваль', detail: 'Организаторы оплатили участие в программе.', amount: 300 },
  region: { title: 'Новая доставка', detail: 'Подрядчик взял доплату за срочную доставку.', amount: -250 },
  home: { title: 'Налоговая проверка', detail: 'Пришёл счёт за исправление декларации.', amount: -300 },
  world: { title: 'Международная выставка', detail: 'Партнёр оплатил показ вашей работы.', amount: 400 },
};

export const newProfile = () => ({ tokens: 0, upgrades: [], campaign: null });

export function newCampaign(company, director) {
  return {
    company, director, cash: 5000, chapter: 0, shift: 0, location: 'university',
    phase: 'development', rental: null, demos: demosPerCampaign, exchangeUsed: false,
    totals: [0, 0], history: [], development: [], work: null, event: null,
  };
}

export function shiftDetails(game) {
  return {
    hours: stock[game.location].map((hours, i) => hours + (game.rental === ['maker', 'check'][i] ? 3 : 0)),
    prices: pay[game.company].map(price => price + marketPremium[game.location]), salary: wages[game.chapter] + (game.location === 'world' ? 250 : 0),
  };
}

export function restoreShiftPrices(game) {
  if (game?.phase !== 'production' || !game.work) return game;
  const { prices } = shiftDetails(game);
  return { ...game, work: { ...game.work, tableau: repriceTableau(game.work.tableau, prices) } };
}

export function developmentDetails(game) {
  return { titles: directions[game.company], rewards: revenues[game.location], cost: openingCosts[game.location], rate: 190 };
}

export function stageEvent(game) {
  return events[game.location];
}

function endInDebt(game, required) {
  return { ...game, phase: 'end', bankrupt: true, due: required };
}

function openShift(game) {
  const { hours, prices, salary } = shiftDetails(game);
  if (game.cash < salary) return endInDebt(game, salary);
  return { ...game, phase: 'production', work: {
    tableau: makeTableau(hours, prices), column: null, row: null, pivot: false,
    mode: 'manual', turns: 0, trace: [[0, 0]], mistakes: 0,
  } };
}

export const freeForecasts = 2;

export function forecastPrice(game) {
  return (game.forecastCount ?? 0) < freeForecasts ? 0 : 50;
}

function developmentForecast(game, plan, fee) {
  if (game.phase !== 'development' || !Array.isArray(plan)) return null;
  const { rewards, rate, cost } = developmentDetails(game);
  const score = allocationScore(rewards, plan);
  if (score === null || game.cash < fee) return null;
  const revenue = score * rate;
  return { plan: [...plan], opening: game.cash, revenue, cost, fee, balance: game.cash - fee + revenue - cost };
}

export function openDevelopmentPlan(game, plan) {
  const fee = forecastPrice(game);
  const forecast = developmentForecast(game, plan, fee);
  if (!forecast) return game;
  return { ...game, cash: game.cash - fee, forecastCount: (game.forecastCount ?? 0) + 1, cashForecast: forecast };
}

export function forecastDevelopment(game, plan) {
  const opened = game.cashForecast;
  if (!opened || !Array.isArray(plan) || !opened.plan.every((units, index) => units === plan[index])) return game;
  if (opened.opening - opened.fee === game.cash) return game;
  const forecast = developmentForecast(game, plan, 0);
  return forecast ? { ...game, cashForecast: forecast } : game;
}

export function startShift(game, plan) {
  if (game.phase !== 'development' || !Array.isArray(plan)) return game;
  const { rewards, cost, rate } = developmentDetails(game);
  const score = allocationScore(rewards, plan);
  if (score === null) return game;
  if (game.cash < cost) return endInDebt(game, cost);
  const value = allocationTable(rewards)[0][4].value;
  const profit = score * rate - cost;
  const development = [...(game.development ?? []), { location: game.location, plan, score, value, profit }];
  return openShift({ ...game, cash: game.cash + profit, development, developmentExercise: null });
}

export function useDemo(game) {
  if (game.phase !== 'production' || !game.demos || game.work.pivotStep || game.work.mode === 'demo' || tableauPlan(game.work.tableau).optimal) return game;
  return { ...game, demos: game.demos - 1, work: { ...game.work, mode: 'demo', column: null, row: null, pivot: false } };
}

export function launchPlan(game) {
  const { quantities, optimal } = tableauPlan(game.work.tableau);
  const { prices, hours, salary } = shiftDetails(game);
  const point = quantities.map(value => Math.floor(value + 1e-8));
  const sales = point.reduce((sum, units, i) => sum + units * prices[i], 0);
  return { point, sales, optimal, profit: sales - salary, salary, missed: Math.max(0, Math.round(bestShift(hours, prices).revenue) - sales) };
}

export function settleShift(profile) {
  const game = profile.campaign;
  if (game?.phase !== 'production' || game.work.pivotStep) return profile;
  const plan = launchPlan(game);
  if (game.cash < plan.salary) return { ...profile, campaign: endInDebt(game, plan.salary) };
  if ((!game.history.length && !game.work.turns) || (game.work.mode === 'demo' && !plan.optimal)) return profile;
  const manual = plan.optimal && game.work.mode === 'manual' && (game.work.mistakes ?? 0) === 0;
  const report = { ...plan, manual, mistakes: game.work.mistakes ?? 0, location: game.location };
  return {
    ...profile, tokens: profile.tokens + (manual ? manualTokens : 0),
    campaign: { ...game, cash: game.cash + plan.profit, phase: 'running',
      totals: game.totals.map((value, i) => value + plan.point[i]), history: [...game.history, report] },
  };
}

export function finishShift(game) {
  if (game?.phase !== 'running') return game;
  return { ...game, phase: game.shift === 0 ? 'event' : 'report' };
}

export function takeEvent(game, accept) {
  if (game?.phase !== 'event') return game;
  const bonus = accept ? stageEvent(game).amount : 0;
  if (game.cash + bonus < 0) return endInDebt(game, -bonus);
  return { ...game, cash: game.cash + bonus, phase: 'report', event: bonus };
}

export function nextShift(game) {
  if (game?.phase !== 'report') return game;
  if (game.shift + 1 < shiftsPerStage) return openShift({ ...game, shift: game.shift + 1, event: null });
  if (game.chapter + 1 >= stageCount) return { ...game, phase: 'end' };
  const location = storyDestination(game);
  const moving = moveCosts[location];
  if (game.cash < moving) return endInDebt(game, moving);
  return {
    ...game, chapter: game.chapter + 1, shift: 0, location, totals: [0, 0], rental: null,
    moving, cash: game.cash - moving,
    event: null, work: null, phase: 'development', forecastCount: 0, cashForecast: null,
  };
}

export function buyLesson(profile, id) {
  const lesson = lessons.find(option => option.id === id);
  if (!lesson || profile.upgrades.includes(id) || profile.tokens < lesson.price ||
    !profile.campaign || profile.campaign.chapter < stageCount - 1) return profile;
  return { ...profile, tokens: profile.tokens - lesson.price, upgrades: [...profile.upgrades, id] };
}

export function exchangeTokens(profile) {
  const game = profile.campaign;
  if (!game || !['development', 'production', 'report'].includes(game.phase) ||
    game.exchangeUsed || game.cash - tokenPackCost < shiftDetails(game).salary) return profile;
  return { ...profile, tokens: profile.tokens + 1, campaign: { ...game, exchangeUsed: true, cash: game.cash - tokenPackCost } };
}
