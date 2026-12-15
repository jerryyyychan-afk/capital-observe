import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyExecution,
  journalSummary,
  planDueOn,
  recurringCalendarCoverage,
  calendarFor,
  submissionDay,
  localTime,
  productLedger,
  executionSummary,
  moneyInput,
  minor,
  decimal,
  versionAt,
  type Execution,
  type Trade,
} from '../src/execution.ts';
import {
  applyExecution,
  executionAPI,
  reconcileRecurring,
  syncRecurring,
  type Command,
} from '../server/execution-service.ts';
import { ExecutionRepository } from '../server/execution-repository.ts';
import { migrated, sqliteAdapter } from './helpers/execution-db.ts';
import { initialCategories, type State } from '../src/domain.ts';
import { handleMcp } from '../server/mcp.ts';
import { chinaDay, chinaWorkday, CHINA_CALENDARS } from '../src/china-calendar.ts';
const parseResult = (r: Response) => r.json() as Promise<any>;
const now = '2026-11-18T12:00:00Z';
const capital = {
  revision: 1,
  updatedAt: now,
  state: {
    categories: initialCategories,
    snapshots: [
      {
        date: '2026-11-18',
        values: { gold: 700000, bank: 9300000, sector_funds: 100000, dividend_fund: 50000 },
        note: '',
      },
    ],
    policies: [],
    flows: [],
    settings: [],
    reservations: [],
    reconciliations: [],
  } as State,
};
const product = {
  historyComplete: true,
  asset: 'GOLD',
  name: '核验测试黄金产品',
  currency: 'CNY',
  unit: 'gram',
  markets: ['CN'],
  timezone: 'Asia/Shanghai',
  cutoff: '15:00',
  calendarNote: '测试夹具，非真实日历',
};
function apply(s: Execution, action: string, data: any, reason = '测试核验') {
  return applyExecution(s, { action, data, reason }, 'owner@example.test', capital, now);
}
function setup(p: any = {}) {
  return apply(emptyExecution(), 'product', { ...product, ...p });
}
function plan(s: Execution, patch: any = {}) {
  return apply(s, 'plan', {
    productId: s.products[0].id,
    effectiveDate: '2026-10-01',
    startDate: '2026-10-01',
    amountMinor: '25000',
    frequency: 'daily',
    holidayPolicy: 'skip',
    status: 'active',
    exceptions: [],
    ...patch,
  });
}
function cal(s: Execution, scope: string, date: string, status = 'open', extra = {}) {
  return apply(s, 'calendar', { scope, date, status, evidence: '测试公告', ...extra });
}
function buy(s: Execution, patch: any = {}) {
  return apply(s, 'trade', {
    productId: s.products[0].id,
    type: 'buy',
    plannedDate: '2026-11-10',
    requestedMinor: '100000',
    executedMinor: '100000',
    feeMinor: '0',
    quantity: '10',
    nav: '100',
    status: 'confirmed',
    tradeDate: '2026-11-10',
    priceDate: '2026-11-10',
    confirmationDate: '2026-11-11',
    evidence: '测试成交回单',
    ...patch,
  });
}
function req(
  action: Command,
  revision: number,
  key = 'idempotency-test-0001',
  origin = 'https://site.test',
) {
  return new Request('https://site.test/api/config-execution/commands', {
    method: 'POST',
    headers: {
      origin,
      'Content-Type': 'application/json',
      'If-Match': String(revision),
      'Idempotency-Key': key,
    },
    body: JSON.stringify(action),
  });
}
function deps(repo: ExecutionRepository, authorized = true) {
  return {
    authorize: async () => authorized,
    actor: async () => 'owner@example.test',
    repo,
    capital: async () => capital,
  };
}
test('1 daily gold 250 generates only planned/skipped; no fabricated fill or snapshot mutation', () => {
  let s = plan(setup({ markets: [] }));
  s = cal(s, s.products[0].id, '2026-10-01');
  s = cal(s, s.products[0].id, '2026-10-02', 'closed');
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-03' });
  assert.deepEqual(
    s.trades.map((t) => t.status),
    ['planned', 'skipped', 'planned'],
  );
  assert.equal(s.trades[2].calendarStatus, 'unknown');
  assert(s.trades.every((t) => t.executedMinor === null));
  assert.equal(productLedger(s, s.products[0]).buyMinor, '0');
});
test('2 China holiday, makeup Saturday, US closure and product suspension have verified priority', () => {
  let s = setup({ markets: ['CN', 'US'] });
  const p = s.products[0];
  assert.equal(calendarFor(p, '2026-10-10', []).status, 'closed');
  assert.equal(calendarFor(p, '2026-10-09', []).status, 'unknown');
  s = cal(s, 'CN', '2026-10-01', 'closed');
  s = cal(s, 'US', '2026-10-01');
  assert.equal(calendarFor(p, '2026-10-01', s.calendars).status, 'closed');
  s = cal(s, 'CN', '2026-11-12');
  s = cal(s, 'US', '2026-11-12', 'closed');
  assert.equal(calendarFor(p, '2026-11-12', s.calendars).status, 'closed');
  s = cal(s, p.id, '2026-11-12', 'open');
  assert.equal(calendarFor(p, '2026-11-12', s.calendars).status, 'open');
  s = cal(s, p.id, '2026-11-12', 'closed');
  assert.equal(calendarFor(p, '2026-11-12', s.calendars).status, 'closed');
});
test('2 DST and product special cutoff use IANA timezone; date remains distinct from NAV date', () => {
  let s = setup({ timezone: 'America/New_York', cutoff: '16:00' });
  const p = s.products[0];
  assert.equal(localTime('2026-03-06T20:30:00Z', p.timezone).time, '15:30');
  assert.equal(localTime('2026-03-09T20:30:00Z', p.timezone).time, '16:30');
  assert.equal(submissionDay(p, '2026-03-06T20:30:00Z', []).afterCutoff, false);
  assert.equal(submissionDay(p, '2026-03-09T20:30:00Z', []).date, '2026-03-10');
  s = cal(s, p.id, '2026-03-06', 'open', { cutoff: '14:00' });
  assert.equal(submissionDay(p, '2026-03-06T20:30:00Z', s.calendars).afterCutoff, true);
});
test('2 holiday roll deduplicates a shared next open day, unknown intervening day is unresolved', () => {
  let s = plan(setup(), { holidayPolicy: 'roll' });
  const p = s.products[0];
  s = cal(s, p.id, '2026-10-01', 'closed');
  s = cal(s, p.id, '2026-10-02', 'closed');
  s = cal(s, p.id, '2026-10-03');
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-03' });
  assert.equal(
    s.trades.filter((t) => t.status === 'planned' && t.scheduledDate === '2026-10-03').length,
    1,
  );
  assert.equal(s.trades.filter((t) => t.status === 'skipped').length, 2);
  let unknown = plan(setup(), { holidayPolicy: 'roll' });
  unknown = cal(unknown, unknown.products[0].id, '2026-10-01', 'closed');
  unknown = apply(unknown, 'generate', { from: '2026-10-01', to: '2026-10-01' });
  assert.equal(unknown.trades[0].scheduledDate, '2026-10-01');
  assert.match(unknown.trades[0].note, /待核验/);
});
test('3 manual zero/1200/skip overrides survive rerun and version changes', () => {
  let s = plan(setup());
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-03' });
  for (const [i, amount] of ['0', '120000', '25000'].entries())
    s = apply(s, 'trade', {
      id: s.trades[i].id,
      requestedMinor: amount,
      status: i === 2 ? 'skipped' : 'planned',
    });
  s = apply(s, 'plan', { id: s.plans[0].id, effectiveDate: '2026-10-01', amountMinor: '30000' });
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-03' });
  assert.equal(s.trades.length, 3);
  assert.deepEqual(
    s.trades.map((t) => t.requestedMinor),
    ['0', '120000', '25000'],
  );
  assert(s.trades.every((t) => t.manualOverride));
  assert.equal(s.trades[2].status, 'skipped');
});
test('plan pause/resume versions effective same day, permanent stop and historical backfill', () => {
  let s = plan(setup());
  s = apply(s, 'plan', { id: s.plans[0].id, effectiveDate: '2026-10-02', status: 'paused' });
  s = apply(s, 'plan', { id: s.plans[0].id, effectiveDate: '2026-10-03', status: 'active' });
  s = apply(s, 'plan', { id: s.plans[0].id, effectiveDate: '2026-10-04', status: 'stopped' });
  assert.equal(versionAt(s, s.plans[0].id, '2026-10-02')?.status, 'paused');
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-05' });
  assert.deepEqual(
    s.trades.map((t) => t.plannedDate),
    ['2026-10-01', '2026-10-03'],
  );
  assert.throws(
    () => apply(s, 'plan', { id: s.plans[0].id, effectiveDate: '2026-10-05', status: 'active' }),
    /永久停止/,
  );
});
test('4 USD1000 pending has no cost, confirmed cash-only keeps quantity/cost unknown', () => {
  let s = setup({ asset: 'SP500', currency: 'USD', unit: 'share', markets: ['CN', 'US'] });
  s = apply(s, 'trade', {
    productId: s.products[0].id,
    type: 'buy',
    plannedDate: '2026-11-10',
    requestedMinor: '100000',
    submittedAt: '2026-11-10T10:00:00+08:00',
    status: 'pending',
  });
  let l = productLedger(s, s.products[0]);
  assert.equal(l.costMinor, null);
  assert.equal(l.buyMinor, '0');
  s = apply(s, 'trade', {
    id: s.trades[0].id,
    status: 'confirmed',
    tradeDate: '2026-11-11',
    priceDate: '2026-11-10',
    confirmationDate: '2026-11-12',
    executedMinor: '100000',
    feeMinor: '0',
    evidence: '真实确认单',
  });
  l = productLedger(s, s.products[0]);
  assert.equal(l.costMinor, null);
  assert.equal(l.buyMinor, '100000');
  assert.equal(executionSummary(s, capital, '2026-11-18').assets[0].remainingBudgetMinor, null);
  s = apply(s, 'trade', { id: s.trades[0].id, quantity: '10', nav: '100', fxCny: '7.2' });
  l = productLedger(s, s.products[0]);
  assert.equal(l.costMinor, '100000');
  assert.equal(
    executionSummary(s, capital, '2026-11-18').assets[0].remainingBudgetMinor,
    '280000',
  );
});
test('5 partial redemption separates principal, realized P&L, remaining basis and net cash', () => {
  let s = buy(setup());
  s = buy(s, {
    type: 'sell',
    plannedDate: '2026-11-12',
    tradeDate: '2026-11-12',
    priceDate: '2026-11-12',
    confirmationDate: '2026-11-13',
    requestedMinor: '48000',
    executedMinor: '48000',
    feeMinor: '100',
    quantity: '4',
    nav: '120',
  });
  const l = productLedger(s, s.products[0]);
  assert.equal(l.quantity, '6.00000000');
  assert.equal(l.costMinor, '60000');
  assert.equal(l.recoveredPrincipalMinor, '40000');
  assert.equal(l.realizedMinor, '7900');
  assert.equal(l.netCashMinor, '52100');
});
test('5 missing opening holdings and oversell never invent basis or profits', () => {
  const s = buy(setup(), { type: 'sell' });
  const l = productLedger(s, s.products[0]);
  assert.equal(l.realizedMinor, null);
  assert.equal(l.costMinor, null);
  assert.equal(l.quantity, null);
});
test('6 reconciliation never adds trades to authoritative snapshot or maps CSI300 to dividend', () => {
  let s = buy(setup());
  const before = JSON.stringify(capital);
  s = apply(s, 'link', {
    productId: s.products[0].id,
    snapshotDate: '2026-11-18',
    categoryId: 'gold',
    marketValueMinor: '700000',
    tradeIds: [s.trades[0].id],
  });
  const result = executionSummary(s, capital, '2026-11-18');
  assert.equal(result.totalAssetsCnyMinor, '10150000');
  assert.equal(result.reconciliation[0].differenceMinor, '0');
  assert.equal(JSON.stringify(capital), before);
  assert.equal(result.assets[2].marketValueCnyMinor, null);
  assert.equal(
    executionSummary(s, { ...capital, revision: 2 }, '2026-11-18').reconciliation[0].stale,
    true,
  );
  let c = buy(setup({ asset: 'CSI300', unit: 'share' }));
  assert.throws(
    () =>
      apply(c, 'link', {
        productId: c.products[0].id,
        snapshotDate: '2026-11-18',
        categoryId: 'dividend_fund',
        marketValueMinor: '50000',
        tradeIds: [c.trades[0].id],
      }),
    /红利/,
  );
});
test('7 7% reminder uses snapshot and watch prices do not execute trades or pause plans', () => {
  const s = plan(setup());
  const c = structuredClone(capital);
  c.state.snapshots[0].values = { gold: 700000, bank: 9300000 };
  const before = JSON.stringify(s),
    summary = executionSummary(s, c, '2026-11-18');
  assert.equal(summary.goldStopReminder, true);
  assert(summary.planning.watchPricesUsdPerOz.includes('2000'));
  assert.equal(JSON.stringify(s), before);
  assert.equal(s.trades.length, 0);
  assert.equal(s.versions[0].status, 'active');
});
test('confirmed corrections retain old/new values, actor, time and mandatory reason', () => {
  const s = buy(setup());
  assert.throws(() => apply(s, 'trade', { id: s.trades[0].id, status: 'cancelled' }, ''), /文本/);
  const after = apply(s, 'trade', { id: s.trades[0].id, status: 'cancelled' }, '银行撤单凭证核验');
  const a = after.audits.at(-1)!;
  assert.equal((a.before as any).status, 'confirmed');
  assert.equal((a.after as any).status, 'cancelled');
  assert.equal(a.actor, 'owner@example.test');
  assert.equal(a.createdAt, now);
  assert.equal(s.trades[0].status, 'confirmed');
});
test('integer/decimal validation rejects float money, exponent, excess precision and missing fill evidence', () => {
  assert.equal(moneyInput('0.29'), '29');
  for (const v of [0.1, '1.1', '1e5', '-1']) assert.throws(() => minor(v));
  assert.throws(() => decimal('1.000000001'));
  const s = setup();
  assert.throws(() => buy(s, { evidence: '' }), /凭证/);
  assert.throws(() => buy(s, { nav: '101' }), /不一致/);
  assert.throws(
    () =>
      buy(s, { tradeDate: '2027-01-01', priceDate: '2027-01-01', confirmationDate: '2027-01-01' }),
    /未来/,
  );
  assert.throws(() => setup({ asset: 'NVDA' }), /选项/);
  assert.throws(() => setup({ asset: 'CSI300', name: '中证红利' }), /红利/);
});
test('8 authenticated API persistence, receipt replay, revision conflict, immutable audit and refresh visibility', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db)),
    d = deps(repo);
  const command = { action: 'product', data: product, reason: '注册真实产品' };
  let r = await executionAPI(req(command, 0), 'commands', d);
  assert.equal(r.status, 200);
  r = await executionAPI(req(command, 0), 'commands', d);
  assert.equal((await parseResult(r)).replayed, true);
  assert.equal((await repo.load()).products.length, 1);
  assert.equal((await repo.load()).audits.length, 1);
  r = await executionAPI(req({ ...command, reason: '不同内容' }, 0), 'commands', d);
  assert.equal(r.status, 409);
  r = await executionAPI(req(command, 0, 'idempotency-test-0002'), 'commands', d);
  assert.equal(r.status, 409);
  r = await executionAPI(
    new Request('https://site.test/api/config-execution/summary'),
    'summary',
    d,
  );
  assert.equal(r.status, 200);
  assert.deepEqual((await parseResult(r)).days, []);
  db.close();
});
test('8 unauthenticated read/export/write and cross-origin writes fail closed before reading DB', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  for (const path of ['state', 'summary', 'plans', 'transactions', 'export.csv', 'export.json'])
    assert.equal(
      (await executionAPI(new Request('https://site.test/' + path), path, deps(repo, false)))
        .status,
      403,
    );
  const c = { action: 'product', data: product, reason: '登记' };
  assert.equal((await executionAPI(req(c, 0), 'commands', deps(repo, false))).status, 403);
  assert.equal(
    (
      await executionAPI(
        req(c, 0, 'idempotency-test-0001', 'https://evil.test'),
        'commands',
        deps(repo),
      )
    ).status,
    403,
  );
  assert.equal((await repo.load()).revision, 0);
  db.close();
});
test('8 concurrent revisions and duplicate events roll back projections, receipts and audit atomically', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const before = emptyExecution(),
    after = setup();
  await repo.commit(before, after, 'key-a', 'hash-a');
  await assert.rejects(() => repo.commit(before, setup({ name: 'competitor' }), 'key-b', 'hash-b'));
  assert.equal((await repo.load()).products.length, 1);
  assert.equal(await repo.receipt('key-b'), null);
  let s = plan(await repo.load());
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-01' });
  s.revision = 2;
  await repo.commit(await repo.load(), s, 'key-c', 'hash-c');
  const bad = structuredClone(s);
  bad.revision = 3;
  bad.trades.push({ ...bad.trades[0], id: 'duplicate' });
  await assert.rejects(() => repo.commit(s, bad, 'key-d', 'hash-d'));
  assert.equal(await repo.receipt('key-d'), null);
  assert.equal((await repo.load()).revision, 2);
  db.close();
});
test('8 bulk confirmation is all-or-nothing, failure feedback persists no partial batch', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  let s = plan(setup());
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-02' });
  s.revision = 1;
  await repo.commit(emptyExecution(), s, 'seed', 'hash');
  const records = s.trades.map((t, i) => ({
    id: t.id,
    tradeDate: t.plannedDate,
    priceDate: t.plannedDate,
    confirmationDate: '2026-10-03',
    executedMinor: '25000',
    feeMinor: '0',
    evidence: i ? '' : 'receipt',
  }));
  const r = await executionAPI(
    req({ action: 'batch-confirm', data: { records }, reason: '核对' }, 1),
    'commands',
    deps(repo),
  );
  assert.equal(r.status, 422);
  assert((await repo.load()).trades.every((t) => t.status === 'planned'));
  db.close();
});
test('8 MCP execution read uses same persisted summary; failure marked unsynced, all tools read-only', async () => {
  const make = () =>
    new Request('https://site.test/mcp', {
      method: 'POST',
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'read_config_execution', arguments: {} },
      }),
    });
  const s = buy(setup());
  let r = await handleMcp(make(), {
    authorize: async () => true,
    read: async () => capital,
    summary: () => null,
    execution: async () => executionSummary(s, capital, '2026-11-18'),
  });
  assert.equal(
    (await parseResult(r)).result.structuredContent.assets[3].products[0].buyMinor,
    '100000',
  );
  r = await handleMcp(make(), {
    authorize: async () => true,
    read: async () => capital,
    summary: () => null,
  });
  assert.match((await parseResult(r)).result.content[0].text, /执行记录未同步/);
});
test('9 migration and code rollback preserve capital, JSON backup audit/versions and CSV escaping', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  db.prepare('INSERT INTO capital VALUES(1,?,?,?)').run(JSON.stringify(capital.state), now, 1);
  const s = buy(setup({ name: '=HYPERLINK(test)' }), { note: '=CMD()' });
  s.revision = 1;
  await repo.commit(emptyExecution(), s, 'key', 'hash');
  assert.equal(
    JSON.parse(String(db.prepare('SELECT payload FROM capital WHERE id=1').get()!.payload))
      .snapshots[0].values.gold,
    700000,
  );
  const csv = await executionAPI(
    new Request('https://site.test/export.csv'),
    'export.csv',
    deps(repo),
  );
  assert.match(await csv.text(), /'=CMD\(\)/);
  const json = await executionAPI(
    new Request('https://site.test/export.json'),
    'export.json',
    deps(repo),
  );
  const backup = await parseResult(json);
  assert.equal(backup.audits.length, 2);
  assert.equal(backup.trades.length, 1);
  assert.equal(backup.products.length, 1);
  const restored = new ExecutionRepository(sqliteAdapter(db));
  assert.equal((await restored.load()).trades.length, 1);
  db.close();
});

