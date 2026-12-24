import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialCategories,
  emptySettings,
  total,
  type State,
  type Snapshot,
} from '../src/domain.ts';
import type { Trade } from '../src/execution.ts';
import { mutate } from '../server/mutations.ts';
import { segments, targets } from '../src/wealth.ts';
import {
  legacy,
  actual,
  target,
  live,
  revise,
  trend,
  distribution,
  check,
  checkBook,
  atDate,
  day,
  duration,
  milestone,
  projectSteps,
  fireScenario,
  ledger,
  contribution,
  type Draft,
} from '../src/capitalPlan.ts';
const example = {
  goal: 10000000,
  stable: 5000,
  growth: 4000,
  cash: 1000,
  broad: 3000000,
  overseas: 2000000,
  domestic: 1000000,
  sp: 1,
  nd: 1,
  low: 200000,
  annual: 300000,
  high: 400000,
  buffer: 90000,
};
const snap: Snapshot = {
  date: '2024-02-02',
  note: '',
  values: {
    bank: 1100000,
    sector_funds: 420000,
    sp500_fund: 120000,
    nasdaq_fund: 100000,
    cash_management: 1500000,
    housing_fund: 260000,
  },
  supplemental: { csi300_cny: 300000 },
};
const time = new Date('2024-02-01T16:05:00Z');
function setup(): State {
  const s: State = {
    categories: structuredClone(initialCategories),
    blueprint: example,
    snapshots: [{ ...snap, date: '2024-02-01', supplemental: undefined }, snap],
    policies: [],
    reservations: [],
    reconciliations: [],
    settings: [],
    flows: [],
  };
  s.blueprints = revise(s, { kind: 'migrate', revision: 0 }, time);
  return s;
}
const copy = (s: State): Draft => ({
  spec: legacy(s, example, day(time)),
  newStage: false,
  source: live(s)!.id,
});
test('legacy plan is migrated once with its original targets, stable IDs and Shanghai coverage', () => {
  const s = setup(),
    v = live(s)!;
  assert.equal(day(time), snap.date);
  assert.equal(v.buffer, example.buffer);
  for (const k of [...segments, 'broad', 'sp500_fund', 'nasdaq_fund', 'csi300_cny'])
    assert.equal(target(v, k), targets(example)[k]);
  assert.deepEqual(s.blueprint, example);
  assert.equal(revise(s, { kind: 'migrate', revision: 0 }), s.blueprints);
  assert.equal(atDate(s.blueprints, '2024-02-01'), undefined);
  assert.equal(trend(s, v, true)[0].total, null);
  assert.equal(trend(s, v, false)[0].broad, null);
  assert.equal(actual(s, snap).broad, 520000);
  assert.equal(actual(s, snap).GROWTH, 640000);
  assert.equal(actual(s, snap).sector_funds, 120000);
  assert.deepEqual(actual(s, undefined), {});
  assert.equal(duration(500, 0), '按此假设无法到达');
  assert.equal(duration(-10, -1), '已达到');
  assert.equal(duration(100, 90), '13.3 个月');
  assert.equal(milestone(123, 12345), 12345);
});
test('draft isolation, stale writes, immutable versions, rebase and stage archive', () => {
  const s = setup(),
    old = live(s)!,
    draft = copy(s);
  const base = structuredClone(s);
  draft.spec.goal = 12000000;
  Object.assign(
    draft.spec.items.find((i) => i.id === 'nasdaq_fund')!,
    { mode: 'ratio', value: 100000 },
  );
  s.blueprints = revise(s, { kind: 'draft', revision: 1, draft }, time);
  assert.equal(live(s), old);
  assert.throws(() => revise(s, { kind: 'publish', revision: 1, draft }, time), /重新对比/);
  assert.throws(
    () => revise(s, { kind: 'publish', revision: 2, draft }, new Date('2024-03-01')),
    /今天/,
  );
  assert.equal(live(s), old);
  s.blueprints = revise(s, { kind: 'publish', revision: 2, draft }, time);
  const v = live(s)!;
  assert.equal(v.number, 2);
  assert.equal(target(v, 'nasdaq_fund'), 1200000);
  assert.equal(target(v, 'sp500_fund'), 1000000);
  assert.equal(atDate(s.blueprints, snap.date), v);
  assert.equal(s.blueprints.draft, undefined);
  assert.deepEqual(s.blueprints.versions[0], base.blueprints!.versions[0]);
  assert.equal(trend(s, v, true)[1].version, v);
  assert.equal(trend(s, v, false)[0].version, v);
  s.blueprints = revise(
    s,
    { kind: 'publish', revision: 3, draft: { ...draft, newStage: true } },
    time,
  );
  assert.equal(live(s)!.previous, v.id);
  assert.equal(live(s)!.source, old.id);
  assert.notEqual(live(s)!.blueprintId, v.blueprintId);
  assert.equal(live(s)!.number, 1);
  assert.deepEqual({ ...s, blueprints: undefined }, { ...base, blueprints: undefined });
  const restored = JSON.parse(JSON.stringify(s.blueprints));
  checkBook(restored);
  restored.versions[1].previous = null;
  assert.throws(() => checkBook(restored));
});
test('no implicit example, no snapshots required to create and discard a draft', () => {
  const s = setup(),
    draft = copy(s);
  delete s.blueprints;
  delete s.blueprint;
  s.snapshots = [];
  draft.source = null;
  draft.newStage = true;
  draft.spec.date = day();
  assert.equal(live(s), undefined);
  const staged = mutate(s, 'blueprint', { kind: 'draft', revision: 0, draft });
  assert.equal(live(staged), undefined);
  assert.equal(
    mutate(staged, 'blueprint', { kind: 'discard', revision: 1 }).blueprints?.draft,
    undefined,
  );
  const saved = mutate(staged, 'blueprint', { kind: 'publish', revision: 1, draft });
  assert.equal(live(saved)?.goal, draft.spec.goal);
  assert.throws(() => mutate(saved, 'blueprint', example));
});
test('exact group remainder, range limits, estimates and infeasible draft', () => {
  const s = setup(),
    draft = copy(s),
    p = draft.spec;
  p.goal++;
  assert.equal(
    segments.reduce((sum, g) => sum + target(p, g)!, 0),
    p.goal,
  );
  p.shares.CASH++;
  assert.throws(() => check(p), /100%/);
  p.shares.CASH--;
  const first = p.items.find((i) => i.id === 'gold')!;
  Object.assign(first, { mode: 'range', value: 200000, upper: 650000 });
  Object.assign(
    p.items.find((i) => i.id === 'housing_fund')!,
    { mode: 'natural', value: 400000 },
  );
  assert.equal(target(p, first.id), null);
  check(p);
  const d = distribution(p, 'STABLE');
  assert.equal(d.assigned, 2400000);
  assert.ok(d.variable > d.remaining);
  first.value = 490000;
  assert.throws(() => revise(s, { kind: 'publish', revision: 1, draft }, time), /超过/);
  assert.ok(revise(s, { kind: 'draft', revision: 1, draft }, time).draft);
  assert.equal(s.blueprints!.revision, 1);
});
test('simulation conserves transfers, credits income once and applies market shocks in order', () => {
  const s = setup(),
    base = structuredClone(s);
  const r = { from: 'bank', to: 'broad', weights: [2, 1, 1], amount: 900000 };
  assert.equal(total(projectSteps(s, snap, [r]).snap), total(snap));
  assert.equal(
    total(projectSteps(s, snap, [{ ...r, from: 'external' }]).snap),
    total(snap) + r.amount,
  );
  assert.throws(() => projectSteps(s, snap, [r, r]), /来源余额/);
  const drop = { from: 'market', to: 'sp500_fund', amount: -5000 };
  assert.equal(projectSteps(s, snap, [drop, r]).positions.sp500_fund, 510000);
  assert.equal(projectSteps(s, snap, [r, drop]).positions.sp500_fund, 285000);
  assert.equal(
    projectSteps(s, snap, [r, { ...drop, addedOnly: true }]).positions.sp500_fund,
    345000,
  );
  assert.throws(() => projectSteps(s, s.snapshots[0], [r]), /待拆分/);
  assert.deepEqual(s, base);
});
test('ledger uses confirmed net by ID, no inferred trades or snapshot changes', () => {
  const s = setup(),
    v = live(s)!,
    buy = {
      id: 'one',
      source: 'manual',
      status: 'recorded',
      tradeDate: snap.date,
      asset: 'CSI300',
      currency: 'CNY',
      type: 'buy',
      executedMinor: '5000',
    } as Trade;
  const before = actual(s, snap);
  const rows = ledger([
    buy,
    buy,
    { ...buy, id: 'two', source: 'plan', executionConfirmation: 'confirmed' },
    { ...buy, id: 'three', type: 'sell' },
    { ...buy, id: 'four', source: 'plan', manualOverride: false },
  ]);
  assert.deepEqual(rows, [{ asset: 'CSI300', month: '2024-02', net: 5000n }]);
  assert.equal(contribution(v, 'CSI300', rows[0].net), '0.500%');
  assert.equal(contribution(v, 'GOLD', 100n), null);
  assert.deepEqual(actual(s, snap), before);
  assert.equal(
    actual(s, { ...snap, supplemental: { csi300_cny: 305000 } }).broad,
    before.broad! + 5000,
  );
});
test('FIRE uses recorded assumptions and eligibility, preserving actuals and separating withdrawals', () => {
  const s = setup(),
    p = copy(s).spec;
  s.settings = [
    {
      date: snap.date,
      value: {
        ...emptySettings(),
        expense: 500000,
        withdrawal: 0.03,
        returns: Object.fromEntries(s.categories.map((c) => [c.id, 0.05])),
      },
    },
  ];
  const now = fireScenario(s, snap);
  assert.equal(fireScenario(s, snap, p).capital, null);
  for (const [id, value] of [
    ['housing_fund', 5000000],
    ['bank', 1000000],
    ['us_stocks', 1000000],
  ])
    Object.assign(
      p.items.find((i) => i.id === id)!,
      { mode: 'fixed', value },
    );
  const f = fireScenario(s, snap, p);
  assert.equal(f.capital, 5000000);
  assert.equal(f.annual, 500000);
  assert.equal(f.withdraw, 150000);
  assert.equal(f.fire, 0.3);
  assert.equal(f.coverage, 0.6);
  assert.deepEqual(fireScenario(s, snap), now);
  delete s.settings[0].value.returns.bank;
  assert.equal(fireScenario(s, snap, p).annual, null);
  assert.equal(fireScenario(s, snap, p).capital, 5000000);
});
