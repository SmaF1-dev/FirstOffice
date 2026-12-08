import { feasible, marginAt, simplexDirections, vertices } from './optimization.js';

const EPSILON = 1e-8;

export function simplexStart(model) {
  if (feasible(model, [0, 0])) return [0, 0];
  return vertices(model).sort((a, b) => a[0] + a[1] - b[0] - b[1])[0] ?? null;
}

export function improvingMoves(model, point) {
  return simplexCandidates(model, point).filter(move => move.gain > EPSILON);
}

export function simplexCandidates(model, point) {
  if (!point) return [];
  return simplexDirections(model, point, true).map(move => ({ ...move, gain: marginAt(model, move.next) - marginAt(model, point) }));
}

export function simplexTurn(model, point, direction, limit) {
  const move = simplexCandidates(model, point)[direction];
  if (!move) return { ok: false, error: 'Сначала выберите направление.' };
  if (move.gain <= EPSILON) return { ok: false, error: 'Этот шаг не увеличит маржу. Выберите направление с положительным изменением.' };
  const selected = move.bounds.find(bound => bound.id === limit);
  if (!selected) return { ok: false, error: 'Выберите, на каком ресурсе остановится шаг.' };
  const first = move.bounds.find(bound => move.stops.includes(bound.id));
  if (!move.stops.includes(limit)) return { ok: false, selected, first };
  const after = move.next.map(amount => Math.abs(amount - Math.round(amount)) < EPSILON ? Math.round(amount) : amount);
  const evidence = {
    before: point, after, held: model.limits.find(bound =>
      Math.abs(bound.a[0] * point[0] + bound.a[1] * point[1] - bound.max) < EPSILON &&
      Math.abs(bound.a[0] * after[0] + bound.a[1] * after[1] - bound.max) < EPSILON)?.title,
    limits: move.bounds.filter(bound => move.stops.includes(bound.id)).map(bound => bound.title),
    margin: marginAt(model, after) - marginAt(model, point), vertex: true,
  };
  return { ok: true, point: after, evidence, whole: after.every(Number.isInteger) };
}

export function bellmanRows(root) {
  const rows = new Map();
  function visit(node, rootRow = false) {
    if (!node?.remaining || rows.has(node.id)) return;
    for (const branch of node.branches) visit(branch.child);
    rows.set(node.id, { node, root: rootRow });
  }
  visit(root, true);
  return [...rows.values()];
}

export function reverseTree(root) {
  const nodes = new Map();
  const parents = new Map();
  const endings = [];
  function visit(node) {
    if (nodes.has(node.id)) return;
    nodes.set(node.id, node);
    if (!node.remaining) endings.push(node);
    for (const branch of node.branches) {
      if (!branch.child) continue;
      const links = parents.get(branch.child.id) ?? [];
      links.push({ from: node, action: branch.action, outcome: branch.outcome });
      parents.set(branch.child.id, links);
      visit(branch.child);
    }
  }
  visit(root);
  return { nodes, parents, endings };
}

export function continuationValue(branch, marks) {
  if (!branch.child) return null;
  return branch.child.remaining ? marks.get(branch.child.id) : branch.child.state.cash;
}

export function recordBellman(node, id, marks) {
  const options = node.branches.map(branch => ({ branch, value: continuationValue(branch, marks) }));
  if (options.some(option => option.value === undefined)) return { ok: false, error: 'Сначала заполните следующие смены.' };
  const option = options.find(item => item.branch.action.id === id);
  const available = options.filter(item => item.value !== null);
  if (!available.length && id === 'unavailable') {
    marks.set(node.id, null);
    return { ok: true, value: null };
  }
  if (!option || option.value === null) return { ok: false, error: 'Эта ветка прекращается до конца расчёта.' };
  const best = Math.max(...available.map(item => item.value));
  if (option.value !== best) return { ok: false, value: option.value, best };
  marks.set(node.id, best);
  return { ok: true, value: best };
}