test('manual override before generation occupies stable plan/date key', () => {
  let s = plan(setup());
  s = apply(s, 'trade', {
    productId: s.products[0].id,
    planId: s.plans[0].id,
    plannedDate: '2026-10-01',
    type: 'dca',
    requestedMinor: '120000',
    status: 'planned',
  });
  s = apply(s, 'generate', { from: '2026-10-01', to: '2026-10-01' });
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].requestedMinor, '120000');
  s = apply(s, 'trade', {
    productId: s.products[0].id,
    planId: s.plans[0].id,
    plannedDate: '2026-10-01',
    type: 'dca',
    requestedMinor: '0',
    status: 'skipped',
  });
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].status, 'skipped');
});
test('unverified complete history and ambiguous intraday buys/sells leave costs unknown', () => {
  let s = buy(setup({ historyComplete: false }));
  assert.equal(productLedger(s, s.products[0]).costMinor, null);
  s = buy(setup());
  s = buy(s, { type: 'sell', executedMinor: '10000', requestedMinor: '10000', quantity: '1' });
  assert.equal(productLedger(s, s.products[0]).realizedMinor, null);
});

test('first entry atomically creates a real product and unconfirmed trade with unknown calendar', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const d = deps(repo);
  const command = {
    action: 'quick-trade',
    reason: '手动记录',
    data: {
      product: { ...product, cutoff: '', markets: [], historyComplete: false },
      trade: { type: 'dca', plannedDate: '2026-11-18', requestedMinor: '25000', status: 'planned' },
    },
  };
  let r = await executionAPI(req(command, 0), 'commands', d);
  assert.equal(r.status, 200);
  let s = await repo.load();
  assert.equal(s.products.length, 1);
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].productId, s.products[0].id);
  assert.equal(s.trades[0].status, 'planned');
  assert.equal(s.trades[0].calendarStatus, 'unknown');
  assert.equal(s.revision, 1);
  assert.equal(s.audits.length, 2);
  assert.equal(submissionDay(s.products[0], '2026-11-18T14:00:00+08:00', []).afterCutoff, false);
  r = await executionAPI(req(command, 0), 'commands', d);
  assert.equal((await parseResult(r)).replayed, true);
  s = await repo.load();
  assert.equal(s.products.length, 1);
  assert.equal(s.trades.length, 1);
  db.close();
});
test('invalid first trade leaves neither product nor trade and cannot edit an existing product', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const c = {
    action: 'quick-trade',
    reason: '手动记录',
    data: {
      product: { ...product, cutoff: '' },
      trade: { type: 'dca', plannedDate: '2026-11-18', requestedMinor: 'bad', status: 'planned' },
    },
  };
  let r = await executionAPI(req(c, 0), 'commands', deps(repo));
  assert.equal(r.status, 422);
  assert.equal((await repo.load()).products.length, 0);
  assert.equal((await repo.load()).audits.length, 0);
  assert.throws(
    () =>
      apply(emptyExecution(), 'quick-trade', {
        product: { ...product, id: 'existing' },
        trade: {},
      }),
    /参数/,
  );
  db.close();
});

