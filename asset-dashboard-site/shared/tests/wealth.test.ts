import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialCategories, type State, type Snapshot, total } from '../src/domain.ts';
import { mutate } from '../server/mutations.ts';
import {
  balances,
  defaultPlan,
  eligible,
  historyRange,
  months,
  simulation,
  split,
  targets,
  validatePlan,
} from '../src/wealth.ts';
import { BUNDLE, layout, physical, pile } from '../src/vaultLayout.ts';
const snap: Snapshot = {
  date: '2025-05-31',
  note: '',
  values: {
    bank: 18_000_000,
    housing_fund: 11_000_000,
    sector_funds: 7_000_000,
    sp500_fund: 3_500_000,
    nasdaq_fund: 2_200_000,
    cash_management: 13_000_000,
    mixed_bond: 1_000_000,
    pure_bond: 5_000_000,
  },
  supplemental: { csi300_cny: 2_900_000, us_stocks_usd: 999999 },
};
const state: State = {
  categories: structuredClone(initialCategories),
  snapshots: [snap],
  policies: [],
  settings: [],
  reservations: [],
  reconciliations: [],
  flows: [],
};
test('physical dimensions and full layers preserve fractional notes down to the cent', () => {
  const one = physical(BUNDLE);
  assert.equal(one.notes, 100);
  assert.equal(one.height, 10);
  assert.ok(Math.abs(one.kg - 0.115) < 1e-10);
  assert.equal(one.litres, 0.11935);
  for (const n of [
    0,
    1,
    9999,
    10000,
    BUNDLE,
    20 * BUNDLE,
    223456789,
    400 * BUNDLE,
    405 * BUNDLE + 1,
  ]) {
    const p = physical(n);
    assert.equal(p.full * BUNDLE + p.rest, n);
    for (const cap of [1, 6, 20]) {
      const stacks = Array.from({ length: cap }, (_, i) => pile(n, i, cap));
      assert.equal(Math.round(stacks.reduce((a, b) => a + b) * 100000), n);
      assert.equal(
        stacks.reduce((a, b) => a + Math.floor(b / 10), 0),
        p.full,
      );
    }
  }
  const plan = layout({
    parts: [{ id: 'all', amount: 400 * BUNDLE, name: '' }],
    goal: 0,
    focus: '',
    fixed: false,
    single: false,
    lock: false,
  });
  assert.equal(plan.height, 200);
  assert.equal(plan.towers[0].cols, 4);
  assert.equal(plan.towers[0].rows, 5);
});
test('supplemental split conserves both scopes, including custom FIRE selection', () => {
  for (const csi300_cny of [undefined, 0, 2900000, 7000000, 7000001]) {
    const s = { ...snap, supplemental: { csi300_cny } };
    for (const f of [true, false]) {
      const b = balances(state, s, f);
      assert.equal(b.known, csi300_cny != null && csi300_cny <= 7000000);
      assert.equal(
        b.parts.reduce((n, p) => n + p.amount, 0),
        b.all,
      );
      assert.equal(
        b.modules.reduce((n, p) => n + p.amount, 0),
        b.all,
      );
      assert.equal(b.all, total(s) - (f ? 11000000 : 0));
      assert.equal(b.progress.broad + b.progress.other, b.progress.GROWTH);
    }
  }
  const changed = mutate(state, 'fire-category', { id: 'housing_fund', fire: true });
  assert.equal(eligible(changed, snap), total(snap));
  assert.equal(
    balances(mutate(state, 'fire-category', { id: 'sector_funds', fire: false }), snap, true)
      .amounts.csi300_cny,
    undefined,
  );
});
test('independent settings, group totals, editable weights and invalid plan rejection', () => {
  const before = JSON.stringify(state);
  const saved = mutate(state, 'blueprint', defaultPlan);
  assert.deepEqual(saved, { ...state, blueprint: defaultPlan });
  assert.equal(before, JSON.stringify(state));
  assert.deepEqual(targets(defaultPlan), {
    STABLE: 250000000,
    GROWTH: 200000000,
    CASH: 50000000,
    broad: 120000000,
    sp500_fund: 40000000,
    nasdaq_fund: 40000000,
    csi300_cny: 40000000,
    other: 80000000,
  });
  for (const patch of [
    { stable: 1 },
    { overseas: 100 },
    { sp: 0 },
    { goal: 1 },
    { low: 0 },
    { annual: -1 },
    { buffer: 0.2 },
    { secret: 'bad' },
  ])
    assert.throws(() => validatePlan({ ...defaultPlan, ...patch }));
  for (const n of [1, 3, 10239, 12000000003])
    assert.equal(
      split(n, [1, 1, 1]).reduce((a, b) => a + b),
      n,
    );
});
test('simulations conserve balances and split cents without writing records or going below zero', () => {
  const before = JSON.stringify(state),
    b = balances(state, snap);
  for (const source of [
    'bank',
    'pure_bond',
    'cash_management',
    'mixed_bond',
    'external',
  ] as const) {
    const v = simulation(b, source, 1000000, [1, 2, 3], [-10000, 0, 1500], true);
    assert.equal(
      v.positions.reduce((a, c) => a + c),
      1000000,
    );
    assert.equal(v.all, b.all + (source === 'external' ? 1000000 : 0));
    assert.equal(v.stressed.sp500_fund, 0);
    assert.equal(v.stressed.CASH + v.stressed.STABLE + v.stressed.GROWTH, v.net);
    assert.equal(v.stressed.other + v.stressed.broad, v.stressed.GROWTH);
  }
  const held = simulation(b, 'bank', 15000000, [1, 0, 0], [-2000, -2000, -2000], true);
  assert.equal(held.delta, -3700000);
  assert.equal(held.stressed.nasdaq_fund, b.progress.nasdaq_fund);
  assert.equal(held.stressed.csi300_cny, b.progress.csi300_cny);
  const only = simulation(b, 'bank', 15000000, [1, 0, 0], [-2000, -2000, -2000], false);
  assert.equal(only.addedDelta, -3000000);
  assert.equal(only.delta, only.addedDelta);
  assert.equal(months(b.progress.CASH - only.after.CASH, 60000000), 3);
  assert.throws(() => simulation(b, 'bank', 18000001, [1, 0, 0], [0, 0, 0], false));
  assert.throws(() => simulation(b, 'external', 1, [0, 0, 0], [0, 0, 0], false));
  assert.throws(() => simulation(b, 'external', 1, [1, 0, 0], [0, -10001, 0], false));
  assert.deepEqual(b, balances(state, snap));
  assert.equal(before, JSON.stringify(state));
});
test('history includes calendar boundaries and keeps the full history intact', () => {
  const h = ['2024-01-01', '2024-02-28', '2024-02-29', '2024-03-31'].map((date) => ({
    ...snap,
    date,
  }));
  assert.equal(historyRange(h, 1).length, 2);
  assert.equal(historyRange(h, 3).length, 4);
  assert.deepEqual(historyRange(h, 0), h);
  assert.equal(h.length, 4);
});
