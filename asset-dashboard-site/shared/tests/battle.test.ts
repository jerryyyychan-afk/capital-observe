import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eligible,
  economics,
  validateReview,
  settle,
  stance,
  probability,
  groups,
  stats,
  calibration,
  phases,
  verdict,
  type Match,
  type Path,
  type Tape,
  type Duel,
  type Review,
} from '../src/battle.ts';
import type { Trade } from '../src/execution.ts';

const trade = {
  asset: 'GOLD',
  currency: 'CNY',
  source: 'daily',
  tradeDate: '2025-12-31',
  executedMinor: '500000',
  status: 'recorded',
  type: 'buy',
} as Trade;
const path: Path = { asset: 'SP500', day: '2025-12-31', side: 'buy', fen: 500000, rate: 0.01 };
const tape: Tape = { SP500: new Map(), GOLD: new Map() };
for (const [date, price, fx] of [
  ['2025-12-31', 100, 7],
  ['2026-01-01', 0, 7],
  ['2026-01-02', 103, 7],
  ['2026-01-05', 104, 7.1],
] as const) {
  for (const asset of ['GOLD', 'SP500'] as const)
    tape[asset]!.set(date, {
      price,
      fx,
      fxDate: date,
      closed: !price,
      date,
      source: 'test',
      version: 1,
    });
}
const end = '2026-01-05';
test('confirmed journal entries only, non-economic edits do not redraw', () => {
  assert(eligible(trade));
  for (const override of [
    { source: 'plan' },
    { planId: 'x' },
    { executionConfirmation: 'unconfirmed' },
    { source: 'import' },
    { status: 'cancelled' },
    { type: 'dca' },
  ])
    assert(!eligible({ ...trade, ...override } as Trade));
  assert.equal(economics(trade), economics({ ...trade, note: 'private' }));
  assert.notEqual(economics(trade), economics({ ...trade, executedMinor: '1' }));
});
test('50% boundary and strict significant differences', () => {
  assert.deepEqual([4999, 5000, 5001].map(probability), ['49.99%', '50%', '50.01%']);
  assert.deepEqual([4999, 5000, 5001].map(stance), ['反对', '支持 · 无明显优势', '支持']);
  for (const d of [-0.00099, 0.00099, 0]) assert.equal(verdict(d, 4999), '平局');
  assert.deepEqual(
    [-0.001, 0.001].flatMap((d) => [4999, 5000].map((p) => verdict(d, p))),
    ['AI 赢', '共同失误', '你赢', '共同正确'],
  );
});
test('cross-year, compound bank interest, currency, holiday, sale, multi-leg', () => {
  const r = settle(tape, path, 2, end);
  assert.equal(r.day, end);
  assert.equal(r.days, 5);
  assert(Math.abs(r.d! - ((104 * 7.1) / 700 - 1.01 ** (5 / 365))) < 1e-12);
  assert.equal(settle(tape, { ...path, side: 'sell' }, 2, end).d, -r.d!);
  const swap = settle(tape, { ...path, from: 'GOLD', switchOn: '2026-01-02' }, 2, end);
  assert(Math.abs(swap.d! - ((1.01 ** (2 / 365) * 104 * 7.1) / (103 * 7) - 1.04)) < 1e-12);
  assert.match(settle(tape, path, 5, end).reason!, /待到期/);
});
test('missing or future FX, rate and series break block settlement; a missing day is never skipped', () => {
  const copy = structuredClone(tape),
    a = copy.SP500!;
  a.get(end)!.series = 'total';
  assert.match(settle(copy, path, 2, end).reason!, /连续/);
  a.get(end)!.fxDate = '2026-01-06';
  assert.match(settle(copy, path, 2, end).reason!, /汇率/);
  a.delete('2026-01-02');
  assert.match(settle(copy, path, 1, end).reason!, /01-02/);
  assert.match(settle(copy, { ...path, rate: null }, 2, end).reason!, /活期/);
});
const match = (id: string, bp: number, d: number): Match => ({
  ...path,
  official: true,
  id,
  bp,
  main: { h: 60, d },
  sealed: id,
});
test('first qualified split fixes direction, equal weights, Brier includes ties; no retroactive research scores', () => {
  const rows = groups([
    match('b', 6500, 0.038),
    match('a', 4300, 0.038),
    { ...match('0', 3500, -0.02), official: false },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].bp, 4300);
  assert.equal(rows[0].fen, 1000000);
  assert.equal(stats(rows).edge, -38000);
  assert.equal(stats([]).rate, null);
  const s = stats([match('1', 4300, 0.038), match('2', 5000, 0)]);
  assert.equal(s.rate, 1);
  assert.equal(s.win, 1);
  assert.equal(s.tie, 1);
  assert.equal(s.edge, -19000);
  assert.equal(s.disagreement, 0.5);
  assert(Math.abs(s.brier! - (0.57 ** 2 + 0.25) / 2) < 1e-12);
  assert.deepEqual(
    calibration([0, 3000, 4500, 5000, 5500, 7000, 10000].map((n) => match('a', n, 0.01))).map(
      (x) => x.n,
    ),
    [1, 1, 1, 1, 1, 2],
  );
});
test('phases break on reversal', () => {
  const row: Duel = {
    ...path,
    results: [],
    created: '',
    id: 'a',
    recorded: path.day,
    rawFen: 1,
    kind: 'research',
    status: '',
    estimated: true,
    bp: null,
    reason: '',
  };
  assert.deepEqual(
    phases([row, { ...row, day: end }, { ...row, side: 'sell', day: end }], tape).map(
      (p) => p.count,
    ),
    [2, 1],
  );
});
test('no market score with missing data, extra instructions or invented fields', () => {
  const label = { rating: 'insufficient_data', reason: '无持仓' };
  const r: Review = {
    status: 'insufficient_data',
    p_user_win_bp: null,
    fit: label,
    execution: label,
    counterpoint: '存在反向情形',
    missing: ['fx'],
    evidence: [],
  };
  assert.equal(validateReview(r, {}, ['fx']), r);
  for (const v of [
    { status: 'scored', p_user_win_bp: 1000 },
    { official: true },
    { evidence: [{ field: 'other', text: 'x' }] },
    { missing: [] },
  ])
    assert.throws(() => validateReview({ ...r, ...v } as Review, {}, ['fx']));
});
