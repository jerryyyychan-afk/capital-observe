import type { Reservation, State, Snapshot, Group } from './domain.ts';
import type { Trade, Asset } from './execution.ts';

export const categories: Record<Asset, string> = {
  SP500: 'sp500_fund',
  NASDAQ100: 'nasdaq_fund',
  CSI300: 'csi300_cny',
  GOLD: 'gold',
  DIVIDEND: 'dividend_fund',
};
export const tradeDay = (t: Trade) => t.tradeDate ?? t.plannedDate;
export const automatic = (t: Trade) => t.source === 'plan' || !!t.planId || t.type === 'dca';
export const booked = (t: Trade) =>
  t.currency === 'CNY' &&
  ['confirmed', 'recorded'].includes(t.status) &&
  (automatic(t) || t.executionConfirmation !== 'unconfirmed');
export const amount = (t: Trade) => {
  const n = Number(t.executedMinor ?? t.requestedMinor);
  if (!Number.isSafeInteger(n) || n < 0) throw Error('账本金额无法精确计算');
  return n;
};
export function ordered(trades: Trade[], end: string) {
  return [...new Map(trades.map((t) => [t.id, t])).values()]
    .filter((t) => booked(t) && tradeDay(t) <= end)
    .sort(
      (a, b) =>
        tradeDay(a).localeCompare(tradeDay(b)) ||
        (a.submittedAt ?? a.createdAt ?? '').localeCompare(b.submittedAt ?? b.createdAt ?? '') ||
        ((a as Trade & { sequence?: number }).sequence ?? 0) -
          ((b as Trade & { sequence?: number }).sequence ?? 0) ||
        a.id.localeCompare(b.id),
    );
}
export type Cutover = { date: string; priority: string[]; covered: string[] };
type Use = { reservationId: string; source: string; target: string; usedFen: number };
type Receipt = {
  tradeId: string;
  date: string;
  asset: Asset;
  amountFen: number;
  usedFen: number;
  remainingFen: number;
  outsideFen: number | null;
  uses: Use[];
  status: 'applied' | 'review' | 'calibrated';
  afterSnapshot: boolean;
};
type Line = {
  id: string;
  source: string;
  target: string;
  start: string;
  date: string;
  expires?: string;
  balanceFen: number;
  originalFen: number;
  priority: number;
  expired: boolean;
  adjustments: { date: string; amountFen: number }[];
  coveredIds: string[];
  tradeIds: string[];
};
export type Budget = ReturnType<typeof projectBudget>;
export function targetGroup(s: State, id: string): Group | undefined {
  return id === 'us_broad' || id === 'csi300_cny'
    ? 'GROWTH'
    : s.categories.find((c) => c.id === id)?.group;
}
const matches = (target: string, id: string) =>
  target === id || (target === 'us_broad' && ['sp500_fund', 'nasdaq_fund'].includes(id));
