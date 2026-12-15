import { validDate, type State } from './domain.ts';
import {
  chinaWorkday,
  CHINA_CALENDAR_YEARS,
  CHINA_CALENDAR_THROUGH,
  PLAN_FREQUENCIES,
  planFrequencyHint,
} from './china-calendar.ts';
export const ASSETS = ['SP500', 'NASDAQ100', 'CSI300', 'GOLD', 'DIVIDEND'] as const;
export type Asset = (typeof ASSETS)[number];
export const ASSET_NAMES: Record<Asset, string> = {
  SP500: '标普500',
  NASDAQ100: '纳指100',
  CSI300: '沪深300',
  GOLD: '黄金',
  DIVIDEND: '红利基金',
};
export const categoryAccountId = (asset: Asset) => `category:${asset}:CNY`;
export type Currency = 'CNY' | 'USD' | 'HKD';
export type Product = {
  id: string;
  historyComplete: boolean;
  asset: Asset;
  name: string;
  currency: Currency;
  unit: 'share' | 'gram' | 'oz' | 'cash';
  recordingMode?: 'category';
  markets: ('CN' | 'US')[];
  timezone: string;
  cutoff: string;
  calendarNote: string;
  createdAt: string;
  updatedAt: string;
};
export type Plan = {
  id: string;
  productId: string;
  createdAt: string;
  updatedAt: string;
  autoRecordFrom?: string;
};
export type PlanVersion = {
  id: string;
  sequence: number;
  planId: string;
  effectiveDate: string;
  amountMinor: string;
  frequency: 'daily' | 'weekdays' | 'trading' | 'weekly' | 'monthly';
  startDate: string;
  endDate: string | null;
  status: 'active' | 'paused' | 'stopped';
  holidayPolicy: 'skip' | 'roll' | 'submit';
  exceptions: string[];
  createdAt: string;
};
export type Trade = {
  executionConfirmation?: 'confirmed' | 'unconfirmed';
  id: string;
  productId: string;
  asset: Asset;
  currency: Currency;
  type: 'buy' | 'sell' | 'dca';
  plannedDate: string;
  scheduledDate: string;
  submittedAt: string | null;
  submittedTimezone: string;
  priceDate: string | null;
  tradeDate: string | null;
  confirmationDate: string | null;
  requestedMinor: string;
  executedMinor: string | null;
  feeMinor: string | null;
  quantity: string | null;
  nav: string | null;
  fxCny: string | null;
  referencePrice: string | null;
  referenceUnit: string;
  status: 'recorded' | 'planned' | 'pending' | 'confirmed' | 'skipped' | 'cancelled' | 'failed';
  note: string;
  source: 'manual' | 'plan' | 'import' | 'daily';
  planId: string | null;
  versionId: string | null;
  eventKey: string | null;
  manualOverride: boolean;
  evidence: string;
  calendarStatus: 'open' | 'closed' | 'unknown';
  createdAt: string;
  updatedAt: string;
};
export type CalendarOverride = {
  id: string;
  scope: string;
  date: string;
  status: 'open' | 'closed' | 'unknown';
  cutoff: string | null;
  reason: string;
  evidence: string;
  verifiedAt: string;
  createdAt: string;
  updatedAt: string;
};
export type SnapshotLink = {
  id: string;
  productId: string;
  snapshotDate: string;
  categoryId: string;
  tradeIds: string[];
  marketValueMinor: string;
  note: string;
  capitalRevision: number;
  createdAt: string;
  updatedAt: string;
};
export type Audit = {
  id: string;
  entity: string;
  entityId: string;
  before: unknown;
  after: unknown;
  actor: string;
  reason: string;
  createdAt: string;
};
export type Execution = {
  revision: number;
  updatedAt: string | null;
  products: Product[];
  plans: Plan[];
  versions: PlanVersion[];
  trades: Trade[];
  calendars: CalendarOverride[];
  links: SnapshotLink[];
  audits: Audit[];
};
export const emptyExecution = (): Execution => ({
  revision: 0,
  updatedAt: null,
  products: [],
  plans: [],
  versions: [],
  trades: [],
  calendars: [],
  links: [],
  audits: [],
});
export function fail(message: string, status = 422): never {
  throw Object.assign(new Error(message), { status });
}
export function oneOf<T extends string>(v: unknown, values: readonly T[]): T {
  if (typeof v !== 'string' || !values.includes(v as T)) fail('选项无效');
  return v as T;
}
export function date(v: unknown): string {
  if (typeof v !== 'string' || !validDate(v)) fail('日期无效');
  return v as string;
}
export function text(v: unknown, max = 1000, required = false): string {
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) fail('文本为空或过长');
  return v.trim();
}
export function minor(v: unknown, positive = false): string {
  if (typeof v !== 'string' || !/^(0|[1-9]\d{0,14})$/.test(v) || (positive && BigInt(v) === 0n))
    fail('金额需为整数最小货币单位字符串');
  return v;
}
export function decimal(v: unknown, positive = true): string {
  if (
    typeof v !== 'string' ||
    !/^(0|[1-9]\d{0,10})(\.\d{1,8})?$/.test(v) ||
    (positive && scaled(v) === 0n)
  )
    fail('数值需为最多 8 位小数的非负字符串');
  return v;
}
export function scaled(v: string): bigint {
  const [a, b = ''] = v.split('.');
  return BigInt(a) * 100000000n + BigInt(b.padEnd(8, '0'));
}
export function unscaled(v: bigint): string {
  const sign = v < 0n ? '-' : '';
  v = v < 0n ? -v : v;
  return sign + (v / 100000000n).toString() + '.' + (v % 100000000n).toString().padStart(8, '0');
}
export const roundDiv = (a: bigint, b: bigint) =>
  a >= 0n ? (a + b / 2n) / b : -((-a + b / 2n) / b);
