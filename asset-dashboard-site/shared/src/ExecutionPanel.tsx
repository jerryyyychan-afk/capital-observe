import {BattleAmount,useBoard} from './Battle.tsx'
import {Positions,usage} from './Positions.tsx';
import type {Budget} from './budget';
import { type Version, contribution, executionConfirmed, stamp } from './capitalPlan';
import { PlanLedger } from './PlanLinks';
import React, { useEffect, useRef, useState } from 'react';
import { Plus, ChevronRight, X, Search, Pencil, Pause, Play } from 'lucide-react';
import { PLAN_FREQUENCIES, planFrequencyHint, CHINA_CALENDAR_THROUGH } from './china-calendar.ts';
import {
  ASSET_NAMES,
  money,
  moneyInput,
  journalSummary,
  type Asset,
  type Execution,
  type Trade,
} from './execution.ts';
const assets: Asset[] = ['SP500', 'NASDAQ100', 'GOLD', 'CSI300', 'DIVIDEND'];
const names = ASSET_NAMES;
function NetAmount({ buyMinor, sellMinor }: { buyMinor: string; sellMinor: string }) {
  const buy = BigInt(buyMinor),
    sell = BigInt(sellMinor),
    net = buy - sell;
  if (buy === 0n && sell === 0n) return <>—</>;
  return (
    <span
      className={`journal-amount ${net > 0n ? 'positive' : net < 0n ? 'negative' : ''}`}
      title={`买入 ¥${money(buyMinor)}，卖出 ¥${money(sellMinor)}；净额 = 买入 − 卖出`}
    >
      {net > 0n ? '+' : ''}
      {money(net.toString())}
    </span>
  );
}
const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
const amountText = (v: string) =>
  (BigInt(v) / 100n).toString() + '.' + (BigInt(v) % 100n).toString().padStart(2, '0');
