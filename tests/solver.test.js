import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function runSolver(file) {
  return spawnSync(process.execPath, ['app/src/solve.mjs', `app/data/${file}.json`], {
    cwd: new URL('../', import.meta.url),
    encoding: 'utf8',
  });
}

for (const [strategy, qa, ready, payment, cash] of [
  ['base', [2, 1], 3, 0, 778],
  ['late', [2, 3], 5, 0, 718],
  ['early', [3, 3], 6, 1080, 1738],
]) {
  test(`Решатель печатает проверяемый результат, сценарий ${strategy}`, () => {
    const process = runSolver(`fair-${strategy}`);
    assert.equal(process.status, 0, process.stderr);
    const output = JSON.parse(process.stdout);
    assert.deepEqual(output.shifts.map(shift => shift.dev), [3, 3]);
    assert.deepEqual(output.shifts.map(shift => shift.qa), qa);
    assert.equal(output.criterion.ready, ready);
    assert.equal(output.criterion.cashUsd, cash);
    assert.equal(output.criterion.requiredMet, strategy === 'early');
    assert.equal(output.paymentUsd, payment);
    assert.deepEqual(output.shifts.map(shift => shift.constraints.length), [9, 9]);
    assert.ok(output.shifts.every(shift => shift.constraints.every(row => row.passed)));
    assert.ok(output.checks.shiftLimits && output.checks.acceptanceRule && output.checks.deadline && output.checks.solvent);
    const [deadline, acceptance, solvency] = output.contractConstraints;
    assert.deepEqual(deadline, { id: 10, actual: 2, limit: 2, passed: true });
    assert.deepEqual(acceptance, { id: 11, shifts: [{ shift: 2, ready, minimum: 1, passed: true }] });
    assert.equal(solvency.shifts[0].available, 1250);
    assert.ok(solvency.shifts.every(shift => shift.available >= shift.minimum && shift.passed));
    assert.ok(output.elapsedMs >= 0);
    assert.ok(output.iterations.simplexIterations > 0);
    assert.ok(output.iterations.bellmanTransitions > 0);
  });
}

test('Решатель называет недопустимое поле и завершает запуск с кодом 2', () => {
  const process = runSolver('invalid-hours');
  assert.equal(process.status, 2);
  assert.equal(process.stdout, '');
  assert.match(process.stderr, /Ошибка входа: hours: ожидается целое число от 1 до 8/);
});
