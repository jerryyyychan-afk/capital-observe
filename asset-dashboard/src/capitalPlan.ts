import {
  validDate,
  groups,
  total,
  allocation,
  settingsAt,
  expectation,
  annualExpenseCoverage,
  type State,
  type Snapshot,
  type Group,
} from './domain.ts';
import {
  indexes,
  labels,
  segments,
  split,
  targets,
  balances,
  eligible,
  validatePlan,
  type Plan,
} from './wealth.ts';
import type { Trade, Asset } from './execution.ts';

// All amounts are fen. One percent is 10,000 units.
export const whole = 1_000_000;
export const modes = {
  fixed: '固定金额',
  ratio: '固定比例',
  range: '目标区间',
  natural: '自然增长',
  free: '自由运行',
  none: '暂无规划',
};
export type Item = {
  id: string;
  name: string;
  group: Group;
  mode: keyof typeof modes;
  value?: number;
  upper?: number;
};
export type Spec = {
  name: string;
  goal: number;
  shares: Record<Group, number>;
  annual: number[];
  items: Item[];
  date: string;
  reason: string;
  buffer: number;
};
export type Version = Spec & {
  id: string;
  blueprintId: string;
  number: number;
  previous: string | null;
  source: string | null;
  createdAt: string;
};
export type Draft = { spec: Spec; source: string | null; newStage: boolean };
export type Book = { revision: number; versions: Version[]; draft?: Draft };
export const day = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now);
export const live = (s: State) => s.blueprints?.versions.at(-1);
export const atDate = (book: Book | undefined, date: string) =>
  book?.versions.findLast((v) => v.date <= date);
export const stamp = (v: Version) => v.name + ' · V' + v.number;
export function catalog(s: State): Item[] {
  const list = s.categories.map((c) => ({
    id: c.id,
    name: c.id === 'sector_funds' ? '其他板块基金' : (labels[c.id] ?? c.name),
    group: c.group,
    mode: 'none' as const,
  }));
  return [...list, { id: 'csi300_cny', name: labels.csi300_cny, group: 'GROWTH', mode: 'none' }];
}
export function legacy(s: State, p: Plan, date = day()): Spec {
  validatePlan(p);
  const t = targets(p);
  return {
    name: p.goal / 1e6 + ' 万资产建设计划',
    goal: p.goal,
    date,
    reason: '',
    buffer: p.buffer,
    annual: [p.low, p.annual, p.high],
    shares: { STABLE: p.stable * 100, GROWTH: p.growth * 100, CASH: p.cash * 100 },
    items: catalog(s).map((i) =>
      indexes.some((id) => id === i.id) ? { ...i, mode: 'fixed', value: t[i.id] } : i,
    ),
  };
}
export const scaled = (goal: number, share: number) =>
  Number((BigInt(goal) * BigInt(share) + 500000n) / 1000000n);
