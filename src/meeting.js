import { feasible, marginAt, simplexDirections, vertices } from './optimization.js';

const EPSILON = 1e-8;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const equal = (a, b) => Math.abs(a - b) < EPSILON;
const divisor = (a, b) => b ? divisor(b, a % b) : a;
const axis = [[1, 0], [0, 1]];

export function startingPlans(model) {
  const points = vertices(model);
  return [...axis.map(direction => {
    const peak = Math.max(0, ...points.filter(point => equal(point[1 - direction.indexOf(1)], 0)).map(point => dot(direction, point)));
    return direction.map(value => value * Math.floor(peak + EPSILON));
  }), [0, 0]];
}

export function exchangeOffers(model, point) {
  return simplexDirections(model, point).flatMap(move => {
    const border = model.limits.find(limit => equal(dot(limit.a, point), limit.max) && equal(dot(limit.a, move.next), limit.max));
    if (!border || !border.a.every(Number.isInteger)) return [];
    const [a, b] = border.a;
    const gcd = divisor(Math.abs(a), Math.abs(b));
    const primitive = [b / gcd, -a / gcd];
    const sign = Math.sign(dot(primitive, move.delta));
    const step = primitive.map(value => value ? value * sign : 0);
    const count = Math.floor(Math.max(...move.next.map((value, i) => Math.abs(value - point[i]))) / Math.max(...step.map(Math.abs)) + EPSILON);
    if (!count) return [];
    return [{ step, count, next: move.next, staysWithin: border, stops: model.limits.filter(limit => move.stops.includes(limit.id)),
      gain: marginAt(model, step) }];
  });
}

export function exchangePoint(model, point, offer, count = 1) {
  if (!offer || !Number.isInteger(count) || count < 1 || count > offer.count) return null;
  const newPoint = point.map((amount, i) => amount + count * offer.step[i]);
  return feasible(model, newPoint) ? newPoint : null;
}

export function forecastValue(branch, choices, path) {
  if (!branch.child?.remaining) return branch.child?.value ?? null;
  const branches = branch.child.branches;
  const choice = branches.find(item => item.action.id === choices.get(path));
  if (choice) return forecastValue(choice, choices, `${path}/${choice.action.id}`);
  const balances = branches.map(item => forecastValue(item, choices, `${path}/${item.action.id}`)).filter(value => value !== null);
  return balances.length ? Math.max(...balances) : null;
}
