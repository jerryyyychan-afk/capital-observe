import type { Asset, Trade } from './execution.ts';
import { automatic, tradeDay } from './budget.ts';
import { executionConfirmed } from './capitalPlan.ts';
export const rules = 'v2.1-research';
export const legacyRule = 'v2.2-official';
export const officialRule = 'v2.3-official';
export const isOfficialRule = (v?: string) => v === officialRule || v === legacyRule;
// Coverage and sealing both use the same exclusive expiry and the original
// server knowledge boundary. Grace is calculated once per close, never at seal.
export function factUsable(f: Pick<Fact, 'acquired' | 'valid_until'> | undefined, stamp: string) {
  return !!f?.acquired && f.acquired <= stamp && !!f.valid_until && stamp < f.valid_until;
}
export const seasonStart = '2026-12-31T16:00:00.000Z';
export function seasonAt(stamp: string) {
  const official = Date.parse(stamp) >= Date.parse(seasonStart);
  const year = new Date(Date.parse(stamp) + 28800000).getUTCFullYear();
  return { official, year, rule: official ? officialRule : rules };
}
export function exclusion(
  input: {
    rules: string;
    first: string;
    cutoff: string;
    day: string;
    kind: string;
    missing: string[];
    scoringLimits?: string[];
    stale?: string[];
    marketCutoff?: string | null;
    facts: Record<string, Fact>;
    asset: Asset;
    benchmarkDay?: string;
    rate?: number | null;
  },
  stamp: string,
  review?: Review,
) {
  if (
    input.kind !== 'official' ||
    !isOfficialRule(input.rules) ||
    !seasonAt(input.first).official ||
    input.cutoff !== input.first ||
    input.day !== new Date(Date.parse(input.first) + 28800000).toISOString().slice(0, 10)
  )
    return '研究或历史记录，不计分';
  if (stamp < input.first || Date.parse(stamp) - Date.parse(input.first) > 900000)
    return '超出 15 分钟封存期';
  if (input.scoringLimits?.length || !input.benchmarkDay)
    return input.scoringLimits?.join('、') || '缺少基准计价日';
  if (input.rules === officialRule && input.stale?.length) return '研究资料过期 · 未计分';
  if (
    input.missing.length ||
    input.rate == null ||
    requirements[input.asset].some((k) => {
      const f = input.facts[k];
      return (
        !factUsable(f, input.first) ||
        (input.rules === officialRule &&
          !!input.marketCutoff &&
          ((!!f.observed && f.observed > input.marketCutoff) ||
            (!!f.published && f.published > input.marketCutoff)))
      );
    }) ||
    (review && (review.status !== 'scored' || review.missing.length > 0))
  )
    return '资料不足';
  return null;
}
export const requirements: Record<Asset, string[]> = {
  CSI300: ['drawdown20', 'peOrPbPercentile', 'cnRate'],
  GOLD: ['cnyGold', 'usdGold', 'dollarIndex', 'realYield'],
  SP500: ['drawdown20', 'forwardPE', 'us10y', 'vix'],
  NASDAQ100: ['drawdown20', 'valuation', 'realYield'],
  DIVIDEND: ['dividendBenchmark', 'dividendYield', 'cnRate', 'relativeCSI300'],
};
export const titles: Record<string, string> = {
  drawdown20: '20 日回撤',
  peOrPbPercentile: '估值分位',
  cnRate: '国内利率',
  cnyGold: '人民币金价',
  usdGold: '国际金价',
  dollarIndex: '美元指数',
  realYield: '实际利率',
  forwardPE: '远期市盈率',
  us10y: '美国十年期利率',
  vix: 'VIX',
  valuation: '估值',
  dividendBenchmark: '红利基准',
  dividendYield: '股息率',
  relativeCSI300: '相对沪深300表现',
  fx: '汇率',
  close: '基准价',
};
export const manual = (t: Trade) =>
  !automatic(t) && t.source !== 'import' && (t.type === 'buy' || t.type === 'sell');
export const eligible = (t: Trade) => manual(t) && executionConfirmed(t);
export const economics = (t: Trade) =>
  JSON.stringify([
    t.asset,
    t.type,
    t.currency,
    t.executedMinor ?? t.requestedMinor,
    tradeDay(t),
    t.priceDate,
    t.productId,
    eligible(t),
  ]);