test('four category accounts persist CNY cash records without names, units or conversion', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const d = deps(repo);
  for (const [i, asset] of ['SP500', 'NASDAQ100', 'GOLD', 'CSI300'].entries()) {
    const command = {
      action: 'category-trade',
      reason: '按分类记账',
      data: {
        asset,
        type: 'buy',
        plannedDate: '2026-11-18',
        requestedMinor: '123456',
        status: 'planned',
      },
    };
    const response = await executionAPI(req(command, i, `category-record-${asset}`), 'commands', d);
    assert.equal(response.status, 200);
    const replay = await executionAPI(req(command, i, `category-record-${asset}`), 'commands', d);
    assert.equal((await parseResult(replay)).replayed, true);
  }
  let s = await repo.load();
  assert.equal(s.products.length, 4);
  assert.equal(s.trades.length, 4);
  assert.ok(
    s.products.every(
      (p) => p.recordingMode === 'category' && p.unit === 'cash' && p.currency === 'CNY',
    ),
  );
  assert.ok(
    s.trades.every(
      (t) =>
        t.currency === 'CNY' &&
        t.requestedMinor === '123456' &&
        t.quantity === null &&
        t.fxCny === null,
    ),
  );
  s = apply(s, 'category-trade', {
    asset: 'SP500',
    type: 'buy',
    plannedDate: '2026-11-18',
    requestedMinor: '20000',
    status: 'planned',
  });
  assert.equal(s.products.length, 4);
  const first = s.trades[0];
  s = apply(s, 'category-trade', {
    ...first,
    status: 'confirmed',
    executedMinor: '123456',
    feeMinor: '0',
    tradeDate: '2026-11-18',
    priceDate: '2026-11-18',
    confirmationDate: '2026-11-18',
    evidence: '用户核对人民币金额',
  });
  assert.equal(
    executionSummary(s, capital, '2026-11-18').assets.find((a) => a.asset === 'SP500')!
      .netCashCnyMinor,
    '123456',
  );
  assert.equal(productLedger(s, s.products[0]).costMinor, null);
  assert.equal(s.trades.length, 5);
  db.close();
});