export function projectBudget(
  state: State,
  snap: Snapshot,
  asOf: string,
  trades: Trade[],
  revision: number,
  cut?: Cutover,
) {
  const lines = new Map<string, Line>(),
    receipts: Receipt[] = [];
  const rows = state.reservations
    .filter((r) => r.date <= asOf)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.recordedAt ?? '').localeCompare(b.recordedAt ?? '') ||
        (a.sequence ?? 0) - (b.sequence ?? 0),
    );
  const legacy = cut;
  function calibrate(r: Reservation) {
    const old = lines.get(r.id);
    const priority = legacy?.priority.indexOf(r.id) ?? -1;
    lines.set(r.id, {
      id: r.id,
      source: r.source,
      target: r.target,
      start: old?.start ?? r.date,
      date: r.date,
      expires: r.expires,
      balanceFen: r.amount,
      originalFen: old?.originalFen ?? r.amount,
      priority: priority < 0 ? 999 : priority,
      expired: !!r.expires && r.expires < asOf,
      adjustments: [...(old?.adjustments ?? []), { date: r.date, amountFen: r.amount }],
      coveredIds: [...(old?.coveredIds ?? []), ...(old?.tradeIds ?? [])],
      tradeIds: [],
    });
  }

  let cursor = 0;
  const pending: Use[] = [];
  for (const t of ordered(trades, asOf)) {
    if (automatic(t) || t.type !== 'buy') continue;
    const date = tradeDay(t),
      target = categories[t.asset],
      n = amount(t);
    const receipt: Receipt = {
      tradeId: t.id,
      date,
      asset: t.asset,
      amountFen: n,
      uses: [],
      status: 'applied',
      usedFen: 0,
      outsideFen: n,
      remainingFen: 0,
      afterSnapshot: date > snap.date,
    };
    receipts.push(receipt);
    const time = t.submittedAt ?? t.createdAt;
    while (cursor < rows.length) {
      const r = rows[cursor];
      if (r.date > date || (r.date === date && r.recordedAt && time && r.recordedAt > time)) break;
      calibrate(r);
      cursor++;
    }
    const all = [...lines.values()];
    const eligible = all
      .filter(
        (r) => matches(r.target, target) && r.start <= date && (!r.expires || r.expires >= date),
      )
      .sort(
        (a, b) =>
          Number(a.target === 'us_broad') - Number(b.target === 'us_broad') ||
          a.priority - b.priority ||
          (a.expires ?? '9999').localeCompare(b.expires ?? '9999') ||
          a.start.localeCompare(b.start) ||
          a.id.localeCompare(b.id),
      );
    const calibrated = legacy?.covered.includes(t.id) && date <= legacy.date;
    const ambiguous = rows.some(
      (r) =>
        matches(r.target, target) &&
        r.date === date &&
        (!time || !r.recordedAt || r.recordedAt === time),
    );
    if (
      calibrated ||
      ambiguous ||
      (legacy && date <= legacy.date && eligible.some((r) => legacy.priority.includes(r.id)))
    ) {
      receipt.status = calibrated ? 'calibrated' : 'review';
      receipt.outsideFen = null;
      if (calibrated) eligible[0]?.coveredIds.push(t.id);
      continue;
    }
    for (const r of eligible) {
      if (!r.balanceFen) continue;
      const usedFen = Math.min(r.balanceFen, n - receipt.usedFen);
      if (!usedFen) break;
      r.balanceFen -= usedFen;
      r.tradeIds.push(t.id);
      const use = { reservationId: r.id, source: r.source, target, usedFen };
      receipt.uses.push(use);
      receipt.usedFen += usedFen;
      receipt.outsideFen = n - receipt.usedFen;
      if (receipt.afterSnapshot) pending.push(use);
      if (receipt.usedFen === n) break;
    }
    receipt.remainingFen = eligible.reduce((a, r) => a + r.balanceFen, 0);
  }
  while (cursor < rows.length) calibrate(rows[cursor++]);
  const all = [...lines.values()];
  const remaining = all
    .filter((r) => !r.expired && r.balanceFen > 0)
    .map((r) => ({
      source: r.source,
      target: r.target,
      usedFen: r.balanceFen,
      reservationId: r.id,
    }));
  const transfers = [...remaining, ...pending];
  const bySource = new Map<string, number>();
  for (const x of transfers) bySource.set(x.source, (bySource.get(x.source) ?? 0) + x.usedFen);
  const conflicts = [...bySource].flatMap(([id, n]) =>
    n > (snap.values[id] ?? 0)
      ? [
          {
            source: id,
            neededFen: n,
            availableFen: snap.values[id] ?? 0,
            reason: '预留与快照后已执行合计超过来源余额',
          },
        ]
      : [],
  );
  return {
    snapshotDate: snap.date,
    asOf,
    ledgerRevision: revision,
    cutover: legacy?.date ?? null,
    lines: all,
    receipts,
    transfers,
    conflicts,
    remainingFen: remaining.reduce((a, x) => a + x.usedFen, 0),
    pendingFen: pending.reduce((a, x) => a + x.usedFen, 0),
  };
}
export function budgetAt(s: State, snap: Snapshot) {
  return s.budget?.snapshotDate === snap.date ? s.budget : projectBudget(s, snap, snap.date, [], 0);
}
