const EPS = 1e-8;
const clean = value => Math.abs(value) < EPS ? 0 : value;
const rhs = 4;
const objectiveRow = prices => [-prices[0], -prices[1], 0, 0, 0];

export function makeTableau(hours, prices, coefficients = [[2, 1], [1, 2]]) {
  return {
    rows: [[...coefficients[0], 1, 0, hours[0]], [...coefficients[1], 0, 1, hours[1]], objectiveRow(prices)],
    basis: [2, 3],
  };
}

export function repriceTableau(tableau, prices) {
  const constraints = tableau.rows.slice(0, 2);
  const objective = objectiveRow(prices);
  for (const [row, column] of tableau.basis.entries()) {
    const factor = objective[column];
    if (factor === 0) continue;
    constraints[row].forEach((value, i) => { objective[i] -= factor * value; });
  }
  return { ...tableau, rows: [...constraints, objective.map(clean)] };
}

export function enteringColumns(tableau) {
  return tableau.rows[2].slice(0, rhs).flatMap((value, column) => value < -EPS ? [column] : []);
}

export function ratios(tableau, column) {
  return tableau.rows.slice(0, 2).map(row => row[column] > EPS ? row[rhs] / row[column] : null);
}

export function leavingRows(tableau, column) {
  const values = ratios(tableau, column);
  const minimum = Math.min(...values.filter(value => value !== null));
  return values.flatMap((value, row) => value !== null && Math.abs(value - minimum) < EPS ? [row] : []);
}

export function canEnter(tableau, column) {
  return Number.isInteger(column) && column >= 0 && column < rhs &&
    !tableau.basis.includes(column) && leavingRows(tableau, column).length > 0;
}

export function pivotFrames(tableau, row, column) {
  if (!canEnter(tableau, column) || !leavingRows(tableau, column).includes(row)) return [];
  const divisor = tableau.rows[row][column];
  const normalized = tableau.rows[row].map(value => clean(value / divisor));
  const basis = tableau.basis.map((value, i) => i === row ? column : value);
  let rows = tableau.rows.map((values, i) => i === row ? normalized : values);
  const frames = [{ tableau: { rows, basis }, row, operation: 'normalize', divisor }];
  for (let i = 0; i < rows.length; i += 1) {
    if (i === row) continue;
    const factor = rows[i][column];
    rows = rows.map((values, index) => index === i ? values.map((value, j) => clean(value - normalized[j] * factor)) : values);
    frames.push({ tableau: { rows, basis }, row: i, operation: 'eliminate', factor });
  }
  return frames;
}

export function tableauPlan(tableau) {
  const quantities = [0, 0];
  for (const [row, variable] of tableau.basis.entries()) {
    if (variable < 2) quantities[variable] = tableau.rows[row][rhs];
  }
  return { quantities, revenue: tableau.rows[2][rhs], optimal: enteringColumns(tableau).length === 0 };
}

export function preferredPivot(tableau) {
  const columns = enteringColumns(tableau);
  if (!columns.length) return null;
  const column = columns[0];
  const rows = leavingRows(tableau, column).sort((a, b) => tableau.basis[a] - tableau.basis[b]);
  return rows.length ? { column, row: rows[0] } : null;
}

export function shortestPivotPath(initial) {
  const basisKey = tableau => [...tableau.basis].sort((a, b) => a - b).join(',');
  const seen = new Set([basisKey(initial)]);
  const queue = [{ tableau: initial, path: [] }];
  for (let i = 0; i < queue.length; i += 1) {
    const { tableau, path } = queue[i];
    if (enteringColumns(tableau).length === 0) return path;
    for (let column = 0; column < rhs; column += 1) {
      if (!canEnter(tableau, column)) continue;
      for (const row of leavingRows(tableau, column)) {
        const next = pivotFrames(tableau, row, column).at(-1).tableau;
        const key = basisKey(next);
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ tableau: next, path: [...path, { row, column }] });
      }
    }
  }
  return null;
}

export function bestShift(hours, prices, coefficients) {
  let tableau = makeTableau(hours, prices, coefficients);
  let next;
  while ((next = preferredPivot(tableau))) tableau = pivotFrames(tableau, next.row, next.column).at(-1).tableau;
  return tableauPlan(tableau);
}