export const stance = (bp: number | null) =>
  bp == null ? '资料不足' : bp === 5000 ? '支持 · 无明显优势' : bp < 5000 ? '反对' : '支持';
export const probability = (bp: number | null) =>
  bp == null ? '—' : (bp / 100).toFixed(bp % 100 ? 2 : 0) + '%';
export const periods = [5, 20, 60, 250];
export type Fact = {
  series_id: string;
  valid_until?: string;
  observed?: string;
  value: number;
  unit: string;
  source: string;
  market: string;
  published: string | null;
  acquired: string;
  version: number;
};
export type Review = {
  status: 'scored' | 'insufficient_data';
  p_user_win_bp: number | null;
  evidence: { field: string; text: string }[];
  counterpoint: string;
  fit: { rating: string; reason: string };
  execution: { rating: string; reason: string };
  missing: string[];
};
export function validateReview(v: Review, facts: Record<string, Fact>, missing: string[]) {
  const str = (x: unknown) => typeof x === 'string' && x.trim().length > 0 && x.length <= 500;
  const rated = v?.status === 'scored',
    p = v?.p_user_win_bp;
  if (
    !v ||
    Object.keys(v).some(
      (k) =>
        ![
          'status',
          'p_user_win_bp',
          'evidence',
          'counterpoint',
          'fit',
          'execution',
          'missing',
        ].includes(k),
    ) ||
    (rated
      ? missing.length ||
        v.missing?.length ||
        !Number.isInteger(p) ||
        p == null ||
        p < 0 ||
        p > 10000
      : v.status !== 'insufficient_data' || p !== null) ||
    !Array.isArray(v.evidence) ||
    v.evidence.length > 12 ||
    v.evidence.some((e) => !str(e?.field) || !Object.hasOwn(facts, e.field) || !str(e.text)) ||
    (rated && new Set(v.evidence.map((e) => e.field)).size < 2) ||
    !str(v.counterpoint) ||
    !Array.isArray(v.missing) ||
    v.missing.length > 30 ||
    !v.missing.every(str) ||
    (!rated && !v.missing.length) ||
    !['aligned', 'mixed', 'misaligned', 'insufficient_data'].includes(v.fit?.rating) ||
    !str(v.fit.reason) ||
    !['appropriate', 'aggressive', 'conservative', 'insufficient_data'].includes(
      v.execution?.rating,
    ) ||
    !str(v.execution.reason)
  )
    throw Error('评审格式、证据或资料完整性不符');
  return v;
}
export type Price = {
  date: string;
  price?: number;
  closed?: boolean;
  fx?: number;
  fxDate?: string;
  source: string;
  version: number;
  series?: string;
};
export type Path = {
  asset: Asset;
  side: 'buy' | 'sell';
  day: string;
  fen: number;
  rate: number | null;
  from?: Asset;
  switchOn?: string;
};
export type Result = {
  h: number;
  reason?: string;
  day?: string;
  d?: number;
  cash?: number;
  user?: number;
  hold?: number;
  from?: Price;
  to?: Price;
  old?: Price[];
  days?: number;
  settled?: string;
};
export type Tape = Partial<Record<Asset, Map<string, Price>>>;
export const nextDay = (d: string, days = 1) =>
  new Date(Date.parse(d) + days * 86400000).toISOString().slice(0, 10);
export const benchmarkValue = (a: Asset, p?: Price) =>
  !p?.price || p.closed || p.price <= 0
    ? 0
    : ['SP500', 'NASDAQ100'].includes(a)
      ? p.fx && p.fxDate && p.fxDate <= p.date
        ? p.price * p.fx
        : 0
      : p.price;
