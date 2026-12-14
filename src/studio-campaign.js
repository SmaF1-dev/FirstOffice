import { heroProfile, resolveHero } from './studio-hero.js';
import { adjustedWage, bench, clientOffers, clientOfferWindow, extraDesk, makeBrief, makeCandidates, officeCapacity, offices, projectById, projects, studioWorker } from './studio-projects.js';
import { advanceShift, availableShiftPlans, deliveredBlocks, forecastProject, initialProgress, roundCash, shiftPlans, shiftResources } from './studio-planning.js';
import { eventFromSignal, pickStudioEvent, randomFor } from './studio-events.js';
import { findFurniturePosition, studioFurniture } from './studio-layout.js';

export const openingCash = 1000;
export const shiftDuration = 10_000;
export const flowerStages = 5;
export const projectAnalysisPrice = 120;
const economyVersion = 3;
const wateringsPerStage = 3;
const maxFlowerWaterings = (flowerStages - 1) * wateringsPerStage;

const flowerWaterings = value => Number.isInteger(value) ? Math.min(maxFlowerWaterings, Math.max(0, value)) : 0;

export function flowerGrowth(studio) {
  const waterings = flowerWaterings(studio.flowerWaterings);
  return {
    stage: Math.floor(waterings / wateringsPerStage),
    remaining: waterings === maxFlowerWaterings ? 0 : wateringsPerStage - waterings % wateringsPerStage,
  };
}

export function waterFlower(studio, now) {
  if (!studio.pending || now >= studio.pending.endsAt || studio.wateredShift === studio.day) return studio;
  const waterings = Math.min(maxFlowerWaterings, flowerWaterings(studio.flowerWaterings) + 1);
  return { ...studio, wateredShift: studio.day, flowerWaterings: waterings };
}

export function newStudio(director, seed = 0, profile) {
  return {
    director: resolveHero(director).id, ...(profile ? { profile: heroProfile(director, profile) } : {}), phase: 'intro', cash: openingCash, day: 1, staff: [], assigned: [], office: 0, bench: false,
    active: null, reports: [], contracts: [], analyzedProjects: [], ending: null,
    seed, candidates: makeCandidates(seed), economyVersion, seats: [null, null], knownOffers: [], orderDeadlines: {}, declinedOrders: [], draftTerms: {},
    furniture: {}, extraDesk: false, flowerWaterings: 0,
    pending: null, reportDue: false, signal: null, seenEvents: [], cashHistory: [], deferred: [],
    guide: { step: 0, reached: 0, hidden: false, bench: false, rush: false }, rushDay: null,
  };
}

function withNewDeadlines(studio, projects) {
  const missing = projects.filter(({ id }) => !Number.isInteger(studio.orderDeadlines?.[id]));
  if (!missing.length) return studio;
  const deadlines = Object.fromEntries(missing.map(project =>
    [project.id, studio.day + clientOfferWindow(project) - 1]));
  return { ...studio, orderDeadlines: { ...studio.orderDeadlines, ...deadlines } };
}

function revealOffers(studio) {
  if (!studio.contracts.some(contract => contract.id === 'fair') || !canViewClientOrders(studio)) return studio;
  const known = studio.knownOffers ?? [];
  const revealed = withNewDeadlines(studio, inboxOffers(studio));
  if (revealed.pending || revealed.active) return revealed;
  const vacancies = Math.max(0, 2 - inboxOffers(revealed).length);
  const arrivals = clientOffers.filter(project => !known.includes(project.id)).slice(0, vacancies);
  return arrivals.length ? withNewDeadlines({ ...revealed, knownOffers: [...known, ...arrivals.map(project => project.id)] }, arrivals) : revealed;
}

function assignSeats(staff, capacity, previous = []) {
  const seats = Array.from({ length: capacity }, (_, index) => previous[index] ?? null);
  const unseated = staff.filter(id => !seats.includes(id));
  return seats.map(id => id ?? unseated.shift() ?? null);
}

