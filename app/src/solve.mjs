import { readFile } from 'node:fs/promises';
import { controlExample } from '../../src/studio-campaign.js';
import { maxShiftLength, projectById } from '../../src/studio-projects.js';

const tolerance = 2e-6;
const strategies = ['base', 'early', 'late'];
const fields = ['strategy', 'hours', 'required'];

class InputError extends Error {}

async function loadInput(args) {
  if (args.length !== 1) throw new InputError('Укажите один путь к файлу JSON.');
  const [path] = args;
  const source = await readFile(path, 'utf8').catch(error => {
    throw new InputError(`Не удалось прочитать файл «${path}» (${error.code}).`);
  });
  let input;
  try {
    input = JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    throw new InputError('Некорректный JSON.');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new InputError('Корень JSON должен быть объектом.');
  }
  const unknown = Object.keys(input).find(key => !fields.includes(key));
  if (unknown !== undefined) throw new InputError(`Неизвестное поле «${unknown}».`);
  for (const field of fields) {
    if (!Object.hasOwn(input, field)) throw new InputError(`Отсутствует поле «${field}».`);
  }
  if (!strategies.includes(input.strategy)) {
    throw new InputError('strategy: допустимы base, early, late.');
  }
  if (!Number.isInteger(input.hours) || input.hours < 1 || input.hours > maxShiftLength) {
    throw new InputError(`hours: ожидается целое число от 1 до ${maxShiftLength}.`);
  }
  const { scope } = projectById.fair;
  if (!scope.includes(input.required)) {
    throw new InputError(`required: допустимы целые числа ${scope.join(', ')}.`);
  }
  return input;
}

function measureBellman(forecast) {
  const visited = new Set();
  let transitions = 0;
  function visit(node) {
    if (!node || visited.has(node)) return;
    visited.add(node);
    transitions += node.branches.length;
    for (const branch of node.branches) visit(branch.child);
  }
  visit(forecast.node);
  visit(forecast.next?.node);
  return { bellmanStates: visited.size, bellmanTransitions: transitions };
}

function shiftResult(branch, index, cashBeforeUsd) {
  const { action, outcome } = branch;
  const constraints = action.model.limits.map(({ a, max, title }, row) => {
    const actual = a[0] * action.dev + a[1] * action.qa;
    return { id: row + 1, title, actual: Number(actual.toFixed(9)), limit: max, passed: actual <= max + tolerance };
  });
  return {
    shift: index + 1,
    plan: action.id,
    dev: action.dev,
    qa: action.qa,
    ready: action.ready,
    totalDeveloped: action.developed,
    totalTested: action.tested,
    acceptance: action.accept,
    reservedAcceptanceHours: action.model.reviewHours,
    wagesUsd: action.wages,
    rentUsd: action.rent,
    cashBeforeUsd,
    cashUsd: outcome.state.cash,
    constraints,
  };
}

function solve(input) {
  const iterations = { simplexSolves: 0, simplexIterations: 0 };
  const start = performance.now();
  const forecast = controlExample(input.strategy, input.hours, input.required, iterations);
  const elapsedMs = Number((performance.now() - start).toFixed(3));
  const shifts = forecast.route.map((branch, index, route) =>
    shiftResult(branch, index, route[index - 1]?.outcome.state.cash ?? forecast.node.state.cash));
  const { result, brief } = forecast;
  const deadline = { id: 10, actual: shifts.length, limit: brief.deadline, passed: shifts.length <= brief.deadline };
  const acceptance = { id: 11, shifts: shifts.filter(shift => shift.acceptance).map(({ shift, totalTested }) => {
    const ready = Math.floor(totalTested + tolerance);
    const minimum = shift === brief.deadline ? 1 : brief.required;
    return { shift, ready, minimum, passed: ready >= minimum && (shift === brief.deadline || brief.clientDeadline) };
  }) };
  const solvency = { id: 12, shifts: shifts.map(({ shift, wagesUsd, rentUsd, cashBeforeUsd }) => {
    const minimum = wagesUsd + rentUsd;
    return { shift, available: cashBeforeUsd, minimum, passed: cashBeforeUsd >= minimum };
  }), passed: !result.broke };
  const checks = {
    shiftLimits: shifts.every(shift => shift.constraints.every(row => row.passed)),
    deadline: deadline.passed,
    acceptanceRule: acceptance.shifts.every(shift => shift.passed),
    solvent: solvency.passed,
    requiredMet: result.requiredMet,
  };
  return {
    input,
    criterion: {
      solvent: !result.broke,
      complete: result.complete,
      requiredMet: result.requiredMet,
      accepted: result.accepted,
      ready: result.ready,
      cashUsd: result.cash,
    },
    paymentUsd: result.payment,
    shifts,
    checks,
    contractConstraints: [deadline, acceptance, solvency],
    elapsedMs,
    iterations: { ...iterations, ...measureBellman(forecast) },
  };
}

try {
  const input = await loadInput(process.argv.slice(2));
  console.log(JSON.stringify(solve(input), null, 2));
} catch (error) {
  if (!(error instanceof InputError)) throw error;
  console.error(`Ошибка входа: ${error.message}`);
  process.exitCode = 2;
}