const value = benchmarkValue;
export const natural = (d: string, e: string) => (Date.parse(e) - Date.parse(d)) / 86400000;
export function settle(t: Tape, path: Path, h: number, end: string): Result {
  const { asset, day, rate, side, from, switchOn } = path;
  const fail = (reason: string): Result => ({ h, reason });
  if (rate == null || rate <= -1) return fail('缺活期年化参数');
  const a = t[asset],
    b = from ? t[from] : undefined;
  if (!a || (from && !b)) return fail('缺匹配基准');
  const buyDay = switchOn ?? day;
  if (buyDay < day || buyDay > end) return fail('等待转入');
  const start = a.get(buyDay),
    original = b?.get(day);
  if (!value(asset, start) || (from && !value(from, original)))
    return fail('缺起价或汇率 · ' + day);
  let n = 0;
  for (let d = nextDay(day); d <= end; d = nextDay(d)) {
    if ([0, 6].includes(new Date(d).getUTCDay())) continue;
    const p = a.get(d),
      q = b?.get(d);
    if (p?.closed || q?.closed) continue;
    if (!p || !value(asset, p) || (from && (!q || !value(from, q))))
      return fail('待补行情或汇率 · ' + d);
    if (p.series !== start?.series || q?.series !== original?.series) return fail('基准版本不连续');
    if (++n !== h) continue;
    if (d < buyDay) return fail('跨段尚未接回');
    const days = natural(day, d),
      cash = Math.expm1((Math.log1p(rate) * days) / 365);
    const gain = value(asset, p)! / value(asset, start)! - 1;
    const user = from
      ? Math.pow(1 + rate, natural(day, buyDay) / 365) * (1 + gain) - 1
      : side === 'buy'
        ? gain
        : cash;
    const hold = from ? value(from, q)! / value(from, original)! - 1 : side === 'buy' ? cash : gain;
    return {
      h,
      day: d,
      days,
      from: start,
      to: p,
      old: q && original ? [original, q] : undefined,
      cash,
      user,
      hold,
      d: user - hold,
    };
  }
  return fail('待到期 · ' + n + '/' + h);
}
export const verdict = (d: number, bp: number) =>
  Math.abs(d) < 0.001 - 1e-14
    ? '平局'
    : bp < 5000
      ? d > 0
        ? '你赢'
        : 'AI 赢'
      : d > 0
        ? '共同正确'
        : '共同失误';
