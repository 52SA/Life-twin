import { describe, expect, it } from 'vitest';
import { activeQuestions, estimate, metadata, questions } from '../../domain/diagnosis';
import { householdSchema, type HouseholdProfile } from '../../domain/household';

const household: HouseholdProfile = {
  age: 35, prefecture: '京都府', grossMonthlyIncome: 380000,
  spouse: { age: 34 }, children: [{ age: 4 }],
  housing: { type: 'mortgage', monthlyPayment: 88000, payoffAge: 65 },
  otherLoans: [],
};
const standard = Object.fromEntries(questions.map(({ id }) => [id, 1]));
const select = (profile: HouseholdProfile, id: string, answers = standard) =>
  estimate(profile, answers).rows.find((item) => item.id === id)!;

describe('Phase 1 diagnosis', () => {
  it('skips inapplicable questions and never uses a skipped car answer', () => {
    const single = { ...household, spouse: undefined, children: [] };
    const answers = { ...standard, Q08: 0, Q09: 3, Q10: 3 };
    const ids = activeQuestions(single, answers).map(({ id }) => id);
    expect(ids).toHaveLength(12);
    ['Q09', 'Q10', 'Q13'].forEach((id) => expect(ids).not.toContain(id));
    ['vehicleRunning', 'vehiclePurchase', 'education'].forEach((id) => {
      expect(select(single, id, answers).monthly).toBe(0);
    });
    expect(activeQuestions(household, standard)).toHaveLength(15);
  });

  it('scales car costs, applies preferences and estimates education by child age', () => {
    const practical = { ...standard, Q05: 1, Q06: 0, Q07: 0, Q08: 2, Q11: 0, Q13: 0, Q14: 0 };
    expect(select(household, 'vehicleRunning', practical).monthly).toBe(2 * select(household, 'vehicleRunning').monthly);
    ['travel', 'clothing', 'mobileDevices'].forEach((id) => {
      expect(select(household, id, practical).monthly).toBeLessThan(select(household, id).monthly);
    });
    expect(select({ ...household, children: [{ age: 16 }] }, 'education', practical).monthly)
      .toBeGreaterThan(select(household, 'education', practical).monthly);
    expect(estimate(household, practical).incomeSensitivity).toBe(0.05);
  });

  it('includes upkeep after payoff and higher age-related healthcare', () => {
    const senior = { ...household, age: 65, children: [], housing: { type: 'owned' } } satisfies HouseholdProfile;
    expect(select(senior, 'housing').monthly).toBe(0);
    expect(select(senior, 'housingMaintenance').monthly).toBeGreaterThan(0);
    expect(select(senior, 'healthcare').monthly).toBeGreaterThan(select({ ...senior, age: 64 }, 'healthcare').monthly);
  });

  it('preserves zero and calculates totals and comparison consistently', () => {
    const explicit = { ...household, monthlyInsurance: 0, otherLoans: [{ monthlyPayment: 0, remainingMonths: 1 }] };
    expect(select(explicit, 'insurance').monthly).toBe(0);
    expect(select(explicit, 'otherLoans').monthly).toBe(0);
    expect(select(household, 'insurance').monthly).toBeGreaterThan(0);
    const result = estimate(explicit, standard);
    expect(result).toEqual(estimate(explicit, standard));
    expect(result.subtotal).toBe(result.monthly - 88000);
    expect(result.index).toBe(result.subtotal / result.benchmarkTotal * 100);
    expect(result.rows.reduce((sum, item) => sum + item.annual, 0)).toBe(result.monthly * 12);
    expect(result.low).toBeLessThan(result.monthly);
    expect(result.high).toBeGreaterThan(result.monthly);
    expect(select(explicit, 'housing').low).toBe(88000);
    expect(estimate({ ...explicit, annualBonus: 2_000_000 }, standard, true).benchmarkTotal).not.toBe(result.benchmarkTotal);
    expect(metadata.status).toBe('provisional');
  });

  it('requires valid mortgage terms and retains valid zero inputs', () => {
    expect(householdSchema.safeParse(household).success).toBe(true);
    expect(householdSchema.safeParse({ ...household, housing: { type: 'mortgage', payoffAge: 30 } }).success).toBe(false);
    expect(householdSchema.safeParse({ ...household, monthlyInsurance: 0 }).data?.monthlyInsurance).toBe(0);
  });
});