export function moneyInput(v: string): string {
  if (!/^(0|[1-9]\d{0,12})(\.\d{1,2})?$/.test(v)) fail('金额最多两位小数');
  const [a, b = ''] = v.split('.');
  return minor((BigInt(a) * 100n + BigInt(b.padEnd(2, '0'))).toString());
}
export function money(v: string | null | undefined): string {
  if (v == null) return '暂无法计算';
  const n = BigInt(v),
    a = n < 0n ? -n : n;
  return (
    (n < 0n ? '-' : '') + (a / 100n).toLocaleString() + '.' + (a % 100n).toString().padStart(2, '0')
  );
}
export function zone(v: unknown): string {
  const s = text(v, 80, true);
  try {
    new Intl.DateTimeFormat('en', { timeZone: s }).format();
  } catch {
    fail('时区无效');
  }
  return s;
}
export function cutoff(v: unknown): string {
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail('截止时间无效');
  return v;
}
export const addDay = (d: string, n = 1) =>
  new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export function localTime(iso: string, tz: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
// An absent verified calendar NEVER implies an open market.
export function calendarFor(p: Product, d: string, overrides: CalendarOverride[]) {
  const own = overrides.find((x) => x.scope === p.id && x.date === d);
  if (own) return { status: own.status, cutoff: own.cutoff ?? p.cutoff, reason: own.reason };
  const markets = p.markets.map((m) => {
    const o = overrides.find((x) => x.scope === m && x.date === d);
    return (
      o?.status ?? ([0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay()) ? 'closed' : 'unknown')
    );
  });
  return {
    status: (markets.includes('closed')
      ? 'closed'
      : markets.length && markets.every((x) => x === 'open')
        ? 'open'
        : 'unknown') as Trade['calendarStatus'],
    cutoff: p.cutoff,
    reason: '按产品及相关市场核验；缺失日历不推定开市',
  };
}
export function submissionDay(p: Product, iso: string, c: CalendarOverride[]) {
  const local = localTime(iso, p.timezone);
  const cal = calendarFor(p, local.date, c);
  return {
    date: cal.cutoff && local.time >= cal.cutoff ? addDay(local.date) : local.date,
    afterCutoff: !!cal.cutoff && local.time >= cal.cutoff,
    calendarStatus: cal.status,
  };
}
export function versionAt(s: Execution, planId: string, d: string) {
  return s.versions
    .filter((v) => v.planId === planId && v.effectiveDate <= d)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.sequence - b.sequence)
    .at(-1);
}
export function productLedger(s: Execution, p: Product) {
  let buy = 0n,
    sell = 0n,
    fees = 0n,
    qty = 0n,
    cost = 0n,
    realized = 0n,
    recovered = 0n,
    known = p.recordingMode !== 'category' && p.historyComplete,
    has = false;
  const confirmed = s.trades
    .filter((t) => t.productId === p.id && t.status === 'confirmed')
    .sort((a, b) =>
      (a.tradeDate! + (a.submittedAt ?? a.createdAt) + a.id).localeCompare(
        b.tradeDate! + (b.submittedAt ?? b.createdAt) + b.id,
      ),
    );
  // Without intraday ordering, same-day buy/sell cost allocation is ambiguous.
  for (const t of confirmed) {
    const day = confirmed.filter((x) => x.tradeDate === t.tradeDate);
    if (
      day.some((x) => x.type === 'sell') &&
      day.some((x) => x.type !== 'sell') &&
      (day.some((x) => !x.submittedAt) ||
        new Set(day.map((x) => x.submittedAt)).size !== day.length)
    )
      known = false;
  }
  for (const t of confirmed) {
    has = true;
    const amount = BigInt(t.executedMinor!),
      fee = BigInt(t.feeMinor!);
    fees += fee;
    const q = t.quantity ? scaled(t.quantity) : null;
    if (t.type !== 'sell') {
      buy += amount;
      cost += amount + fee;
      if (q === null) known = false;
      else qty += q;
    } else {
      sell += amount;
      if (q === null || !known || q > qty || qty === 0n) {
        known = false;
      } else {
        const basis = q === qty ? cost : roundDiv(cost * q, qty);
        qty -= q;
        cost -= basis;
        recovered += basis;
        realized += amount - fee - basis;
      }
    }
  }
  return {
    productId: p.id,
    currency: p.currency,
    unit: p.unit,
    confirmedCount: confirmed.length,
    buyMinor: buy.toString(),
    sellMinor: sell.toString(),
    feeMinor: fees.toString(),
    netCashMinor: (buy + fees - sell).toString(),
    quantity: known && has ? unscaled(qty) : null,
    costMinor: known && has ? cost.toString() : null,
    realizedMinor: known && has ? realized.toString() : null,
    recoveredPrincipalMinor: known && has ? recovered.toString() : null,
    unrealizedMinor: null as string | null,
    lastTrade: confirmed.at(-1) ?? null,
    limitation:
      p.recordingMode === 'category'
        ? '按分类记录人民币资金，不计算份额、单位成本或交易收益'
        : !has
          ? '尚无完整成交记录'
          : !known
            ? '缺少份额、期初成本或完整历史核验，暂无法计算'
            : null,
  };
}
export function executionSummary(
  s: Execution,
  capital: { state: State; revision: number; updatedAt: string } | null,
  asOf: string,
) {
  const snapshot = capital?.state.snapshots.at(-1),
    total = snapshot ? Object.values(snapshot.values).reduce((a, b) => a + BigInt(b), 0n) : null;
  const ledgers = s.products.map((p) => productLedger(s, p));
  for (const ledger of ledgers) {
    const p = s.products.find((p) => p.id === ledger.productId)!;
    const link = s.links.find(
      (l) =>
        l.productId === p.id &&
        l.snapshotDate === snapshot?.date &&
        l.capitalRevision === capital?.revision,
    );
    const all = s.trades.filter((t) => t.productId === p.id && t.status === 'confirmed');
    if (
      link &&
      p.currency === 'CNY' &&
      ledger.costMinor !== null &&
      all.every((t) => link.tradeIds.includes(t.id) && t.tradeDate! <= link.snapshotDate) &&
      !s.audits.some(
        (a) =>
          a.entity === 'trades' &&
          link.tradeIds.includes(a.entityId) &&
          a.createdAt > link.updatedAt,
      )
    )
      ledger.unrealizedMinor = (
        BigInt(link.marketValueMinor) - BigInt(ledger.costMinor)
      ).toString();
  }
  const assetRows = ASSETS.map((asset) => {
    const products = s.products.filter((p) => p.asset === asset);
    const ts = s.trades.filter((t) => t.asset === asset && t.status === 'confirmed');
    let net = 0n,
      unknown = false;
    for (const t of ts) {
      const cash = BigInt(t.executedMinor!) * (t.type === 'sell' ? -1n : 1n) + BigInt(t.feeMinor!);
      if (t.currency === 'CNY') net += cash;
      else if (t.fxCny) net += roundDiv(cash * scaled(t.fxCny), 100000000n);
      else unknown = true;
    }
    const budget = asset === 'SP500' ? 1000000n : asset === 'NASDAQ100' ? 500000n : null;
    // sector_funds mixes sectors and CSI300: deliberately no automatic mapping.
    const category = {
      SP500: 'sp500_fund',
      NASDAQ100: 'nasdaq_fund',
      GOLD: 'gold',
      CSI300: null,
      DIVIDEND: null,
    }[asset];
    const marketValue =
      category && snapshot && snapshot.values[category] != null
        ? String(snapshot.values[category])
        : null;
    return {
      asset,
      budgetMinor: budget?.toString() ?? null,
      netCashCnyMinor: unknown ? null : net.toString(),
      remainingBudgetMinor: budget === null || unknown ? null : (budget - net).toString(),
      marketValueCnyMinor: marketValue,
      snapshotDate: snapshot?.date ?? null,
      products: ledgers.filter((l) => products.some((p) => p.id === l.productId)),
      plans: s.plans
        .filter((p) => products.some((x) => x.id === p.productId))
        .map((p) => ({ ...p, current: versionAt(s, p.id, asOf) })),
      pending: s.trades.filter(
        (t) => t.asset === asset && ['planned', 'pending'].includes(t.status),
      ).length,
      recordedToday: s.trades
        .filter((t) => t.asset === asset && t.plannedDate === asOf)
        .map((t) => ({ id: t.id, status: t.status })),
      quickRecord: `/?execution=1&asset=${asset}&date=${asOf}&action=${asset === 'GOLD' ? 'dca' : 'buy'}`,
    };
  });
  const reconciliation = s.links.map((l) => {
    const snap = capital?.state.snapshots.find((x) => x.date === l.snapshotDate);
    const related = s.links.filter(
      (x) => x.snapshotDate === l.snapshotDate && x.categoryId === l.categoryId,
    );
    const sum = related.reduce((a, x) => a + BigInt(x.marketValueMinor), 0n);
    const expected = snap?.values[l.categoryId];
    return {
      ...l,
      snapshotValueMinor: expected == null ? null : String(expected),
      differenceMinor: expected == null ? null : (BigInt(expected) - sum).toString(),
      stale: capital?.revision !== l.capitalRevision,
      tradeRevised: s.audits.some(
        (a) =>
          a.entity === 'trades' && l.tradeIds.includes(a.entityId) && a.createdAt > l.updatedAt,
      ),
    };
  });
  return {
    schemaVersion: 'execution.v1',
    readOnly: true,
    syncedAt: new Date().toISOString(),
    updatedAt: s.updatedAt,
    revision: s.revision,
    snapshotDate: snapshot?.date ?? null,
    snapshotUpdatedAt: capital?.updatedAt ?? null,
    totalAssetsCnyMinor: total?.toString() ?? null,
    assets: assetRows,
    latestConfirmed: s.trades
      .filter((t) => t.status === 'confirmed')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 20),
    unconfirmed: s.trades.filter((t) => ['planned', 'pending'].includes(t.status)),
    reconciliation,
    unmatchedConfirmed: s.trades
      .filter((t) => t.status === 'confirmed' && !s.links.some((l) => l.tradeIds.includes(t.id)))
      .map((t) => t.id),
    goldStopReminder: !!(
      total &&
      snapshot &&
      BigInt(snapshot.values.gold ?? 0) * 100n >= total * 7n
    ),
    planning: {
      goldDailyCnyMinor: '1000',
      goldTargetPercent: '7',
      goldCostAnchorUsdPerOz: '2000',
      watchPricesUsdPerOz: ['1800', '2000', '2200'],
      historicalUnverified: [] as string[],
    },
    limitations: [
      '快照为市值权威，交易不叠加资产总额',
      '账本仅覆盖已记录交易；未核验期初持仓与成交资料',
      '沪深300不映射混合板块基金或中证红利',
      '未知产品日历待核验；计划不等于成交',
      '预算为规划；汇率缺失时不汇总跨币种资金',
    ],
  };
}

