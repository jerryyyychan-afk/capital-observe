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