export function restoreStudio(saved) {
  if (!saved) return saved;
  const state = { ...newStudio(saved.director, saved.seed ?? 0), ...saved };
  const previousEconomy = saved.economyVersion ?? 1;
  if (previousEconomy < economyVersion) {
    state.candidates = saved.candidates?.map(worker => ({
      ...worker, wage: previousEconomy < 2 ? adjustedWage(worker.wage) : Math.round(worker.wage),
    })) ?? state.candidates;
    state.economyVersion = economyVersion;
  }
  state.director = resolveHero(state.director).id;
  const previousWatering = Number(Number.isInteger(saved.wateredShift) && saved.wateredShift > 0);
  state.flowerWaterings = flowerWaterings(saved.flowerWaterings ?? previousWatering);
  if (saved.profile != null) state.profile = heroProfile(state.director, saved.profile);
  delete state.deskItems;
  delete state.queue;
  if (state.staff.includes('analyst')) {
    state.analyzedProjects = [...new Set([
      ...state.analyzedProjects, ...state.reports.map(report => report.id),
      state.active?.brief.id,
    ].filter(Boolean))];
    state.staff = state.staff.filter(id => id !== 'analyst');
    state.assigned = state.assigned.filter(id => id !== 'analyst');
  }
  state.seats = assignSeats(state.staff, officeCapacity(state), saved.seats?.map(id => id === 'analyst' ? null : id));
  state.deferred = state.deferred.filter(change => change.id !== 'analyst');
  if (state.pending && state.pending.duration !== shiftDuration) {
    const startedAt = state.pending.endsAt - (state.pending.duration ?? 30_000);
    state.pending = { ...state.pending, endsAt: startedAt + shiftDuration, duration: shiftDuration };
  }
  if (!saved.guide && (state.reports.length || state.active)) state.guide = { ...state.guide, step: 9, reached: 9 };
  return revealOffers(state);
}

const finishedDemo = studio => studio.contracts.some(report => report.id === 'demo');
const canViewClientOrders = studio => !studio.ending && studio.active?.brief.id !== 'demo' && !finishedDemo(studio);

export function orderShiftsLeft(studio, id) {
  const deadline = studio.orderDeadlines?.[id];
  return Number.isInteger(deadline) ? Math.max(0, deadline - studio.day + 1) : Infinity;
}

export function inboxOffers(studio) {
  if (!canViewClientOrders(studio)) return [];
  const declined = studio.declinedOrders ?? [];
  return (studio.knownOffers ?? []).filter(id => id !== studio.active?.brief.id && !declined.includes(id) &&
    orderShiftsLeft(studio, id) > 0 && !studio.contracts.some(report => report.id === id)).map(id => projectById[id]).filter(Boolean);
}

export function declineOrder(studio, id) {
  if (!inboxOffers(studio).some(project => project.id === id)) return studio;
  const draftTerms = { ...studio.draftTerms };
  delete draftTerms[id];
  return revealOffers({ ...studio, draftTerms, declinedOrders: [...(studio.declinedOrders ?? []), id] });
}

export function offers(studio) {
  if (studio.pending || studio.active || studio.ending) return [];
  if (studio.contracts.length === 0) return projects.slice(0, 1);
  if (finishedDemo(studio)) return projects.slice(4);
  const revealed = revealOffers(studio);
  const clients = inboxOffers(revealed);
  const noClientOrdersLeft = !clients.length && revealed.knownOffers?.length === clientOffers.length;
  return studio.contracts.length >= 3 || noClientOrdersLeft ? [...clients, projectById.demo] : clients;
}

export function orderCatalog(studio) {
  const signable = offers(studio);
  const clients = inboxOffers(studio);
  const knownClientsExhausted = !clients.length && studio.knownOffers?.length === clientOffers.length;
  const demo = canViewClientOrders(studio) && (studio.contracts.length >= 3 || knownClientsExhausted)
    ? [projectById.demo] : [];
  const all = new Map([...clients, ...signable, ...demo].map(project => [project.id, project]));
  return [...all.values()].map(project => ({ project, canSign: signable.includes(project), canDecline: clients.includes(project) }));
}

export const canConsultAnalyst = studio => studio.contracts.length >= 2;
export const hasProjectAnalysis = (studio, id) => studio.analyzedProjects?.includes(id) ?? false;

export function buyProjectAnalysis(studio, id) {
  if (!projectById[id] || hasProjectAnalysis(studio, id) || studio.pending || !canConsultAnalyst(studio) || studio.cash < projectAnalysisPrice ||
    (studio.active?.brief.id !== id && !studio.reports.some(report => report.id === id))) return studio;
  const next = { ...studio, cash: roundCash(studio.cash - projectAnalysisPrice),
    analyzedProjects: [...(studio.analyzedProjects ?? []), id] };
  return entry(next, `Разбор ТЗ «${projectById[id].title}»`, -projectAnalysisPrice);
}