test('category command rejects foreign currencies, units, wrong categories and invalid writes atomically', async () => {
  const base = {
    asset: 'SP500',
    type: 'buy',
    plannedDate: '2026-11-18',
    requestedMinor: '10000',
    status: 'planned',
  };
  for (const patch of [
    { currency: 'USD' },
    { fxCny: '7' },
    { quantity: '1' },
    { nav: '10' },
    { asset: 'UNKNOWN_ASSET' },
    { productId: 'external' },
  ]) {
    assert.throws(() => apply(emptyExecution(), 'category-trade', { ...base, ...patch }));
  }
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const response = await executionAPI(
    req({ action: 'category-trade', data: { ...base, requestedMinor: 'bad' }, reason: '测试' }, 0),
    'commands',
    deps(repo),
  );
  assert.equal(response.status, 422);
  assert.equal((await repo.load()).products.length, 0);
  assert.equal((await repo.load()).audits.length, 0);
  let s = apply(emptyExecution(), 'category-trade', base);
  assert.throws(
    () => apply(s, 'category-trade', { ...base, id: s.trades[0].id, asset: 'GOLD' }),
    /不能更换/,
  );
  assert.throws(() => apply(s, 'product', { id: s.products[0].id, currency: 'USD' }), /固定分类/);
  db.close();
});