export function point(p: Spec, i?: Item) {
  if (!i || i.mode === 'none' || i.mode === 'range' || i.value == null) return null;
  return i.mode === 'ratio' ? scaled(p.goal, i.value) : i.value;
}
export function target(p: Spec, id: string): number | null {
  if (id === 'total') return p.goal;
  if (segments.includes(id as Group))
    return split(
      p.goal,
      segments.map((g) => p.shares[g]),
    )[segments.indexOf(id as Group)];
  if (id === 'broad') {
    const ns = indexes.map((k) => target(p, k));
    return ns.some((v) => v == null) ? null : ns.reduce<number>((a, v) => a + v!, 0);
  }
  return point(
    p,
    p.items.find((i) => i.id === id),
  );
}
export function distribution(p: Spec, g: Group) {
  let assigned = 0,
    variable = 0;
  for (const i of p.items.filter((i) => i.group === g)) {
    if (i.mode === 'range') {
      const min = scaled(p.goal, i.value!);
      assigned += min;
      variable += scaled(p.goal, i.upper!) - min;
    } else assigned += point(p, i) ?? 0;
  }
  const budget = target(p, g)!,
    remaining = budget - assigned;
  return { budget, assigned, variable, remaining };
}
const cents = (n: unknown, max = 1e13) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
export function check(p: Spec, strict = true) {
  if (
    !p ||
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    p.name.length > 70 ||
    typeof p.reason !== 'string' ||
    p.reason.length > 500 ||
    !validDate(p.date)
  )
    throw Error('请检查规划名称、生效日期与调整原因');
  if (
    !cents(p.goal) ||
    !p.goal ||
    !cents(p.buffer) ||
    !Array.isArray(p.annual) ||
    p.annual.length !== 3 ||
    !p.annual.every((n) => typeof n === 'number' && cents(Math.abs(n)))
  )
    throw Error('总目标须大于零，请检查年净增量');
  if (
    !p.shares ||
    segments.some((g) => !cents(p.shares[g], whole)) ||
    segments.reduce((a, g) => a + p.shares[g], 0) !== whole
  )
    throw Error('三大类占比合计须为 100%');
  if (
    !Array.isArray(p.items) ||
    !p.items.length ||
    p.items.length > 101 ||
    new Set(p.items.map((i) => i.id)).size !== p.items.length
  )
    throw Error('子项重复或缺失');
  for (const i of p.items) {
    if (
      typeof i.id !== 'string' ||
      !i.id ||
      typeof i.name !== 'string' ||
      !i.name ||
      !segments.includes(i.group) ||
      !Object.hasOwn(modes, i.mode)
    )
      throw Error('子项目标无效');
    const percent = i.mode === 'ratio' || i.mode === 'range';
    if (
      (percent || i.mode === 'fixed' || i.value != null) &&
      !cents(i.value, percent ? whole : 1e13)
    )
      throw Error(i.name + ' 的目标无效');
    if (i.mode === 'range' && (!cents(i.upper, whole) || i.upper! < i.value!))
      throw Error(i.name + ' 的区间上下限无效');
  }
  if (strict)
    for (const g of segments)
      if (distribution(p, g).remaining < 0)
        throw Error(groups[g].name + '已明确分配金额超过大类目标');
}
export function checkBook(book: Book) {
  if (
    !book ||
    !cents(book.revision) ||
    !Array.isArray(book.versions) ||
    book.revision < book.versions.length
  )
    throw Error('蓝图版本数据无效');
  const ids = new Set<string>(),
    stages = new Set<string>();
  let prev: Version | undefined;
  for (const v of book.versions) {
    check(v);
    const same = v.blueprintId === prev?.blueprintId;
    if (
      !v.id ||
      typeof v.id !== 'string' ||
      !v.blueprintId ||
      typeof v.blueprintId !== 'string' ||
      ids.has(v.id) ||
      !Number.isFinite(Date.parse(v.createdAt)) ||
      day(new Date(v.createdAt)) !== v.date ||
      (prev && v.date < prev.date) ||
      v.previous !== (prev?.id ?? null) ||
      v.number !== (same ? prev!.number + 1 : 1) ||
      (!same && stages.has(v.blueprintId)) ||
      (v.source !== null && !ids.has(v.source))
    )
      throw Error('蓝图版本链无效');
    ids.add(v.id);
    stages.add(v.blueprintId);
    prev = v;
  }
  if (book.draft) {
    check(book.draft.spec, false);
    if (
      typeof book.draft.newStage !== 'boolean' ||
      (book.draft.source !== null && !ids.has(book.draft.source))
    )
      throw Error('草稿来源无效');
  }
}
export type Write = {
  kind: 'migrate' | 'draft' | 'publish' | 'discard';
  revision: number;
  draft?: Draft;
};
export function revise(s: State, b: Write, now = new Date()): Book {
  const old = s.blueprints ?? { revision: 0, versions: [] };
  const current = live(s),
    today = day(now);
  if (b.kind === 'migrate' && s.blueprints) return old;
  if (b.revision !== old.revision)
    throw Object.assign(Error('蓝图已更新，草稿已保留，请重新对比'), { status: 409 });
  const next: Book = { revision: old.revision + 1, versions: [...old.versions] };
  if (b.kind === 'discard' && old.draft) return next;
  let d = b.draft;
  if (b.kind === 'migrate' && s.blueprint)
    d = {
      spec: { ...legacy(s, s.blueprint, today), reason: '从原建设计划迁移，历史覆盖自迁移日起' },
      source: null,
      newStage: true,
    };
  else if (!['draft', 'publish'].includes(b.kind) || (!s.blueprints && s.blueprint))
    throw Error('请先迁移已保存的计划');
  if (
    !d ||
    typeof d.newStage !== 'boolean' ||
    (d.source !== null && !old.versions.some((v) => v.id === d!.source))
  )
    throw Error('请检查草稿来源');
  const p = d.spec;
  check(p, b.kind !== 'draft');
  const assets = catalog(s);
  if (
    p.items.length !== assets.length ||
    assets.some(
      (a) => !p.items.find((i) => i.id === a.id && i.group === a.group && i.name === a.name),
    )
  )
    throw Error('资产分类已变更，请重新对比');
  if (b.kind === 'draft') next.draft = structuredClone(d);
  else {
    if (p.date !== today || (current && p.date < current.date))
      throw Error('仅支持今天生效，请更新日期后重新对比');
    const fresh = !current || d.newStage;
    const v: Version = {
      ...structuredClone(p),
      id: crypto.randomUUID(),
      number: fresh ? 1 : current.number + 1,
      blueprintId: fresh ? crypto.randomUUID() : current.blueprintId,
      createdAt: now.toISOString(),
      previous: current?.id ?? null,
      source: d.source,
    };
    next.versions.push(v);
  }
  checkBook(next);
  return next;
}
export function actual(s: State, snap: Snapshot | undefined) {
  if (!snap) return {};
  const b = balances(s, snap);
  const values: Record<string, number | undefined> = { ...b.progress, total: b.all };
  for (const c of s.categories) if (snap.values[c.id] == null) values[c.id] = undefined;
  if (!b.known || snap.values.sector_funds == null)
    values.csi300_cny = values.sector_funds = undefined;
  if (indexes.some((k) => values[k] == null)) values.broad = undefined;
  return values;
}
export const duration = (diff: number, rate: number) =>
  diff <= 0 ? '已达到' : rate <= 0 ? '按此假设无法到达' : ((12 * diff) / rate).toFixed(1) + ' 个月';