export const canHire = (studio, id) => {
  const worker = studioWorker(studio, id);
  return !!worker && worker.skill !== 'analysis' && !studio.ending && !studio.staff.includes(id)
    && studio.staff.length < officeCapacity(studio) && studio.contracts.length >= (worker.unlock ?? 0);
};

export function staffChange(studio, action, id) {
  const onStaff = studio.staff.includes(id);
  if (studio.pending || studio.ending || (action === 'hire' ? !canHire(studio, id) : !onStaff)) return studio;
  if (action === 'hire') {
    const staff = [...studio.staff, id];
    return { ...studio, staff, assigned: [...studio.assigned, id], seats: assignSeats(staff, officeCapacity(studio), studio.seats) };
  }
  if (action === 'fire') return { ...studio, staff: studio.staff.filter(person => person !== id), assigned: studio.assigned.filter(person => person !== id),
    seats: studio.seats?.map(person => person === id ? null : person) };
  if (action === 'assign' && id !== 'analyst') {
    const assigned = studio.assigned.includes(id) ? studio.assigned.filter(person => person !== id) : [...studio.assigned, id];
    return { ...studio, assigned };
  }
  return studio;
}

export function seatWorker(studio, seat, id) {
  if (!Number.isInteger(seat) || seat < 0 || seat >= studio.seats.length || !studio.staff.includes(id)) return studio;
  const seats = [...studio.seats];
  const previous = seats.indexOf(id);
  if (previous === seat) return studio;
  if (previous >= 0) seats[previous] = seats[seat];
  seats[seat] = id;
  return { ...studio, seats };
}

function entry(studio, title, amount, day = studio.day) {
  return { ...studio, cashHistory: [...(studio.cashHistory ?? []), { day, title, amount }] };
}

function installFurniture(studio, id) {
  const level = studio.office + 1;
  const items = studioFurniture(level, studio.bench, officeCapacity(studio));
  const positions = studio.furniture?.[studio.office] ?? {};
  const position = findFurniturePosition(level, items, positions, id);
  if (!position) return null;
  return { ...studio, furniture: { ...studio.furniture,
    [studio.office]: { ...positions, [id]: position } } };
}

const installBench = studio => installFurniture({ ...studio, bench: true }, 'server');

export function invest(studio, id) {
  if (!studio.contracts.length || studio.ending || studio.pending) return studio;
  if (id === 'bench' && !studio.bench && studio.cash >= bench.price) {
    const installed = installBench(studio);
    return installed ? entry({ ...installed, cash: roundCash(studio.cash - bench.price) }, bench.title, -bench.price) : studio;
  }
  const next = offices[studio.office + 1];
  if (id === 'extra-desk' && !next && !studio.extraDesk && studio.cash >= extraDesk.price) {
    const upgraded = { ...studio, extraDesk: true };
    const installed = installFurniture(upgraded, 'desk4');
    return installed ? entry({ ...installed, cash: roundCash(studio.cash - extraDesk.price),
      seats: assignSeats(studio.staff, officeCapacity(upgraded), studio.seats) }, extraDesk.title, -extraDesk.price) : studio;
  }
  if (id === 'office' && next && studio.cash >= next.price) {
    return entry({ ...studio, office: studio.office + 1, cash: roundCash(studio.cash - next.price),
      seats: Array.from({ length: next.seats }, (_, index) => studio.seats?.[index] ?? null) }, next.title, -next.price);
  }
  return studio;
}

export function signBrief(studio, id, terms) {
  const current = revealOffers(studio);
  if (!offers(current).some(project => project.id === id)) return studio;
  const brief = makeBrief(id, terms, orderShiftsLeft(current, id));
  if (!brief) return studio;
  const cash = studio.cash + brief.advance;
  return { ...current, cash, rushDay: null,
    active: { brief, progress: initialProgress(brief, cash), openingCash: studio.cash } };
}

export const projectProgress = studio => ({ ...studio.active.progress, cash: studio.cash });

