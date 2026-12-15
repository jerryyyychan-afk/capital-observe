import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Store, validatePolicy, validateSettings } from '../server/store.ts';
import { parseCSV, draftSnapshot } from '../server/import.ts';
import {
  initialCategories,
  total,
  money,
  validDate,
  allocation,
  attribution,
  settingsAt,
  expectation,
  emptySettings,
  type Snapshot,
} from '../src/domain.ts';
// Synthetic balances in yuan for the public test suite.
const fixture = [
  300000, 350000, 150000, 100000, 100000,
  150000, 100000, 50000, 100000, 150000, 50000,
  250000, 100000, 50000,
];
const snap = (date = '2026-10-17'): Snapshot => ({
  date,
  values: Object.fromEntries(initialCategories.map((c, i) => [c.id, money(fixture[i])])),
  note: '核对测试',
  reportedTotal: 200000000,
});
const store = () => new Store(mkdtempSync(path.join(tmpdir(), 'capital-test-')));
test('local storage and backup restore preserve optional reference amounts outside balances', () => {
  const db = store();
  const original = snap();
  const supplemental = { csi300_cny: 120000, us_stocks_usd: 500000 };
  db.saveSnapshots([{ ...original, supplemental }], false);
  assert.deepEqual(db.state().snapshots[0].supplemental, supplemental);
  assert.equal(total(db.state().snapshots[0]), total(original));
  db.saveSnapshots([{ ...original, note: 'import replacement' }], true);
  assert.deepEqual(db.state().snapshots[0].supplemental, supplemental);
  const backup = db.backup();
  const restored = store();
  restored.restore(backup.payload);
  assert.deepEqual(restored.state().snapshots[0].supplemental, supplemental);
  restored.saveSnapshots([{ ...original, supplemental: {} }], true);
  assert.deepEqual(restored.state().snapshots[0].supplemental, {});
  db.db.close();
  restored.db.close();
});
test('currency parsing is cent-exact and rejects blanks, negatives, exponent and fractional cents', () => {
  assert.equal(money('123,456.78'), 12345678);
  assert.equal(money('0.29'), 29);
  for (const v of ['', -1, '1.001', 'NaN', '1e8']) assert.throws(() => money(v));
});
test('calendar validation rejects rollover dates', () => {
  assert.equal(validDate('2026-02-29'), false);
  assert.equal(validDate('2024-02-29'), true);
});
test('synthetic totals and min cash target, surplus flows to growth', () => {
  const db = store();
  const s = snap();
  db.saveSnapshots([s], false);
  const a = allocation(db.state(), s);
  assert.equal(total(s), 200000000);
  assert.equal(a.sums.STABLE, 100000000);
  assert.equal(a.sums.GROWTH, 60000000);
  assert.equal(a.sums.CASH, 40000000);
  assert.equal(a.targets.CASH, 15000000);
  assert.equal(
    Object.values(a.targets).reduce((a, b) => a + b),
    total(s),
  );
  assert.equal(a.targets.GROWTH, 81000000);
  db.db.close();
});
test('budget preserves total, respects effective date and avoids double counting deployments', () => {
  const db = store(),
    s = snap();
  db.saveSnapshots([s], false);
  const state = db.state();
  state.reservations = [
    {
      id: 'r',
      date: '2026-10-10',
      source: 'bank',
      target: 'sp500_fund',
      amount: 10000000,
      note: '',
    },
    {
      id: 'r',
      date: '2026-10-17',
      source: 'bank',
      target: 'sp500_fund',
      amount: 4000000,
      note: '',
    },
  ];
  const budget = allocation(state, s, true);
  assert.equal(budget.sums.GROWTH, 64000000);
  assert.equal(budget.reserved, 4000000);
  assert.equal(
    Object.values(budget.sums).reduce((a, b) => a + b),
    total(s),
  );
  assert.equal(allocation(state, { ...s, date: '2026-10-09' }, true).reserved, 0);
  state.reservations.push({
    id: 'x',
    date: s.date,
    source: 'bank',
    target: 'us_stocks',
    amount: 99999999,
    note: '',
  });
  assert.equal(allocation(state, s, true).invalid, true);
  db.db.close();
});
test('cash flow attribution is withheld until confirmed, excludes transfers, uses open-closed dates', () => {
  const db = store(),
    s = snap(),
    prior = snap('2026-10-06');
  prior.values.bank -= 10000;
  delete prior.reportedTotal;
  db.saveSnapshots([prior, s], false);
  const state = db.state();
  state.flows = [
    { id: '1', date: '2026-10-07', amount: 7000, type: 'INCOME', category: '工资', note: '' },
    { id: '2', date: s.date, amount: 1000, type: 'EXPENSE', category: '支出', note: '' },
    { id: '3', date: s.date, amount: 900000, type: 'TRANSFER', category: '转账', note: '' },
    { id: '4', date: prior.date, amount: 100000, type: 'INCOME', category: '工资', note: '' },
  ];
  assert.equal(attribution(state, prior, s).pnl, null);
  state.reconciliations = [{ start: prior.date, end: s.date }];
  assert.equal(attribution(state, prior, s).pnl, 4000);
  db.db.close();
});
test('batch import rolls back entirely on an invalid row and never overwrites without opt-in', () => {
  const db = store(),
    s = snap();
  db.saveSnapshots([s], false);
  const bad = snap('2026-10-18');
  bad.values.bank += 1;
  assert.throws(() => db.saveSnapshots([snap('2026-10-16'), bad], false));
  assert.equal(db.state().snapshots.length, 1);
  assert.throws(() => db.saveSnapshots([s], false));
  db.db.close();
});
test('SQLite survives restart; edit invalidates cash flow confirmation', () => {
  const db = store(),
    dir = db.dir;
  db.saveSnapshots([snap()], false);
  db.record('reconciliations', 'r', { start: '2026-10-06', end: '2026-10-17' });
  db.db.close();
  const reopened = new Store(dir);
  assert.equal(total(reopened.state().snapshots[0]), 200000000);
  reopened.saveSnapshots([snap()], true);
  assert.equal(reopened.state().reconciliations.length, 0);
  reopened.db.close();
});
test('parameter versions preserve historical expectation and missing values are unknown', () => {
  const db = store();
  const state = db.state(),
    s = snap();
  assert.equal(expectation(state, s), null);
  const v = emptySettings();
  v.returns = Object.fromEntries(initialCategories.map((c) => [c.id, 0.04]));
  state.settings = [
    { date: '2026-01-01', value: v },
    {
      date: '2026-11-01',
      value: { ...v, returns: Object.fromEntries(initialCategories.map((c) => [c.id, 0.08])) },
    },
  ];
  assert.equal(expectation(state, s), Math.round(total(s) * 0.04));
  assert.equal(settingsAt(state, '2026-12-01')!.returns.gold, 0.08);
  db.db.close();
});
test('full backup restores snapshots, attachments, settings and editable identity keys', () => {
  const db = store();
  const s = snap();
  s.source = '11111111-1111-4111-8111-111111111111.png';
  writeFileSync(path.join(db.dir, 'attachments', s.source), 'fixture-image');
  db.saveSnapshots([s], false);
  db.record('settings', '2026-01-01', { date: '2026-01-01', value: emptySettings() });
  const backup = db.backup();
  const target = store();
  target.restore(backup.payload);
  assert.deepEqual(target.state(), db.state());
  assert.equal(
    readFileSync(path.join(target.dir, 'attachments', s.source), 'utf8'),
    'fixture-image',
  );
  target.record('settings', '2026-01-01', {
    date: '2026-01-01',
    value: { ...emptySettings(), salary: 10000 },
  });
  assert.equal(target.state().settings.length, 1);
  db.db.close();
  target.db.close();
});
test('restore rejects traversal and corruption before changing existing data', () => {
  const db = store();
  db.saveSnapshots([snap()], false);
  const b = db.backup().payload;
  b.attachments['../../escape.png'] = 'AA==';
  assert.throws(() => db.restore(b));
  assert.equal(db.state().snapshots.length, 1);
  delete b.attachments['../../escape.png'];
  b.state.snapshots[0].values.bank = NaN;
  assert.throws(() => db.restore(b));
  assert.equal(total(db.state().snapshots[0]), 200000000);
  db.db.close();
});
test('adding a category does not prevent restore of older snapshots', () => {
  const db = store();
  db.saveSnapshots([snap()], false);
  const c = {
    id: 'new_asset',
    name: '新增',
    group: 'GROWTH',
    enabled: true,
    fire: true,
    introducedOn: '2026-10-18',
  };
  db.db.prepare('INSERT INTO categories VALUES(?,?)').run(c.id, JSON.stringify(c));
  const backup = db.backup().payload;
  const target = store();
  target.restore(backup);
  assert.equal(target.state().snapshots[0].values.new_asset, undefined);
  db.db.close();
  target.db.close();
});
test('CSV parser handles BOM, quotes, thousands, custom mappings and tabs', () => {
  const c = [initialCategories[0]];
  const result = parseCSV('\uFEFF日期,现金理财,总计\n2026/1/2,"1,234.56","1,234.56"', c);
  assert.equal(result.drafts[0].date, '2026-01-02');
  assert.equal(draftSnapshot(result.drafts[0]).values.cash_management, 123456);
  const custom = parseCSV('时间\t金额\n2026/10/17\t12.34', c, {
    date: '时间',
    cash_management: '金额',
  });
  assert.equal(custom.drafts[0].values.cash_management, '12.34');
  assert.throws(() => parseCSV('date\n"broken', c));
});
test('invalid settings and target weights rejected', () => {
  const db = store();
  assert.throws(() => validatePolicy({ date: '2026-10-17', stable: 0.8, cash: 0.4, cap: 0 }));
  assert.throws(() =>
    validateSettings(
      { date: '2026-10-17', value: { ...emptySettings(), withdrawal: 0 } },
      db.state(),
    ),
  );
  db.db.close();
});
