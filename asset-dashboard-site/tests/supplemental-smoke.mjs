import assert from 'node:assert/strict';
// Isolated local Worker only; never accept a production origin.
const base = 'http://127.0.0.1:4599';
const auth = { 'oai-authenticated-user-id': 'synthetic-supplement-owner', 'oai-authenticated-user-email': 'owner@example.test' };
const get = async path => {
  const r = await fetch(base + path, { headers: auth });
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
};
const post = async (path, body) => {
  const state = await fetch(base + '/api/state', { headers: auth });
  const r = await fetch(base + '/api/' + path, { method: 'POST', headers: { ...auth, origin: base, 'content-type': 'application/json', 'if-match': state.headers.get('x-capital-revision') }, body: JSON.stringify(body) });
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
};
const mcp = async section => {
  const r = await fetch(base + '/mcp', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'read_capital', arguments: { section } } }) });
  assert.equal(r.status, 200);
  const result = (await r.json()).result;
  assert(!result.isError);
  return JSON.parse(result.content[0].text);
};
const initial = await get('/api/state');
assert.equal(initial.categories.find(c => c.id === 'us_stocks').name, '美股（人民币）');
const snapshot = { date: '2026-11-21', values: Object.fromEntries(initial.categories.map(c => [c.id, 10000])), note: 'Synthetic supplemental QA' };
await post('snapshots', { snapshots: [snapshot], replace: true }); // Both optional amounts omitted; safe to rerun on the isolated fixture.
const summary = (await mcp('summary')).data;
const extra = { csi300_cny: 123456, us_stocks_usd: 987654 };
await post('snapshots', { snapshots: [{ ...snapshot, supplemental: extra }], replace: true });
assert.deepEqual((await get('/api/state')).snapshots.at(-1).supplemental, extra);
assert.deepEqual((await mcp('summary')).data, summary);
const history = await mcp('history');
assert.equal(history.data.categories.find(c => c.id === 'us_stocks').name, '美股（人民币）');
assert.deepEqual(history.data.supplementalFields.map(({ id, currency, includedInTotal }) => ({ id, currency, includedInTotal })), [
  { id: 'csi300_cny', currency: 'CNY', includedInTotal: false },
  { id: 'us_stocks_usd', currency: 'USD', includedInTotal: false },
]);
assert.deepEqual(history.data.snapshots.at(-1).supplemental, extra);
assert.match(history.interpretation, /美分/);
await post('snapshots', { snapshots: [{ ...snapshot, note: 'Import replacement' }], replace: true });
assert.deepEqual((await get('/api/state')).snapshots.at(-1).supplemental, extra);
const backup = (await post('backup', {})).payload;
await post('snapshots', { snapshots: [{ ...snapshot, supplemental: {} }], replace: true });
assert.deepEqual((await get('/api/state')).snapshots.at(-1).supplemental, {});
await post('restore', backup);
assert.deepEqual((await get('/api/state')).snapshots.at(-1).supplemental, extra);
const csv = await (await fetch(base + '/api/export.csv', { headers: auth })).text();
assert.match(csv, /沪深300 \[CNY\]（不计入总资产）/);
assert.match(csv, /美股（美元） \[USD\]（不计入总资产）/);
const parsed = await post('parse-csv', { text: csv });
assert(parsed.drafts.every(d => d.supplemental === undefined));
assert.equal(parsed.drafts.at(-1).values.us_stocks, '100.00');
assert.equal(parsed.drafts.at(-1).reportedTotal, '1400.00');
assert.equal((await fetch(base + '/api/state')).status, 403);
console.log('PASS: optional snapshot fields persisted/cleared/restored; imports preserve them; total/FIRE summary unchanged; USD explicit in MCP/CSV; existing asset renamed without altering balances.');