test('plans and calendar use the same category account without prior product setup', () => {
  let s = apply(emptyExecution(), 'category-plan', {
    asset: 'GOLD',
    effectiveDate: '2026-11-18',
    startDate: '2026-11-18',
    amountMinor: '25000',
    frequency: 'daily',
    holidayPolicy: 'skip',
    status: 'active',
    exceptions: [],
  });
  s = apply(s, 'category-calendar', {
    asset: 'GOLD',
    date: '2026-11-18',
    status: 'open',
    evidence: '用户核验',
    reason: '正常安排',
  });
  s = apply(s, 'generate', { from: '2026-11-18', to: '2026-11-18' });
  assert.equal(s.products.length, 1);
  assert.equal(s.trades[0].currency, 'CNY');
  assert.equal(s.trades[0].requestedMinor, '25000');
  s = apply(s, 'category-plan', {
    asset: 'GOLD',
    id: s.plans[0].id,
    effectiveDate: '2026-11-18',
    amountMinor: '30000',
  });
  assert.equal(s.versions.length, 2);
  assert.equal(s.products.length, 1);
  const legacy = buy(setup({ currency: 'USD' }));
  const next = apply(legacy, 'category-trade', {
    asset: 'GOLD',
    type: 'dca',
    plannedDate: '2026-11-18',
    requestedMinor: '25000',
    status: 'planned',
  });
  assert.deepEqual(next.trades[0], legacy.trades[0]);
  assert.equal(next.products.length, 2);
});

