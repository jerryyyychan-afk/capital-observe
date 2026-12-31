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

import {
  seasonAt,
  officialRule,
  rules,
  exclusion,
  seasonStats,
  requirements,
  type Fact,
} from '../src/battle.ts';
import { benchmarkStart } from '../src/research.ts';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

test('Shanghai New Year, deadline and first-known data guard official eligibility', () => {
  const first = '2026-12-31T16:00:00.000Z';
  assert.deepEqual(seasonAt('2026-12-31T15:59:59.999Z'), {
    year: 2026,
    rule: rules,
    official: false,
  });
  assert.deepEqual(seasonAt(first), { year: 2027, rule: officialRule, official: true });
  assert.equal(seasonAt('2027-12-31T16:00:00Z').year, 2028);
  const facts = Object.fromEntries(
    requirements.CSI300.map((k) => [
      k,
      { acquired: '2026-12-31T06:00:00.000Z', valid_until: '2027-01-04T07:00:00.000Z' },
    ]),
  ) as unknown as Record<string, Fact>;
  const x = {
    first,
    cutoff: first,
    day: '2027-01-01',
    rules: officialRule,
    kind: 'official',
    asset: 'CSI300' as const,
    missing: [],
    facts,
    rate: 0.01,
    ...benchmarkStart('CSI300', '2027-01-01', first),
  };
  assert.equal(x.benchmarkDay, '2027-01-04');
  assert.equal(exclusion(x, '2026-12-31T16:15:00.000Z'), null);
  assert.ok(exclusion(x, '2026-12-31T16:15:00.001Z'));
  for (const change of [
    { rules },
    { kind: 'research' },
    { day: '2026-12-31' },
    { missing: ['profile'] },
    { rate: null },
    { facts: {} },
    { cutoff: '2027-01-02T00:00:00.000Z' },
  ])
    assert.ok(exclusion({ ...x, ...change }, first));
  const bad = structuredClone(x);
  bad.facts.cnRate.acquired = '2026-12-31T16:00:00.001Z';
  assert.ok(exclusion(bad, first));
  assert.ok(exclusion(x, first, { status: 'insufficient_data' } as Review));
  assert.equal(
    benchmarkStart('CSI300', '2027-01-04', '2027-01-04T07:00:00.000Z').benchmarkDay,
    '2027-01-05',
  );
  assert.equal(
    benchmarkStart('SP500', '2027-01-04', '2027-01-04T07:00:00.000Z').benchmarkDay,
    '2027-01-04',
  );
});

test('only T+60 counts, split principal excludes absences and pre-season samples', () => {
  const entry: Duel = {
    ...path,
    id: 'first',
    recorded: '2027-12-31',
    day: '2027-12-31',
    rawFen: path.fen,
    created: '2027-12-31T01:00:00Z',
    deadline: '2027-12-31T01:15:00Z',
    sealed: '2027-12-31T01:10:00Z',
    estimated: true,
    kind: 'official',
    status: '已封存',
    reason: '',
    season: 2027,
    official: true,
    bp: 3500,
    results: [5, 20, 250].map((h) => ({ h, d: -0.02 })),
  };
  const stamp = '2028-05-18T00:00:00Z';
  const rows = [
    entry,
    { ...entry, id: 'second', bp: 6000, sealed: '2027-12-31T01:12:00Z' },
    { ...entry, id: 'late', official: false },
    { ...entry, id: 'research', kind: 'research', official: false },
  ];
  const wait = seasonStats(rows, stamp);
  assert.equal(wait.n, 0);
  assert.equal(wait.wait, 1);
  assert.equal(wait.rate, null);
  assert.equal(wait.absent, 1);
  entry.results.push({ h: 60, d: 0.03, day: '2028-04-01' });
  const s = seasonStats(rows, stamp);
  assert.equal(s.win, 1);
  assert.equal(s.rate, 1);
  assert.equal(s.wait, 0);
  assert.equal(s.edge, -30000);
  assert.equal(s.brier, 0.65 ** 2);
  assert.equal(seasonStats(rows.slice(1), stamp).both, 1);
});

test('sealed-task migration is idempotent and leaves original reviews, snapshots and open leases intact', () => {
  const db = new DatabaseSync(':memory:');
  const sql = (file: string) =>
    readFileSync(
      new URL(
        (import.meta.url.includes('/shared/tests/')
          ? '../../drizzle/'
          : '../../asset-dashboard-site/drizzle/') +
          file +
          '.sql',
        import.meta.url,
      ),
      'utf8',
    );
  db.exec(sql('0003_dazzling_maginty'));
  for (const job of ['closed', 'open'])
    db.prepare(
      "INSERT INTO battle_events VALUES(?,'owner','entry',1,'research','before','deadline',1,'frozen','digest','lease','until',1,'failure')",
    ).run(job);
  db.exec(
    "INSERT INTO battle_reviews VALUES('review','closed','before','immutable','signature','receipt')",
  );
  const read = () => db.prepare('SELECT * FROM battle_reviews').get();
  const original = read();
  for (let n = 0; n < 2; n++) db.exec(sql('0005_sealed_tasks'));
  assert.deepEqual(read(), original);
  const closed = db.prepare("SELECT * FROM battle_events WHERE id='closed'").get()!;
  assert.deepEqual(
    [closed.error, closed.lease, closed.until, closed.frozen, closed.digest, closed.attempts],
    [null, null, null, 'frozen', 'digest', 1],
  );
  assert.equal(db.prepare("SELECT lease FROM battle_events WHERE id='open'").get()?.lease, 'lease');
  assert.equal(db.prepare('SELECT count(*) n FROM battle_audit').get()?.n, 1);
  db.close();
});