export type Match = Path & {
  id: string;
  bp: number;
  sealed: string;
  main?: Result;
  official: boolean;
  season?: number;
};
export function groups(rows: Match[]) {
  const map = new Map<string, Match & { members: string[] }>();
  for (const r of rows
    .filter((x) => x.official)
    .sort((x, y) => x.sealed.localeCompare(y.sealed) || x.id.localeCompare(y.id))) {
    const key = JSON.stringify([r.season, r.day, r.asset, r.side, r.from, r.switchOn, r.rate]);
    const g = map.get(key);
    if (g) {
      g.fen += r.fen;
      g.members.push(r.id);
    } else map.set(key, { ...r, members: [r.id] });
  }
  return [...map.values()];
}
export function stats(all: Match[]) {
  const done = all.filter((x) => x.main?.d != null),
    opposed = all.filter((x) => x.bp < 5000);
  const count = (s: string) => done.filter((x) => verdict(x.main!.d!, x.bp) === s).length;
  const win = count('你赢'),
    loss = count('AI 赢'),
    both = count('共同正确'),
    wrong = count('共同失误'),
    tie = count('平局');
  const diff = done.filter((x) => x.bp < 5000),
    principal = diff.reduce((n, x) => n + x.fen, 0);
  const edge = diff.reduce((n, x) => n - x.fen * x.main!.d!, 0);
  const frac = (a: number, b: number) => (b ? a / b : null);
  const normal = done.filter((x) => !x.from && verdict(x.main!.d!, x.bp) !== '平局');
  const hold = normal.filter((x) => (x.side === 'buy') === x.main!.d! > 0).length;
  return {
    win,
    loss,
    both,
    wrong,
    tie,
    n: done.length,
    edge,
    wait: all.length - done.length,
    disagreement: frac(opposed.length, all.length),
    rate: frac(win, win + loss),
    human: frac(win + both, done.length - tie),
    ai: frac(loss + both, done.length - tie),
    brier: frac(
      done.reduce((n, x) => n + (x.bp / 10000 - Number(x.main!.d! > 0)) ** 2, 0),
      done.length,
    ),
    per10k: frac(edge * 10000, principal),
    equal: frac(
      diff.reduce((n, x) => n - x.main!.d!, 0),
      diff.length,
    ),
    cash: frac(normal.length - hold, normal.length),
    hold: frac(hold, normal.length),
  };
}
export type Duel = Path & {
  id: string;
  recorded: string;
  rawFen: number;
  kind: string;
  status: string;
  created: string;
  estimated: boolean;
  timing?: 'after_close' | 'intraday' | 'pre_open' | 'closed';
  pricing_basis?: 'actual_price_date' | 'product_rule' | 'trade_date_proxy' | 'holiday_adjusted';
  pricing_status?: 'waiting' | 'priced';
  benchmark_price?: Price;
  review_status?: string;
  settlement_status?: 'waiting_price' | 'pending' | 'settled' | 'excluded';
  reference_date?: string;
  grace_fields?: string[];
  market_cutoff?: string;
  snapshot_frozen_at?: string;
  recorded_at?: string;
  bp: number | null;
  reason: string;
  results: Result[];
  version?: number;
  reviewId?: string;
  sealed?: string;
  reused?: number;
  transfer?: { fen: number; other: string; d?: number; days: number };
  group?: string[];
  official?: boolean;
  rule?: string;
  season?: number;
  scoreBp?: number;
  verdict?: string;
  excludedReason?: string;
  deadline?: string;
  history?: any[];
  archive?: any[];
};
export const horizon = (x: Duel, h = 60) => x.results.find((r) => r.h === h);
export function calibration(rows: Match[]) {
  return [0, 3000, 4500, 5000, 5500, 7000].map((low, i, edges) => {
    const high = edges[i + 1] ?? 10000;
    const sample = rows.filter(
      (r) => r.main?.d != null && r.bp >= low && (high === 10000 || r.bp < high),
    );
    return {
      low,
      high,
      n: sample.length,
      rate: sample.length ? sample.filter((x) => x.main!.d! > 0).length / sample.length : null,
    };
  });
}
export function phases(rows: Duel[], tape: Tape) {
  const byAsset = new Map<Asset, Duel[][]>();
  for (const x of rows
    .slice()
    .sort((a, b) => a.day.localeCompare(b.day) || a.created.localeCompare(b.created))) {
    const groups = byAsset.get(x.asset) ?? [],
      last = groups.at(-1),
      previous = last?.at(-1);
    let n = 0;
    if (previous && previous.side === x.side) {
      for (let d = nextDay(previous.day); d <= x.day && n <= 10; d = nextDay(d)) {
        if ([0, 6].includes(new Date(d).getUTCDay())) continue;
        const q = tape[x.asset]?.get(d);
        if (!q) {
          n = 11;
          break;
        }
        if (!q.closed) n++;
      }
    } else n = 11;
    if (last && n <= 10) last.push(x);
    else groups.push([x]);
    byAsset.set(x.asset, groups);
  }
  return [...byAsset.values()].flat().map((g) => {
    const done = g.filter((x) => horizon(x)?.d != null);
    return {
      asset: g[0].asset,
      side: g[0].side,
      start: g[0].day,
      end: g.at(-1)!.day,
      count: g.length,
      n: done.length,
      d: done.length ? done.reduce((sum, x) => sum + horizon(x)!.d!, 0) / done.length : null,
      edge: done.length ? done.reduce((sum, x) => sum + x.fen * horizon(x)!.d!, 0) : null,
    };
  });
}
export type Board = {
  cases: Duel[];
  today: string;
  asOf: string;
  official: boolean;
  year: number;
  rule: string;
  profile?: Record<string, unknown>;
  paused: boolean;
  settlementPaused: boolean;
  auto: number;
  excluded: number;
  latest?: string;
  coverage: Omit<ReturnType<typeof import('./research.ts').coverage>, 'facts'>[];
  phases: ReturnType<typeof phases>;
  summary: ReturnType<typeof seasonStats>;
  check?: string;
  failed?: number;
};

export function matches(rows: Duel[]) {
  return groups(
    rows.flatMap((x) =>
      x.official && x.bp != null && x.sealed
        ? [
            {
              id: x.id,
              asset: x.asset,
              day: x.day,
              side: x.side,
              rate: x.rate,
              fen: x.fen,
              from: x.from,
              switchOn: x.switchOn,
              bp: x.scoreBp ?? x.bp,
              sealed: x.sealed,
              main: horizon(x),
              official: true,
              season: x.season,
            },
          ]
        : [],
    ),
  );
}
export function seasonStats(rows: Duel[], stamp: string) {
  const grouped = matches(rows);
  const due = rows.filter((x) => x.kind === 'official' && x.deadline && stamp > x.deadline);
  const absent = due.filter((x) => !x.official).length;
  return {
    ...stats(grouped),
    absent,
    absenceRate: due.length ? absent / due.length : null,
    calibration: calibration(grouped),
  };
}
