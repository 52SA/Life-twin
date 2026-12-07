import { expect, it } from 'vitest';
import type { HouseholdProfile } from '../../domain/household';
import { estimateHouseholdCashFlow, estimateSalary } from '../../domain/take-home';

const profile: HouseholdProfile = {
  age: 35, prefecture: '東京都', grossMonthlyIncome: 350000, annualBonus: 600000,
  children: [], housing: { type: 'rent', monthlyPayment: 80000 }, otherLoans: [],
  monthlySavings: 20000,
};

it('annualizes monthly gross pay and applies separate tax and insurance deductions', () => {
  expect(estimateSalary(35, 350000, 600000)).toEqual({
    gross: 4800000, social: 706320, incomeTax: 84386, residentsTax: 231300, net: 3777994,
  });
});

it('uses the employee care premium starting at 40 and leaves paid 65+ scenarios unestimated', () => {
  const younger = estimateSalary(39, 350000, 600000)!;
  const older = estimateSalary(40, 350000, 600000)!;
  expect(older.social - younger.social).toBe(38880);
  expect(estimateSalary(65, 350000, 600000)).toBeUndefined();
  expect(estimateSalary(65, 0)?.net).toBe(0);
});

it('distinguishes a missing partner salary from zero and combines each employee’s net pay', () => {
  const missing = estimateHouseholdCashFlow({ ...profile, spouse: { age: 35 } }, 300000);
  expect(missing.primary?.net).toBe(3777994);
  expect(missing.remaining).toBeUndefined();
  const zero = estimateHouseholdCashFlow({ ...profile, spouse: { age: 35, annualGrossIncome: 0 } }, 330000);
  expect(zero.monthlyNet).toBe(314833);
  expect(zero.remaining).toBe(-15167);
  const dual = estimateHouseholdCashFlow({ ...profile, spouse: { age: 35, annualGrossIncome: 3600000 } }, 300000);
  expect(dual.annualNet).toBe(3777994 + estimateSalary(35, 300000)!.net);
});

it('keeps actual savings independent from the estimated household remainder', () => {
  const result = estimateHouseholdCashFlow(profile, 300000);
  expect(result.remaining).toBe(14833);
  expect(estimateHouseholdCashFlow({ ...profile, monthlySavings: 0 }, 300000)).toEqual(result);
});
