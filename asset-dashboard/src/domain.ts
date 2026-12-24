export type Group = 'STABLE' | 'GROWTH' | 'CASH';
export type Category = {
  id: string;
  name: string;
  group: Group;
  fire: boolean;
  enabled: boolean;
  introducedOn?: string;
};
export const initialCategories: Category[] = [
  ['cash_management', '现金理财', 'STABLE'],
  ['pure_bond', '纯债基金', 'STABLE'],
  ['mixed_bond', '混债基金', 'STABLE'],
  ['gold', '黄金', 'STABLE'],
  ['housing_fund', '公积金', 'STABLE'],
  ['us_stocks', '美股（人民币）', 'GROWTH'],
  ['alibaba_rsu', '阿里 RSU', 'GROWTH'],
  ['sector_funds', '板块＋沪深基金', 'GROWTH'],
  ['nasdaq_fund', '纳斯达克基金', 'GROWTH'],
  ['sp500_fund', '标普基金', 'GROWTH'],
  ['dividend_fund', '中证红利', 'GROWTH'],
  ['bank', '活期存款', 'CASH'],
  ['hk_bank', '港卡存款', 'CASH'],
  ['wallet', '余额宝／零钱通', 'CASH'],
].map(([id, name, group]) => ({
  id,
  name,
  group: group as Group,
  fire: id !== 'housing_fund',
  enabled: true,
}));
export const groups: Record<Group, { name: string; color: string }> = {
  STABLE: { name: '稳健', color: '#90dbed' },
  GROWTH: { name: '进取', color: '#c8b0ff' },
  CASH: { name: '现金', color: '#edcd7a' },
};
export const SUPPLEMENTAL_FIELDS = [
  { id: 'csi300_cny', label: '沪深300', currency: 'CNY', unit: '人民币元', symbol: '¥' },
  { id: 'us_stocks_usd', label: '美股（美元）', currency: 'USD', unit: '美元', symbol: '$' },
] as const;
export type SupplementalKey = (typeof SUPPLEMENTAL_FIELDS)[number]['id'];
/** Optional reference amounts, in the named currency's cents. Never part of values/totals. */
export type Supplemental = Partial<Record<SupplementalKey, number>>;
export type Snapshot = {
  date: string;
  values: Record<string, number>;
  note: string;
  source?: string;
  reportedTotal?: number;
  supplemental?: Supplemental;
};
export type Flow = {
  id: string;
  date: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  category: string;
  note: string;
};
export type Reservation = {
  id: string;
  date: string;
  source: string;
  target: string;
  amount: number;
  note: string;
};
export type Policy = { date: string; stable: number; cash: number; cap: number };
export type Settings = {
  salary: number | null;
  housing: number | null;
  bonus: number | null;
  expense: number | null;
  withdrawal: number | null;
  returns: Record<string, number | null>;
};
export type Version = { date: string; value: Settings };
export type State = {
  blueprints?: import('./capitalPlan.ts').Book;
  blueprint?: import('./wealth.ts').Plan;
  categories: Category[];
  snapshots: Snapshot[];
  flows: Flow[];
  reservations: Reservation[];
  policies: Policy[];
  settings: Version[];
  reconciliations: { start: string; end: string }[];
};
export function normalizeCategoryNames(state: State): State {
  return {
    ...state,
    categories: state.categories.map((c) =>
      c.id === 'us_stocks' && c.name === '美股' ? { ...c, name: '美股（人民币）' } : c,
    ),
  };
}
export function supplementalDraft(value?: Supplemental): Partial<Record<SupplementalKey, string>> {
  return Object.fromEntries(
    SUPPLEMENTAL_FIELDS.filter((f) => value?.[f.id] != null).map((f) => [
      f.id,
      (value![f.id]! / 100).toFixed(2),
    ]),
  );
}
export function parseSupplemental(value?: Partial<Record<SupplementalKey, string>>): Supplemental {
  return Object.fromEntries(
    SUPPLEMENTAL_FIELDS.filter((f) => String(value?.[f.id] ?? '').trim()).map((f) => [
      f.id,
      money(value![f.id]),
    ]),
  );
}
export const total = (s: Snapshot) => Object.values(s.values).reduce((a, b) => a + b, 0);
export function money(value: unknown): number {
  const str = String(value ?? '').replace(/[,，￥¥\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(str)) throw new Error('金额需为非负数字，最多两位小数');
  const [a, b = ''] = str.split('.');
  const result = Number(a) * 100 + Number(b.padEnd(2, '0'));
  if (!Number.isSafeInteger(result)) throw new Error('金额超出范围');
  return result;
}
export function validDate(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !isNaN(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
export function validateSnapshot(s: Snapshot, categories: Category[]) {
  if (!validDate(s.date)) throw new Error('日期无效');
  if (!s.values || typeof s.values !== 'object') throw new Error('缺少资产余额');
  for (const c of categories.filter(
    (c) => c.enabled && (!c.introducedOn || s.date >= c.introducedOn),
  )) {
    if (!Number.isSafeInteger(s.values[c.id]) || s.values[c.id] < 0)
      throw new Error(`${c.name}：请填写有效金额（空白不等于零）`);
  }
  for (const [id, v] of Object.entries(s.values)) {
    if (!categories.some((c) => c.id === id) || !Number.isSafeInteger(v) || v < 0)
      throw new Error('存在未知分类或无效金额');
  }
  if (!Number.isSafeInteger(total(s))) throw new Error('总金额超出范围');
  if (s.reportedTotal !== undefined && s.reportedTotal !== total(s))
    throw new Error('分项合计与截图总计不一致，请核对');
  if (s.supplemental !== undefined) {
    if (!s.supplemental || typeof s.supplemental !== 'object' || Array.isArray(s.supplemental))
      throw new Error('补充记录格式无效');
    for (const [key, value] of Object.entries(s.supplemental)) {
      if (
        !SUPPLEMENTAL_FIELDS.some((f) => f.id === key) ||
        !Number.isSafeInteger(value) ||
        value < 0
      )
        throw new Error('补充记录金额无效');
    }
  }
}
export function policyAt(state: State, date: string): Policy {
  return (
    [...state.policies]
      .filter((p) => p.date <= date)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? {
      date: '0001-01-01',
      stable: 0.52,
      cash: 0.08,
      cap: 15000000,
    }
  );
}
export function settingsAt(state: State, date: string): Settings | undefined {
  return [...state.settings]
    .filter((p) => p.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.value;
}
export function allocation(state: State, s: Snapshot, budget = false) {
  const sums = { STABLE: 0, GROWTH: 0, CASH: 0 };
  for (const c of state.categories) sums[c.group] += s.values[c.id] ?? 0;
  const active = state.reservations.filter((r) => r.date <= s.date);
  const byId = new Map<string, Reservation>();
  for (const r of [...active].sort((a, b) => a.date.localeCompare(b.date))) byId.set(r.id, r);
  const reserved: Record<string, number> = {};
  for (const r of byId.values()) reserved[r.source] = (reserved[r.source] ?? 0) + r.amount;
  const invalid = Object.entries(reserved).some(([id, amount]) => amount > (s.values[id] ?? 0));
  if (budget && !invalid)
    for (const r of byId.values()) {
      const source = state.categories.find((c) => c.id === r.source);
      const target = state.categories.find((c) => c.id === r.target);
      if (source && target) {
        sums[source.group] -= r.amount;
        sums[target.group] += r.amount;
      }
    }
  const t = total(s),
    p = policyAt(state, s.date),
    cash = Math.round(Math.min(t * p.cash, p.cap));
  const stable = Math.min(t - cash, Math.round(t * p.stable));
  return {
    sums,
    targets: { STABLE: stable, GROWTH: t - stable - cash, CASH: cash },
    reserved: [...byId.values()].reduce((a, r) => a + r.amount, 0),
    invalid,
  };
}
export function attribution(state: State, start: Snapshot, end: Snapshot) {
  const complete = state.reconciliations.some((r) => r.start === start.date && r.end === end.date);
  const flows = state.flows.filter((f) => f.date > start.date && f.date <= end.date);
  const income = flows.filter((f) => f.type === 'INCOME').reduce((a, f) => a + f.amount, 0),
    expense = flows.filter((f) => f.type === 'EXPENSE').reduce((a, f) => a + f.amount, 0);
  return {
    complete,
    income,
    expense,
    pnl: complete ? total(end) - total(start) - income + expense : null,
  };
}
export function expectation(state: State, s: Snapshot) {
  const settings = settingsAt(state, s.date);
  if (!settings) return null;
  const relevant = state.categories.filter((c) => (s.values[c.id] ?? 0) > 0);
  if (relevant.some((c) => settings.returns[c.id] == null)) return null;
  return Math.round(
    relevant.reduce((a, c) => a + (s.values[c.id] ?? 0) * settings.returns[c.id]!, 0),
  );
}
export const emptySettings = (): Settings => ({
  salary: null,
  housing: null,
  bonus: null,
  expense: null,
  withdrawal: null,
  returns: {},
});

// Annual expense coverage uses all recorded assets, including housing fund balances.
export function annualExpenseCoverage(state: State, snapshot: Snapshot): number | null {
  const settings = settingsAt(state, snapshot.date);
  if (!settings?.expense || !settings.withdrawal) return null;
  return (total(snapshot) * settings.withdrawal) / settings.expense;
}