export function forecastStudio(studio) {
  return forecastProject(studio.active.brief, projectProgress(studio), studio);
}

export function projectHistory(studio) {
  const groups = new Map();
  for (const report of studio.reports) {
    if (!groups.has(report.id)) groups.set(report.id, { brief: report.brief, shifts: [] });
    groups.get(report.id).shifts.push(report);
  }
  const active = studio.active?.brief;
  if (active && !groups.has(active.id)) groups.set(active.id, { brief: active, shifts: [] });
  return [...groups.values()].reverse();
}

export function projectBaseline(studio, project) {
  const first = project.shifts[0];
  const before = first?.before ?? projectProgress(studio);
  const forecast = forecastProject(project.brief, before, first?.office ?? studio);
  return { forecast, brief: project.brief, day: first?.day ?? studio.day, reports: project.shifts };
}

export function runStudioShift(studio, planId) {
  if (!studio.active || studio.ending || studio.pending) return studio;
  const { brief, openingCash } = studio.active;
  const progress = projectProgress(studio);
  const resources = shiftResources(studio, brief.hours);
  const plan = shiftPlans(brief, progress, resources).find(option => option.id === planId);
  if (!plan) return studio;
  const outcome = advanceShift(brief, progress, plan);
  const { state, result } = outcome;
  const worked = !state.broke || !!result;
  const office = { staff: studio.staff, assigned: studio.assigned, office: studio.office, bench: studio.bench,
    ...(studio.candidates ? { candidates: studio.candidates } : {}) };
  const report = {
    day: studio.day, id: brief.id, brief, before: progress, office, planId, plan,
    payroll: worked ? resources.people.map(({ id, name, time, wage, pay, assigned }) => ({ id, name, time, wage, pay, assigned })) : [],
    dev: state.dev, qa: state.qa, reviewPrep: state.reviewPrep, accepted: state.accepted,
    ready: deliveredBlocks(brief, state.dev, state.qa),
    released: worked ? plan.ready : 0, cashBefore: studio.cash, cash: state.cash,
    wages: worked ? plan.wages : 0, rent: worked ? plan.rent : 0,
    income: worked ? plan.income : 0, cost: worked ? plan.cost : 0,
    due: outcome.due ?? null, obligation: outcome.obligation ?? null, binding: worked ? plan.binding : [],
    free: worked ? plan.load.reduce((total, worker) => total + worker.free, 0) : 0, result: result ?? null,
  };
  let next = {
    ...studio, cash: state.cash, day: studio.day + 1, reports: [...studio.reports, report],
    active: state.left ? { ...studio.active, progress: state } : null,
  };
  if (report.cost) next = entry(next, 'Зарплата и аренда', -report.cost, report.day);
  if (report.income) next = entry(next, 'Срочная клиентская правка', report.income, report.day);
  if (result?.payment) next = entry(next, projectById[brief.id].title, result.payment, report.day);
  if (result?.launchFee && !state.broke) next = entry(next, 'Размещение игры', -result.launchFee, report.day);
  if (state.broke) return { ...next, phase: 'end', ending: { id: 'bankrupt', report } };
  if (!result) return revealOffers(next);

  const contract = { id: brief.id, result, net: roundCash(state.cash - openingCash), day: studio.day };
  next.contracts = [...studio.contracts, contract];
  const final = {
    demo: result.requiredMet ? null : 'delayed',
    independent: result.requiredMet ? 'independent' : 'delayed',
    publisher: result.requiredMet ? 'publisher' : 'awaits-build',
  }[brief.id];
  return final ? { ...next, phase: 'end', ending: { id: final, report } } : revealOffers(next);
}

export function startStudioShift(studio, planId, now) {
  if (studio.reportDue || (planId.startsWith('1-') && studio.rushDay !== studio.day)) return studio;
  const next = runStudioShift(studio, planId);
  if (next === studio) return studio;
  const actual = next.reports.at(-1);
  const choices = availableShiftPlans(actual.brief, actual.before, shiftResources(actual.office, actual.brief.hours), studio.rushDay === studio.day);
  const report = { ...actual, optionIds: [...new Set([...choices.map(plan => plan.id), planId])] };
  const event = studio.day % 2 === 0
    ? pickStudioEvent(randomFor((studio.seed ?? 0) ^ Math.imul(studio.day, 0x9e3779b1)), studio.seenEvents ?? [], studio) : null;
  return { ...studio, cash: roundCash(studio.cash - report.cost),
    signal: event ? { id: event.id, amount: event.amount, day: studio.day } : null,
    missedChanges: [],
    eventReceipt: null, eventPending: null, seenEvents: event ? [...(studio.seenEvents ?? []), event.id] : (studio.seenEvents ?? []),
    pending: { endsAt: now + shiftDuration, duration: shiftDuration, report, active: next.active, ending: next.ending, contracts: next.contracts,
      cashHistory: next.cashHistory, knownOffers: next.knownOffers, orderDeadlines: next.orderDeadlines } };
}

