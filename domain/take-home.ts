import rules from '../data/derived/take-home.json';
import type { HouseholdProfile } from './household';

export const takeHomeMetadata = rules.metadata;
const months = 12;

function basicDeduction(income: number, bands: { upTo: number; amount: number }[]) {
  return bands.find(({ upTo }) => income <= upTo)?.amount ?? 0;
}

function taxable(amount: number) {
  return Math.max(0, Math.floor(amount / 1000) * 1000);
}

function incomeTaxFor(income: number) {
  let priorLimit = 0;
  let tax = 0;
  for (const { upTo, rate } of rules.incomeTax) {
    const limit = upTo ?? income;
    tax += Math.max(0, Math.min(income, limit) - priorLimit) * rate;
    priorLimit = limit;
  }
  return Math.round(tax * (1 + rules.reconstructionTax));
}

export function estimateSalary(age: number, monthlySalary: number, annualBonus = 0) {
  const gross = Math.round(monthlySalary * months + annualBonus);
  const insurance = rules.employeeInsurance;
  if (gross > 0 && age >= insurance.modelEndAge) return undefined;

  const salaryBand = rules.salaryDeduction.find(({ upTo }) => upTo === null || gross <= upTo)!;
  const salaryIncome = Math.max(0, gross - Math.floor(gross * salaryBand.rate + salaryBand.constant));
  const coveredHealth = Math.min(monthlySalary, insurance.monthlyHealthCap) * months
    + Math.min(annualBonus, insurance.annualHealthBonusCap);
  const coveredPension = Math.min(monthlySalary, insurance.monthlyPensionCap) * months
    + Math.min(annualBonus, insurance.monthlyPensionBonusCap * insurance.assumedBonusPayments);
  const careRate = age >= insurance.careStartAge ? insurance.care : 0;
  const social = Math.round(coveredHealth * (insurance.health + insurance.childSupport + careRate)
    + coveredPension * insurance.pension + gross * insurance.employment);
  const incomeTax = incomeTaxFor(taxable(salaryIncome - social - basicDeduction(salaryIncome, rules.basicDeduction)));
  const local = rules.localTax;
  const residentsTax = salaryIncome <= local.exemptSalaryIncome ? 0
    : Math.round(taxable(salaryIncome - social - basicDeduction(salaryIncome, local.basicDeduction)) * local.rate) + local.fixed;
  return { gross, social, incomeTax, residentsTax, net: gross - social - incomeTax - residentsTax };
}

export function estimateHouseholdCashFlow(profile: HouseholdProfile, monthlyExpense: number) {
  const primary = estimateSalary(profile.age, profile.grossMonthlyIncome, profile.annualBonus);
  const partnerGross = profile.spouse?.annualGrossIncome;
  const partner = profile.spouse && partnerGross !== undefined
    ? estimateSalary(profile.spouse.age, partnerGross / months) : undefined;
  const complete = Boolean(primary && (!profile.spouse || partner));
  const annualNet = complete ? (primary?.net ?? 0) + (partner?.net ?? 0) : undefined;
  const monthlyNet = annualNet === undefined ? undefined : Math.round(annualNet / months);
  return {
    primary, partner, annualNet, monthlyNet,
    remaining: monthlyNet === undefined ? undefined : monthlyNet - monthlyExpense,
  };
}