test('simple journal saves and edits actual buys/sells without broker metadata or asset state', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const d = {
    ...deps(repo),
    capital: async () => {
      throw Error('must never read actual assets');
    },
  };
  const command = {
    action: 'record',
    reason: '记录买卖',
    data: { asset: 'GOLD', side: 'buy', date: '2026-11-18', amountMinor: '195000' },
  };
  let r = await executionAPI(req(command, 0), 'commands', d);
  assert.equal(r.status, 200);
  assert.equal(
    (await parseResult(await executionAPI(req(command, 0), 'commands', d))).replayed,
    true,
  );
  let s = await repo.load(),
    t = s.trades[0];
  assert.equal(t.status, 'recorded');
  assert.equal(t.executedMinor, '195000');
  for (const field of [
    'submittedAt',
    'priceDate',
    'confirmationDate',
    'feeMinor',
    'quantity',
    'nav',
    'fxCny',
  ] as const)
    assert.equal(t[field], null);
  assert.equal(t.evidence, '');
  s = apply(s, 'record', { ...command.data, id: t.id, amountMinor: '200000' });
  s = apply(s, 'record', { ...command.data, side: 'sell', amountMinor: '50000' });
  s = apply(s, 'record', { asset: 'SP500', side: 'buy', date: '2026-11-17', amountMinor: '10000' });
  const summary = journalSummary(s);
  assert.deepEqual(
    summary.days.map((d) => d.date),
    ['2026-11-18', '2026-11-17'],
  );
  assert.equal(summary.days[0].buyMinor, '200000');
  assert.equal(summary.days[0].sellMinor, '50000');
  assert.equal(summary.days[0].netMinor, '150000');
  assert.equal(summary.days[0].entries.length, 2);
  s = apply(s, 'delete-record', { id: t.id });
  assert.equal(journalSummary(s).days[0].buyMinor, '0');
  assert.equal(
    s.audits.at(-1)!.before && (s.audits.at(-1)!.before as Trade).executedMinor,
    '200000',
  );
  r = await executionAPI(
    new Request('https://site.test/api/config-execution/summary'),
    'summary',
    d,
  );
  assert.equal(r.status, 200);
  const read = await parseResult(r);
  assert.equal(read.days[0].buyMinor, '195000');
  assert.equal('totalAssetsCnyMinor' in read, false);
  assert.equal('reconciliation' in read, false);
  assert.throws(() => apply(s, 'record', { ...command.data, date: '2026-11-19' }), /不能晚于/);
  assert.throws(() => apply(s, 'record', { ...command.data, amountMinor: '0' }));
  db.close();
});

test('simple plans support create/edit/pause/resume/end and deduplicated daily buy entries', () => {
  let s = apply(emptyExecution(), 'simple-plan', {
    asset: 'GOLD',
    startDate: '2026-11-16',
    amountMinor: '25000',
    frequency: 'weekdays',
  });
  const pid = s.plans[0].id;
  assert.equal(s.trades.length, 0);
  assert.equal(planDueOn(s, pid, '2026-11-18'), true);
  assert.equal(planDueOn(s, pid, '2026-11-21'), false);
  s = apply(s, 'simple-plan', { id: pid, amountMinor: '30000', endDate: '2026-12-01' });
  s = apply(s, 'simple-plan', { id: pid, endDate: null });
  assert.equal(s.versions.at(-1)!.endDate, null);
  const entry = {
    asset: 'GOLD',
    side: 'buy',
    date: '2026-11-18',
    amountMinor: '30000',
    planId: pid,
  };
  s = apply(s, 'record', entry);
  assert.throws(() => apply(s, 'record', entry), /已记录/);
  assert.equal(journalSummary(s).days[0].buyMinor, '30000');
  const tid = s.trades[0].id;
  s = apply(s, 'delete-record', { id: tid });
  s = apply(s, 'record', entry);
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].id, tid);
  s = apply(s, 'simple-plan', { id: pid, status: 'paused' });
  assert.equal(planDueOn(s, pid, '2026-11-18'), false);
  assert.equal(planDueOn(s, pid, '2026-11-17'), true);
  s = apply(s, 'simple-plan', { id: pid, status: 'active' });
  assert.equal(planDueOn(s, pid, '2026-11-18'), true);
  s = apply(s, 'simple-plan', { id: pid, status: 'stopped' });
  assert.equal(planDueOn(s, pid, '2026-11-18'), false);
  assert.equal(journalSummary(s).days[0].buyMinor, '30000');
  assert.throws(() => apply(s, 'simple-plan', { id: pid, status: 'active' }), /永久停止/);
});

test('journal does not silently count old drafts, scheduled events or foreign currency as CNY', () => {
  let s = apply(emptyExecution(), 'category-trade', {
    asset: 'GOLD',
    type: 'buy',
    plannedDate: '2026-11-18',
    requestedMinor: '10000',
    status: 'planned',
  });
  assert.equal(journalSummary(s).days[0].buyMinor, '0');
  assert.equal(journalSummary(s).days[0].uncounted, 1);
  const old = s.trades[0];
  s = apply(s, 'record', {
    id: old.id,
    asset: 'GOLD',
    side: 'buy',
    date: '2026-11-18',
    amountMinor: '10000',
  });
  assert.equal(s.trades.length, 1);
  assert.equal(journalSummary(s).days[0].buyMinor, '10000');
  const legacy = buy(setup({ currency: 'USD' }));
  assert.equal(journalSummary(legacy).days[0].buyMinor, '0');
  assert.equal(journalSummary(legacy).days[0].uncounted, 1);
});

