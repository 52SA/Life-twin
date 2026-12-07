import university from '../data/official/university.json';

const admissionAge = 18;
const courseYears = 4;
const monthsPerYear = 12;

export const tuitionSources = Object.values(university.sources);

export function universityScenarios({
  childAges, monthlySavings, initialBalance, monthlyReview, monthlyLiving,
}: {
  childAges: number[];
  monthlySavings?: number;
  initialBalance: number;
  monthlyReview: number;
  monthlyLiving: number;
}) {
  const deadlines = childAges
    .map((age) => Math.max(0, admissionAge - age) * monthsPerYear)
    .sort((first, second) => first - second);
  const paths = university.paths.map((path) => {
    const costPerChild = path.admission + courseYears *
      (path.tuition + path.facilities + monthlyLiving * monthsPerYear);
    const funding = monthlySavings === undefined ? undefined : deadlines.reduce((summary, months, index) => {
      const required = (index + 1) * costPerChild;
      const saved = initialBalance + monthlySavings * months;
      return {
        currentGap: Math.max(summary.currentGap, required - saved),
        revisedGap: Math.max(summary.revisedGap, required - saved - monthlyReview * months),
      };
    }, { currentGap: 0, revisedGap: 0 });
    return {
      id: path.id, label: path.label, costPerChild, householdCost: costPerChild * deadlines.length,
      funding, gapReduction: funding ? funding.currentGap - funding.revisedGap : undefined,
    };
  });
  const lastDeadline = deadlines.at(-1) ?? 0;
  return {
    paths, lastDeadline,
    additionalSavings: monthlyReview * lastDeadline,
  };
}
