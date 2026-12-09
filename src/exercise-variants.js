import { allocationTable, defaultAllocationRules } from './bellman.js';
import { developmentProblems, productionProblems } from './exercise-bank.js';

export const variantCount = 30;
const problemIndices = Array.from({ length: variantCount }, (_, index) => index);
const developmentPremium = { university: 0, city: 2, region: 3, home: 4, world: 5 };
const addedWorkload = { university: [0, 0], city: [1, 1], region: [1, 1], home: [2, 1], world: [1, 2] };
const marketPrice = { university: 0, city: 60, region: 85, home: 75, world: 90 };
const companyPrice = { studio: [0, 0], social: [65, -65], lab: [35, -30] };

const firstResource = [[2, 1], [3, 2], [3, 1], [4, 2], [4, 1]];
const secondResource = [[1, 2], [2, 3], [1, 3], [2, 4], [1, 4], [3, 5]];
const partnerOffsets = [[0, 0, 0, 0, 0], [0, -2, 1, 1, 2], [0, 1, 0, 1, 3],
  [0, -2, 0, 3, 4], [0, -1, 2, 0, 3]];
const lastOffsets = [[0, 0, 0, 0, 0], [0, 1, 0, -1, -1], [0, 0, -2, -2, -1],
  [0, -1, 1, -2, 0], [0, 2, 0, -2, -1], [0, -1, -1, 2, 2]];

export function orderedOptions(items, variant, salt) {
  if (!variant) return items;
  let state = Math.imul(variant, 0x9e3779b1) ^ salt;
  const order = [...items];
  for (let i = order.length - 1; i > 0; i -= 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = (state >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function developmentProblem(seed, chapter, location) {
  const variant = orderedOptions(problemIndices, seed + 1, 0x1772)[chapter];
  const { rewards, rules } = developmentProblems[variant];
  const premium = developmentPremium[location];
  return { variant, number: variant + 1, rules,
    rewards: rewards.map(row => row.map((reward, units) => units ? reward + premium : 0)) };
}

export function productionProblem(seed, turn, location, company) {
  const variant = orderedOptions(problemIndices, seed + 1, 0x54a3)[turn];
  const { coefficients, hours, prices } = productionProblems[variant];
  const [product, orders] = addedWorkload[location];
  return {
    variant, number: variant + 1, coefficients,
    hours: hours.map((amount, i) => amount + coefficients[i][0] * product + coefficients[i][1] * orders),
    prices: prices.map((price, i) => price + marketPrice[location] + companyPrice[company][i]),
  };
}

export function allocationVariant(base, variant) {
  if (!variant) return { rewards: base, rules: defaultAllocationRules };
  const group = Math.floor(variant / lastOffsets.length);
  const option = variant % lastOffsets.length;
  const rules = [defaultAllocationRules[0], defaultAllocationRules[1].slice(0, 4 - variant % 3), defaultAllocationRules[2]];
  const adjust = (row, offsets) => row.reduce((out, amount, i) => {
    out.push(i === 0 ? 0 : Math.max(out[i - 1] + 1, amount + offsets[i]));
    return out;
  }, []);
  const rewards = [
    adjust(base[0], [0, 0, group - 2, (option + group) % 4 - 1, option % 3]),
    adjust(base[1], partnerOffsets[group]),
    adjust(base[2], lastOffsets[option]),
  ];
  const delta = allocationTable(base)[0][4].value - allocationTable(rewards, 4, rules)[0][4].value;
  rewards[1] = rewards[1].map((amount, units) => units ? amount + delta : 0);
  return { rewards, rules };
}

export function productionVariant(baseHours, variant) {
  const coefficients = [firstResource[Math.floor(variant / secondResource.length)], secondResource[variant % secondResource.length]];
  if (!variant) return { hours: baseHours, coefficients };
  // Select different resource bounds through the same optimal production point.
  const [a, b] = baseHours;
  const optimum = [(2 * a - b) / 3, (2 * b - a) / 3];
  const hours = coefficients.map(([product, orders]) => product * optimum[0] + orders * optimum[1]);
  return { hours, coefficients };
}
