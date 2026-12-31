import { CHINA_CALENDARS } from './china-calendar.ts';
import { validDate } from './domain.ts';
import { nextDay, requirements, factUsable, type Fact } from './battle.ts';
import type { Asset } from './execution.ts';

const spec = (
  field: string,
  unit: string,
  market: 'CN' | 'US',
  sessions: number,
  assets: Asset[],
  weekly = false,
) => ({ field, unit, market, sessions, assets, weekly });
export const series = {
  CSI300_PE_PERCENTILE: spec('peOrPbPercentile', '%', 'CN', 3, ['CSI300']),
  CSI300_PB_PERCENTILE: spec('peOrPbPercentile', '%', 'CN', 3, ['CSI300']),
  CN10Y: spec('cnRate', '%', 'CN', 2, ['CSI300', 'DIVIDEND']),
  SP500_FORWARD_PE: spec('forwardPE', 'x', 'US', 3, ['SP500'], true),
  NASDAQ100_PE: spec('valuation', 'x', 'US', 3, ['NASDAQ100'], true),
  US10Y: spec('us10y', '%', 'US', 2, ['SP500']),
  US10Y_REAL: spec('realYield', '%', 'US', 2, ['NASDAQ100', 'GOLD']),
  VIX: spec('vix', 'points', 'US', 2, ['SP500', 'NASDAQ100']),
  DXY: spec('dollarIndex', 'points', 'US', 2, ['GOLD']),
  XAUUSD: spec('usdGold', 'USD/oz', 'US', 1, ['GOLD']),
  DIVIDEND_CLOSE: spec('dividendBenchmark', 'points', 'CN', 1, ['DIVIDEND']),
  DIVIDEND_YIELD: spec('dividendYield', '%', 'CN', 3, ['DIVIDEND']),
  US_HY_OAS: spec('creditSpread', 'bp', 'US', 2, ['SP500', 'NASDAQ100']),
  SP500_EPS_FORWARD: spec('epsForward', 'USD', 'US', 3, ['SP500'], true),
  SP500_EPS_REVISION: spec('epsRevision', '%', 'US', 3, ['SP500'], true),
};
export type Code = keyof typeof series;
export const codes = Object.keys(series) as Code[];
export type Observation = {
  series_id: Code;
  value: number;
  unit: string;
  observed_at: string;
  published_at: string | null;
  collected_at: string;
  source_name: string;
  source_url: string;
  status: 'verified';
  frequency: 'daily' | 'weekly';
  basis?: string;
  window?: string;
};
export type RecordValue = Observation & {
  version: number;
  batch_id: string;
  revision: number;
  digest: string;
  ingested_at: string;
  first_ingested_at: string;
  supersedes: number | null;
  superseded_at?: string | null;
  available_at: string;
};
export type QuotePoint = {
  asset: Asset;
  date: string;
  price: number;
  fx?: number;
  fxDate?: string;
  closed?: boolean;
  usdGold?: number;
  source: string;
  acquired: string;
  version: number;
};
export const benchmark = '000922';
export function instant(t: string) {
  if (
    typeof t !== 'string' ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(
      t,
    ) ||
    !validDate(t.slice(0, 10)) ||
    !Number.isFinite(Date.parse(t))
  )
    throw Error('需要有效的 ISO 时间和时区');
  return new Date(t).toISOString();
}
const ny = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});
export const marketDay = (stamp: string, us: boolean) =>
  us
    ? ny.format(new Date(stamp)).slice(0, 10)
    : new Date(Date.parse(stamp) + 28800000).toISOString().slice(0, 10);
