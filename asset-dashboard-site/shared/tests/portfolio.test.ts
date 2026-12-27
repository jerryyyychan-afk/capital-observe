import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialCategories, allocation, type State } from '../src/domain.ts';
import { projectBudget } from '../src/budget.ts';
import { position, validateEvent, type Event } from '../src/positions.ts';
import { capitalPlan } from '../src/capital-v2.ts';
import { executeTool } from '../server/mcp.ts';
import type { Trade } from '../src/execution.ts';
const d = (n: number) => '2026-09-' + String(n).padStart(2, '0');
const reserve = (id: string, n: number, target = 'sp500_fund', day = 1) => ({
  source: 'bank',
  date: d(day),
  id,
  target,
  note: '',
  amount: n,
});
const state = (): State => ({
  snapshots: [
    { date: d(3), values: { bank: 4800000, sp500_fund: 1400000, pure_bond: 3800000 }, note: '' },
  ],
  categories: structuredClone(initialCategories),
  settings: [],
  policies: [{ date: d(1), cap: 500000, cash: 0.1, stable: 0.55 }],
  flows: [],
  reservations: [reserve('early', 1000000), reserve('priority', 600000, 'sp500_fund', 2)],
  reconciliations: [],
});
const trade = (id: string, n: number, patch: Partial<Trade> = {}) =>
  ({
    asset: 'SP500',
    source: 'daily',
    currency: 'CNY',
    type: 'buy',
    status: 'recorded',
    tradeDate: d(4),
    requestedMinor: String(n),
    id,
    createdAt: d(4) + 'T11:00:00Z',
    ...patch,
  }) as Trade;
const cut = { date: d(3), priority: ['priority', 'early'], covered: ['covered'] };
test('capped residual, bridge and signed gaps agree across UI and MCP without mutating assets', () => {
  const s = state(),
    snap = s.snapshots[0],
    tx = trade('a', 700000);
  s.budget = projectBudget(
    s,
    snap,
    d(5),
    [
      tx,
      tx,
      trade('covered', 30000, { tradeDate: d(3) }),
      trade('auto', 1000, { source: 'plan' }),
      trade('sale', 1000, { type: 'sell' }),
      trade('other', 1000, { asset: 'NASDAQ100' }),
    ],
    8,
    cut,
  );
  const b = s.budget;
  assert.deepEqual(
    b.lines.map((l) => l.balanceFen),
    [900000, 0],
  );
  assert.equal(b.pendingFen, 700000);
  assert.equal(b.receipts.find((t) => t.tradeId === 'a')!.uses[0].reservationId, 'priority');
  assert.equal(b.receipts.find((t) => t.tradeId === 'other')!.outsideFen, 1000);
  const a = allocation(s, snap, true);
  assert.deepEqual(a.targets, { STABLE: 5500000, GROWTH: 4000000, CASH: 500000 });
  assert.equal(a.sums.GROWTH, 3000000);
  const c = { state: s, revision: 1, updatedAt: 'test' };
  const data = (executeTool('read_capital_rules', {}, c, () => null) as any).structuredContent.data;
  assert.deepEqual(data.computed, capitalPlan(s, snap));
  assert.equal(data.computed.growthGap, 1000000);
  assert.equal(
    data.webAllocation.groups.find((g: any) => g.id === 'GROWTH').budgetFen,
    a.sums.GROWTH,
  );
  const next = {
    ...snap,
    date: d(5),
    values: { ...snap.values, bank: 4100000, sp500_fund: 2100000 },
  };
  s.budget = projectBudget(s, next, d(5), [tx], 9, cut);
  assert.equal(s.budget.pendingFen, 0);
  assert.deepEqual(allocation(s, next, true).sums, a.sums);
});
test('budget replays edits, cancellations, overage, pending confirmation, shared pools, expiries and same-day ambiguity', () => {
  const s = state();
  s.reservations = [reserve('x', 9000)];
  const run = (...list: Trade[]) => projectBudget(s, s.snapshots[0], d(7), list, 1);
  const a = trade('a', 7000);
  assert.equal(run(a, { ...a, requestedMinor: '3000' }).remainingFen, 6000);
  for (const t of [
    { ...a, status: 'cancelled' },
    { ...a, executionConfirmation: 'unconfirmed' },
    { ...a, source: 'plan' },
    { ...a, tradeDate: d(8) },
    { ...a, asset: 'NASDAQ100' },
  ] as Trade[])
    assert.equal(run(t).remainingFen, 9000);
  assert.equal(run(trade('b', 10000)).receipts[0].outsideFen, 1000);
  assert.equal(run({ ...a, tradeDate: d(1) }).receipts[0].status, 'review');
  s.reservations.push(
    { ...reserve('z', 4000), expires: d(5) },
    reserve('shared', 8000, 'us_broad'),
  );
  const b = run(trade('b', 15000));
  assert.deepEqual(
    b.receipts[0].uses.map((x) => x.reservationId),
    ['z', 'x', 'shared'],
  );
  assert.equal(b.remainingFen, 6000);
  s.reservations = [reserve('y', 100, 'sector_funds')];
  assert.equal(run(trade('c', 50, { asset: 'CSI300' })).remainingFen, 100);
  s.reservations = [reserve('x', 8000), reserve('x', 500, 'sp500_fund', 5)];
  assert.equal(run(a).remainingFen, 500);
  s.reservations = [reserve('x', 9000000)];
  s.budget = run();
  const fallback = allocation(s, s.snapshots[0], true);
  assert.equal(fallback.conflicts.length, 1);
  assert.equal(fallback.sums.GROWTH, 1400000);
});
const anchor: Event = {
  kind: 'anchor',
  version: 1,
  recordedAt: 'test',
  value: {
    date: d(3),
    priceDate: d(3),
    asset: 'SP500',
    price: 100,
    fx: 5,
    fxDate: d(3),
    valueFen: 500000,
    principalFen: 400000,
    source: 'test',
  },
};
const price = (day: number, px = 100, fx = 5): Event => ({
  kind: 'quote',
  version: day,
  recordedAt: 'test',
  value: { asset: 'SP500', date: d(day), source: 'test', price: px, fx, fxDate: d(day) },
});
const run = (t: Trade[], events: Event[], cache: ReturnType<typeof position>['rows'] = []) =>
  position(state(), t, [anchor, ...events], 'SP500', d(16), cache);
