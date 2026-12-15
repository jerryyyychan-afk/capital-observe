import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
});
try {
  const { ActiveAccount } = await vite.ssrLoadModule('/src/ActiveAccount.tsx');
  const { LivingReserve } = await vite.ssrLoadModule('/src/App.tsx');
  const { initialCategories, emptySettings } = await vite.ssrLoadModule('/src/domain.ts');
  const state = {
    categories: initialCategories,
    snapshots: [
      {
        date: '2026-11-14',
        values: { bank: 35000000, housing_fund: 50000000, us_stocks: 10000000 },
        note: '验收样例',
      },
    ],
    settings: [
      { date: '2026-01-01', value: { ...emptySettings(), expense: 12000000, withdrawal: 0.03 } },
    ],
    policies: [],
    reservations: [],
    flows: [],
    reconciliations: [],
  };
  const render = (component, props = state) =>
    renderToStaticMarkup(createElement(component, { state: props }));
  const active = render(ActiveAccount);
  assert.match(active, /交易资本独立性/);
  assert.match(active, /账户价值历史/);
  assert.match(active, /样本不足/);
  assert.doesNotMatch(active, /NaN|Infinity/);
  assert.match(render(LivingReserve), /3\.8 /);
  assert.doesNotMatch(render(LivingReserve), /估算/);
  assert.equal(render(LivingReserve, { ...state, snapshots: [] }), '');
  assert.match(render(LivingReserve, { ...state, settings: [] }), /暂按 12 万元估算/);
  state.settings[0].value.expense = 0;
  assert.match(render(LivingReserve), /待配置/);
  assert.doesNotMatch(render(LivingReserve), /NaN|Infinity/);
  console.log('Active account and living reserve rendering passed.');
} finally {
  await vite.close();
}