test('automatic plans backfill due dates using each historical version and never touch assets', () => {
  let s = apply(emptyExecution(), 'simple-plan', {
    asset: 'GOLD',
    startDate: '2026-11-16',
    amountMinor: '25000',
    frequency: 'weekdays',
  });
  s = reconcileRecurring(s, now);
  assert.equal(s.trades.length, 3);
  assert(
    s.trades.every(
      (t) => t.status === 'recorded' && !t.manualOverride && t.executedMinor === '25000',
    ),
  );
  assert.equal(reconcileRecurring(s, now), s);
  const pid = s.plans[0].id;
  const at = (state: Execution, day: string, data: any) =>
    applyExecution(
      state,
      { action: 'simple-plan', data: { id: pid, ...data }, reason: '修改计划' },
      'owner',
      null,
      day + 'T12:00:00Z',
    );
  s = at(s, '2026-11-19', { amountMinor: '30000' });
  s = at(s, '2026-11-20', { status: 'paused' });
  s = at(s, '2026-11-23', { status: 'active' });
  s = reconcileRecurring(s, '2026-11-24T12:00:00Z');
  assert.deepEqual(
    s.trades.map((t) => t.plannedDate),
    ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-23', '2026-11-24'],
  );
  assert.equal(s.trades.find((t) => t.plannedDate === '2026-11-19')!.executedMinor, '30000');
  s = at(s, '2026-11-25', { status: 'stopped' });
  s = reconcileRecurring(s, '2026-11-30T12:00:00Z');
  assert.equal(s.trades.length, 6);
});

test('existing plans enroll only from today, including old CNY product plans; stopped plans stay untouched', () => {
  let s = plan(setup(), { startDate: '2026-10-01' });
  s = reconcileRecurring(s, now);
  assert.equal(s.plans[0].autoRecordFrom, '2026-11-18');
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].plannedDate, '2026-11-18');
  s = apply(s, 'simple-plan', { id: s.plans[0].id, status: 'paused' });
  assert.equal(s.versions.at(-1)!.status, 'paused');
  let stopped = plan(setup());
  stopped = apply(stopped, 'plan', {
    id: stopped.plans[0].id,
    effectiveDate: '2026-11-18',
    status: 'stopped',
  });
  assert.equal(reconcileRecurring(stopped, now), stopped);
  const foreign = plan(setup({ currency: 'USD' }));
  assert.equal(reconcileRecurring(foreign, now), foreign);
});

test('auto records preserve manual corrections/deletions and reuse matching existing buys exactly once', () => {
  let s = apply(emptyExecution(), 'record', {
    asset: 'GOLD',
    side: 'buy',
    date: '2026-11-18',
    amountMinor: '25000',
  });
  const existing = s.trades[0].id;
  s = apply(s, 'simple-plan', {
    asset: 'GOLD',
    startDate: '2026-11-18',
    amountMinor: '25000',
    frequency: 'daily',
  });
  s = reconcileRecurring(s, now);
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].id, existing);
  assert(s.trades[0].manualOverride);
  assert(s.trades[0].planId);
  s = apply(s, 'record', {
    id: existing,
    asset: 'GOLD',
    side: 'buy',
    date: '2026-11-18',
    amountMinor: '195000',
  });
  assert.equal(reconcileRecurring(s, now), s);
  assert.equal(s.trades[0].executedMinor, '195000');
  s = apply(s, 'delete-record', { id: existing });
  assert.equal(reconcileRecurring(s, now), s);
  s = reconcileRecurring(s, '2026-11-19T12:00:00Z');
  assert.equal(s.trades.length, 2);
  assert.equal(s.trades[0].status, 'cancelled');
  assert.equal(s.trades[1].executedMinor, '25000');
});

test('daily weekly monthly schedules and end dates automatically produce only due dates', () => {
  let s = apply(emptyExecution(), 'simple-plan', {
    asset: 'SP500',
    startDate: '2026-11-14',
    endDate: '2026-11-16',
    amountMinor: '1000',
    frequency: 'daily',
  });
  s = reconcileRecurring(s, now);
  assert.equal(s.trades.length, 3);
  let weekly = apply(emptyExecution(), 'simple-plan', {
    asset: 'NASDAQ100',
    startDate: '2026-11-04',
    amountMinor: '1000',
    frequency: 'weekly',
  });
  weekly = reconcileRecurring(weekly, now);
  assert.deepEqual(
    weekly.trades.map((t) => t.plannedDate),
    ['2026-11-04', '2026-11-11', '2026-11-18'],
  );
  let monthly = apply(emptyExecution(), 'simple-plan', {
    asset: 'CSI300',
    startDate: '2026-08-31',
    amountMinor: '1000',
    frequency: 'monthly',
  });
  monthly = reconcileRecurring(monthly, now);
  assert.deepEqual(
    monthly.trades.map((t) => t.plannedDate),
    ['2026-08-31'],
  );
});

test('official China calendars distinguish holidays, makeup workdays, weekends and unknown years', () => {
  assert.equal(chinaDay('2026-02-16'), 'holiday');
  assert.equal(chinaDay('2026-02-14'), 'makeup');
  assert.equal(chinaDay('2026-02-28'), 'makeup');
  assert.equal(chinaDay('2026-02-24'), 'workday');
  assert.equal(chinaDay('2026-03-01'), 'weekend');
  assert.equal(chinaDay('2028-02-01'), 'unknown');
  assert.equal(chinaDay('2026-02-30'), 'unknown');
  assert.equal(chinaWorkday('2026-02-14'), true);
  assert.equal(chinaWorkday('2026-02-14', false), false);
  for (const [year, c] of Object.entries(CHINA_CALENDARS)) {
    for (const [from, to] of c.holidays) {
      for (let t = Date.parse(`${year}-${from}`); t <= Date.parse(`${year}-${to}`); t += 86400000)
        assert.equal(chinaWorkday(new Date(t).toISOString().slice(0, 10)), false);
    }
    for (const d of c.workdays) {
      assert.equal(chinaDay(`${year}-${d}`), 'makeup');
      assert.equal(chinaWorkday(`${year}-${d}`, false), false);
    }
  }
});

function holidayPlan(
  frequency: string,
  startDate = '2026-09-30',
  endDate: string | null = '2026-10-10',
) {
  return apply(emptyExecution(), 'simple-plan', {
    asset: 'GOLD',
    startDate,
    endDate,
    amountMinor: '25000',
    frequency,
  });
}

