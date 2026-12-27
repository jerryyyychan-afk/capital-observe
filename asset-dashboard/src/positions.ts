import { validDate, type State } from './domain.ts';
import { actual, live, target } from './capitalPlan.ts';
import { amount, automatic, categories, ordered, tradeDay } from './budget.ts';
import type { Trade } from './execution.ts';
export const symbols = {
  CSI300: '000300',
  SP500: 'SPX',
  NASDAQ100: 'NDX',
  GOLD: 'Au99.99',
} as const;
export type Instrument = keyof typeof symbols;
export const instruments = Object.keys(symbols) as Instrument[];
export const abroad = (id: Instrument) => id === 'SP500' || id === 'NASDAQ100';
export type Quote = {
  asset: Instrument;
  date: string;
  price: number;
  fx?: number;
  fxDate?: string;
  usdGold?: number;
  source: string;
  closed?: boolean;
};
export type Anchor = Quote & {
  priceDate: string;
  principalFen: number;
  valueFen: number;
  initial?: number;
  ledgerInitial?: number;
  estimate?: { count: number; fen: number };
  covered?: string[];
};
export type Adjustment = {
  asset: Instrument;
  date: string;
  sellId: string;
  buyId?: string;
  fraction?: number;
};
// A dated comparison, independent of the opening principal and the trading ledger.
export type CostReference = {
  asset: Instrument;
  date: string;
  start: string;
  scenario: Record<string, number>;
  fxSources: Record<string, string>;
};
export type Event = (
  | { kind: 'reference'; value: CostReference }
  | { kind: 'quote'; value: Quote }
  | { kind: 'anchor'; value: Anchor }
  | { kind: 'adjustment'; value: Adjustment }
) & { version: number; recordedAt: string };
export type DayRow = {
  date: string;
  market: number | null;
  cost: number | null;
  unitCostCny: number | null;
  initial: number | null;
  basis: number | null;
  qty: number | null;
  buyFen: number;
  manualFen: number;
  autoFen: number;
  sellFen: number;
  transferFen: number;
  transferOutFen?: number;
  fixedFxCost?: number;
  scenarioOnlyFixedFxCost?: number;
  fxSource?: string;
  status: string;
  source: string;
  fx?: number;
  fxDate?: string;
  priceDate?: string;
  version: number;
  usdGoldCost?: number;
  round: number;
  pendingSince?: string;
  ledgerInitial?: number;
  estimate?: Anchor['estimate'];
  key: string;
  tradeIds: string[];
  estimatedDate: boolean;
};
export function validateEvent(e: Event, today: string) {
  const q = e.value;
  if (!q || !instruments.includes(q.asset) || !validDate(q.date) || q.date > today)
    throw Error('标的或日期无效');
  const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 1e12;
  if (e.kind === 'reference') {
    const r = e.value;
    if (
      !abroad(r.asset) ||
      !validDate(r.start) ||
      r.start > r.date ||
      Object.entries(r.scenario).some(
        ([day, cost]) => !validDate(day) || day >= r.start || !positive(cost),
      ) ||
      Object.entries(r.fxSources).some(
        ([day, url]) => !validDate(day) || day > r.date || !url.startsWith('https://'),
      )
    )
      throw Error('区间核对数据无效');
    return;
  }
  if (e.kind === 'adjustment') {
    if (
      !e.value.sellId ||
      (!e.value.buyId && (!positive(e.value.fraction) || e.value.fraction! > 1))
    )
      throw Error('请指定配对交易或售出比例');
    return;
  }
  if (e.kind !== 'anchor' && e.kind !== 'quote') throw Error('不支持的校准类型');
  const v = e.value;
  if (
    typeof v.source !== 'string' ||
    !v.source.trim() ||
    v.source.length > 240 ||
    (!v.closed && !positive(v.price)) ||
    (v.closed && v.price != null)
  )
    throw Error('请提供有效收盘价或标记休市');
  if (v.fx != null && (!positive(v.fx) || !v.fxDate || !validDate(v.fxDate) || v.fxDate > v.date))
    throw Error('汇率或来源日期无效');
  if (v.usdGold != null && !positive(v.usdGold)) throw Error('请检查同日国际金价');
  if (e.kind === 'anchor') {
    const a = e.value;
    if (
      a.closed ||
      !validDate(a.priceDate) ||
      a.priceDate > a.date ||
      [a.valueFen, a.principalFen].some((x) => !positive(x) || !Number.isSafeInteger(x)) ||
      (abroad(a.asset) && (!a.fx || a.fxDate! > a.priceDate)) ||
      (a.initial != null && !positive(a.initial))
    )
      throw Error('请检查校准金额、起始成本与行情日');
  }
}
export function position(
  state: State,
  trades: Trade[],
  events: Event[],
  asset: Instrument,
  end: string,
  cache: DayRow[] = [],
) {
  const data = events
    .filter((e) => e.value.asset === asset && e.value.date <= end)
    .sort((a, b) => a.version - b.version);
  const anchors = new Map<string, Event & { kind: 'anchor' }>(),
    quotes = new Map<string, Event & { kind: 'quote' }>(),
    adjustments = new Map<string, Adjustment>();
  for (const e of data) {
    if (e.kind === 'anchor') anchors.set(e.value.date, e);
    if (e.kind === 'quote') quotes.set(e.value.date, e);
    if (e.kind === 'adjustment') adjustments.set(e.value.sellId, e.value);
  }
  const opening = [...anchors.keys()].sort()[0],
    us = abroad(asset);
  const ref = data.findLast((e) => e.kind === 'reference');
  const reference = ref?.kind === 'reference' ? ref.value : undefined;
  const baseQuote = reference && anchors.get(reference.date)?.value;
  const list = ordered(trades, end).filter((t) => t.asset === asset);
  const paired = new Set<string>();
  for (const a of adjustments.values()) {
    const sell = list.find((t) => t.id === a.sellId && t.type === 'sell'),
      buy = list.find((t) => t.id === a.buyId && t.type === 'buy');
    if (
      sell &&
      buy &&
      tradeDay(sell) <= tradeDay(buy) &&
      amount(buy) >= amount(sell) &&
      !paired.has(buy.id)
    ) {
      paired.add(sell.id);
      paired.add(buy.id);
    }
  }
  const buckets = new Map<string, Trade[]>();
  for (const t of list) {
    let d = t.priceDate ?? tradeDay(t);
    if (d > end) d = tradeDay(t);
    if (!t.priceDate && d > opening) {
      // Move only over proven closures, never skip a missing trading day's price.
      while (
        d < end &&
        (quotes.get(d)?.value.closed || [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()))
      ) {
        d = new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10);
      }
    }
    const items = buckets.get(d) ?? [];
    items.push(t);
    buckets.set(d, items);
  }
  const days = [...new Set([...anchors.keys(), ...quotes.keys(), ...buckets.keys()])].sort();
  const rows: DayRow[] = [];
  let replay = false;
  for (const d of days) {
    const anchor = anchors.get(d),
      qe = quotes.get(d),
      a = anchor?.value,
      market = qe?.value,
      tx = buckets.get(d) ?? [];
    const quote = a ?? market;
    const price = quote && !quote.closed ? quote.price : null;
    const key = JSON.stringify([
      6,
      ref?.version,
      d,
      opening,
      anchor?.version,
      qe?.version,
      tx.map((t) => [
        t.id,
        amount(t),
        t.type,
        t.fxCny,
        t.priceDate,
        automatic(t),
        paired.has(t.id),
        adjustments.get(t.id),
        paired.has(t.id)
          ? list.filter((x) => adjustments.get(x.id)?.buyId === t.id).map(amount)
          : [],
      ]),
    ]);
    if (!replay && cache[rows.length]?.key === key) {
      rows.push(cache[rows.length]);
      continue;
    }
    replay = true;
    const last = rows.at(-1);
    const row: DayRow = {
      date: d,
      market: price,
      cost: null,
      unitCostCny: null,
      qty: last?.qty ?? null,
      basis: last?.basis ?? null,
      initial: last?.initial ?? null,
      ledgerInitial: last?.ledgerInitial,
      estimate: last?.estimate,
      round: last?.round ?? 0,
      manualFen: 0,
      autoFen: 0,
      buyFen: 0,
      sellFen: 0,
      transferFen: 0,
      source: quote?.source ?? '',
      status: '历史未还原',
      fx: quote?.fx,
      fxDate: quote?.fxDate,
      priceDate: a?.priceDate ?? (price ? d : undefined),
      pendingSince: last?.pendingSince,
      version: anchor?.version ?? qe?.version ?? 0,
      key,
      tradeIds: tx.map((t) => t.id),
      estimatedDate: tx.some((t) => !t.priceDate),
    };
    rows.push(row);
    const block = (why: string) => {
      row.pendingSince ??= d;
      row.status = why;
    };
    for (const t of tx) {
      const n = amount(t);
      if (paired.has(t.id)) {
        if (t.type === 'sell') row.transferOutFen = (row.transferOutFen ?? 0) + n;
        if (t.type === 'buy') {
          const from = list.find((x) => adjustments.get(x.id)?.buyId === t.id && paired.has(x.id))!;
          row.transferFen += Math.min(n, amount(from));
          row.manualFen += Math.max(0, n - amount(from));
        }
        continue;
      }
      if (t.type === 'sell') row.sellFen += n;
      else if (automatic(t)) row.autoFen += n;
      else row.manualFen += n;
    }
    row.buyFen = row.manualFen + row.autoFen;
    if (a) {
      row.basis = a.principalFen / 100;
      row.qty = a.valueFen / 100 / (a.price * (us ? a.fx! : 1));
      row.initial = a.initial ?? null;
      row.ledgerInitial = a.ledgerInitial;
      row.estimate = a.estimate;
      row.round = Math.max(1, row.round);
      row.pendingSince = undefined;
      row.status = '快照校准';
    } else if (!opening || d < opening) {
      if (row.sellFen) row.status = '历史赎回或转仓待核对';
      continue;
    } else if (row.pendingSince) {
      row.status = '等待前序计价';
      continue;
    } else {
      row.status = '已计价';
      for (const t of tx) {
        if (paired.has(t.id) && t.type === 'sell') continue;
        const linked = paired.has(t.id)
          ? list.find((x) => adjustments.get(x.id)?.buyId === t.id && paired.has(x.id))
          : undefined;
        if (linked && amount(linked) === amount(t)) continue;
        const fx = us ? Number(t.fxCny) || quote?.fx : 1;
        if (!price || !fx || (t.priceDate && t.priceDate > end)) {
          block('待计价');
          break;
        }
        const n = (amount(t) - (linked ? amount(linked) : 0)) / 100;
        if (t.type === 'sell') {
          const fraction =
            adjustments.get(t.id)?.fraction ?? (row.qty ? n / (price * fx * row.qty) : Infinity);
          if (fraction > 1.00000001 || fraction <= 0) {
            block('售出比例或转仓待核对');
            break;
          }
          const keep = Math.abs(1 - fraction) < 1e-8 ? 0 : 1 - fraction;
          row.qty = row.qty! * keep;
          row.basis = row.basis! * keep;
          if (!keep) {
            row.initial = null;
            row.ledgerInitial = undefined;
            row.estimate = undefined;
          }
          if (!adjustments.get(t.id)?.fraction) row.status = '按基准价估算售出比例';
        } else {
          if (!row.qty) {
            row.round++;
            row.initial = (price * fx) / (us ? (quote?.fx ?? fx) : 1);
          }
          row.qty = row.qty! + n / (price * fx);
          row.basis = row.basis! + n;
        }
      }
    }
    if (row.pendingSince) {
      row.basis = last?.basis ?? null;
      row.qty = last?.qty ?? null;
      continue;
    }
    if (row.qty === 0) {
      row.status = '已清仓';
      continue;
    }
    if (!row.qty || !price || (us && !quote?.fx)) {
      row.status = quote?.closed ? '休市' : '待计价';
      continue;
    }
    row.unitCostCny = row.basis! / row.qty;
    row.cost = row.unitCostCny / (us ? quote!.fx! : 1);
    if (asset === 'GOLD' && quote?.usdGold) row.usdGoldCost = (row.cost * quote.usdGold) / price;
  }
  // Historical estimates are reconstructed backwards only across priced, unbroken purchases.
  // They never feed the forward opening. Keep the cache immutable on historic reads.
  const firstAnchor = rows.findIndex((r) => r.date === opening);
  if (firstAnchor > 0) {
    const base = rows[firstAnchor];
    let capital = base.basis!,
      qty = base.qty!,
      ok = true;
    for (let i = firstAnchor - 1; i >= 0; i--) {
      const r = rows[i],
        next = rows[i + 1];
      // A transfer proves the cash carried over, not the units held in the old channel.
      if (next.transferFen || next.sellFen || (next.buyFen && (!next.market || (us && !next.fx))))
        ok = false;
      if (ok && next.buyFen) {
        capital -= next.buyFen / 100;
        qty -= next.buyFen / 100 / (next.market! * (us ? next.fx! : 1));
      }
      if (!ok || capital <= 0 || qty <= 0 || !r.market || (us && !r.fx)) {
        if (r.status === '历史倒推')
          rows[i] = {
            ...r,
            cost: null,
            basis: null,
            qty: null,
            unitCostCny: null,
            status: r.transferOutFen ? '转出待接续' : '历史未还原',
          };
        continue;
      }
      const cost = capital / qty / (us ? r.fx! : 1);
      if (r.cost !== cost || r.basis !== capital)
        rows[i] = {
          ...r,
          qty,
          basis: capital,
          cost,
          unitCostCny: capital / qty,
          status: '历史倒推',
        };
    }
  }
  if (reference && baseQuote?.fx) {
    for (const [i, row] of rows.entries()) {
      const fixedFxCost = row.unitCostCny == null ? undefined : row.unitCostCny / baseQuote.fx;
      const scenarioOnlyFixedFxCost = reference.scenario[row.date];
      const fxSource =
        row.fxDate && row.date <= reference.date ? reference.fxSources[row.fxDate] : undefined;
      if (
        row.fixedFxCost !== fixedFxCost ||
        row.scenarioOnlyFixedFxCost !== scenarioOnlyFixedFxCost ||
        row.fxSource !== fxSource
      )
        rows[i] = { ...row, fixedFxCost, scenarioOnlyFixedFxCost, fxSource };
    }
  }
  const snap = state.snapshots.filter((s) => s.date <= end).at(-1),
    v = live(state),
    id = categories[asset];
  const goal = v ? target(v, id) : null,
    holding = actual(state, snap)[id] ?? null;
  const current = rows.findLast((r) => r.round > 0 && (r.cost != null || r.status === '已清仓')),
    last = rows.at(-1);
  const first = rows.find((r) => r.round === current?.round && r.unitCostCny != null);
  const change = current?.cost && current.initial ? current.cost / current.initial - 1 : null;
  const ledgerChange =
    current?.cost && current.ledgerInitial ? current.cost / current.ledgerInitial - 1 : null;
  const fixedChange =
    current?.unitCostCny && first?.unitCostCny ? current.unitCostCny / first.unitCostCny - 1 : null;
  const start = reference && rows.find((r) => r.date === reference.start);
  const referencePeriod =
    start?.fixedFxCost &&
    current?.fixedFxCost &&
    baseQuote?.fx &&
    current.round === rows.find((r) => r.date === baseQuote.date)?.round
      ? {
          start: start.date,
          endDate: current.date,
          initialSpot: start.cost,
          initialFixed: start.fixedFxCost,
          end: current.fixedFxCost,
          change: current.fixedFxCost / start.fixedFxCost - 1,
          fx: baseQuote.fx,
          fxDate: baseQuote.fxDate,
        }
      : null;
  return {
    asset,
    referencePeriod,
    symbol: symbols[asset],
    currency: us ? 'USD' : 'CNY',
    snapshotDate: snap?.date ?? null,
    holdingFen: holding,
    targetFen: goal,
    progress: goal && holding != null ? holding / goal : null,
    change,
    ledgerChange,
    fixedChange,
    status: last?.status ?? '待校准',
    pendingSince: last?.pendingSince ?? null,
    asOf: current?.date ?? null,
    initial: current?.initial ?? null,
    cost: current?.cost ?? null,
    ledgerInitial: current?.ledgerInitial ?? null,
    estimate: current?.estimate,
    rows,
  };
}
export type Position = ReturnType<typeof position>;
