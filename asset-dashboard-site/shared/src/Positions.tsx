import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { ASSET_NAMES, money, type Trade } from './execution.ts';
import type { Budget } from './budget.ts';
import { abroad, type Position, type Instrument } from './positions.ts';
const number = (n: number | null | undefined) =>
  n == null
    ? '—'
    : n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number | null) => (n == null ? '—' : number(100 * n) + '%');
export function usage(b: Budget | undefined, id: string) {
  const x = b?.receipts.find((r) => r.tradeId === id);
  return !x
    ? ''
    : x.status === 'calibrated'
      ? '已由余额校准覆盖'
      : x.status === 'review'
        ? '历史顺序待核对'
        : '本次使用 ¥' +
          money(String(x.usedFen)) +
          ' · 剩余预留 ¥' +
          money(String(x.remainingFen)) +
          ' · 超出预留 ¥' +
          money(String(x.outsideFen));
}
export function BudgetTrace({ budget }: { budget: Budget }) {
  return (
    <details className="cost-trace">
      <summary>核查与扣减明细 · {budget.lines.length} 笔预留</summary>
      {budget.lines.map((l) => (
        <details key={l.id}>
          <summary>
            {l.priority === 0 ? '优先 · ' : ''}
            {l.start} · {l.id.slice(0, 8)} ·{' '}
            {l.expired ? '已到期' : '余额 ¥' + money(String(l.balanceFen))}
          </summary>
          <p>
            {l.id} · {l.source} → {l.target}
            {l.expires ? ' · 到期 ' + l.expires : ''}
          </p>
          {l.adjustments.map((x, i) => (
            <p key={i}>
              {x.date}　{i ? '余额校准' : '原额'} ¥{money(String(x.amountFen))}
            </p>
          ))}
          {budget.receipts
            .filter((t) => [...l.tradeIds, ...l.coveredIds].includes(t.tradeId))
            .map((t) => (
              <p key={t.tradeId}>
                {t.date} · {ASSET_NAMES[t.asset]} ¥{money(String(t.amountFen))}　
                {t.status === 'calibrated'
                  ? '已校准'
                  : '本预留扣减 ¥' +
                    money(String(t.uses.find((x) => x.reservationId === l.id)?.usedFen))}{' '}
                · {t.tradeId}
              </p>
            ))}
        </details>
      ))}
      {budget.receipts
        .filter((t) => t.status === 'review' || t.outsideFen)
        .map((t) => (
          <p key={t.tradeId}>
            {t.date} · {ASSET_NAMES[t.asset]} ·{' '}
            {t.status === 'review'
              ? '同日顺序或历史归属待核对'
              : '预算外 ¥' + money(String(t.outsideFen))}{' '}
            · {t.tradeId}
          </p>
        ))}
    </details>
  );
}
type Data = {
  ledgerRevision: number;
  marketVersion: number;
  positions: Position[];
  calibrations: { kind: string; value: { asset: string; date: string }; version: number }[];
};
function History({ p, initial }: { p: Position; initial: number | null }) {
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [compare, showScenario] = useState(false);
  const ref = p.referencePeriod;
  let cum = 0;
  const rows = p.rows
    .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
    .map((r) => ({ ...r, cumulative: (cum += r.buyFen) / 100 }));
  const last = rows.at(-1);
  const firstFixed = rows.find((r) => r.fixedFxCost != null && ref && r.date >= ref.start);
  const lastFixed = rows.findLast((r) => r.fixedFxCost != null);
  const transfer = rows.find((r) => r.transferFen > 0);
  return (
    <div className="cost-history">
      <div className="bp-line">
        <b>
          {ASSET_NAMES[p.asset]} · {p.symbol} · {p.asset === 'GOLD' ? '元/克' : '点'}
        </b>
        <div className="row-actions">
          <input
            type="date"
            aria-label="区间开始"
            value={from}
            onChange={(e) => start(e.target.value)}
          />
          至
          <input
            type="date"
            aria-label="区间结束"
            value={to}
            onChange={(e) => end(e.target.value)}
          />
          <button
            onClick={() => {
              start('');
              end('');
            }}
          >
            全部
          </button>
        </div>
      </div>
      {ref && (
        <>
          <small>
            参考汇率 {ref.fx}（{ref.fxDate}）
            {firstFixed?.fixedFxCost && lastFixed?.fixedFxCost && (
              <>
                {' '}
                · {firstFixed.date} 收盘至 {lastFixed.date} · {number(firstFixed.fixedFxCost)} →{' '}
                {number(lastFixed.fixedFxCost)} 点 （
                {pct(lastFixed.fixedFxCost / firstFixed.fixedFxCost - 1)}）
              </>
            )}
          </small>
          {rows.some((r) => r.scenarioOnlyFixedFxCost != null) && (
            <label>
              <input
                type="checkbox"
                checked={compare}
                onChange={(e) => showScenario(e.target.checked)}
              />{' '}
              显示早期试算（虚线）
              <small>
                {p.asset === 'SP500'
                  ? '休市日定投仅在试算中顺延至下一交易日。'
                  : '跨渠道按资金净额试算，转仓前的实际成本未知。'}
              </small>
            </label>
          )}
        </>
      )}
      {transfer && (
        <small>
          {transfer.date} · 转入 ¥{number(transfer.transferFen / 100)} · 新增投入 ¥
          {number(transfer.buyFen / 100)}
        </small>
      )}
      <div className="cost-key">
        <span>市场价格</span>
        <span>{ref ? '当日汇率成本' : '个人成本'}</span>
        {ref && <span style={{ color: '#cfb9ff' }}>固定汇率成本</span>}
        <span>区间累计投入 ¥{number(cum / 100)}</span>
      </div>
      {rows.length ? (
        <ResponsiveContainer width="100%" height={255}>
          <ComposedChart data={rows}>
            <CartesianGrid vertical={false} stroke="#ffffff16" />
            <XAxis
              dataKey="date"
              tickFormatter={(d) => d.slice(5)}
              minTickGap={30}
              stroke="#aebecd"
            />
            <YAxis yAxisId="price" width={64} domain={['auto', 'auto']} stroke="#b6cee1" />
            <YAxis
              yAxisId="cash"
              orientation="right"
              width={52}
              tickFormatter={(x) => number(x / 10000) + '万'}
              stroke="#b4ead6"
            />
            <Tooltip
              content={({ active, payload }) => {
                const r = payload?.[0]?.payload as (typeof rows)[number];
                if (!active || !r) return null;
                return (
                  <div className="cost-tip">
                    {r.date} · {r.status}
                    <br />
                    行情 {number(r.market)} · 成本 {number(r.cost)}
                    <br />
                    {ref ? (
                      <>
                        固定汇率成本 {number(r.fixedFxCost)}
                        {compare && r.scenarioOnlyFixedFxCost != null && (
                          <> · 早期试算 {number(r.scenarioOnlyFixedFxCost)}</>
                        )}
                      </>
                    ) : (
                      <>较初始 {pct(initial && r.cost ? r.cost / initial - 1 : null)}</>
                    )}
                    <br />
                    手动 ¥{number(r.manualFen / 100)} · 定投 ¥{number(r.autoFen / 100)}
                    <br />
                    卖出 ¥{number(r.sellFen / 100)} · 转入 ¥{number(r.transferFen / 100)}
                    <br />
                    {!!r.transferOutFen && <>转出 ¥{number(r.transferOutFen / 100)} · </>}累计投入 ¥
                    {number(r.cumulative)}
                    <br />
                    {r.priceDate} {r.estimatedDate ? '估算计价日' : ''} {r.source}
                    {r.fx && (
                      <div>
                        汇率 {r.fx} · {r.fxDate}
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Area
              yAxisId="cash"
              dataKey="cumulative"
              type="stepAfter"
              stroke="#85ecca"
              fill="#85ecca16"
              isAnimationActive={false}
              dot={(o: any) => (
                <g key={o.index}>
                  {o.payload.manualFen > 0 && <circle cx={o.cx} cy={o.cy} r={4} fill="#85ecca" />}
                  {o.payload.autoFen > 0 && (
                    <circle cx={o.cx} cy={o.cy} r={6} stroke="#85ecca" fill="none" />
                  )}
                </g>
              )}
            />
            <Line
              yAxisId="price"
              dataKey="market"
              stroke="#97d8ff"
              dot={{ r: 2 }}
              isAnimationActive={false}
            />
            <Line
              yAxisId="price"
              dataKey="cost"
              stroke="#ffda88"
              dot={{ r: 3 }}
              isAnimationActive={false}
            />
            {ref && (
              <Line
                yAxisId="price"
                dataKey="fixedFxCost"
                stroke="#cfb9ff"
                dot={false}
                isAnimationActive={false}
              />
            )}
            {ref && compare && (
              <Line
                yAxisId="price"
                dataKey="scenarioOnlyFixedFxCost"
                stroke="#cfb9ff"
                strokeDasharray="4 5"
                dot={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <p>所选区间内没有记录</p>
      )}
      <small>
        实心为手动，空心为定投。缺少历史依据处留空。
        {!ref && abroad(p.asset)
          ? '固定汇率成本变化 ' + pct(p.fixedChange) + ' · 以首次有效计价为基准'
          : ''}
        {last?.usdGoldCost ? ' · 黄金回本 ' + number(last.usdGoldCost) + ' 美元/盎司' : ''}
      </small>
      <details>
        <summary>逐日计价依据与投入</summary>
        {rows
          .slice()
          .reverse()
          .map((r) => (
            <p key={r.date}>
              {r.date} · {r.status} · 买 ¥{number(r.buyFen / 100)} · 卖 ¥{number(r.sellFen / 100)} ·
              {!!r.transferOutFen && <> 转出 ¥{number(r.transferOutFen / 100)} · </>}
              {!!r.transferFen && <> 转入 ¥{number(r.transferFen / 100)} · </>}
              本金 ¥{number(r.basis)} · 等效份额 {r.qty?.toFixed(6) ?? '—'} · 行情{' '}
              {number(r.market)} · 成本 {number(r.cost)} · {r.source}{' '}
              {r.fx && ' 汇率 ' + r.fx + ' ' + r.fxDate}
              {r.fixedFxCost != null && <> · 固定汇率成本 {number(r.fixedFxCost)}</>}
              {compare && r.scenarioOnlyFixedFxCost != null && (
                <> · 试算 {number(r.scenarioOnlyFixedFxCost)}</>
              )}
              {r.fxSource && (
                <>
                  {' '}
                  ·{' '}
                  <a href={r.fxSource} target="_blank" rel="noreferrer">
                    汇率来源
                  </a>
                </>
              )}
            </p>
          ))}
      </details>
    </div>
  );
}
export function Positions({ revision, trades }: { revision: number; trades: Trade[] }) {
  const [data, set] = useState<Data>(),
    [asset, select] = useState<Instrument>(),
    [estimate, toggle] = useState(true),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    set(undefined);
    fail('');
    fetch('/api/costs', { cache: 'no-store' })
      .then(async (r) => {
        const x = (await r.json()) as Data;
        if (!r.ok || x.ledgerRevision !== revision) throw Error('账本已更新，请刷新核对');
        if (active) set(x);
      })
      .catch(() => {
        if (active) fail('成本暂未同步，请刷新核对。');
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const pick = (p: Position) =>
    !estimate && p.ledgerInitial != null ? p.ledgerInitial : p.initial;
  return (
    <section className="panel cost-panel">
      <div className="bp-line">
        <h2>持仓成本</h2>
        <small>
          账本 {revision} · 行情 {data?.marketVersion ?? '—'}
        </small>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>正在核对持仓成本…</p>}
      {data && (
        <>
          <div className="cost-grid cost-labels">
            <span>长期资产</span>
            <span>成本起点</span>
            <span>当前等效成本</span>
            <span>成本变化</span>
            <span>远期进度</span>
          </div>
          {data.positions.map((p) => (
            <React.Fragment key={p.asset}>
              <button
                className="cost-grid"
                aria-expanded={asset === p.asset}
                onClick={() => select(asset === p.asset ? undefined : p.asset)}
              >
                <span>
                  {asset === p.asset ? '▾' : '▸'} {ASSET_NAMES[p.asset]}
                  <small>
                    {p.asOf ?? '暂无计价'} · {p.status}
                    {p.pendingSince ? ' ' + p.pendingSince : ''}
                  </small>
                </span>
                <span data-label="起点">
                  {p.referencePeriod ? (
                    <>
                      {number(p.referencePeriod.initialFixed)}
                      <small>{p.referencePeriod.start} 收盘 · 固定汇率</small>
                    </>
                  ) : pick(p) == null ? (
                    '待还原'
                  ) : (
                    number(pick(p))
                  )}
                </span>
                <span data-label="当前">{number(p.cost)}</span>
                <span data-label="变化">
                  {p.referencePeriod ? (
                    <>
                      {pct(p.referencePeriod.change)}
                      <small>区间变化 · 固定汇率</small>
                    </>
                  ) : (
                    pct(!estimate && p.ledgerInitial != null ? p.ledgerChange : p.change)
                  )}
                </span>
                <span data-label="进度">{!p.targetFen ? '未设置' : pct(p.progress)}</span>
              </button>
              {asset === p.asset && <History p={p} initial={pick(p)} />}
            </React.Fragment>
          ))}
          {data.positions.map(
            (p) =>
              p.estimate && (
                <label key={p.asset}>
                  <input
                    type="checkbox"
                    checked={estimate}
                    onChange={(e) => toggle(e.target.checked)}
                  />{' '}
                  黄金起点含推算定投 {p.estimate.count} 笔，合计 ¥{number(p.estimate.fen / 100)}
                  ，仅供比较
                </label>
              ),
          )}
          <small>
            指数以点计，黄金以元/克计。等效估计存在跟踪误差。进度按实际快照计算，预留不计入。
          </small>
          <details>
            <summary>校准与历史版本</summary>
            <form
              className="form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  id = String(f.get('asset')) as Instrument;
                const value = {
                  asset: id,
                  date: f.get('date'),
                  priceDate: f.get('priceDate'),
                  principalFen: Math.round(Number(f.get('principal')) * 100),
                  price: Number(f.get('price')),
                  source: '所有者快照校准',
                  initial: Number(f.get('initial')) || undefined,
                  ...(abroad(id) ? { fx: Number(f.get('fx')), fxDate: f.get('priceDate') } : {}),
                };
                wait(true);
                fail('');
                try {
                  const r = await fetch('/api/costs', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      event: { kind: 'anchor', value },
                      key: crypto.randomUUID(),
                    }),
                  });
                  const x = (await r.json()) as Data & { error: string };
                  if (!r.ok) throw Error(x.error);
                  set(x);
                } catch (e) {
                  fail((e as Error).message);
                } finally {
                  wait(false);
                }
              }}
            >
              <label>
                标的
                <select name="asset">
                  {data.positions.map((p) => (
                    <option key={p.asset} value={p.asset}>
                      {ASSET_NAMES[p.asset]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                快照日
                <input required type="date" name="date" />
              </label>
              <label>
                计价日
                <input required type="date" name="priceDate" />
              </label>
              <label>
                剩余本金（元）
                <input required name="principal" inputMode="decimal" />
              </label>
              <label>
                基准收盘价
                <input required name="price" inputMode="decimal" />
              </label>
              <label>
                美股汇率
                <input name="fx" inputMode="decimal" />
              </label>
              <label>
                本轮初始（可选）
                <input name="initial" inputMode="decimal" />
              </label>
              <button disabled={busy}>保存新校准</button>
            </form>
            <details>
              <summary>校准卖出比例或关联跨渠道转仓</summary>
              <form
                className="form-grid"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget),
                    sell = trades.find((t) => t.id === f.get('sell'));
                  if (!sell) return;
                  const buy = trades.find((t) => t.id === f.get('buy'));
                  const event = {
                    kind: 'adjustment',
                    value: {
                      asset: sell.asset,
                      date: buy?.tradeDate ?? sell.tradeDate ?? sell.plannedDate,
                      sellId: sell.id,
                      buyId: buy?.id,
                      fraction: buy ? undefined : Number(f.get('fraction')) / 100,
                    },
                  };
                  wait(true);
                  fail('');
                  try {
                    const r = await fetch('/api/costs', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ event, key: crypto.randomUUID() }),
                    });
                    const x = (await r.json()) as Data & { error: string };
                    if (!r.ok) throw Error(x.error);
                    set(x);
                  } catch (e) {
                    fail((e as Error).message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                <label>
                  卖出记录
                  <select name="sell" required>
                    {trades
                      .filter(
                        (t) =>
                          t.type === 'sell' &&
                          t.asset !== 'DIVIDEND' &&
                          ['confirmed', 'recorded'].includes(t.status),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {ASSET_NAMES[t.asset]} {t.tradeDate} ¥
                          {money(t.executedMinor ?? t.requestedMinor)}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  售出比例（%）
                  <input name="fraction" type="number" min="0.0001" max="100" step="any" />
                </label>
                <label>
                  全额转仓配对
                  <select name="buy">
                    <option value="">普通卖出，按比例校准</option>
                    {trades
                      .filter(
                        (t) =>
                          t.type === 'buy' &&
                          !t.planId &&
                          ['confirmed', 'recorded'].includes(t.status),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {ASSET_NAMES[t.asset]} {t.tradeDate} ¥
                          {money(t.executedMinor ?? t.requestedMinor)}
                        </option>
                      ))}
                  </select>
                </label>
                <small>仅确认同标的转仓时配对。转仓本金延续，超出部分计入新增买入。</small>
                <button disabled={busy}>保存关联校准</button>
              </form>
            </details>
            {data.calibrations.map((e) => (
              <p key={e.version}>
                V{e.version} · {e.value.asset} · {e.value.date}
              </p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
