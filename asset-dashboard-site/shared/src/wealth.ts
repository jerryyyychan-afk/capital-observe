import { groups, total, type Group, type Snapshot, type State } from './domain.ts';
import type { Part } from './vaultLayout.ts';

export const segments: Group[] = ['STABLE', 'GROWTH', 'CASH'];
export const indexes = ['sp500_fund', 'nasdaq_fund', 'csi300_cny'] as const;
export const labels: Record<string, string> = {
  sp500_fund: '标普 500',
  nasdaq_fund: '纳指 100',
  csi300_cny: '沪深 300',
  broad: '三大宽基合计',
  other: '其他进取资产',
};
export const sources = {
  bank: '活期存款',
  cash_management: '现金理财',
  pure_bond: '纯债基金',
  mixed_bond: '混债基金',
  external: '未来新增资金',
};
export type Source = keyof typeof sources;
export const defaultPlan = {
  goal: 500_000_000,
  stable: 5000,
  growth: 4000,
  cash: 1000,
  broad: 120_000_000,
  overseas: 80_000_000,
  domestic: 40_000_000,
  sp: 1,
  nd: 1,
  annual: 40_000_000,
  low: 30_000_000,
  high: 50_000_000,
  buffer: 12_000_000,
};
export type Plan = typeof defaultPlan;
// Round cumulative boundaries so all sub-budgets always add up to their parent.
export function split(amount: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(sum) ||
    !sum ||
    weights.some((w) => !Number.isSafeInteger(w) || w < 0)
  )
    throw Error('请检查分配比例');
  let acc = 0,
    used = 0;
  return weights.map((w) => {
    acc += w;
    const end = Number((BigInt(amount) * BigInt(acc) + BigInt(Math.floor(sum / 2))) / BigInt(sum));
    const share = end - used;
    used = end;
    return share;
  });
}
export function targets(p: Plan): Record<string, number> {
  const [STABLE, GROWTH, CASH] = split(p.goal, [p.stable, p.growth, p.cash]);
  const [sp500_fund, nasdaq_fund] = split(p.overseas, [p.sp, p.nd]);
  return {
    STABLE,
    GROWTH,
    CASH,
    sp500_fund,
    nasdaq_fund,
    csi300_cny: p.domestic,
    broad: p.broad,
    other: GROWTH - p.broad,
  };
}
export function validatePlan(p: Plan) {
  if (
    !p ||
    Object.keys(p).length !== Object.keys(defaultPlan).length ||
    Object.keys(defaultPlan).some((k) => {
      const v = p[k as keyof Plan];
      return !Number.isSafeInteger(v) || v < 0 || v > 1e13;
    })
  )
    throw Error('请填写有效的非负数值');
  if (!p.goal || !p.annual || !p.low || !p.high) throw Error('总目标与年新增资金必须大于零');
  if (p.stable + p.growth + p.cash !== 10000) throw Error('三大类比例之和应为 100%');
  if (p.domestic + p.overseas !== p.broad) throw Error('海外宽基和沪深 300 之和应等于三大宽基目标');
  if (!p.sp || !p.nd) throw Error('海外宽基分配权重必须大于零');
  if (targets(p).other < 0) throw Error('宽基目标不能超过进取资产目标');
}
export function eligible(state: State, s: Snapshot) {
  return state.categories.filter((c) => c.fire).reduce((a, c) => a + (s.values[c.id] ?? 0), 0);
}
export function balances(state: State, s: Snapshot, fire = false) {
  const names: Record<string, string> = {},
    sums: Record<Group, number> = { CASH: 0, GROWTH: 0, STABLE: 0 };
  const amounts: Record<string, number> = Object.create(null);
  const csi = s.supplemental?.csi300_cny;
  const known = csi != null && csi >= 0 && csi <= (s.values.sector_funds ?? 0);
  for (const c of state.categories) {
    if (fire && !c.fire) continue;
    const a = s.values[c.id] ?? 0;
    sums[c.group] += a;
    names[c.id] = c.name;
    amounts[c.id] = a;
    if (c.id === 'sector_funds' && known) {
      names[c.id] = '其他板块基金';
      amounts[c.id] = a - csi;
      names.csi300_cny = labels.csi300_cny;
      amounts.csi300_cny = csi;
    }
  }
  const parts: Part[] = Object.entries(amounts).map(([id, amount]) => ({
    id,
    name: names[id],
    amount,
  }));
  const modules = segments.map((id) => ({ id, name: groups[id].name, amount: sums[id] }));
  const broad = indexes.reduce((n, id) => n + (amounts[id] ?? 0), 0);
  return {
    known,
    invalid: csi != null && !known,
    parts,
    modules,
    amounts,
    all: fire ? eligible(state, s) : total(s),
    progress: { ...amounts, ...sums, broad, other: sums.GROWTH - broad } as Record<string, number>,
  };
}
export type Holdings = ReturnType<typeof balances>;
export function simulation(
  b: Holdings,
  source: Source,
  amount: number,
  weights: number[],
  rates: number[],
  includeHeld: boolean,
) {
  if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(amount + b.all))
    throw Error('请输入有效金额');
  if (source !== 'external' && amount > (b.amounts[source] ?? 0))
    throw Error('模拟金额超过可用余额');
  if (
    weights.length !== 3 ||
    rates.length !== 3 ||
    rates.some((r) => !Number.isInteger(r) || r < -10000 || r > 100000)
  )
    throw Error('涨跌幅范围为 −100% 至 +1000%');
  const positions = split(amount, weights);
  const after = { ...b.progress };
  if (source !== 'external') {
    after[source] = (after[source] ?? 0) - amount;
    after[source === 'bank' ? 'CASH' : 'STABLE'] -= amount;
  }
  indexes.forEach((id, i) => {
    after[id] = (after[id] ?? 0) + positions[i];
  });
  after.GROWTH += amount;
  after.broad += amount;
  const all = b.all + (source === 'external' ? amount : 0);
  const shift = (c: number, r: number) => {
    const signed = BigInt(c) * BigInt(r);
    return Number((signed + (signed < 0n ? -5000n : 5000n)) / 10000n);
  };
  const addedDelta = positions.reduce((n, c, i) => n + shift(c, rates[i]), 0);
  const stressed = { ...after };
  let delta = 0;
  indexes.forEach((id, i) => {
    const change = shift(includeHeld && positions[i] > 0 ? after[id] : positions[i], rates[i]);
    delta += change;
    stressed[id] += change;
  });
  if (!Number.isSafeInteger(all + delta)) throw Error('压力后金额超出可计算范围');
  stressed.GROWTH += delta;
  stressed.broad += delta;
  return { after, all, stressed, positions, delta, addedDelta, net: all + delta };
}
export function months(gap: number, annual: number) {
  return (Math.max(0, gap) * 12) / annual;
}
export function historyRange(list: Snapshot[], months: number) {
  if (!months || !list.length) return list;
  const d = new Date(list.at(-1)!.date + 'T00:00:00Z'),
    day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() - months + 1, 0);
  d.setUTCDate(Math.min(day, d.getUTCDate()));
  const since = d.toISOString().slice(0, 10);
  return list.filter((s) => s.date >= since);
}