export function deferChange(studio, action, id) {
  if (!studio.pending) return action === 'invest' ? invest(studio, id) : staffChange(studio, action, id);
  const deferred = studio.deferred ?? [];
  return { ...studio, deferred: deferred.some(change => change.action === action && change.id === id)
    ? deferred.filter(change => change.action !== action || change.id !== id)
    : [...deferred.filter(change => change.id !== id), { action, id }] };
}

function applyEvent(studio, signal) {
  const event = eventFromSignal(signal);
  let next = { ...studio, eventReceipt: { id: event.id, amount: event.amount } };
  if (event.effect === 'bench') {
    if (studio.bench || studio.cash + event.amount < 0) return { ...next, eventReceipt: { id: event.id, amount: 0, missed: true } };
    const installed = installBench(next);
    if (!installed) return { ...next, eventReceipt: { id: event.id, amount: 0, missed: true } };
    next = installed;
  }
  if (event.effect === 'leave' && studio.staff.length) {
    const id = studio.staff.at(-1);
    next = { ...staffChange({ ...next, ending: null }, 'fire', id), ending: next.ending };
    next.eventReceipt.worker = studioWorker(studio, id).name;
  }
  if (event.effect === 'end') {
    next.phase = 'end';
    next.ending = { id: 'disaster', report: studio.reports.at(-1), event: event.id };
  }
  if (event.amount) next = entry({ ...next, cash: roundCash(next.cash + event.amount) }, event.title, event.amount, signal.day);
  return next;
}

export function activateEvent(studio) {
  if (!studio.signal || studio.ending) return studio;
  const signal = studio.signal;
  const next = { ...studio, signal: null };
  return studio.pending ? { ...next, eventPending: signal } : applyEvent(next, signal);
}

export function settleStudioShift(studio, now) {
  const pending = studio.pending;
  if (!pending || now < pending.endsAt) return studio;
  const report = pending.report;
  let next = { ...studio, pending: null, day: report.day + 1, reports: [...studio.reports, report],
    cash: report.cash, active: pending.active, ending: pending.ending, cashHistory: pending.cashHistory,
    contracts: pending.contracts, knownOffers: pending.knownOffers,
    orderDeadlines: { ...studio.orderDeadlines, ...pending.orderDeadlines }, deferred: [], reportDue: true, eventPending: null,
    phase: pending.ending ? 'end' : 'office' };
  if (studio.eventPending) next = applyEvent(next, studio.eventPending);
  if (next.ending) return next;
  const missed = [];
  for (const change of studio.deferred ?? []) {
    const changed = deferChange(next, change.action, change.id);
    if (changed === next) missed.push(change);
    next = changed;
  }
  return revealOffers(missed.length ? { ...next, missedChanges: missed } : next);
}

export function controlExample(strategy, hours = 6, required = 6, statistics) {
  const studio = { staff: ['dev', 'qa'], assigned: ['dev', 'qa'], office: 1, bench: false };
  const brief = makeBrief('fair', { required, hours });
  const start = initialProgress(brief, 1250);
  const expanded = staffChange({ ...studio, contracts: [projectById.fair] }, 'hire', 'qa-extra');
  if (strategy === 'early') return { brief, ...forecastProject(brief, start, expanded, undefined, statistics) };
  const first = forecastProject(brief, start, studio, undefined, statistics);
  if (strategy !== 'late') return { brief, ...first };
  const [shift] = first.route;
  if (!shift?.child.state.left) return { brief, ...first };
  const next = forecastProject(brief, shift.child.state, expanded, undefined, statistics);
  return { brief, ...first, next, route: [shift, ...next.route], result: next.result };
}