/** Independent cash journal: no market values, positions, budgets or snapshot dependencies. */
export function journalSummary(s: Execution) {
  const records = s.trades.filter(
    (t) =>
      !['cancelled', 'skipped', 'failed'].includes(t.status) &&
      (['recorded', 'confirmed'].includes(t.status) || t.source !== 'plan'),
  );
  const days = [...new Set(records.map((t) => t.tradeDate ?? t.plannedDate))]
    .sort()
    .reverse()
    .map((day) => {
      const entries = records.filter((t) => (t.tradeDate ?? t.plannedDate) === day);
      const booked = entries.filter(
        (t) => ['recorded', 'confirmed'].includes(t.status) && t.currency === 'CNY',
      );
      const assets = ASSETS.map((asset) => {
        const ts = booked.filter((t) => t.asset === asset);
        const buys = ts
          .filter((t) => t.type !== 'sell')
          .reduce((n, t) => n + BigInt(t.executedMinor ?? t.requestedMinor), 0n);
        const sells = ts
          .filter((t) => t.type === 'sell')
          .reduce((n, t) => n + BigInt(t.executedMinor ?? t.requestedMinor), 0n);
        return { asset, buyMinor: buys.toString(), sellMinor: sells.toString() };
      });
      const buy = assets.reduce((n, a) => n + BigInt(a.buyMinor), 0n),
        sell = assets.reduce((n, a) => n + BigInt(a.sellMinor), 0n);
      return {
        date: day,
        assets,
        buyMinor: buy.toString(),
        sellMinor: sell.toString(),
        netMinor: (buy - sell).toString(),
        entries,
        uncounted: entries.length - booked.length,
      };
    });
  return {
    schemaVersion: 'execution.journal.v2',
    currency: 'CNY',
    readOnly: true,
    revision: s.revision,
    updatedAt: s.updatedAt,
    days,
    calendar: recurringCalendarCoverage(s),
    plans: s.plans.map((p) => ({
      ...p,
      asset: s.products.find((a) => a.id === p.productId)?.asset,
      version: s.versions.filter((v) => v.planId === p.id).at(-1),
      frequencyLabel:
        PLAN_FREQUENCIES[s.versions.filter((v) => v.planId === p.id).at(-1)?.frequency ?? ''],
      calendarRule: planFrequencyHint(
        s.versions.filter((v) => v.planId === p.id).at(-1)?.frequency ?? '',
      ),
    })),
    limitations: [
      '独立买卖记录，不关联或修改实际资产数值',
      '定投记录按用户启用的计划自动生成，不代表银行扣款核验；手动更正和删除优先',
    ],
  };
}
export function planDueOn(s: Execution, planId: string, day: string) {
  const v = versionAt(s, planId, day);
  if (
    !v ||
    v.status !== 'active' ||
    day < v.startDate ||
    (v.endDate && day > v.endDate) ||
    v.exceptions.includes(day)
  )
    return false;
  const weekday = new Date(day + 'T12:00:00Z').getUTCDay();
  if (v.frequency !== 'daily' && !chinaWorkday(day, v.frequency !== 'trading')) return false;
  if (v.frequency === 'weekly') return weekday === new Date(v.startDate + 'T12:00:00Z').getUTCDay();
  if (v.frequency === 'monthly') return day.slice(8) === v.startDate.slice(8);
  return true;
}

