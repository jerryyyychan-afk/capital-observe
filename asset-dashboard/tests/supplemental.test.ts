import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialCategories,
  total,
  allocation,
  expectation,
  annualExpenseCoverage,
  attribution,
  validateSnapshot,
  normalizeCategoryNames,
  supplementalDraft,
  parseSupplemental,
  type State,
  type Snapshot,
} from '../src/domain.ts';
import { assessDraft } from '../src/draft-validation.ts';
import { parseCSV, parseOCR, draftSnapshot } from '../server/import.ts';
import { mutate } from '../server/mutations.ts';

const snapshot: Snapshot = {
  date: '2026-11-21',
  values: Object.fromEntries(initialCategories.map((c) => [c.id, 10000])),
  note: '',
};
const state: State = {
  categories: initialCategories,
  snapshots: [snapshot],
  flows: [],
  reservations: [],
  policies: [],
  settings: [
    {
      date: '2026-01-01',
      value: {
        salary: null,
        housing: null,
        bonus: null,
        expense: 12000000,
        withdrawal: 0.04,
        returns: Object.fromEntries(initialCategories.map((c) => [c.id, 0.05])),
      },
    },
  ],
  reconciliations: [],
};
const extra = { csi300_cny: 1234567, us_stocks_usd: 9876543 };
const draft = {
  date: snapshot.date,
  values: Object.fromEntries(initialCategories.map((c) => [c.id, '100'])),
  reportedTotal: '1400',
  warnings: [],
};

test('reference amounts never change totals, allocation, income, FIRE coverage or attribution', () => {
  const s = { ...snapshot, supplemental: extra, reportedTotal: total(snapshot) };
  validateSnapshot(s, state.categories);
  assert.equal(total(s), total(snapshot));
  assert.deepEqual(allocation(state, s), allocation(state, snapshot));
  assert.deepEqual(allocation(state, s, true), allocation(state, snapshot, true));
  assert.equal(expectation(state, s), expectation(state, snapshot));
  assert.equal(annualExpenseCoverage(state, s), annualExpenseCoverage(state, snapshot));
  assert.deepEqual(attribution(state, snapshot, s), attribution(state, snapshot, snapshot));
});

test('supplemental fields are optional, cent exact, zero preserving, and validated separately', () => {
  for (const supplemental of [
    undefined,
    {},
    { csi300_cny: '', us_stocks_usd: ' ' },
    { csi300_cny: '0', us_stocks_usd: '0' },
    { csi300_cny: '12,345.67', us_stocks_usd: '98,765.43' },
  ]) {
    const result = assessDraft({ ...draft, supplemental }, state.categories);
    assert.equal(result.error, '');
    assert.equal(result.sum, 140000);
    assert.equal(result.amountCount, 14);
    const saved = draftSnapshot({ ...draft, supplemental });
    validateSnapshot(saved, state.categories);
    assert.equal(total(saved), 140000);
  }
  assert.deepEqual(parseSupplemental(supplementalDraft(extra)), extra);
  assert.deepEqual(parseSupplemental({ us_stocks_usd: '0' }), { us_stocks_usd: 0 });
  for (const value of ['-1', '1.001', 'NaN', '1e6']) {
    const result = assessDraft(
      { ...draft, supplemental: { us_stocks_usd: value } },
      state.categories,
    );
    assert.equal(result.issues[0].field, 'supplemental-us_stocks_usd');
    assert.equal(result.sum, 140000);
  }
  for (const supplemental of [
    null,
    [],
    { unexpected: 10 },
    { us_stocks_usd: -1 },
    { csi300_cny: 1.5 },
    { csi300_cny: Number.MAX_SAFE_INTEGER + 1 },
  ])
    assert.throws(
      () => validateSnapshot({ ...snapshot, supplemental } as any, state.categories),
      /补充记录/,
    );
});

test('save/edit preserves reference amounts on unrelated imports and allows explicit clearing', () => {
  let saved = mutate(state, 'snapshots', {
    snapshots: [{ ...snapshot, supplemental: extra }],
    replace: true,
  });
  assert.deepEqual(saved.snapshots[0].supplemental, extra);
  saved = mutate(saved, 'snapshots', {
    snapshots: [{ ...snapshot, note: 'import updated' }],
    replace: true,
  });
  assert.deepEqual(saved.snapshots[0].supplemental, extra);
  saved = mutate(saved, 'snapshots', {
    snapshots: [{ ...snapshot, supplemental: {} }],
    replace: true,
  });
  assert.deepEqual(saved.snapshots[0].supplemental, {});
  assert.equal(state.snapshots[0].supplemental, undefined);
});

test('rename retains asset identity and both old/new RMB import headers, but never imports USD as RMB', () => {
  const legacy = {
    ...state,
    categories: state.categories.map((c) => (c.id === 'us_stocks' ? { ...c, name: '美股' } : c)),
  };
  const normalized = normalizeCategoryNames(legacy);
  assert.equal(normalized.categories.find((c) => c.id === 'us_stocks')!.name, '美股（人民币）');
  assert.deepEqual(normalized.snapshots, state.snapshots);
  assert.equal(legacy.categories.find((c) => c.id === 'us_stocks')!.name, '美股');
  for (const header of ['美股', '美股（人民币）']) {
    const d = parseCSV(
      `日期,${header},沪深300,美股（美元）\n2026-11-21,123,456,789`,
      initialCategories,
    ).drafts[0];
    assert.equal(d.values.us_stocks, '123');
    assert.equal(d.supplemental, undefined);
    assert.equal(Object.keys(d.values).length, 14);
  }
  const onlyUsd = parseCSV('日期,美股（美元）\n2026-11-21,789', initialCategories).drafts[0];
  assert.equal(onlyUsd.values.us_stocks, '');
  const box = (text: string, x: number, y: number) => ({
    text,
    x,
    y,
    w: 0.1,
    h: 0.02,
    confidence: 1,
  });
  const ocr = parseOCR(
    [box('美股（美元）', 0.4, 0.1), box('2026-11-21', 0.1, 0.3), box('789', 0.4, 0.3)],
    initialCategories,
  )[0];
  assert.equal(ocr.values.us_stocks, '');
  assert.equal(ocr.supplemental, undefined);
});
