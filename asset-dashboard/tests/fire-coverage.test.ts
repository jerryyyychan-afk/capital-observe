import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  annualExpenseCoverage,
  emptySettings,
  initialCategories,
  type State,
  type Snapshot,
} from '../src/domain.ts';
const snapshot: Snapshot = {
  date: '2026-10-28',
  values: { bank: 100000000, housing_fund: 50000000 },
  note: '',
};
const state = {
  categories: initialCategories,
  settings: [
    { date: '2026-01-01', value: { ...emptySettings(), expense: 12000000, withdrawal: 0.04 } },
  ],
} as State;
test('coverage includes housing fund even when excluded from investable assets', () => {
  assert.equal(state.categories.find((c) => c.id === 'housing_fund')?.fire, false);
  assert.equal(annualExpenseCoverage(state, snapshot), 0.5);
  assert.equal(annualExpenseCoverage(state, { ...snapshot, values: { bank: 100000000 } }), 1 / 3);
});
test('coverage uses snapshot effective settings and is independent of future settings', () => {
  const versioned = {
    ...state,
    settings: [
      ...state.settings,
      { date: '2026-11-01', value: { ...emptySettings(), expense: 12000000, withdrawal: 0.03 } },
    ],
  };
  assert.equal(annualExpenseCoverage(versioned, snapshot), 0.5);
  assert.equal(annualExpenseCoverage(versioned, { ...snapshot, date: '2026-11-01' }), 0.375);
});
test('unconfigured or zero expenses yield unknown; zero assets yield zero coverage', () => {
  assert.equal(annualExpenseCoverage({ ...state, settings: [] }, snapshot), null);
  for (const expense of [null, 0])
    assert.equal(
      annualExpenseCoverage(
        {
          ...state,
          settings: [{ date: '2026-01-01', value: { ...state.settings[0].value, expense } }],
        },
        snapshot,
      ),
      null,
    );
  assert.equal(annualExpenseCoverage(state, { ...snapshot, values: {} }), 0);
});
