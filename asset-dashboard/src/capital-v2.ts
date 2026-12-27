import { allocation, policyAt, settingsAt, total, type State, type Snapshot } from './domain.ts';
export const investable = (state: State, s: Snapshot) =>
  state.categories
    .filter((c) => c.fire && c.id !== 'housing_fund')
    .reduce((n, c) => n + (s.values[c.id] ?? 0), 0);
export function capitalPlan(state: State, s: Snapshot) {
  const actual = allocation(state, s),
    policy = policyAt(state, actual.asOf),
    plan = allocation(state, s, true);
  const planned = actual.reserved,
    invalid = plan.invalid,
    excess = Math.max(0, actual.sums.CASH - policy.cap);
  const actualGrowthGap = actual.targets.GROWTH - actual.sums.GROWTH;
  const plannedGrowthGap = actual.targets.GROWTH - plan.sums.GROWTH;
  return {
    actual: actual.sums,
    planned,
    growthPlan: plan.sums.GROWTH - actual.sums.GROWTH,
    invalid,
    excess,
    threshold: policy.cap,
    unplanned: plan.sums.CASH,
    review: Math.max(0, plan.sums.CASH - policy.cap),
    targetStable: policy.stable,
    targetGrowth: total(s) ? actual.targets.GROWTH / total(s) : 0,
    actualGrowthGap,
    plannedGrowthGap,
    growthGap: Math.max(0, plannedGrowthGap),
    plannedAllocation: plan.sums,
  };
}
export function accountHistory(state: State) {
  const points = state.snapshots
    .filter((s) => s.values.us_stocks != null)
    .map((s) => ({ date: s.date, value: s.values.us_stocks }))
    .sort((a, b) => a.date.localeCompare(b.date));
  let peak = 0,
    peakDate = '',
    maxDrawdown = 0;
  for (const p of points) {
    if (p.value > peak) {
      peak = p.value;
      peakDate = p.date;
    }
    if (peak > 0) maxDrawdown = Math.max(maxDrawdown, 1 - p.value / peak);
  }
  const latest = points.at(-1);
  return {
    points,
    latest,
    peak,
    peakDate,
    maxDrawdown,
    currentDrawdown: peak > 0 && latest ? 1 - latest.value / peak : 0,
  };
}
export type SimulationInput = {
  capital: number;
  expense: number;
  saving: number;
  rate: number;
  withdrawal: number;
  months: number;
  mode: 'work' | 'break' | 'lower';
  lowerSaving: number;
};
export function simulate(p: SimulationInput, horizon = 60) {
  if (
    !Object.values(p)
      .filter((v) => typeof v === 'number')
      .every(Number.isFinite) ||
    p.capital < 0 ||
    p.expense <= 0 ||
    p.withdrawal <= 0 ||
    p.withdrawal > 1 ||
    p.rate <= -1 ||
    p.rate > 1 ||
    p.saving < 0 ||
    !Number.isInteger(p.months) ||
    p.months < 0 ||
    p.months > 720
  )
    return null;
  const target = p.expense / p.withdrawal,
    monthly = Math.pow(1 + p.rate, 1 / 12) - 1;
  let value = p.capital,
    first = value >= target ? 0 : (null as number | null),
    exhausted = null as number | null,
    atEnd = value;
  const points = [{ month: 0, value }];
  for (let m = 1; m <= horizon * 12; m++) {
    const flow =
      m <= p.months
        ? p.mode === 'break'
          ? -p.expense
          : p.mode === 'lower'
            ? p.lowerSaving
            : p.saving
        : p.saving;
    const next = value * (1 + monthly) + flow / 12;
    if (next < 0 && exhausted == null) exhausted = m;
    value = Math.max(0, next);
    if (first == null && value >= target) first = m;
    if (m === p.months) atEnd = value;
    if (m % 6 === 0 || m === p.months) points.push({ month: m, value });
  }
  return { target, first, exhausted, atEnd, points };
}
export function freedomMilestones(state: State, expense: number, withdrawal: number) {
  const levels = [
    ['一年生活缓冲', expense],
    ['五年生活缓冲', expense * 5],
    ['覆盖一半年度生活费', (expense / withdrawal) * 0.5],
    ['覆盖全部年度生活费', expense / withdrawal],
    ['可支配资产 200 万', 200000000],
    ['可支配资产 300 万', 300000000],
    ['可支配资产 400 万', 400000000],
  ] as const;
  const sorted = [...state.snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const current = sorted.at(-1);
  return levels.map(([label, threshold]) => ({
    label,
    threshold,
    first: sorted.find((s) => investable(state, s) >= threshold)?.date,
    current: !!current && investable(state, current) >= threshold,
  }));
}
export function livingReserve(state: State, s: Snapshot) {
  const annualExpense = settingsAt(state, s.date)?.expense;
  const expense = annualExpense ?? 12000000;
  const capital = investable(state, s);
  return {
    capital,
    expense,
    years: expense > 0 ? capital / expense : null,
    estimated: annualExpense == null,
  };
}
export function freedomFacts(state: State, s: Snapshot) {
  const settings = settingsAt(state, s.date);
  const { capital, expense } = livingReserve(state, s);
  const withdrawal = settings?.withdrawal ?? 0.03;
  return {
    expense,
    withdrawal,
    assumed: settings?.expense == null || settings?.withdrawal == null,
    capital,
    target: expense > 0 && withdrawal > 0 ? expense / withdrawal : null,
  };
}
