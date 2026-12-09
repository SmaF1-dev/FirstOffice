export const defaultAllocationRules = [[0, 2, 3, 4], [1, 2, 3, 4], [0, 1, 2, 3, 4]];

export function allocationTable(rewards, budget = 4, rules = defaultAllocationRules) {
  const finish = Array.from({ length: budget + 1 }, (_, left) => ({ value: left === 0 ? 0 : null, choices: [] }));
  const stages = [finish];
  for (let index = rewards.length - 1; index >= 0; index -= 1) {
    const next = stages[0];
    stages.unshift(next.map((_, left) => {
      const choices = rules[index].flatMap(units => {
        const future = next[left - units]?.value;
        return future == null ? [] : [{ units, income: rewards[index][units], future, value: rewards[index][units] + future }];
      });
      const value = choices.length ? Math.max(...choices.map(choice => choice.value)) : null;
      return { value, choices, best: choices.filter(choice => choice.value === value).map(choice => choice.units) };
    }));
  }
  return stages;
}

export function continuationPairs(rewards, remaining, rules = defaultAllocationRules) {
  return Array.from({ length: remaining + 1 }, (_, units) => {
    const rest = remaining - units;
    const income = rewards[1][units];
    const future = rewards[2][rest];
    return {
      units, rest, income, future, total: income + future,
      allowed: rules[1].includes(units) && rules[2].includes(rest),
    };
  });
}

export function pairAnswered(pair, answer) {
  return pair.allowed !== (answer === 'excluded');
}

export function allocationScore(rewards, plan, rules = defaultAllocationRules) {
  if (plan.length !== rewards.length || plan.reduce((sum, units) => sum + units, 0) !== 4 ||
    plan.some((units, i) => !rules[i].includes(units))) return null;
  return plan.reduce((sum, units, i) => sum + rewards[i][units], 0);
}
