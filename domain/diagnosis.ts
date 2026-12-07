import questions from '../data/questions.json';
import model from '../data/provisional/model.json';
import type { HouseholdProfile } from './household';

export { questions };
export const metadata = model.metadata;
export type Answers = Record<string, number>;
type Method = keyof typeof model.ranges;

export function activeQuestions(profile: HouseholdProfile, answers: Answers) {
  return questions.filter(({ requires }) => {
    if (requires === 'car') return (answers.Q08 ?? 0) > 0;
    if (requires === 'children') return profile.children.length > 0;
    return true;
  });
}

function calculate(profile: HouseholdProfile, choices: number[], cars: number, useInputs: boolean) {
  const at = (question: number) => choices[question - 1];
  const rate = (key: keyof typeof model.rates, question: number) => model.rates[key][at(question)];
  const { base, household } = model;
  const metro = model.locationGroups.metro.includes(profile.prefecture);
  const adults = profile.spouse ? 2 : 1;
  const people = adults + profile.children.length;
  const scale = (1 + (adults - 1) * household.additionalAdult + profile.children.length * household.child)
    * (metro ? household.metro : household.other);
  const fixed = (id: string, label: string, input: number | undefined, fallback: number) =>
    useInputs && input !== undefined
      ? row(id, label, input, 'contract')
      : row(id, label, fallback, 'statistical');
  const housing = profile.housing.type;
  const owns = housing === 'owned' || housing === 'mortgage';
  const education = profile.children.reduce((sum, child) => {
    const stage = [6, 12, 15, 18, 22].findIndex((limit) => child.age < limit);
    return sum + (model.educationByAge[stage] ?? 0);
  }, 0);
  return [
    row('groceries', '食材', base.groceries * scale * rate('groceries', 3), 'statistical'),
    row('weekdayLunch', '平日の昼食', model.workdays * model.lunchPrices[at(1)] * adults, 'bottomUp'),
    row('diningOut', '外食', model.mealFrequency[at(2)] * model.mealPrice * people, 'bottomUp'),
    row('utilities', '水道光熱', base.utilities * scale * rate('utilities', 12), 'statistical'),
    row('householdGoods', '日用品', base.householdGoods * scale * rate('householdGoods', 4), 'statistical'),
    row('furnitureAppliances', '家具・家電', model.furniturePrice / (12 * model.furnitureYears), 'periodic'),
    row('clothing', '被服', base.clothing * scale * rate('clothing', 7), 'statistical'),
    row('telecom', '通信サービス', base.telecom * adults, 'statistical'),
    row('mobileDevices', '通信端末', model.phonePrice * adults / (12 * model.phoneYears[at(11)]), 'periodic'),
    row('publicTransport', '公共交通', base.publicTransport * scale * (1 + rate('weekend', 5)) / 2, 'statistical'),
    row('vehicleRunning', '自動車維持', cars * model.vehicleRunning, 'bottomUp'),
    row('vehiclePurchase', '自動車購入', cars * model.vehiclePrices[at(9)] / (12 * model.vehicleYears[at(10)]), 'periodic'),
    row('leisure', '娯楽・趣味', base.leisure * scale * (rate('weekend', 5) + rate('hobbies', 15)) / 2, 'statistical'),
    row('travel', '旅行', base.travel * scale * rate('travel', 6), 'statistical'),
    row('education', '教育', education * rate('education', 13), 'event'),
    row('healthcare', '医療・介護', base.healthcare * scale * (profile.age >= 65 ? household.seniorHealth : 1), 'event'),
    row('socialExpenses', '交際', base.socialExpenses * scale * rate('hobbies', 15), 'statistical'),
    row('personalCare', '理美容', base.personalCare * scale, 'statistical'),
    row('housing', '家賃・住宅ローン', useInputs && housing !== 'owned' ? profile.housing.monthlyPayment ?? 0 : 0, 'contract'),
    row('housingMaintenance', '住宅維持・修繕', owns ? model.maintenancePrice / (12 * model.maintenanceYears) : 0, 'periodic'),
    fixed('insurance', '任意加入保険', profile.monthlyInsurance, base.insurance * scale),
    fixed('otherLoans', 'その他ローン', profile.otherLoans.length ? profile.otherLoans.reduce((sum, loan) => sum + loan.monthlyPayment, 0) : undefined, base.otherLoans * scale),
    row('miscellaneous', 'その他', base.miscellaneous * scale, 'statistical'),
  ];
}

function row(id: string, label: string, amount: number, method: Method) {
  const monthly = Math.round(amount);
  const range = model.ranges[method];
  return { id, label, monthly, annual: monthly * 12, method,
    low: Math.round(monthly * (1 - range)), high: Math.round(monthly * (1 + range)) };
}

function band(value: number, thresholds: number[]) {
  return thresholds.filter((threshold) => value >= threshold).length;
}

export function estimate(profile: HouseholdProfile, answers: Answers, economic = false) {
  const benchmark = model.benchmark;
  const choices = questions.map(({ id }, index) => answers[id] ?? benchmark.answers[index]);
  const rows = calculate(profile, choices, choices[7], true);
  const metro = model.locationGroups.metro.includes(profile.prefecture);
  const income = profile.grossMonthlyIncome * 12 + (profile.annualBonus ?? 0) + (profile.spouse?.annualGrossIncome ?? 0);
  const incomeFactor = economic ? benchmark.incomeAdjustments[band(income, benchmark.incomeThresholds)] : 1;
  const reference = calculate(profile, benchmark.answers, metro ? benchmark.metroCars : benchmark.otherCars, false);
  const compared = rows.map((item, index) => ({
    ...item, benchmark: Math.round(reference[index].monthly * incomeFactor),
  }));
  const comparable = compared.filter(({ id }) => id !== 'housing');
  const subtotal = comparable.reduce((sum, item) => sum + item.monthly, 0);
  const benchmarkTotal = comparable.reduce((sum, item) => sum + item.benchmark, 0);
  const index = subtotal / benchmarkTotal * 100;
  const type = model.profileRules.find((rule) => {
    const score = rule.questions.reduce((sum, question) => sum + choices[question] / 3, 0) / rule.questions.length;
    return rule.direction === 'low' ? score <= rule.threshold : score >= rule.threshold;
  })?.name ?? model.defaultProfile;
  return {
    rows: compared, type, subtotal, benchmarkTotal, index,
    assessment: benchmark.indexLabels[band(index, benchmark.indexThresholds)],
    monthly: rows.reduce((sum, item) => sum + item.monthly, 0),
    low: rows.reduce((sum, item) => sum + item.low, 0),
    high: rows.reduce((sum, item) => sum + item.high, 0),
    region: metro ? '大都市圏グループ' : 'その他の地域グループ',
    incomeSensitivity: model.rates.incomeSensitivity[choices[13]],
  };
}