// NYSE published holidays. Additional closures come from the existing close feed.
const usHolidays = new Set([
  '2025-01-01',
  '2025-01-09',
  '2025-01-20',
  '2025-02-17',
  '2025-04-18',
  '2025-05-26',
  '2025-06-19',
  '2025-07-04',
  '2025-09-01',
  '2025-11-27',
  '2025-12-25',
  '2026-01-01',
  '2026-01-19',
  '2026-02-16',
  '2026-04-03',
  '2026-05-25',
  '2026-06-19',
  '2026-07-03',
  '2026-09-07',
  '2026-11-26',
  '2026-12-25',
  '2027-01-01',
  '2027-01-18',
  '2027-02-15',
  '2027-03-26',
  '2027-05-31',
  '2027-06-18',
  '2027-07-05',
  '2027-09-06',
  '2027-11-25',
  '2027-12-24',
]);
export function holiday(day: string, us: boolean) {
  if ([0, 6].includes(new Date(day).getUTCDay())) return true;
  if (us) return usHolidays.has(day);
  const md = day.slice(5);
  return CHINA_CALENDARS[+day.slice(0, 4)]?.holidays.some(([a, b]) => a <= md && md <= b) ?? false;
}
export function closeStamp(day: string, us: boolean) {
  if (!us) return day + 'T07:00:00.000Z';
  const t = day + 'T20:00:00.000Z';
  const h = Number(ny.format(new Date(t)).slice(-2));
  const early = [
    '2025-07-03',
    '2025-11-28',
    '2025-12-24',
    '2026-11-27',
    '2026-12-24',
    '2027-11-26',
  ].includes(day);
  return new Date(Date.parse(t) + ((early ? 13 : 16) - h) * 3600000).toISOString();
}
export function openStamp(day: string, us: boolean) {
  if (!us) return day + 'T01:30:00.000Z';
  const base = day + 'T20:00:00.000Z';
  return new Date(
    Date.parse(base) + (9.5 - Number(ny.format(new Date(base)).slice(-2))) * 3600000,
  ).toISOString();
}
export const usMarket = (asset: Asset) => asset === 'SP500' || asset === 'NASDAQ100';
function session(day: string, us: boolean, closed: Set<string>, step = 1) {
  while (holiday(day, us) || closed.has(day)) day = nextDay(day, step);
  return day;
}
function latestClose(stamp: string, us: boolean, closed: Set<string>) {
  const d = marketDay(stamp, us);
  return session(closeStamp(d, us) > stamp ? nextDay(d, -1) : d, us, closed, -1);
}
// Only close-derived evidence can bridge a missing print. A late import
// never restarts the clock. The next open is already outside the interval.
function closeWindow(day: string, us: boolean, closed: Set<string>, asOf: string) {
  const due = session(nextDay(day), us, closed);
  const fresh_until = closeStamp(due, us);
  const valid_until = openStamp(session(nextDay(due), us, closed), us);
  const freshness =
    asOf < fresh_until
      ? ('fresh' as const)
      : asOf < valid_until
        ? ('grace' as const)
        : ('expired' as const);
  return { fresh_until, valid_until, freshness };
}
export function expiry(day: string, us: boolean, sessions: number, closed: Set<string>) {
  let d = day;
  while (sessions > 0) {
    d = nextDay(d);
    if (!holiday(d, us) && !closed.has(d)) sessions--;
  }
  return closeStamp(d, us);
}
export function validateObservation(o: Observation, stamp: string): Observation {
  const code = o.series_id;
  if (
    typeof code !== 'string' ||
    !Object.hasOwn(series, code) ||
    o.status !== 'verified' ||
    !Number.isFinite(o.value)
  )
    throw Error('未知指标、状态或数值');
  const s = series[code];
  const freq = o.frequency ?? 'daily';
  if (freq !== 'daily' && !(s.weekly && freq === 'weekly')) throw Error('不支持此频率');
  if (
    s.unit !== o.unit &&
    !(code === 'SP500_EPS_FORWARD' && ['USD/share', 'points'].includes(o.unit))
  )
    throw Error('单位应为 ' + s.unit);
  if ((code.endsWith('PERCENTILE') || code === 'DIVIDEND_YIELD') && (o.value < 0 || o.value > 100))
    throw Error('百分数越界');
  if (['points', 'USD/oz', 'x'].includes(o.unit) && o.value <= 0) throw Error('价格或倍数须为正数');
  if (
    code.endsWith('PERCENTILE') &&
    (!o.window?.trim() || !/^\d+[DYM]$/.test(o.window) || !parseInt(o.window))
  )
    throw Error('分位必须提供计算窗口');
  if (
    ['CSI300_PE_PERCENTILE', 'SP500_FORWARD_PE', 'NASDAQ100_PE'].includes(code) &&
    !['static', 'ttm', 'forward'].includes(o.basis ?? '')
  )
    throw Error('缺市盈率口径');
  if (code === 'SP500_FORWARD_PE' && o.basis !== 'forward') throw Error('只接受远期市盈率');
  if (code.startsWith('DIVIDEND_') && o.basis !== benchmark)
    throw Error('仅接受中证红利价格指数 000922');
  const observed_at = instant(o.observed_at),
    published_at = o.published_at == null ? null : instant(o.published_at),
    collected_at = instant(o.collected_at);
  if (
    observed_at > collected_at ||
    collected_at > stamp ||
    (published_at && (published_at > collected_at || published_at < observed_at))
  )
    throw Error('时间顺序无效或数据来自未来');
  if (code === 'CSI300_PB_PERCENTILE' && o.basis) throw Error('PB 分位不接受 PE 口径');
  if (code === 'DIVIDEND_CLOSE') {
    const day = marketDay(observed_at, false);
    if (holiday(day, false) || observed_at < closeStamp(day, false))
      throw Error('红利收盘日期或时间无效');
  }
  if (!o.source_name?.trim() || /[\r\n]/.test(o.source_name)) throw Error('缺少有效来源名称');
  let url: URL;
  try {
    url = new URL(o.source_url);
  } catch {
    throw Error('来源需为公开 HTTPS 链接');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !url.hostname.includes('.') ||
    /^(localhost|127\.|10\.|192\.168\.)/.test(url.hostname)
  )
    throw Error('不接受此来源链接');
  return { ...o, frequency: freq, observed_at, published_at, collected_at, source_url: url.href };
}
export function closures(prices: QuotePoint[]) {
  const cn = new Set<string>(),
    us = new Set<string>();
  for (const p of prices)
    if (p.closed) (['SP500', 'NASDAQ100'].includes(p.asset) ? us : cn).add(p.date);
  return { cn, us };
}
export function validity(r: RecordValue, asOf: string, calendar: ReturnType<typeof closures>) {
  const us = series[r.series_id].market === 'US';
  const d = marketDay(r.observed_at, us);
  const valid_until =
    r.frequency === 'weekly'
      ? new Date(Date.parse(r.observed_at) + 10 * 86400000).toISOString()
      : expiry(d, us, series[r.series_id].sessions, us ? calendar.us : calendar.cn);
  const span =
    r.series_id === 'DIVIDEND_CLOSE' ? closeWindow(d, false, calendar.cn, asOf) : { valid_until };
  return { ...span, valid: factUsable({ acquired: r.available_at, ...span }, asOf) };
}
export function withDividends(quotes: QuotePoint[], data: RecordValue[]) {
  const prices = quotes.slice(),
    days = new Map<string, RecordValue>();
  for (const r of data)
    if (r.series_id === 'DIVIDEND_CLOSE') {
      const day = marketDay(r.observed_at, false),
        old = days.get(day);
      if (!old || old.version < r.version) days.set(day, r);
    }
  for (const [date, r] of days)
    prices.push({
      asset: 'DIVIDEND',
      price: r.value,
      date,
      acquired: r.ingested_at,
      source: r.source_url,
      version: r.version,
    });
  return prices.sort((a, b) => a.date.localeCompare(b.date));
}
export type Evidence = Fact & {
  freshness?: 'fresh' | 'grace' | 'expired';
  fresh_until?: string;
  collected: string;
  observed: string;
  valid_until: string;
  source_name: string;
  basis?: string;
  window?: string;
  fxDate?: string;
  inputs?: string[];
  digest?: string;
};
export function coverage(asset: Asset, prices: QuotePoint[], data: RecordValue[], asOf: string) {
  const cal = closures(prices.filter((q) => q.acquired <= asOf)),
    us = ['SP500', 'NASDAQ100'].includes(asset),
    closed = us ? cal.us : cal.cn;
  const all: Record<string, Evidence> = {};
  const add = (field: string, v: Evidence) => {
    const prev = all[field];
    if (
      !prev ||
      Number(v.valid_until > asOf) > Number(prev.valid_until > asOf) ||
      (v.valid_until > asOf === prev.valid_until > asOf && v.observed >= prev.observed)
    )
      all[field] = v;
  };
  for (const r of data) {
    const s = series[r.series_id];
    if (!s.assets.includes(asset) || r.available_at > asOf) continue;
    add(s.field, {
      series_id: r.series_id,
      value: r.value,
      unit: r.unit,
      source_name: r.source_name,
      source: r.source_url,
      market: marketDay(r.observed_at, s.market === 'US'),
      observed: r.observed_at,
      published: r.published_at,
      collected: r.collected_at,
      acquired: r.ingested_at,
      version: r.version,
      basis: r.basis,
      window: r.window,
      digest: r.digest,
      ...(r.series_id === 'DIVIDEND_CLOSE'
        ? closeWindow(marketDay(r.observed_at, false), false, cal.cn, asOf)
        : { valid_until: validity(r, asOf, cal).valid_until }),
    });
  }
  const valid = prices.filter(
    (p) =>
      p.asset === asset &&
      !p.closed &&
      p.price > 0 &&
      p.acquired <= asOf &&
      closeStamp(p.date, us) <= asOf &&
      !holiday(p.date, us) &&
      !closed.has(p.date),
  );
  const p = valid.at(-1);
  if (p) {
    const span = closeWindow(p.date, us, closed, asOf);
    const put = (
      field: string,
      value: number,
      unit: string,
      inputs: QuotePoint[] = [p],
      end?: string,
      reference = p,
    ) => {
      const acquired = inputs.reduce(
        (d, q) => (q.acquired > d ? q.acquired : d),
        reference.acquired,
      );
      add(field, {
        series_id: field,
        value,
        unit,
        source: reference.source,
        market: reference.date,
        published: null,
        observed: closeStamp(reference.date, us),
        acquired,
        collected: acquired,
        source_name: '站点基准行情',
        version: reference.version,
        ...(end
          ? { valid_until: end }
          : reference === p
            ? span
            : closeWindow(reference.date, us, closed, asOf)),
        fxDate: reference.fxDate,
        inputs: inputs.map((q) => q.asset + ':' + q.date + ':' + q.version),
      });
    };
    if (asset !== 'DIVIDEND')
      put(asset === 'GOLD' ? 'cnyGold' : 'close', p.price, asset === 'GOLD' ? '元/克' : '点');
    if (p.fx) put('fx', p.fx, 'CNY/USD', [p], span.fresh_until);
    if (p.usdGold) put('usdGold', p.usdGold, 'USD/oz', [p], expiry(p.date, true, 1, cal.us));
    const last = valid.slice(-21);
    let continuous = 1;
    for (let i = last.length - 1; i > 0; i--) {
      let d = nextDay(last[i - 1].date);
      while (d < last[i].date && (holiday(d, us) || closed.has(d))) d = nextDay(d);
      if (d !== last[i].date) break;
      continuous++;
    }
    const peak = valid.reduce((a, b) => (a.price >= b.price ? a : b));
    put('peak', peak.price, asset === 'GOLD' ? '元/克' : '点', [peak, p]);
    put('fromPeak', p.price / peak.price - 1, 'ratio', [peak, p]);
    if (continuous >= 20)
      put(
        'drawdown20',
        p.price / Math.max(...last.slice(-20).map((x) => x.price)) - 1,
        'ratio',
        last.slice(-20),
      );
    for (const n of [1, 3, 5, 10, 20]) {
      if (continuous <= n) continue;
      const start = last.at(-n - 1)!,
        gain = p.price / start.price - 1;
      put('return' + n, gain, 'ratio', [start, p]);
      if (!us || (p.fx && start.fx))
        put('cnyReturn' + n, (1 + gain) * (us ? p.fx! / start.fx! : 1) - 1, 'ratio', [start, p]);
      if (n === 20 && asset === 'DIVIDEND') {
        const index = prices.filter(
          (q) => q.asset === 'CSI300' && q.price > 0 && !q.closed && q.acquired <= asOf,
        );
        const a = index.find((q) => q.date === start.date),
          b = index.find((q) => q.date === p.date);
        if (a && b)
          put('relativeCSI300', gain - (b.price / a.price - 1), 'ratio', [start, p, a, b]);
        else if (!b && span.freshness === 'fresh') {
          // Dividend may arrive before CSI300. Use only the previous complete
          // window through its own deadline, never mix unequal dates.
          const prev = valid.at(-2)!,
            prior = valid.at(-22);
          const left = index.find((q) => q.date === prior?.date),
            right = index.find((q) => q.date === prev.date);
          if (
            prior &&
            left &&
            right &&
            session(nextDay(prior.date), us, closed) === start.date &&
            closeWindow(prev.date, us, closed, asOf).freshness === 'grace'
          )
            put(
              'relativeCSI300',
              prev.price / prior.price - right.price / left.price,
              'ratio',
              [prior, prev, left, right],
              undefined,
              prev,
            );
        }
      }
    }
  }
  const required = requirements[asset],
    available = required.filter((k) => factUsable(all[k], asOf)),
    missing = required.filter((k) => !all[k]),
    stale = required.filter((k) => all[k] && !factUsable(all[k], asOf));
  const facts = Object.fromEntries(Object.entries(all).filter(([, f]) => factUsable(f, asOf)));
  const grace_fields = Object.keys(facts).filter((k) => facts[k].freshness === 'grace');
  const waiting_for_sync = grace_fields.length > 0;
  const grace_until = waiting_for_sync ? facts[grace_fields[0]].valid_until : null;
  const reasons = Object.fromEntries(
    [...missing, ...stale].map((k) => [
      k,
      stale.includes(k)
        ? '已过期'
        : k === 'relativeCSI300'
          ? '缺少连续 21 个红利收盘价或同期沪深 300 端点'
          : k === 'drawdown20'
            ? '缺少连续 20 个交易日的有效收盘价'
            : '暂无可用观测',
    ]),
  );
  return {
    asset,
    required,
    available,
    missing,
    stale,
    reference_date: waiting_for_sync ? facts[grace_fields[0]].market : (p?.date ?? null),
    expected_date: latestClose(asOf, us, closed),
    freshness:
      available.length !== required.length
        ? ('expired' as const)
        : waiting_for_sync
          ? ('grace' as const)
          : ('fresh' as const),
    grace_fields,
    grace_until,
    waiting_for_sync,
    ready: available.length === required.length,
    updated_at: Object.values(all)
      .map((f) => f.acquired)
      .sort()
      .at(-1),
    reasons,
    indicators: all,
    facts,
    date: p?.date,
    count: valid.length,
  };
}

// Independent of the entry clock. Product dates must come from an actual
// submission and verified calendar, never an inferred submission time.
export function benchmarkStart(
  asset: Asset,
  recorded: string,
  first: string,
  priceDate?: string | null,
  productDate?: string,
  closed = new Set<string>(),
) {
  const us = usMarket(asset);
  const open = session(recorded, us, closed);
  const actual = priceDate && priceDate >= recorded && session(priceDate, us, closed) === priceDate;
  const mapped = productDate && productDate >= recorded;
  const day = actual ? priceDate : mapped ? session(productDate, us, closed) : open;
  const close = closeStamp(recorded, us);
  const timing =
    open !== recorded
      ? 'closed'
      : first >= close
        ? 'after_close'
        : first < openStamp(recorded, us)
          ? 'pre_open'
          : 'intraday';
  return {
    benchmarkDay: day,
    pricing_basis: actual
      ? 'actual_price_date'
      : mapped
        ? 'product_rule'
        : open === recorded
          ? 'trade_date_proxy'
          : 'holiday_adjusted',
    timing,
    marketCutoff: timing === 'after_close' ? close : first,
    scoringLimits: [] as string[],
  };
}
