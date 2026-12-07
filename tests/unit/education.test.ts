import { expect, it } from 'vitest';
import { universityScenarios } from '../../domain/education';
import { householdSchema } from '../../domain/household';

const base = {
  childAges: [8], monthlySavings: 20000, initialBalance: 0, monthlyReview: 5000, monthlyLiving: 0,
};

it('uses source inputs and shows the savings effect at each tuition level', () => {
  const result = universityScenarios(base);
  expect(result.additionalSavings).toBe(600000);
  expect(result.paths.map(({ costPerChild }) => costPerChild)).toEqual([2425200, 2533921, 4802841]);
  expect(result.paths[0].funding).toEqual({ currentGap: 25200, revisedGap: 0 });
  expect(result.paths[2].gapReduction).toBe(600000);
});

it('uses the largest gap across sibling deadlines and shares existing savings', () => {
  const result = universityScenarios({ ...base, childAges: [16, 18], initialBalance: 2000000 });
  expect(result.paths[0].funding).toEqual({ currentGap: 2370400, revisedGap: 2250400 });
  const atDeadline = universityScenarios({ ...base, childAges: [18] });
  expect(atDeadline.paths[0].gapReduction).toBe(0);
});

it('includes optional living expenses and distinguishes missing savings from zero', () => {
  const result = universityScenarios({ ...base, monthlySavings: undefined, monthlyLiving: 30000 });
  expect(result.paths[0].costPerChild).toBe(3865200);
  expect(result.paths[0].funding).toBeUndefined();
  expect(universityScenarios({ ...base, monthlySavings: 0 }).paths[0].funding?.currentGap).toBe(2425200);
  expect(householdSchema.shape.monthlySavings.parse(0)).toBe(0);
  expect(householdSchema.shape.monthlySavings.parse(undefined)).toBeUndefined();
});