test('no double count at opening, both channels contribute, partial sale, FX and quote revisions invalidate suffix', () => {
  const a = trade('m', 500000),
    b = trade('p', 25000, { source: 'plan' }),
    sell = trade('s', 100000, { type: 'sell', tradeDate: d(7) });
  const t = [trade('old', 100, { tradeDate: d(3) }), a, b, b, sell];
  const p = run(t, [price(4), price(7), price(8, 100, 6)]);
  assert.equal(p.initial, null);
  assert.equal(p.rows[0].basis, 4000);
  assert.equal(p.rows[1].buyFen, 525000);
  assert.equal(p.rows[2].qty, 18.5);
  assert.equal(p.rows[2].cost, p.rows[1].cost);
  assert.equal(p.rows[3].unitCostCny, p.rows[2].unitCostCny);
  const next = run(t, [price(4), price(7), { ...price(4, 80), version: 9 }], p.rows);
  assert.equal(next.rows[0], p.rows[0]);
  assert.notEqual(next.rows[1].qty, p.rows[1].qty);
  const rebased = run(t.slice(0, 2), [price(4)], next.rows);
  assert.equal(rebased.rows[1].basis, 9000);
});
test('holiday, missing close, full liquidation, reopening and verified transfer', () => {
  const a = trade('a', 50000),
    sale = trade('sale', 500000, { type: 'sell' });
  const blocked = run([a], [price(7)]);
  assert.equal(blocked.pendingSince, d(4));
  assert.equal(blocked.asOf, d(3));
  const closed = {
    kind: 'quote',
    version: 3,
    value: { date: d(4), asset: 'SP500', closed: true, source: 'test' },
  } as Event;
  assert.equal(run([a], [closed, price(7)]).rows.at(-1)?.basis, 4500);
  const buy = trade('buy', 500000, { tradeDate: d(7) });
  assert.equal(run([sale, buy], [price(4), price(7)]).initial, 100);
  const paired = run(
    [sale, buy],
    [
      price(4),
      price(7),
      {
        kind: 'adjustment',
        value: { asset: 'SP500', date: d(7), sellId: 'sale', buyId: 'buy' },
        version: 10,
        recordedAt: 'test',
      },
    ],
  );
  assert.equal(paired.rows.at(-1)?.basis, 4000);
  assert.equal(paired.rows.at(-1)?.buyFen, 0);
  assert.throws(() => validateEvent(price(7, 0), d(10)));
});

test('dated fixed-FX comparison never promotes a pre-transfer scenario to the opening basis', () => {
  const pair: Event = {
    kind: 'adjustment',
    version: 9,
    recordedAt: 'test',
    value: { asset: 'SP500', date: d(2), sellId: 'out', buyId: 'in' },
  };
  const ref: Event = {
    kind: 'reference',
    version: 10,
    recordedAt: 'test',
    value: {
      asset: 'SP500',
      date: d(3),
      start: d(2),
      scenario: { [d(1)]: 95 },
      fxSources: { [d(2)]: 'https://example.test/fx' },
    },
  };
  validateEvent(ref, d(4));
  const trades = [
    trade('out', 60000, { type: 'sell', tradeDate: d(1) }),
    trade('in', 66000, { tradeDate: d(2) }),
  ];
  const quotes = [price(1), price(2, 110, 4)];
  const before = run(trades, quotes);
  const events = [...quotes, pair, ref];
  const p = run(trades, events, before.rows);
  assert.equal(p.rows[0].transferOutFen, 60000);
  assert.equal(p.rows[0].cost, null);
  assert.equal(p.rows[0].fixedFxCost, undefined);
  assert.equal(p.rows[0].scenarioOnlyFixedFxCost, 95);
  assert.equal(p.rows[1].transferFen, 60000);
  assert.equal(p.rows[1].buyFen, 6000);
  assert.equal(p.rows[1].fxSource, 'https://example.test/fx');
  assert.equal(p.referencePeriod?.initialSpot, 100);
  assert.equal(p.referencePeriod?.initialFixed, 80);
  assert.equal(p.referencePeriod?.change, 0);
  assert.equal(p.initial, null);
  assert.equal(p.change, null);
  assert.deepEqual(run(trades, events, p.rows), p);
  const future = run(trades, [...events, price(5, 140, 6)], p.rows);
  assert.equal(future.referencePeriod?.end, 80);
  assert.equal(future.referencePeriod?.change, 0);
  assert.notEqual(future.cost, 80);
  assert.throws(() =>
    validateEvent({ ...ref, value: { ...ref.value, scenario: { [d(2)]: 20 } } }, d(4)),
  );
});