test('automatic domestic workday plans skip the whole National Day holiday without catch-up debits', () => {
  const s = reconcileRecurring(holidayPlan('weekdays'), now);
  assert.deepEqual(
    s.trades.map((t) => t.plannedDate),
    ['2026-09-30', '2026-10-08', '2026-10-09', '2026-10-10'],
  );
  assert(s.trades.every((t) => t.executedMinor === '25000'));
  assert.equal(reconcileRecurring(s, now), s);
  const summary = journalSummary(s);
  assert.equal(summary.calendar.availableThrough, '2027-12-31');
  assert.equal(summary.plans[0].frequencyLabel, '国内工作日（含调休）');
});

test('legacy trading plans skip both holidays and makeup weekends and retain their frequency on edits', () => {
  let s = holidayPlan('trading');
  s = apply(s, 'simple-plan', { id: s.plans[0].id, amountMinor: '30000' });
  assert.equal(s.versions.at(-1)!.frequency, 'trading');
  s = reconcileRecurring(s, now);
  assert.deepEqual(
    s.trades.map((t) => t.plannedDate),
    ['2026-09-30', '2026-10-08', '2026-10-09'],
  );
});

test('2027 spring holiday skips nine days and includes the official Sunday makeup day', () => {
  const s = reconcileRecurring(
    holidayPlan('weekdays', '2027-02-04', '2027-02-15'),
    '2027-02-15T12:00:00Z',
  );
  assert.deepEqual(
    s.trades.map((t) => t.plannedDate),
    ['2027-02-04', '2027-02-14', '2027-02-15'],
  );
  const trading = reconcileRecurring(
    holidayPlan('trading', '2027-02-04', '2027-02-15'),
    '2027-02-15T12:00:00Z',
  );
  assert.deepEqual(
    trading.trades.map((t) => t.plannedDate),
    ['2027-02-04', '2027-02-15'],
  );
});

test('weekly/monthly skip domestic rest days while explicit everyday plans include them', () => {
  const weekly = reconcileRecurring(holidayPlan('weekly', '2026-09-30', '2026-10-14'), now);
  assert.deepEqual(
    weekly.trades.map((t) => t.plannedDate),
    ['2026-09-30', '2026-10-14'],
  );
  const monthly = reconcileRecurring(holidayPlan('monthly', '2026-08-01', '2026-11-01'), now);
  assert.deepEqual(
    monthly.trades.map((t) => t.plannedDate),
    ['2026-09-01'],
  );
  const daily = reconcileRecurring(holidayPlan('daily', '2026-10-01', '2026-10-07'), now);
  assert.equal(daily.trades.length, 7);
});

test('unknown years pause automatic workday records, expose coverage gaps and preserve manual records', () => {
  let s = holidayPlan('weekdays', '2027-12-31', '2028-01-05');
  s = apply(s, 'record', { asset: 'GOLD', side: 'buy', date: '2026-10-01', amountMinor: '12300' });
  s = reconcileRecurring(s, '2028-01-05T12:00:00Z');
  assert.deepEqual(
    s.trades.map((t) => t.plannedDate),
    ['2026-10-01', '2027-12-31'],
  );
  assert.deepEqual(recurringCalendarCoverage(s, '2028-01-05').missingYears, [2028]);
  assert.match(recurringCalendarCoverage(s, '2028-01-05').warning!, /暂停自动记账/);
  assert.deepEqual(recurringCalendarCoverage(s, '2027-12-31').missingYears, []);
  const ended = holidayPlan('weekdays', '2027-12-31', '2027-12-31');
  assert.deepEqual(recurringCalendarCoverage(ended, '2028-01-05').missingYears, []);
});

test('concurrent automatic updates persist once and retry missed days without capital access', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const s = apply(emptyExecution(), 'simple-plan', {
    asset: 'GOLD',
    startDate: '2026-11-16',
    amountMinor: '25000',
    frequency: 'daily',
  });
  await repo.commit(emptyExecution(), s, 'create-auto-plan-key', 'fixture');
  await Promise.all([syncRecurring(repo, now), syncRecurring(repo, now)]);
  let saved = await repo.load();
  assert.equal(saved.trades.length, 3);
  assert.equal(new Set(saved.trades.map((t) => t.eventKey)).size, 3);
  const rev = saved.revision;
  await syncRecurring(repo, now);
  assert.equal((await repo.load()).revision, rev);
  const d = {
    ...deps(repo),
    synchronize: true,
    capital: async () => {
      throw Error('must not read assets');
    },
  };
  const r = await executionAPI(
    new Request('https://site.test/api/config-execution/summary'),
    'summary',
    d,
  );
  assert.equal(r.status, 200);
  assert.equal((await parseResult(r)).schemaVersion, 'execution.journal.v2');
  saved = await repo.load();
  assert(saved.trades.length >= 3);
  db.close();
});

test('plan save immediately persists automatic buys and rereads without daily confirmation', async () => {
  const db = migrated(),
    repo = new ExecutionRepository(sqliteAdapter(db));
  const d = {
    ...deps(repo),
    synchronize: true,
    capital: async () => {
      throw Error('must not read assets');
    },
  };
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const c = {
    action: 'simple-plan',
    data: { asset: 'GOLD', startDate: day, amountMinor: '25000', frequency: 'daily' },
    reason: '启用自动定投',
  };
  let r = await executionAPI(req(c, 0), 'commands', d);
  assert.equal(r.status, 200);
  let s = await repo.load();
  assert.equal(s.trades.length, 1);
  assert.equal(s.trades[0].status, 'recorded');
  assert.equal(s.trades[0].manualOverride, false);
  assert.equal(s.revision, 1);
  r = await executionAPI(req(c, 0), 'commands', d);
  assert.equal((await parseResult(r)).replayed, true);
  assert.equal((await repo.load()).trades.length, 1);
  db.close();
});