/** Expose missing coverage instead of silently treating unknown holidays as workdays. */
export function recurringCalendarCoverage(
  s: Execution,
  day = localTime(new Date().toISOString(), 'Asia/Shanghai').date,
) {
  const missing = new Set<number>();
  for (const p of s.plans) {
    if (!p.autoRecordFrom || s.products.find((a) => a.id === p.productId)?.currency !== 'CNY')
      continue;
    const versions = s.versions
      .filter((v) => v.planId === p.id)
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.sequence - b.sequence);
    versions.forEach((v, i) => {
      if (v.frequency === 'daily' || v.status !== 'active') return;
      const from = [p.autoRecordFrom!, v.startDate, v.effectiveDate].sort().at(-1)!;
      const next = versions[i + 1]?.effectiveDate;
      const to = [day, v.endDate ?? day, next ? addDay(next, -1) : day].sort()[0];
      if (from > to) return;
      for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++)
        if (!CHINA_CALENDAR_YEARS.includes(year)) missing.add(year);
    });
  }
  return {
    country: 'CN',
    coveredYears: CHINA_CALENDAR_YEARS,
    availableThrough: CHINA_CALENDAR_THROUGH,
    missingYears: [...missing].sort(),
    warning: missing.size
      ? `${[...missing].sort().join('、')} 年国内日历尚未接入，对应日期暂停自动记账，待日历更新后补齐。`
      : null,
  };
}
