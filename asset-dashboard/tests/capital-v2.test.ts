import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialCategories,
  emptySettings,
  annualExpenseCoverage,
  allocation,
  type State,
  type Snapshot,
} from '../src/domain.ts';
import {
  capitalPlan,
  investable,
  accountHistory,
  simulate,
  freedomMilestones,
  type SimulationInput,
} from '../src/capital-v2.ts';
const snap = (date: string, values: Record<string, number>): Snapshot => ({
  date,
  values,
  note: '',
});
const state = (snapshots: Snapshot[]): State => ({
  snapshots,
  categories: structuredClone(initialCategories),
  settings: [
    { date: '2026-01-01', value: { ...emptySettings(), expense: 12000000, withdrawal: 0.03 } },
  ],
  reservations: [],
  policies: [],
  flows: [],
  reconciliations: [],
});
test('cash review threshold is soft; planning below it is allowed, actual risk does not change', () => {
  const s = state([
    snap('2026-11-14', { bank: 35000000, pure_bond: 52000000, us_stocks: 40000000 }),
  ]);
  s.reservations = [
    {
      id: 'one',
      date: '2026-11-14',
      source: 'bank',
      target: 'us_stocks',
      amount: 25000000,
      note: '',
    },
  ];
  const before = JSON.stringify(s);
  const p = capitalPlan(s, s.snapshots[0]);
  assert.equal(p.invalid, false);
  assert.equal(p.review, 0);
  assert.equal(p.unplanned, 10000000);
  assert.equal(p.actual.CASH, 35000000);
  assert.equal(p.plannedAllocation.CASH, 10000000);
  assert.equal(JSON.stringify(s), before);
});
test('reservation versions are selected by effective date; overdraw is flagged', () => {
  const s = state([snap('2026-11-14', { bank: 10000000 })]);
  s.reservations = [
    {
      id: 'one',
      date: '2026-11-01',
      source: 'bank',
      target: 'us_stocks',
      amount: 8000000,
      note: '',
    },
    {
      id: 'one',
      date: '2026-11-15',
      source: 'bank',
      target: 'us_stocks',
      amount: 12000000,
      note: '',
    },
  ];
  assert.equal(capitalPlan(s, s.snapshots[0]).planned, 8000000);
  assert.equal(capitalPlan(s, { ...s.snapshots[0], date: '2026-11-16' }).invalid, true);
});
test('new investable FIRE excludes housing fund while V1 total coverage stays unchanged', () => {
  const s = state([snap('2026-11-14', { bank: 100000000, housing_fund: 50000000 })]);
  s.categories.find((c) => c.id === 'housing_fund')!.fire = true;
  assert.equal(investable(s, s.snapshots[0]), 100000000);
  assert.equal(annualExpenseCoverage(s, s.snapshots[0]), 0.375);
  assert.equal(allocation(s, s.snapshots[0]).targets.CASH, 12000000);
});
test('sampled account drawdown uses chronological peaks and does not treat missing snapshots as zero', () => {
  const s = state([
    snap('2026-03-01', { us_stocks: 80 }),
    snap('2026-01-01', { us_stocks: 100 }),
    snap('2026-02-01', {}),
    snap('2026-04-01', { us_stocks: 110 }),
    snap('2026-05-01', { us_stocks: 99 }),
  ]);
  const h = accountHistory(s);
  assert.equal(h.points.length, 4);
  assert.ok(Math.abs(h.maxDrawdown - 0.2) < 1e-12);
  assert.ok(Math.abs(h.currentDrawdown - 0.1) < 1e-12);
  assert.equal(h.peakDate, '2026-04-01');
});
const p: SimulationInput = {
  capital: 1000000,
  expense: 120000,
  saving: 240000,
  rate: 0,
  withdrawal: 0.03,
  months: 12,
  mode: 'break',
  lowerSaving: 60000,
};
test('one year without work consumes expenses and loses savings; restoration resumes net savings', () => {
  const rest = simulate(p)!,
    work = simulate({ ...p, mode: 'work' })!;
  assert.equal(rest.atEnd, 880000);
  assert.equal(work.atEnd, 1240000);
  assert.equal(rest.atEnd - work.atEnd, -360000);
  assert.equal(rest.points.find((p) => p.month === 24)?.value, 1120000);
  assert.equal(rest.first, 168);
  assert.equal(work.first, 150);
});
test('half-year break, lower-income work, and exhausted capital remain explicit', () => {
  assert.equal(simulate({ ...p, months: 6 })!.atEnd, 940000);
  assert.equal(simulate({ ...p, mode: 'lower' })!.atEnd, 1060000);
  assert.equal(simulate({ ...p, capital: 0, saving: 0 })!.first, null);
  assert.equal(simulate({ ...p, capital: 5000 })!.exhausted, 1);
  assert.equal(simulate({ ...p, expense: 0 }), null);
  assert.equal(simulate({ ...p, rate: -1 }), null);
});
test('investment returns and savings are modeled separately using monthly compounding', () => {
  const r = simulate({ ...p, mode: 'work', saving: 0, rate: 0.12 })!;
  assert.ok(Math.abs(r.atEnd - 1120000) < 1e-6);
});
test('historical milestones persist after market decline', () => {
  const s = state([snap('2026-01-01', { bank: 12000000 }), snap('2026-02-01', { bank: 10000000 })]);
  const m = freedomMilestones(s, 12000000, 0.03)[0];
  assert.equal(m.first, '2026-01-01');
  assert.equal(m.current, false);
});
