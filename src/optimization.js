const EPS = 1e-8;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const marginAt = (model, point) => dot(model.margin, point);
export const samePoint = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < EPS);
export const feasible = (model, point) =>
  point.every(Number.isFinite) && model.limits.every(limit => dot(limit.a, point) <= limit.max + EPS);

export function vertices(model) {
  const points = [];
  for (const [i, first] of model.limits.entries()) {
    for (const second of model.limits.slice(i + 1)) {
      const [[a, b], [c, d]] = [first.a, second.a];
      const determinant = a * d - b * c;
      if (Math.abs(determinant) < EPS) continue;
      const point = [(first.max * d - b * second.max) / determinant, (a * second.max - first.max * c) / determinant];
      if (feasible(model, point) && !points.some(existing => samePoint(point, existing))) {
        points.push(point.map(value => Math.abs(value) < EPS ? 0 : value));
      }
    }
  }
  const center = points.reduce((sum, point) => sum.map((value, i) => value + point[i] / points.length), [0, 0]);
  return points.sort((a, b) => Math.atan2(a[1] - center[1], a[0] - center[0]) - Math.atan2(b[1] - center[1], b[0] - center[0]));
}

export function simplexDirections(model, point, includeNonImproving = false) {
  const polygon = vertices(model);
  const index = polygon.findIndex(vertex => samePoint(vertex, point));
  if (index < 0 || polygon.length < 2) return [];
  const neighbors = new Set([polygon[(index + 1) % polygon.length], polygon[(index + polygon.length - 1) % polygon.length]]);
  return [...neighbors]
    .filter(next => includeNonImproving || marginAt(model, next) >= marginAt(model, point) - EPS)
    .map(next => {
      const distance = Math.max(...next.map((value, i) => Math.abs(value - point[i])));
      const delta = next.map((value, i) => (value - point[i]) / distance);
      const bounds = model.limits.filter(limit => dot(limit.a, delta) > EPS).map(limit => ({
        id: limit.id, title: limit.title, distance: (limit.max - dot(limit.a, point)) / dot(limit.a, delta),
      }));
      const first = Math.min(...bounds.map(bound => bound.distance));
      return { next, delta, bounds, stops: bounds.filter(bound => Math.abs(bound.distance - first) < EPS).map(bound => bound.id) };
    });
}

export function solveSimplex(model, trace) {
  const polygon = vertices(model);
  if (!polygon.length) return null;
  let point = polygon.find(vertex => samePoint(vertex, [0, 0])) ?? polygon[0];
  const seen = new Set();
  while (true) {
    trace?.push(point);
    seen.add(point.join(','));
    const options = simplexDirections(model, point).filter(option => !seen.has(option.next.join(',')));
    options.sort((a, b) => marginAt(model, b.next) - marginAt(model, a.next) || a.next[0] - b.next[0] || a.next[1] - b.next[1]);
    if (!options.length) return { point, margin: marginAt(model, point) };
    point = options[0].next;
  }
}

export function bestInteger(model, demand) {
  let best = null;
  for (let x = 0; x <= demand[0]; x += 1) {
    for (let y = 0; y <= demand[1]; y += 1) {
      const point = [x, y];
      if (!feasible(model, point)) continue;
      const margin = marginAt(model, point);
      if (!best || margin > best.margin) best = { point, margin };
    }
  }
  return best;
}

export function bellman(start, horizon, actions, transition, key, valueOf = state => state.cash, compare = (a, b) => a - b,
  finished = () => false) {
  const memo = new Map();
  function visit(state, remaining) {
    const id = `${remaining}:${key(state)}`;
    if (memo.has(id)) return memo.get(id);
    if (!remaining || finished(state)) {
      const terminal = { id, state, remaining, value: valueOf(state), branches: [] };
      memo.set(id, terminal);
      return terminal;
    }
    const branches = actions(state).map(action => {
      const outcome = transition(state, action);
      const child = outcome.state ? visit(outcome.state, remaining - 1) : null;
      return { action, outcome, child, value: child?.value ?? null };
    });
    const best = branches.reduce((best, branch) =>
      branch.value !== null && (!best || compare(branch.value, best.value) > 0) ? branch : best, null);
    const value = best?.value ?? null;
    const node = { id, state, remaining, value, branches };
    memo.set(id, node);
    return node;
  }
  return visit(start, horizon);
}

export const lessonModel = (hours = 10) => ({
  margin: [4, 5],
  limits: [
    { id: 'x0', title: 'Объём контента', a: [-1, 0], max: 0 },
    { id: 'y0', title: 'Число заказов', a: [0, -1], max: 0 },
    { id: 'role0', title: 'Разработка', a: [2, 1], max: hours },
    { id: 'role1', title: 'Тестирование', a: [1, 2], max: 8 },
  ],
});

export function investmentLesson(horizon, cash = 20) {
  const packages = [{ id: 'hold', title: 'Сохранить резерв', price: 0, income: 5 },
    { id: 'small', title: 'Пакет за 8', price: 8, income: 8 },
    { id: 'big', title: 'Пакет за 14', price: 14, income: 12 }];
  return bellman({ cash, income: 5, equipped: false, index: 0 }, horizon,
    state => state.equipped ? packages.slice(0, 1) : packages,
    (state, action) => {
      if (action.price > state.cash) return { error: 'Кассы не хватает на покупку.' };
      const income = action.price ? action.income : state.income;
      return { income, state: { cash: state.cash - action.price + income, income, equipped: state.equipped || !!action.price, index: state.index + 1 } };
    }, state => [state.cash, state.income, state.equipped, state.index].join('/'));
}
