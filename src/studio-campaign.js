import { bench, makeBrief, offices, projectById, projects, workerById } from './studio-projects.js';
import { advanceShift, completeBlocks, forecastProject, initialProgress, shiftPlans, shiftResources } from './studio-planning.js';

export const openingCash = 675;
const clients = projects.slice(0, 3);

export function newStudio(director) {
  return {
    director, phase: 'intro', cash: openingCash, day: 1, staff: [], assigned: [], office: 0, bench: false,
    active: null, reports: [], contracts: [], ending: null,
  };
}

export function offers(studio) {
  if (studio.active || studio.ending) return [];
  if (studio.contracts.length === 0) return clients.slice(0, 1);
  const pending = clients.filter(project => !studio.contracts.some(report => report.id === project.id));
  if (pending.length) return pending;
  return studio.contracts.some(report => report.id === 'demo') ? projects.slice(4) : projects.slice(3, 4);
}

export const hasAnalyst = studio => studio.staff.includes('analyst');
export const canHire = (studio, id) => {
  const worker = workerById[id];
  return !!worker && !studio.ending && !studio.staff.includes(id)
    && studio.staff.length < offices[studio.office].seats && studio.contracts.length >= (worker.unlock ?? 0);
};

export function staffChange(studio, action, id) {
  const onStaff = studio.staff.includes(id);
  if (studio.ending || (action === 'hire' ? !canHire(studio, id) : !onStaff)) return studio;
  if (action === 'hire') return { ...studio, staff: [...studio.staff, id], assigned: [...studio.assigned, id] };
  if (action === 'fire') return { ...studio, staff: studio.staff.filter(person => person !== id), assigned: studio.assigned.filter(person => person !== id) };
  if (action === 'assign' && id !== 'analyst') {
    const assigned = studio.assigned.includes(id) ? studio.assigned.filter(person => person !== id) : [...studio.assigned, id];
    return { ...studio, assigned };
  }
  return studio;
}

export function invest(studio, id) {
  if (!studio.contracts.length || studio.ending) return studio;
  if (id === 'bench' && !studio.bench && studio.cash >= bench.price) {
    return { ...studio, bench: true, cash: studio.cash - bench.price };
  }
  const next = offices[studio.office + 1];
  if (id === 'office' && next && studio.cash >= next.price) {
    return { ...studio, office: studio.office + 1, cash: studio.cash - next.price };
  }
  return studio;
}

export function signBrief(studio, id, terms) {
  if (!offers(studio).some(project => project.id === id)) return studio;
  const brief = makeBrief(id, terms);
  if (!brief) return studio;
  const cash = studio.cash + brief.advance;
  return { ...studio, cash, active: { brief, progress: initialProgress(brief, cash), openingCash: studio.cash } };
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
  return { forecast, day: first?.day ?? studio.day, reports: project.shifts };
}

export function runStudioShift(studio, planId) {
  if (!studio.active || studio.ending) return studio;
  const { brief, openingCash } = studio.active;
  const progress = projectProgress(studio);
  const resources = shiftResources(studio, brief.hours);
  const plan = shiftPlans(brief, progress, resources).find(option => option.id === planId);
  if (!plan) return studio;
  const outcome = advanceShift(brief, progress, plan);
  const { state, result } = outcome;
  const worked = !state.broke || !!result;
  const office = { staff: studio.staff, assigned: studio.assigned, office: studio.office, bench: studio.bench };
  const report = {
    day: studio.day, id: brief.id, brief, before: progress, office, planId, plan,
    payroll: worked ? resources.people.map(({ id, name, time, wage, pay, assigned }) => ({ id, name, time, wage, pay, assigned })) : [],
    dev: state.dev, qa: state.qa, accepted: state.accepted, ready: completeBlocks(state.qa),
    released: worked ? plan.ready : 0, cashBefore: studio.cash, cash: state.cash,
    wages: worked ? plan.wages : 0, rent: worked ? plan.rent : 0,
    income: worked ? plan.income : 0, cost: worked ? plan.cost : 0,
    due: outcome.due ?? null, obligation: outcome.obligation ?? null, binding: worked ? plan.binding : [],
    free: worked ? plan.load.reduce((total, worker) => total + worker.free, 0) : 0, result: result ?? null,
  };
  const next = {
    ...studio, cash: state.cash, day: studio.day + 1, reports: [...studio.reports, report],
    active: state.left ? { ...studio.active, progress: state } : null,
  };
  if (state.broke) return { ...next, phase: 'end', ending: { id: 'bankrupt', report } };
  if (!result) return next;

  const contract = { id: brief.id, result, net: state.cash - openingCash, day: studio.day };
  next.contracts = [...studio.contracts, contract];
  const final = {
    demo: result.requiredMet ? null : 'delayed',
    independent: result.requiredMet ? 'independent' : 'delayed',
    publisher: result.requiredMet ? 'publisher' : 'awaits-build',
  }[brief.id];
  return final ? { ...next, phase: 'end', ending: { id: final, report } } : next;
}

export function controlExample(strategy) {
  const studio = { staff: ['dev', 'qa'], assigned: ['dev', 'qa'], office: 1, bench: false };
  const brief = makeBrief('fair', { required: 6 });
  const start = initialProgress(brief, 1250);
  const expanded = staffChange({ ...studio, contracts: [projectById.fair] }, 'hire', 'qa-extra');
  if (strategy === 'early') return { brief, ...forecastProject(brief, start, expanded) };
  const first = forecastProject(brief, start, studio);
  if (strategy !== 'late') return { brief, ...first };
  const [shift] = first.route;
  const next = forecastProject(brief, shift.child.state, expanded);
  return { brief, ...first, next, route: [shift, ...next.route], result: next.result };
}
