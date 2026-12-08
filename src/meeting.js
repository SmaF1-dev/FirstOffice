import { feasible, marginAt, samePoint, vertices } from './optimization.js';

const EPSILON = 1e-8;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const equal = (a, b) => Math.abs(a - b) < EPSILON;
export function availableLock(model, point, id) {
  return feasible(model, point) && model.limits.some(limit => limit.id === id && limit.a.every(value => value > 0) &&
    equal(dot(limit.a, point), limit.max));
}

export function allocationRange(model, point, index, lock) {
  const demand = model.limits.find(limit => limit.id === `demand${index}`)?.max ??
    Math.ceil(Math.max(0, ...vertices(model).map(vertex => vertex[index])));
  const border = availableLock(model, point, lock) ? model.limits.find(limit => limit.id === lock) : null;
  const other = 1 - index;
  const candidates = [];
  for (let amount = 0; amount <= demand; amount += 1) {
    const alternate = [...point];
    alternate[index] = amount;
    if (border) alternate[other] = (border.max - border.a[index] * amount) / border.a[other];
    if (alternate.every(Number.isInteger) && feasible(model, alternate)) candidates.push(alternate);
  }
  if (!candidates.length) return { min: 0, max: demand, step: 1, assign: amount => point.map((value, i) => i === index ? amount : value) };
  return {
    min: candidates[0][index], max: candidates.at(-1)[index],
    step: candidates.length > 1 ? candidates[1][index] - candidates[0][index] : 1,
    assign: amount => candidates.reduce((best, trial) =>
      Math.abs(trial[index] - amount) < Math.abs(best[index] - amount) ? trial : best),
  };
}

export function allocationEvidence(model, before, after, id) {
  if (samePoint(before, after) || !availableLock(model, before, id) || !availableLock(model, after, id)) return null;
  const edge = model.limits.find(limit => limit.id === id);
  const corners = vertices(model);
  return {
    before, after, held: edge.title,
    limits: model.limits.filter(limit => limit.id !== id && equal(dot(limit.a, after), limit.max) &&
      !equal(dot(limit.a, before), limit.max)).map(limit => limit.title),
    margin: marginAt(model, after) - marginAt(model, before),
    vertex: [before, after].every(point => corners.some(corner => samePoint(corner, point))),
  };
}