export const milestone = (amount: number, goal: number) =>
  Math.min(goal, (Math.floor(amount / 50_000_000) + 1) * 50_000_000);
export function trend(s: State, v: Version, history: boolean) {
  return s.snapshots.map((snap) => {
    const plan = history ? atDate(s.blueprints, snap.date) : v;
    const values = actual(s, snap);
    return {
      date: snap.date,
      version: plan,
      ...(Object.fromEntries(
        ['total', ...segments, 'broad'].map((k) => {
          const n = plan && target(plan, k);
          return [k, !n || values[k] == null ? null : (100 * values[k]!) / n];
        }),
      ) as Record<'total' | 'broad' | Group, number | null>),
    };
  });
}
export type Step = {
  from: string;
  to: string;
  amount: number;
  weights?: number[];
  addedOnly?: boolean;
};
export function projectSteps(s: State, snap: Snapshot, steps: Step[]) {
  const amounts = balances(s, snap).amounts;
  const added: Record<string, number> = {};
  const list = catalog(s);
  let external = 0,
    market = 0,
    moved = 0;
  for (const [index, row] of steps.entries()) {
    const { from, to, amount, weights } = row;
    const ids = weights ? [...indexes] : [to];
    const fail = (msg: string) => {
      throw Error('第 ' + (index + 1) + ' 笔 · ' + msg);
    };
    if (ids.some((id) => !list.some((i) => i.id === id))) fail('去向无效');
    if (weights && (weights.length !== indexes.length || to !== 'broad' || from === 'market'))
      fail('宽基分配比例无效');
    if (
      amounts.csi300_cny == null &&
      ids.some((id) => id === 'sector_funds' || id === 'csi300_cny')
    )
      fail('沪深 300 待拆分');
    if (from === 'market') {
      if (!Number.isInteger(amount) || amount < -10000 || amount > 100000)
        fail('涨跌幅范围为 −100% 至 +1000%');
      const pos = row.addedOnly ? added[to] : amounts[to];
      if (!pos) fail('所选仓位没有可计算余额');
      const apply = (x: number) => scaled(x, (10000 + amount) * 100) - x;
      const change = apply(pos);
      amounts[to] += change;
      added[to] = (added[to] ?? 0) + apply(added[to] ?? 0);
      market += change;
    } else {
      if (!cents(amount) || !amount) fail('请输入正金额');
      if (from === 'external') external += amount;
      else {
        if (!list.some((i) => i.id === from && i.group !== 'GROWTH') || ids.includes(from))
          fail('请选择不同的来源与去向');
        if ((amounts[from] ?? 0) < amount) fail('超过来源余额');
        amounts[from] -= amount;
        added[from] = Math.max(0, (added[from] ?? 0) - amount);
        moved += amount;
      }
      const increments = weights ? split(amount, weights) : [amount];
      ids.forEach((id, j) => {
        amounts[id] = (amounts[id] ?? 0) + increments[j];
        added[id] = (added[id] ?? 0) + increments[j];
      });
    }
  }
  const values = { ...snap.values };
  for (const c of s.categories)
    if (values[c.id] != null || amounts[c.id]) values[c.id] = amounts[c.id] ?? 0;
  const csi = amounts.csi300_cny ?? 0;
  if (csi) values.sector_funds = (values.sector_funds ?? 0) + csi;
  const result = {
    ...snap,
    values,
    supplemental: {
      ...snap.supplemental,
      ...(snap.supplemental?.csi300_cny == null ? {} : { csi300_cny: csi }),
    },
    reportedTotal: undefined,
  };
  if (!Number.isSafeInteger(total(result)) || total(result) !== total(snap) + external + market)
    throw Error('模拟金额超出范围');
  return { snap: result, external, market, moved, book: allocation(s, result), positions: amounts };
}
export function fireScenario(s: State, snap: Snapshot, p?: Spec) {
  const settings = settingsAt(s, snap.date),
    issues: string[] = [];
  const sum = p?.goal ?? total(snap);
  const values: Record<string, number> = {};
  let known = true;
  if (p) {
    for (const g of segments) {
      const { remaining, variable } = distribution(p, g);
      if (remaining || variable) {
        known = false;
        issues.push(groups[g].name + (variable ? '有区间目标' : '尚未分完'));
      }
    }
    for (const i of p.items) {
      const id = i.id === 'csi300_cny' ? 'sector_funds' : i.id;
      const amount = i.mode === 'range' ? scaled(p.goal, i.value!) : (point(p, i) ?? 0);
      if (amount && !s.categories.find((c) => c.id === id)) {
        known = false;
        issues.push(i.name + ' 缺少分类');
        continue;
      }
      values[id] = (values[id] ?? 0) + amount;
    }
  }
  const scenario = p
    ? { ...snap, values, reportedTotal: undefined, supplemental: undefined }
    : snap;
  const capital = known ? eligible(s, scenario) : null;
  const annual = known ? expectation(s, scenario) : null;
  if (known && annual === null)
    issues.push(
      '缺少收益假设' +
        s.categories
          .filter((c) => scenario.values[c.id] > 0 && settings?.returns[c.id] == null)
          .map((c) => c.name)
          .join('、'),
    );
  const rate = settings?.withdrawal,
    expense = settings?.expense;
  if (!rate || !expense) issues.push('缺少年支出或提取率');
  return {
    sum,
    capital,
    annual,
    monthly: annual == null ? null : annual / 12,
    coverage: annualExpenseCoverage(s, { ...snap, values: { total: sum } }),
    withdraw: capital != null && rate ? capital * rate : null,
    fire: capital != null && rate && expense ? (capital * rate) / expense : null,
    issues,
  };
}
export const assetIds: Record<Asset, string> = {
  SP500: 'sp500_fund',
  NASDAQ100: 'nasdaq_fund',
  CSI300: 'csi300_cny',
  GOLD: 'gold',
  DIVIDEND: 'dividend_fund',
};
export function executionConfirmed(t: Trade) {
  if (!['recorded', 'confirmed'].includes(t.status)) return false;
  if (t.executionConfirmation) return t.executionConfirmation === 'confirmed';
  return t.status === 'confirmed' || t.source !== 'plan' || t.manualOverride;
}
export function contribution(v: Spec | undefined, asset: Asset, net: bigint) {
  const i = v?.items.find((i) => i.id === assetIds[asset]);
  const n = v && i && ['fixed', 'ratio'].includes(i.mode) ? point(v, i) : null;
  return n ? ((Number(net) * 100) / n).toFixed(3) + '%' : null;
}
export function ledger(trades: Trade[]) {
  const sums = new Map<string, { month: string; asset: Asset; net: bigint }>();
  for (const t of new Map(trades.map((t) => [t.id, t])).values()) {
    if (!executionConfirmed(t) || t.currency !== 'CNY') continue;
    const month = (t.tradeDate ?? t.plannedDate).slice(0, 7),
      key = month + t.asset;
    const row = sums.get(key) ?? { month, asset: t.asset, net: 0n };
    row.net += (t.type === 'sell' ? -1n : 1n) * BigInt(t.executedMinor ?? t.requestedMinor);
    sums.set(key, row);
  }
  return [...sums.values()].sort((a, b) => b.month.localeCompare(a.month));
}
