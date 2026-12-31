import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  codes,
  series,
  validateObservation,
  instant,
  coverage,
  expiry,
  closeStamp,
  holiday,
  withDividends,
  validity,
  closures,
  type RecordValue,
  type QuotePoint,
} from '../src/research.ts';
import { requirements, nextDay, type Review, validateReview } from '../src/battle.ts';
import type { Asset } from '../src/execution.ts';
const stamp = '2026-12-31T04:00:00.000Z';
const data: RecordValue[] = codes.map((series_id, version) => {
  const s = series[series_id];
  const us = s.market === 'US';
  return {
    series_id,
    version,
    value: 12,
    unit: s.unit,
    status: 'verified',
    basis:
      series_id === 'CSI300_PB_PERCENTILE'
        ? undefined
        : series_id.startsWith('DIVIDEND_')
          ? '000922'
          : 'forward',
    window: '10Y',
    frequency: 'daily',
    observed_at: closeStamp('2026-12-30', us),
    published_at: null,
    collected_at: stamp,
    ingested_at: stamp,
    first_ingested_at: stamp,
    available_at: stamp,
    source_url: 'https://fixture.invalid/a',
    source_name: 'fixture',
    digest: 'test',
    batch_id: 'test',
    supersedes: null,
    revision: 1,
  };
});
const prices: QuotePoint[] = [];
for (let date = '2026-11-20', i = 1; date <= '2026-12-30'; date = nextDay(date), i++) {
  for (const asset of Object.keys(requirements) as Asset[]) {
    if (holiday(date, asset === 'NASDAQ100' || asset === 'SP500')) continue;
    prices.push({
      asset,
      price: 200 - i,
      date,
      version: i,
      fx: 6 + i / 10,
      fxDate: date,
      source: 'https://fixture.invalid/a',
      acquired: stamp,
    });
  }
}
test('catalog covers the five asset requirements, only non-stale references qualify', () => {
  assert.equal(codes.length, 15);
  for (const r of data) assert.equal(validateObservation(r, stamp).series_id, r.series_id);
  for (const a of Object.keys(requirements) as Asset[]) {
    const r = coverage(a, prices, data, stamp);
    assert.equal(r.ready, true, a);
    assert.deepEqual(r.available, requirements[a]);
    for (const n of [1, 3, 5, 10, 20]) assert.ok(r.facts['return' + n] && r.facts['cnyReturn' + n]);
    assert.equal(coverage(a, prices, data, '2027-01-12T00:00:00.000Z').ready, false);
    assert.equal(coverage(a, prices, data, '2026-12-31T03:59:59.999Z').ready, false);
  }
  const { facts } = coverage('SP500', prices, data, stamp);
  assert.notEqual(facts.return20.value, facts.cnyReturn20.value);
  assert(facts.drawdown20.value < 0);
  const rating = { rating: 'insufficient_data', reason: 'fixture' };
  const fixture: Review = {
    status: 'scored',
    p_user_win_bp: 5025,
    evidence: ['forwardPE', 'us10y'].map((field) => ({ field, text: 'fixture' })),
    counterpoint: 'fixture',
    fit: rating,
    execution: rating,
    missing: [],
  };
  assert.equal(validateReview(fixture, facts, []), fixture);
  assert.throws(() => validateReview(fixture, facts, ['vix']));
});
test('no implicit gap skipping, substitute PB, or invented publication time', () => {
  const r = coverage(
    'CSI300',
    prices.filter((p) => p.date !== '2026-12-28'),
    data.filter((x) => x.series_id !== 'CSI300_PE_PERCENTILE'),
    stamp,
  );
  assert.deepEqual(r.missing, ['drawdown20']);
  assert.equal(r.facts.peOrPbPercentile.series_id, 'CSI300_PB_PERCENTILE');
  assert.equal(r.facts.cnRate.published, null);
  const dividends = withDividends([], data);
  assert.equal(dividends[0].asset, 'DIVIDEND');
  assert.equal(coverage('DIVIDEND', dividends, data, stamp).ready, false);
});
test('trading-day expiry respects weekends, holidays, DST, early closes and recorded closures', () => {
  assert.equal(expiry('2026-12-24', true, 1, new Set()), '2026-12-28T21:00:00.000Z');
  assert.equal(expiry('2026-09-30', false, 1, new Set()), '2026-10-08T07:00:00.000Z');
  assert.equal(expiry('2026-07-02', true, 1, new Set(['2026-07-06'])), '2026-07-07T20:00:00.000Z');
  assert.equal(closeStamp('2026-11-27', true), '2026-11-27T18:00:00.000Z');
  const weekly = { ...data[3], frequency: 'weekly' as const };
  assert.equal(validity(weekly, '2027-01-06T04:00:00.000Z', closures([])).valid, true);
});
test('observation validation enforces basis, horizon, chronology, source and units', () => {
  for (const o of [
    { window: undefined },
    { unit: 'x' },
    { value: 104 },
    { basis: undefined },
    { source_url: 'file:///tmp/' },
    { published_at: '2027-01-01T00:00:00Z' },
    { collected_at: '2026-12-29T00:00:00Z' },
  ])
    assert.throws(() => validateObservation({ ...data[0], ...o }, stamp));
  assert.throws(() => instant('2026-02-30T01:00:00Z'));
  assert.throws(() => validateObservation({ ...data[3], basis: 'ttm' }, stamp));
});