const frequencies = PLAN_FREQUENCIES;
type Entry = {
  id?: string;
  planId?: string;
  asset: Asset;
  side: 'buy' | 'sell';
  date: string;
  amount: string;
};
type PlanForm = {
  id?: string;
  asset: Asset;
  amount: string;
  startDate: string;
  endDate: string;
  frequency: string;
};
const blankEntry = (): Entry => ({ asset: 'SP500', side: 'buy', date: today(), amount: '' });
const blankPlan = (): PlanForm => ({
  asset: 'GOLD',
  amount: '',
  startDate: today(),
  endDate: '',
  frequency: 'weekdays',
});
function Window({
  title,
  action,
  close,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      d.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal journal-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        {action}
        <button aria-label="关闭窗口" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function AssetPicker({
  value,
  set,
  disabled = false,
}: {
  value: Asset;
  set: (a: Asset) => void;
  disabled?: boolean;
}) {
  return (
    <div className="execution-asset-picker" role="group" aria-label="分类">
      {assets.map((a) => (
        <button
          type="button"
          key={a}
          disabled={disabled}
          aria-pressed={value === a}
          onClick={() => set(a)}
        >
          {names[a]}
        </button>
      ))}
    </div>
  );
}
export function ExecutionPanel({ hosted, version,onBudget }: { onBudget?:(b:Budget)=>void;hosted: boolean; version?: Version }) {
  const [data, setData] = useState<(Execution&{budget?:Budget}) | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const [view, setView] = useState<'entry' | 'plan' | 'manage' | null>(null),
    [entry, setEntry] = useState<Entry>(blankEntry),
    [plan, setPlan] = useState<PlanForm>(blankPlan);
  const [query, setQuery] = useState(''),
    [detail, setDetail] = useState<string | null>(null);
  const receipt = useRef('');
  const retry = useRef<{ body: string; key: string } | null>(null);
  async function read() {
    const r = await fetch('/api/config-execution/state', { cache: 'no-store' });
    const s = (await r.json()) as Execution & { error?: string;budget?:Budget };
    if (!r.ok) throw Error(s.error || '读取失败');
    setData(s);
    if(s.budget)onBudget?.(s.budget);return s;
  }
  useEffect(() => {
    if (!hosted) {
      setError('请在私有网站中使用买卖记录');
      return;
    }
    read().catch((e) => setError(e.message));
    const q = new URLSearchParams(location.search),
      a = q.get('asset') as Asset;
    if (assets.includes(a)) {
      setEntry({
        asset: a,
        side: q.get('action') === 'sell' ? 'sell' : 'buy',
        date: q.get('date') || today(),
        amount: '',
      });
      setView('entry');
    }
  }, []);
  async function command(action: string, value: object, reason: string) {
    if (busy || !data) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body = JSON.stringify({ action, data: value, reason });
      if (retry.current?.body !== body) retry.current = { body, key: crypto.randomUUID() };
      const r = await fetch('/api/config-execution/commands', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'If-Match': String(data.revision),
          'Idempotency-Key': retry.current.key,
        },
        body,
      });
      const result = (await r.json()) as { error?: string; revision: number };
      if (!r.ok) {
        if (r.status === 409) await read();
        throw Error(result.error || '保存失败');
      }
      // Acknowledged writes must never be retried because a read or projection failed.
      retry.current = null;
      receipt.current = '';
      try {
        const saved = await read();
        if (saved.revision < result.revision) throw Error('保存结果尚未同步');
        if (action === 'record') {
          const input = value as Entry & { amountMinor: string };
          const ids = new Set(data.trades.map((t) => t.id));
          const t = saved.trades.find((t) =>
            input.id
              ? t.id === input.id
              : !ids.has(t.id) &&
                t.asset === input.asset &&
                t.tradeDate === input.date &&
                t.type === input.side &&
                String(t.executedMinor ?? t.requestedMinor) === String(input.amountMinor) &&
                (input.planId ? t.planId === input.planId : t.source === 'manual'),
          );
          if (t && executionConfirmed(t) && t.currency === 'CNY') {
            const net =
              BigInt(t.executedMinor ?? t.requestedMinor) * (t.type === 'sell' ? -1n : 1n);
            const share = contribution(version, t.asset, net);
            receipt.current =
              ' · 净投入 ¥' +
              money(String(net)) +
              (share && version
                ? ' · 本笔投入相当于远期目标的 ' + share + '（' + stamp(version) + '）'
                : '');
          }
          if(t&&usage(saved.budget,t.id))receipt.current+=' · '+usage(saved.budget,t.id);
        }
      } catch {
        setError('已保存，详情暂未同步。请刷新查看，无需重复提交。');
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function close() {
    if (!busy) {
      setView(null);
      setError('');
    }
  }
  function newEntry() {
    setError('');
    setEntry(blankEntry());
    setView('entry');
  }
  function edit(t: Trade) {
    setError('');
    setEntry({
      id: t.id,
      planId: t.planId ?? undefined,
      asset: t.asset,
      side: t.type === 'sell' ? 'sell' : 'buy',
      date: t.tradeDate ?? t.plannedDate,
      amount: t.currency === 'CNY' ? amountText(t.executedMinor ?? t.requestedMinor) : '',
    });
    setView('entry');
  }
  const summary = data ? journalSummary(data) : null;
  const plans =
    view === 'manage' && data && summary
      ? summary.plans.map((p) => ({
          p,
          v: p.version!,
          account: data.products.find((a) => a.id === p.productId)!,
        }))
      : [];
  const currentPlans = [
    ...plans.filter(({ v }) => v.status === 'active'),
    ...plans.filter(({ v }) => v.status === 'paused'),
  ];
  const pastPlans = plans.filter(({ v }) => v.status === 'stopped');
  const schedules = new Set(plans.map(({ v }) => v.frequency));
  function renderPlan({ p, v, account }: (typeof plans)[number]) {
    const status = { active: '进行中', paused: '已暂停', stopped: '已结束' }[v.status];
    const schedule =
      v.frequency === 'weekly'
        ? '每周' + '日一二三四五六'[new Date(v.startDate + 'T12:00:00Z').getUTCDay()]
        : v.frequency === 'monthly'
          ? `每月 ${Number(v.startDate.slice(8))} 日`
          : frequencies[v.frequency];
    const amount =
      (account.currency === 'CNY' ? '¥' : account.currency + ' ') + money(v.amountMinor);
    return (
      <section
        className="journal-plan"
        data-status={v.status}
        key={p.id}
        aria-label={`${names[account.asset]}，${amount}，${status}，${v.startDate} 起`}
      >
        <div className="plan-heading">
          <h3>{names[account.asset]}</h3>
          <span className="plan-state">{status}</span>
          <span className="plan-amount">
            <small>每次</small>
            {amount}
          </span>
        </div>
        <div className="plan-schedule">
          <span>{schedule}</span>
          <span>
            {v.startDate}
            {v.endDate ? ` 至 ${v.endDate}` : ' 起'}
          </span>
          {account.currency === 'CNY' && p.autoRecordFrom && p.autoRecordFrom !== v.startDate && (
            <span>自动记账自 {p.autoRecordFrom}</span>
          )}
        </div>
        {account.currency !== 'CNY' && <p>外币旧计划不自动换算，请新建人民币计划。</p>}
        {v.status !== 'stopped' && account.currency === 'CNY' && (
          <div className="plan-actions">
            <button
              disabled={busy}
              onClick={() => {
                setError('');
                setPlan({
                  id: p.id,
                  asset: account.asset,
                  amount: amountText(v.amountMinor),
                  startDate: v.startDate,
                  endDate: v.endDate ?? '',
                  frequency: v.frequency,
                });
                setView('plan');
              }}
            >
              <Pencil size={15} aria-hidden />
              编辑
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                if (
                  await command(
                    'simple-plan',
                    { id: p.id, status: v.status === 'active' ? 'paused' : 'active' },
                    v.status === 'active' ? '暂停定投' : '恢复定投',
                  )
                )
                  setMessage(v.status === 'active' ? '定投已暂停' : '定投已恢复');
              }}
            >
              {v.status === 'active' ? (
                <Pause size={15} aria-hidden />
              ) : (
                <Play size={15} aria-hidden />
              )}
              {v.status === 'active' ? '暂停' : '恢复'}
            </button>
            <button
              className="plan-stop"
              disabled={busy}
              onClick={async () => {
                if (
                  confirm(
                    `结束${v.startDate} 开始的${names[account.asset]}定投（每次 ${amount}）？已有买卖记录会保留。`,
                  ) &&
                  (await command('simple-plan', { id: p.id, status: 'stopped' }, '结束定投'))
                )
                  setMessage('定投已结束');
              }}
            >
              结束
            </button>
          </div>
        )}
      </section>
    );
  }
  const board=useBoard(true,data?.revision)
  const days = summary?.days.filter((d) => d.date.includes(query)) ?? [];
  const feedback = error ? (
    <p role="alert" className="execution-feedback">
      {error}
    </p>
  ) : null;
  return (
    <div className="execution journal">
      <div className="toolbar journal-toolbar">
        <div className="row-actions">
          <button className="primary" disabled={!data} onClick={newEntry}>
            <Plus size={17} />
            记一笔
          </button>
          <button
            disabled={!data}
            onClick={() => {
              setError('');
              setPlan(blankPlan());
              setView('plan');
            }}
          >
            新建定投计划
          </button>
          <button
            disabled={!data}
            onClick={() => {
              setError('');
              setView('manage');
            }}
          >
            管理定投计划
          </button>
        </div>
        <label className="search">
          <Search size={15} />
          <input
            aria-label="搜索记录日期"
            placeholder="搜索日期"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      {!view && feedback}
      {summary?.calendar.warning && (
        <p role="alert" className="error">
          {summary.calendar.warning}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {data && <Positions revision={data.revision} trades={data.trades}/>}
      {data && <PlanLedger v={version} data={data} />}
      <div className="table-scroll records-table">
        <table className="journal-table">
          <thead>
            <tr>
              <th>记录日期</th>
              {assets.map((a) => (
                <th key={a}>{names[a]}</th>
              ))}
              <th>当日净额</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <React.Fragment key={d.date}>
                <tr className={detail === d.date ? 'journal-day is-expanded' : 'journal-day'}>
                  <td>
                    <button
                      className="text-button"
                      aria-expanded={detail === d.date}
                      onClick={() => setDetail(detail === d.date ? null : d.date)}
                    >
                      {d.date}
                      <ChevronRight size={13} />
                    </button>
                  </td>
                  {assets.map((asset) => {
                    const a = d.assets.find((x) => x.asset === asset)!;
                    return (
                      <td key={asset}>
                        <BattleAmount entries={d.entries.filter(t=>t.asset===asset)} board={board}><NetAmount buyMinor={a.buyMinor} sellMinor={a.sellMinor} /></BattleAmount>
                      </td>
                    );
                  })}
                  <td>
                    <NetAmount buyMinor={d.buyMinor} sellMinor={d.sellMinor} />
                    {d.uncounted > 0 && <small>{d.uncounted} 笔旧记录未计入</small>}
                  </td>
                  <td>
                    <button
                      aria-expanded={detail === d.date}
                      aria-label={`${d.date} 明细，${d.entries.length} 笔`}
                      onClick={() => setDetail(detail === d.date ? null : d.date)}
                    >
                      {detail === d.date ? '收起' : '查看明细'} · {d.entries.length} 笔
                    </button>
                  </td>
                </tr>
                {detail === d.date && (
                  <tr className="journal-detail-row">
                    <td colSpan={assets.length + 3}>
                      <div className="journal-details">
                        {d.entries.map((t) => (
                          <div className="journal-detail" key={t.id}>
                            <span>
                              {names[t.asset]} · {t.type === 'sell' ? '卖出' : '买入'}
                              {t.planId
                                ? t.manualOverride
                                  ? ' · 定投记录（已手动更正）'
                                  : ' · 按计划自动记录'
                                : ''}
                            </span>
                            <BattleAmount entries={[t]} board={board}><span>
                              {t.currency === 'CNY' ? '¥' : t.currency + ' '}
                              {money(t.executedMinor ?? t.requestedMinor)}
                              {!['recorded', 'confirmed'].includes(t.status)
                                ? '（旧版未完成记录）'
                                : ''}
                            </span></BattleAmount>
                            {usage(data?.budget,t.id)&&<details><summary>{usage(data?.budget,t.id)}</summary>{data?.budget?.receipts.find(r=>r.tradeId===t.id)?.uses.map(u=><p key={u.reservationId}>预留 {u.reservationId} · ¥{money(String(u.usedFen))}</p>)}<small>交易 {t.id}</small></details>}
                            <div className="row-actions">
                              <button disabled={busy} onClick={() => edit(t)}>
                                编辑
                              </button>
                              <button
                                disabled={busy}
                                onClick={async () => {
                                  if (
                                    confirm('删除这笔买卖记录？') &&
                                    (await command('delete-record', { id: t.id }, '删除买卖记录'))
                                  )
                                    setMessage('记录已删除');
                                }}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        {!days.length && (
          <div className="empty">
            {!data
              ? '正在读取记录…'
              : query
                ? '这个日期没有记录'
                : '还没有买卖记录，点击「记一笔」开始。'}
          </div>
        )}
      </div>
      {view === 'entry' && (
        <Window title={entry.id ? '编辑记录' : '记一笔'} close={close}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (
                  await command(
                    'record',
                    { ...entry, amountMinor: moneyInput(entry.amount) },
                    entry.id ? '修改买卖记录' : '记录买卖',
                  )
                ) {
                  setDetail(entry.date);
                  setView(null);
                  setMessage('记录已保存' + receipt.current);
                }
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <AssetPicker
              value={entry.asset}
              disabled={!!entry.planId}
              set={(asset) => setEntry({ ...entry, asset })}
            />
            <div className="segmented" role="group" aria-label="买入或卖出">
              {(['buy', 'sell'] as const).map((side) => (
                <button
                  type="button"
                  key={side}
                  disabled={!!entry.planId && side === 'sell'}
                  aria-pressed={entry.side === side}
                  className={entry.side === side ? 'selected' : ''}
                  onClick={() => setEntry({ ...entry, side })}
                >
                  {side === 'buy' ? '买入' : '卖出'}
                </button>
              ))}
            </div>
            <div className="execution-form">
              <label className="execution-field">
                <span>金额（人民币元）</span>
                <input
                  aria-label="金额（人民币元）"
                  required
                  inputMode="decimal"
                  autoFocus
                  value={entry.amount}
                  onChange={(e) => setEntry({ ...entry, amount: e.target.value })}
                />
              </label>
              <label className="execution-field">
                <span>日期</span>
                <input
                  type="date"
                  required
                  max={today()}
                  disabled={!!entry.id && !!entry.planId}
                  value={entry.date}
                  onChange={(e) => setEntry({ ...entry, date: e.target.value })}
                />
              </label>
            </div>
            {feedback}
            <div className="journal-actions">
              <button type="button" disabled={busy} onClick={close}>
                取消
              </button>
              <button className="primary" disabled={busy}>
                {busy ? '保存中…' : '保存记录'}
              </button>
            </div>
          </form>
        </Window>
      )}
      {view === 'plan' && (
        <Window title={plan.id ? '编辑定投计划' : '新建定投计划'} close={close}>
          <p className="execution-hint">
            保存后按频率自动记账；开始日期早于今天时，会补齐这段时间的记录。
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (
                  await command(
                    'simple-plan',
                    {
                      ...plan,
                      amountMinor: moneyInput(plan.amount),
                      endDate: plan.endDate || null,
                    },
                    plan.id ? '编辑定投计划' : '新建定投计划',
                  )
                ) {
                  setView('manage');
                  setMessage('定投计划已保存');
                }
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <AssetPicker
              value={plan.asset}
              disabled={!!plan.id}
              set={(asset) => setPlan({ ...plan, asset })}
            />
            <div className="execution-form">
              <label className="execution-field">
                <span>每次金额（人民币元）</span>
                <input
                  required
                  inputMode="decimal"
                  value={plan.amount}
                  onChange={(e) => setPlan({ ...plan, amount: e.target.value })}
                />
              </label>
              <label className="execution-field">
                <span>频率</span>
                <select
                  value={plan.frequency}
                  onChange={(e) => setPlan({ ...plan, frequency: e.target.value })}
                >
                  {Object.entries(frequencies).map(([f, n]) => (
                    <option key={f} value={f}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="execution-field">
                <span>开始日期</span>
                <input
                  type="date"
                  required
                  value={plan.startDate}
                  onChange={(e) => setPlan({ ...plan, startDate: e.target.value })}
                />
              </label>
              <label className="execution-field">
                <span>结束日期（可不填）</span>
                <input
                  type="date"
                  min={plan.startDate}
                  value={plan.endDate}
                  onChange={(e) => setPlan({ ...plan, endDate: e.target.value })}
                />
              </label>
            </div>
            <p className="execution-hint">{planFrequencyHint(plan.frequency)}</p>
            {plan.frequency !== 'daily' && (
              <p className="execution-hint">
                国内放假调休日历已核对至 {CHINA_CALENDAR_THROUGH}，超出覆盖年份的日期暂停自动记账。
              </p>
            )}
            {feedback}
            <div className="journal-actions">
              <button type="button" disabled={busy} onClick={close}>
                取消
              </button>
              <button className="primary" disabled={busy}>
                {busy ? '保存中…' : '保存计划'}
              </button>
            </div>
          </form>
        </Window>
      )}
      {view === 'manage' && data && (
        <Window
          title="管理定投计划"
          close={close}
          action={
            <button
              className="plan-create"
              disabled={busy}
              onClick={() => {
                setError('');
                setPlan(blankPlan());
                setView('plan');
              }}
            >
              <Plus size={16} aria-hidden />
              新建计划
            </button>
          }
        >
          {feedback}
          {!plans.length && <p className="empty">还没有定投计划</p>}
          {currentPlans.length > 0 && (
            <div className="journal-plans">{currentPlans.map(renderPlan)}</div>
          )}
          {pastPlans.length > 0 && (
            <details className="plan-history">
              <summary>已结束的计划（{pastPlans.length}）</summary>
              <div className="journal-plans">{pastPlans.map(renderPlan)}</div>
            </details>
          )}
          <details className="plan-rules">
            <summary>自动记账规则</summary>
            <p>买入记录按计划自动生成，可在记录明细中修改或删除。</p>
            {schedules.has('trading') && <p>周一至周五跳过国内节假日，周末调休也不记账。</p>}
            {(schedules.has('weekly') || schedules.has('monthly')) && (
              <p>按周或按月定投，遇国内休息日或当月无对应日期时跳过，不补扣。</p>
            )}
            <p>国内放假调休日历截至 {CHINA_CALENDAR_THROUGH}。</p>
          </details>
        </Window>
      )}
    </div>
  );
}