import { benchmarkStart, openStamp } from '../src/research.ts';
import { exclusion, officialRule } from '../src/battle.ts';

test('Shanghai close is inclusive for grace; the next trading open ends it', () => {
  for (const asset of ['CSI300', 'DIVIDEND', 'GOLD'] as const) {
    for (const [time, state] of [
      ['06:59:59', 'fresh'],
      ['07:00:00', 'grace'],
      ['07:00:01', 'grace'],
      ['15:30:00', 'grace'],
    ]) {
      const at = '2026-12-31T' + time + '.000Z';
      const got = coverage(asset, prices, data, at);
      assert.equal(got.ready, true, asset);
      assert.equal(got.freshness, state);
      assert.equal(got.reference_date, '2026-12-30');
      assert.equal(got.expected_date, state === 'fresh' ? '2026-12-30' : '2026-12-31');
      if (state === 'grace') {
        assert.equal(got.grace_until, '2027-01-04T01:30:00.000Z');
        for (const key of asset === 'DIVIDEND'
          ? ['relativeCSI300', 'dividendBenchmark']
          : asset === 'GOLD'
            ? ['cnyGold']
            : ['close', 'drawdown20', 'return1', 'fromPeak'])
          assert(got.grace_fields.includes(key));
        assert(!got.grace_fields.includes('cnRate'));
      }
    }
  }
  for (const [at, ok] of [
    ['2027-01-03T02:00:00.000Z', true],
    ['2027-01-04T01:29:59.999Z', true],
    ['2027-01-04T01:30:00.000Z', false],
    ['2027-01-04T07:00:00.000Z', false],
  ] as const) {
    const r = coverage('CSI300', prices, data, at);
    assert.equal(r.ready, ok);
    assert.equal(r.stale.includes('drawdown20'), !ok);
  }
  const delayed = prices.filter((p) => p.date < '2026-12-30');
  assert(!coverage('CSI300', delayed, data, '2026-12-31T07:00:00.000Z').ready);
});
test('independent observations do not inherit close grace', () => {
  const at = '2026-12-31T08:00:00.000Z';
  const obs = data.map((r) =>
    r.series_id === 'CN10Y' ? { ...r, observed_at: closeStamp('2026-12-29', false) } : r,
  );
  const x = coverage('CSI300', prices, obs, at);
  assert.deepEqual(x.stale, ['cnRate']);
  assert.equal(x.ready, false);
  assert(!x.facts.cnRate);
  for (const r of data.filter((x) =>
    ['US10Y', 'VIX', 'SP500_FORWARD_PE', 'XAUUSD', 'CSI300_PE_PERCENTILE'].includes(x.series_id),
  )) {
    const deadline = validity(r, stamp, closures([])).valid_until;
    assert(!validity(r, deadline, closures([])).valid);
  }
});
test('official post-close seal uses the frozen reference, not a later print or seal-time expiry', () => {
  const first = '2027-01-05T12:00:00.000Z',
    day = '2027-01-05';
  const prior = prices
    .filter((p) => p.asset === 'CSI300')
    .concat(
      ['2026-12-31', '2027-01-04'].map((date) => ({
        ...prices[0],
        asset: 'CSI300' as const,
        date,
        acquired: closeStamp(date, false),
      })),
    );
  const obs = data.map((r) => ({
    ...r,
    observed_at: closeStamp('2027-01-04', false),
    ingested_at: '2027-01-04T08:00:00.000Z',
    available_at: '2027-01-04T08:00:00.000Z',
  }));
  const today = { ...prior.at(-1)!, date: day, price: 225, acquired: '2027-01-05T12:01:00.000Z' };
  const r = coverage('CSI300', [...prior, today], obs, first);
  assert.equal(r.freshness, 'grace');
  assert.equal(r.reference_date, '2027-01-04');
  const x = {
    ...r,
    ...benchmarkStart('CSI300', day, first),
    first,
    cutoff: first,
    day,
    rules: officialRule,
    kind: 'official',
    rate: 0.01,
  };
  assert.equal(x.marketCutoff, closeStamp(day, false));
  assert.equal(exclusion(x, '2027-01-05T12:15:00.000Z'), null);
  assert(exclusion(x, '2027-01-05T12:15:00.001Z'));
  assert.equal(coverage('CSI300', [...prior, today], obs, today.acquired).freshness, 'fresh');
  x.facts.cnRate.published = '2027-01-05T07:00:00.001Z';
  assert(exclusion(x, first));
});
test('benchmark selection follows trade date, verified priority, holidays and New York hours', () => {
  const day = '2027-01-05';
  for (const [asset, hour] of [
    ['CSI300', '06:59'],
    ['CSI300', '07:01'],
    ['DIVIDEND', '08:00'],
    ['CSI300', '10:00'],
    ['GOLD', '15:30'],
    ['SP500', '14:00'],
    ['NASDAQ100', '14:00'],
  ] as const) {
    const stamp = day + 'T' + hour + ':00.000Z';
    const r = benchmarkStart(asset, day, stamp);
    assert.equal(r.benchmarkDay, day);
    assert.equal(r.pricing_basis, 'trade_date_proxy');
    assert.deepEqual(r.scoringLimits, []);
    assert.equal(
      benchmarkStart(asset, day, stamp, day, '2027-01-06').pricing_basis,
      'actual_price_date',
    );
    assert.equal(benchmarkStart(asset, day, stamp, null, '2027-01-06').benchmarkDay, '2027-01-06');
  }
  assert.equal(benchmarkStart('CSI300', '2027-01-01', stamp).benchmarkDay, '2027-01-04');
  assert.equal(benchmarkStart('SP500', '2027-01-18', stamp).benchmarkDay, '2027-01-19');
  assert.equal(openStamp('2027-01-05', true), '2027-01-05T14:30:00.000Z');
  assert.equal(openStamp('2027-06-14', true), '2027-06-14T13:30:00.000Z');
  const prior = prices.map((p) => ({ ...p, acquired: '2026-12-30T22:00:00.000Z' }));
  assert.equal(coverage('SP500', prior, data, '2027-01-04T14:29:59.999Z').freshness, 'grace');
  assert.equal(coverage('SP500', prior, data, '2027-01-04T14:30:00.000Z').freshness, 'expired');
});

test('partial dividend sync uses aligned endpoints only within grace', () => {
  const at = '2026-12-31T08:00:00.000Z';
  const today = {
    ...data.find((x) => x.series_id === 'DIVIDEND_CLOSE')!,
    observed_at: closeStamp('2026-12-31', false),
    ingested_at: at,
    available_at: at,
  };
  const base = [...prices, ...withDividends([], [today])];
  const r = coverage('DIVIDEND', base, [...data, today], at);
  assert.equal(r.ready, true);
  assert.deepEqual(r.grace_fields, ['relativeCSI300']);
  assert.equal(r.facts.relativeCSI300.market, '2026-12-30');
  assert.equal(r.facts.dividendBenchmark.market, '2026-12-31');
  assert(
    !coverage('DIVIDEND', base, [...data, today], '2027-01-04T01:30:00.000Z').facts.relativeCSI300,
  );
});
