import React, { useState, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import { Swords, ArrowLeft, ChevronRight } from 'lucide-react';
import { GlassLens } from './interactions';
import { ASSET_NAMES as names, type Trade, type Asset } from './execution';
import { automatic, amount } from './budget';
import {
  eligible,
  stance,
  probability,
  titles,
  horizon,
  seasonStats,
  type Board,
  type Duel,
  type Price,
} from './battle.ts';
import './battle.css';

const cash = (fen?: number | null) =>
  fen == null
    ? '—'
    : '¥' +
      (fen / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n?: number | null) => (n == null ? '—' : (n * 100).toFixed(2) + '%');
const bj = (t?: string) =>
  t ? new Date(Date.parse(t) + 28800000).toISOString().slice(0, 19).replace('T', ' ') : '—';
const side = (s: string) => (s === 'sell' ? '卖出' : '买入');
const route = (x: Duel) => (x.side === 'sell' ? '持现 vs 继续持有' : '持有 vs 等额现金');
const winner = (x?: Duel) =>
  x?.verdict === '你赢' ? 'human' : x?.verdict === 'AI 赢' ? 'ai' : undefined;
const timingLabel = (x: Duel) =>
  x.timing
    ? {
        intraday: '盘中记录',
        after_close: '收盘后记录',
        pre_open: '开盘前记录',
        closed: '休市日记录',
      }[x.timing]
    : '未分类';
const pricingLabel = (x: Duel) =>
  x.pricing_basis
    ? {
        actual_price_date: '实际计价日',
        product_rule: '按产品规则计价',
        trade_date_proxy: '按交易归属日基准计价',
        holiday_adjusted: '休市顺延至下一交易日',
      }[x.pricing_basis]
    : '';
const timingHint = (x: Duel) =>
  [
    timingLabel(x),
    x.timing === 'after_close' && x.day === x.recorded ? '当日基准' : '',
    pricingLabel(x),
  ]
    .filter(Boolean)
    .join(' · ');
const opinion = (x: Duel) =>
  x.bp == null
    ? x.status
    : 'AI认可度 ' +
      probability(x.bp) +
      ' · ' +
      (x.official ? (x.pricing_status === 'waiting' ? x.status : '已封存') : stance(x.bp));
const title = (x: Duel) => names[x.asset] + ' · ' + side(x.side);
export function useBoard(compact = false, revision?: number) {
  const [data, set] = useState<Board>(),
    [error, fail] = useState(false);
  useEffect(() => {
    if (compact && revision == null) return;
    const c = new AbortController();
    let timer: number;
    async function read() {
      clearTimeout(timer);
      if (document.hidden) return;
      try {
        const r = await fetch('/api/battle' + (compact ? '?compact=1' : ''), {
          cache: 'no-store',
          signal: c.signal,
        });
        if (!r.ok) throw Error();
        const b: Board = await r.json();
        if (!c.signal.aborted) {
          set(b);
          fail(false);
          const rollover = Date.parse(b.year + 1 + '-01-01T00:00:00+08:00') - Date.now();
          const pending = b.cases.some(
            (x) =>
              ['等待评估', '评估中', '等待重试'].includes(x.status) ||
              x.settlement_status === 'waiting_price',
          );
          timer = window.setTimeout(
            read,
            Math.min(pending ? 30000 : 3600000, Math.max(1000, rollover + 250)),
          );
        }
      } catch {
        if (!c.signal.aborted) fail(true);
      }
    }
    read();
    document.addEventListener('visibilitychange', read);
    return () => {
      clearTimeout(timer);
      c.abort();
      document.removeEventListener('visibilitychange', read);
    };
  }, [revision, compact]);
  return { data, error };
}
export function BattleAmount({
  entries,
  board,
  children,
}: {
  entries: Trade[];
  board: ReturnType<typeof useBoard>;
  children: React.ReactNode;
}) {
  const items = entries.filter(eligible);
  if (!items.length) return <>{children}</>;
  return (
    <Amount
      items={items}
      auto={entries.filter(automatic).reduce((n, t) => n + amount(t), 0)}
      board={board}
    >
      {children}
    </Amount>
  );
}
function Amount({
  items,
  auto,
  board,
  children,
}: {
  items: Trade[];
  auto: number;
  board: ReturnType<typeof useBoard>;
  children: React.ReactNode;
}) {
  const [mode, show] = useState(0),
    timer = useRef<number>(0),
    button = useRef<HTMLButtonElement>(null),
    pop = useRef<HTMLDivElement>(null),
    id = useId();
  const close = () => {
    clearTimeout(timer.current);
    show(0);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!mode) return;
    const box = pop.current!,
      trigger = button.current!;
    const place = () => {
      const r = trigger.getBoundingClientRect(),
        w = box.offsetWidth,
        h = box.offsetHeight;
      box.style.left =
        Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      box.style.top =
        Math.max(
          8,
          Math.min(
            innerHeight - h - 8,
            r.bottom + 8 + h > innerHeight ? r.top - h - 8 : r.bottom + 8,
          ),
        ) + 'px';
    };
    place();
    if (mode === 2) box.querySelector('button')?.focus({ preventScroll: true });
    function outside(e: Event) {
      if (!box.contains(e.target as Node) && !trigger.contains(e.target as Node)) close();
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        trigger.focus({ preventScroll: true });
        close();
      }
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [mode, board.data]);
  const go = (ids: string[]) => {
    close();
    window.dispatchEvent(new CustomEvent('show-duel', { detail: ids }));
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="duel-trigger text-button"
        aria-haspopup="dialog"
        aria-expanded={mode === 2}
        aria-describedby={mode === 1 ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse' && !mode)
            timer.current = window.setTimeout(() => show(1), 250);
        }}
        onPointerLeave={() => {
          if (mode !== 2) close();
        }}
        onFocus={() => {
          if (!mode) show(1);
        }}
        onBlur={() => {
          if (mode === 1) close();
        }}
        onClick={() => {
          clearTimeout(timer.current);
          show(mode === 2 ? 0 : 2);
        }}
      >
        {children}
      </button>
      {mode > 0 &&
        createPortal(
          <div
            id={id}
            ref={pop}
            className="duel-pop"
            role={mode === 2 ? 'dialog' : 'tooltip'}
            aria-label={mode === 2 ? '逐笔评价' : undefined}
          >
            {items.length > 1 && (
              <strong>
                {names[items[0].asset]} · {items.length} 笔手动记录
              </strong>
            )}
            {items.slice(0, 3).map((t) => {
              const x = board.data?.cases.find((v) => v.id === t.id);
              return (
                <div key={t.id}>
                  <b>
                    {board.error
                      ? '评价读取失败'
                      : x
                        ? opinion(x)
                        : board.data
                          ? '暂无评价'
                          : '正在读取…'}
                  </b>
                  <small>
                    {bj(t.createdAt).slice(11)} · {side(t.type)} {cash(amount(t))}
                  </small>
                  {x && (
                    <>
                      <small data-side={x && winner(x)}>
                        T+60 · {route(x)} ·{' '}
                        {x.official
                          ? (x.verdict ?? '正式 · 待验证')
                          : (x.excludedReason ?? '仅回放')}
                      </small>
                      {x.timing && <small>{timingHint(x)}</small>}
                      {!!x.grace_fields?.length && (
                        <small>评审时行情等待同步 · 采用 {x.reference_date}</small>
                      )}
                      <span>{x.reason}</span>
                    </>
                  )}
                  {mode === 2 && (
                    <button onClick={() => go([t.id])}>
                      查看对决 <ChevronRight size={13} />
                    </button>
                  )}
                </div>
              );
            })}
            {!!auto && <small>自动定投 {cash(auto)} · 不参赛</small>}
            {items.length > 3 &&
              (mode === 2 ? (
                <button onClick={() => go(items.map((t) => t.id))}>
                  查看全部 {items.length} 笔
                </button>
              ) : (
                <small>点击查看全部</small>
              ))}
          </div>,
          document.body,
        )}
    </>
  );
}
const price = (p?: Price) =>
  p
    ? [
        p.date,
        p.series,
        p.price,
        p.fx ? '汇率 ' + p.fx + ' · ' + p.fxDate : '',
        p.source,
        'v' + p.version,
      ]
        .filter(Boolean)
        .join(' ')
    : '—';
function Detail({ x }: { x: Duel }) {
  const ev = x.history?.[0],
    input = ev?.input,
    original = x.history?.find((e) => e.review_id === x.reviewId),
    r = original?.review?.result;
  return (
    <div className="duel-detail">
      <strong>
        {title(x)} {cash(x.rawFen)} · {x.status}
      </strong>
      <small>
        交易 {x.id} · {bj(x.created)} 北京时间 ·{' '}
        {input?.channel === 'chat' ? '对话' : input?.channel === 'web' ? '网页' : '历史账本'}
      </small>
      <p>
        {x.rule} ·{' '}
        {x.official ? (
          <>
            {x.season} 赛季 · <span data-side={winner(x)}>{x.verdict ?? '待验证'}</span>
          </>
        ) : (
          x.excludedReason
        )}
      </p>
      {x.timing && (
        <>
          <p>{timingHint(x)}</p>
          <small>
            交易归属日 {x.recorded} · 实际记录 {bj(x.recorded_at)} · 比赛起价日 {x.day} ·{' '}
            {x.benchmark_price
              ? x.benchmark_price.price +
                (x.benchmark_price.fx ? ' × 汇率 ' + x.benchmark_price.fx : '')
              : '等待起价'}
          </small>
          <small>
            市场信息截止 {bj(x.market_cutoff)} · 冻结 {bj(x.snapshot_frozen_at)} · 封存{' '}
            {bj(x.sealed)}
          </small>
          <small>
            AI 行情日期 {x.reference_date ?? '—'} ·{' '}
            {x.grace_fields?.length ? '评审时行情等待同步，使用宽限期' : '未使用宽限期'}
          </small>
        </>
      )}
      {x.transfer && (
        <p>
          渠道迁移 {cash(x.transfer.fen)} · 净变化 {cash(x.fen)} · 间隔 {x.transfer.days} 天 ·{' '}
          {x.side === 'sell' ? '离场相对持有 ' + pct(x.transfer.d) : '迁移差额见原卖出'} · 关联{' '}
          {x.transfer.other}
        </p>
      )}
      {x.reused != null && <p>沿用原金额 {cash(x.reused)} 的点评，未重新抽取意见。</p>}
      {(x.group?.length ?? 0) > 1 && (
        <p>
          同方向拆单 {x.group!.length} 笔 ·{' '}
          {x.official ? '本组计分首判 ' + probability(x.scoreBp ?? null) : '逐笔展示，不计分'}
        </p>
      )}
      {r ? (
        <>
          <b>
            {opinion(x)} · {x.side === 'sell' ? '卖出后持现' : '买入后持有'}在第 60
            个交易日胜过原状的概率
          </b>
          {r.evidence.map((f: any) => (
            <p key={f.field}>
              {titles[f.field] ?? f.field} · {f.text}
            </p>
          ))}
          <p>最强反证　{r.counterpoint}</p>
          <p>配置　{r.fit.reason}</p>
          <p>执行　{r.execution.reason}</p>
          <small>
            {original.review.source} ·{' '}
            {original.review.channel === 'chat' ? '按笔领取' : '队列领取'} · 模型{' '}
            {original.review.model} · 推理 {original.review.reasoning} · 封存 {bj(x.sealed)} · 回执{' '}
            {x.reviewId}
          </small>
        </>
      ) : (
        <p>{x.reason}</p>
      )}
      {input && (
        <>
          <small>
            首次确认 {bj(input.first)} · 按时封存截止 {bj(ev.deadline)} · 蓝图{' '}
            {input.blueprint ?? '—'} · 快照 {input.snapshot ?? '—'} · 事前讨论未知
          </small>
          <p>
            缺项　
            {Array.from(new Set<string>([...input.missing, ...(r?.missing ?? [])]))
              .map((k) => titles[k] ?? k)
              .join('、') || '无'}
          </p>
        </>
      )}
      <p>
        起点 {x.day}
        {x.estimated ? (x.kind === 'official' ? '（基准收盘日）' : '（按记录日估算）') : ''} ·
        活期年化 {pct(x.rate)} · 不含费用及跟踪误差
      </p>
      {x.results.map((p) => (
        <details key={p.h}>
          <summary>
            T+{p.h}
            {p.h === 60 ? ' 主赛' : ' 观察'}　
            {p.reason ?? p.day + '　相对原状 ' + pct(p.d) + '　' + cash(p.d! * x.fen)}
          </summary>
          <p>
            用户 {pct(p.user)} · 原状 {pct(p.hold)} · 现金 {pct(p.cash)} · 自然日 {p.days ?? '—'}
          </p>
          <small>
            {price(p.from)} → {price(p.to)}
          </small>
        </details>
      ))}
      <details>
        <summary>冻结输入与修订历史 · {x.history?.length ?? 0} 版</summary>
        <pre>{JSON.stringify({ versions: x.history, settlements: x.archive }, null, 2)}</pre>
      </details>
    </div>
  );
}

function Records({ data, ids }: { data: Board; ids: string[] }) {
  const [filters, set] = useState<string[]>([]),
    [limit, more] = useState(20);
  const columns = ['年份', '资产', '动作', '立场', '状态', '分歧', '记录时段'];
  const values = (x: Duel) => [
    x.recorded.slice(0, 4),
    names[x.asset],
    side(x.side),
    x.bp == null ? '未评分' : stance(x.bp),
    x.status,
    x.official
      ? x.verdict === '你赢' || x.verdict === 'AI 赢'
        ? '有效分歧'
        : (x.scoreBp ?? 5000) < 5000
          ? '反对'
          : '支持'
      : '不计分',
    timingLabel(x),
  ];
  const rows = data.cases.filter(
    (x) => ids.includes(x.id) || (!ids.length && x.kind !== 'replay' && x.kind !== 'transfer'),
  );
  const visible = rows.filter((x) => values(x).every((v, i) => !filters[i] || filters[i] === v));
  return (
    <section className="panel">
      <div className="bp-line">
        <h2>对决记录</h2>
        <small>{visible.length} 笔</small>
      </div>
      <div className="duel-filters">
        {columns.map((label, i) => (
          <select
            key={label}
            aria-label={label}
            value={filters[i] ?? ''}
            onChange={(e) => {
              const a = filters.slice();
              a[i] = e.target.value;
              set(a);
              more(20);
            }}
          >
            <option value="">全部{label}</option>
            {Array.from(new Set(rows.map((v) => values(v)[i]))).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      {!visible.length && <p>暂无匹配的对决记录</p>}
      {visible.slice(0, limit).map((x) => {
        const p = horizon(x);
        return (
          <details key={x.id} open={ids.length === 1} className="duel-record">
            <summary>
              <span>
                {title(x)}
                <small>
                  {x.recorded} · {cash(x.rawFen)}
                  {x.timing === 'after_close' ? ' · 收盘后记录' : ''}
                </small>
              </span>
              <span>
                {opinion(x)}
                <small data-side={winner(x)}>
                  {x.official
                    ? stance(x.bp) + ' · ' + (x.verdict ?? '正式 · 待验证')
                    : (x.excludedReason ?? route(x))}
                </small>
              </span>
              <span>
                {x.settlement_status === 'waiting_price'
                  ? '等待 ' + x.day + ' 基准价'
                  : p?.d == null
                    ? (p?.reason ?? '迁移不计分')
                    : '路径差 ' + pct(p.d)}
                <small>
                  {p?.day
                    ? 'T+60 · ' + p.day + ' · ' + cash(p.d! * x.fen)
                    : x.estimated && !x.official
                      ? '起价日待核实'
                      : 'T+60 待验证'}
                </small>
              </span>
              <ChevronRight size={16} />
            </summary>
            <Detail x={x} />
          </details>
        );
      })}
      {limit < visible.length && <button onClick={() => more(limit + 20)}>查看更多</button>}
    </section>
  );
}
export function Battle({ ids, back }: { ids: string[]; back: () => void }) {
  const { data: b, error } = useBoard(),
    [replay, change] = useState(false),
    [selectedYear, chooseYear] = useState('');
  if (error || !b)
    return (
      <section className="panel">{error ? '暂时无法读取对决记录' : '正在核对评审和行情…'}</section>
    );
  const year = selectedYear || String(b.year);
  const seasonCases = b.cases.filter((x) => x.recorded.startsWith(year));
  const rows = seasonCases.filter((x) => x.kind === 'official' || x.kind === 'research');
  const s = year === String(b.year) ? b.summary : seasonStats(seasonCases, b.asOf);
  const active = Number(year) >= 2027 && b.official;
  const leaders = rows.filter((x) => x.official && x.group?.[0] === x.id);
  const next = leaders.filter((x) => !x.verdict).sort((a, b) => a.day.localeCompare(b.day))[0];
  const recent = leaders
    .filter((x) => x.verdict)
    .sort((a, b) => horizon(b)!.day!.localeCompare(horizon(a)!.day!))[0];
  const years = Array.from(
    new Set([
      String(b.year),
      ...b.cases
        .filter((x) => x.kind === 'official' || x.kind === 'research')
        .map((x) => x.recorded.slice(0, 4)),
    ]),
  )
    .sort()
    .reverse();
  const latest = rows.filter((x) => x.sealed).sort((a, b) => b.sealed!.localeCompare(a.sealed!))[0];
  const done = b.cases
    .filter((x) => horizon(x)?.d != null)
    .sort((a, b) => horizon(a)!.day!.localeCompare(horizon(b)!.day!));
  const oldest = rows
    .filter((x) => !x.sealed && ['评估中', '等待评估', '等待重试'].includes(x.status))
    .sort((a, b) => a.created.localeCompare(b.created))[0];
  const metrics = [
    ['平局', s.tie],
    ['共同正确', s.both],
    ['共同失误', s.wrong],
    ['待验证', s.wait],
    ['缺席', s.absent],
    ['分歧率', pct(s.disagreement)],
    ['采纳 AI 差额', s.n ? cash(s.edge) : '—'],
  ];
  return (
    <div className="duel">
      {ids.length ? (
        <button onClick={back}>
          <ArrowLeft size={16} />
          返回配置执行
        </button>
      ) : (
        <>
          <div className="segmented">
            <GlassLens grouped />
            {['本赛季', '历史回放'].map((v, i) => (
              <button
                key={v}
                className={replay === !!i ? 'selected' : ''}
                aria-pressed={replay === !!i}
                onClick={() => change(!!i)}
              >
                {v}
              </button>
            ))}
          </div>
          {replay ? (
            <section className="panel">
              <h2>历史回放</h2>
              <p>
                {b.cases.length} 笔手动记录 · {done.length} 笔有 T+60
                结果。按交易当时的活期假设对照，不补写历史判断。
              </p>
            </section>
          ) : (
            <>
              <section className="panel duel-head">
                <div className="bp-line">
                  <b>
                    {year} {active ? '正式赛季' : '季前研究'}
                  </b>
                  {years.length > 1 ? (
                    <select
                      aria-label="切换赛季"
                      value={year}
                      onChange={(e) => chooseYear(e.target.value)}
                    >
                      {years.map((y) => (
                        <option key={y} value={y}>
                          {y === String(b.year) ? y + ' · 当前' : y}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <small>{active ? 'T+60 计分' : '2027 年 1 月 1 日开赛'}</small>
                  )}
                </div>
                <div className="duel-score">
                  <span data-side="human">你赢 {s.win}</span>
                  <Swords size={30} aria-hidden="true" />
                  <span data-side="ai">AI 赢 {s.loss}</span>
                </div>
                <p>
                  {!active ? (
                    '季前点评永久保留，不计入正式比分。'
                  ) : !leaders.length ? (
                    '等待首场对决'
                  ) : s.rate == null ? (
                    '暂无有效分歧 · 仅统计 T+60 到期且差异显著的正式分歧。'
                  ) : (
                    <>
                      T+60 分歧胜率 · <span data-side="human">你 {pct(s.rate)}</span> ·{' '}
                      <span data-side="ai">AI {pct(1 - s.rate)}</span>
                    </>
                  )}
                </p>
                <div className="duel-metrics">
                  {metrics.map(([label, value]) => (
                    <div key={label}>
                      <small>{label}</small>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
              </section>
              <section className="panel">
                <h2>赛程与走势</h2>
                <div className="duel-schedule">
                  {(
                    [
                      ['最近封存', latest ? title(latest) + ' · ' + latest.status : '暂无封存'],
                      [
                        '等待验证',
                        next ? title(next) + ' · ' + horizon(next)?.reason : '暂无待验证对决',
                      ],
                      [
                        '最近揭晓',
                        recent ? (
                          <>
                            {title(recent)} ·{' '}
                            <span data-side={winner(recent)}>{recent.verdict}</span>
                          </>
                        ) : (
                          '暂无正式结果'
                        ),
                      ],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <small>{k}</small>
                      {v}
                    </div>
                  ))}
                </div>
                <p>
                  {active ? '参评记录' : '研究记录'} {rows.length} 笔 · 待点评{' '}
                  {rows.filter((x) => !x.sealed && x.deadline && x.deadline >= b.asOf).length} ·
                  等待起价 {leaders.filter((x) => x.pricing_status === 'waiting').length} · 待补行情{' '}
                  {
                    leaders.filter(
                      (x) =>
                        x.pricing_status !== 'waiting' &&
                        horizon(x)?.reason &&
                        !horizon(x)?.reason?.startsWith('待到期'),
                    ).length
                  }{' '}
                  · 待到期 {leaders.filter((x) => horizon(x)?.reason?.startsWith('待到期')).length}
                </p>
                <small>
                  分歧净胜场 {s.win - s.loss}。机会差额可能重复计入同一笔资金，不能视为账户收益。
                </small>
              </section>
            </>
          )}
        </>
      )}
      <Records
        key={year + String(replay) + ids.join()}
        ids={ids}
        data={
          replay
            ? {
                ...b,
                cases: b.cases.map((x) => ({
                  ...x,
                  kind: 'history',
                  official: false,
                  verdict: undefined,
                  scoreBp: undefined,
                  group: undefined,
                  excludedReason: '客观回放',
                  bp: null,
                  status: x.transfer ? '渠道迁移' : '客观回放',
                  history: [],
                  reason: '只比较两条路径',
                })),
              }
            : ids.length
              ? b
              : { ...b, cases: seasonCases }
        }
      />
      <details className="panel">
        <summary>能力对比与建仓阶段</summary>
        <p>
          {s.win + s.loss < 10 ? '有效分歧不足 10 组，样本积累中。' : ''}正式到期 {s.n} 组 ·{' '}
          <span data-side="human">你 {pct(s.human)}</span> ·{' '}
          <span data-side="ai">AI {pct(s.ai)}</span> · 持现 {pct(s.cash)} · 持有 {pct(s.hold)}
        </p>
        <p>
          Brier {s.brier?.toFixed(4) ?? '—'} · 固定 50% 对照 0.25 · 每万元{' '}
          {cash(s.per10k == null ? null : s.per10k * 100)} · 等权 {pct(s.equal)}
        </p>
        <small>
          正式样本 ·{' '}
          {s.calibration
            .map((x) => x.low / 100 + '–' + x.high / 100 + '% ' + x.n + ' 组')
            .join('　')}
        </small>
        <h3>手动买卖 · 仅观察</h3>
        {b.coverage.map((x) => (
          <p key={x.asset}>
            {names[x.asset]}　
            {['buy', 'sell']
              .map(
                (a) =>
                  side(a) +
                  ' ' +
                  b.cases.filter((y) => y.asset === x.asset && y.side === a).length +
                  ' 笔',
              )
              .join(' · ')}
          </p>
        ))}
        <p>同向间隔不超过 10 个交易日，反向或日历不明时分段。重叠区间不能视为独立试验。</p>
        {b.phases.map((p, i) => (
          <p key={i}>
            {names[p.asset]} · {side(p.side)}　{p.start} 至 {p.end}　到期 {p.n}/{p.count}
            　等权路径差 {pct(p.d)}　{cash(p.edge)}
          </p>
        ))}
      </details>
      <details className="panel">
        <summary>规则与运行情况</summary>
        <p>
          {b.rule} · 伙伴评审{b.paused ? '暂停' : '开放领取'} · 结算
          {b.settlementPaused ? '暂停' : '启用'} · 定投排除 {b.auto} 笔 · 其他排除 {b.excluded} 笔
        </p>
        <p>
          最近封存 {bj(b.latest)} · 结算扫描 {bj(b.check)} · 异常 {b.failed} 笔
        </p>
        <p>
          最老待办{' '}
          {oldest
            ? Math.max(0, Math.floor((Date.now() - Date.parse(oldest.created)) / 60000)) + ' 分钟'
            : '无'}{' '}
          · 最近封存延迟{' '}
          {latest?.sealed
            ? Math.max(
                0,
                Math.round((Date.parse(latest.sealed) - Date.parse(latest.created)) / 1000),
              ) + ' 秒'
            : '—'}{' '}
          · 当季点评覆盖 {rows.filter((x) => x.sealed).length}/{rows.length} 笔
        </p>
        <p>
          北京时间 2027 年 1 月 1 日起按交易年计分。首次确认后 15
          分钟内封存，超时仅留研究点评。网页录入或对话中断可能缺席。收盘价和研究写入触发结算。
        </p>
        <p>
          认可度衡量第 60 个交易日用户路径严格胜过原状的概率，50% 起为支持。路径差绝对值小于 0.10%
          为平局。现金按活期年化复利和实际自然日计，美股按两端汇率换算。优先按实际计价日或已核实的产品规则计价。简记按交易归属日收盘价估算，休市顺延。盘后评审只用收盘时已公开的事实。上一交易日行情最晚可用到下次开盘前，结算仍等正确起价。
        </p>
        <details className="research-data">
          <summary>
            研究数据覆盖 · {b.coverage.filter((v) => v.ready).length}/{b.coverage.length} 类可评审
          </summary>
          <small>
            北京时间 · 仅表示市场证据是否齐全。无精确发布时间时按站点首次入库使用。中证红利采用
            000922 价格指数，不含红利再投资。
          </small>
          {b.coverage.map((v) => (
            <details key={v.asset}>
              <summary>
                {v.asset === 'DIVIDEND' ? '中证红利' : names[v.asset]}　{v.available.length}/
                {v.required.length}　
                {v.ready
                  ? v.waiting_for_sync
                    ? '可评审 · 行情等待同步'
                    : '可评审'
                  : [
                      ...v.missing.map((k) => '缺少' + titles[k]),
                      ...v.stale.map((k) => titles[k] + '过期'),
                    ].join('、')}
              </summary>
              {v.waiting_for_sync && (
                <small>
                  参考 {v.reference_date} · 待同步 {v.expected_date} · 宽限至{' '}
                  {bj(v.grace_until ?? undefined)} 前
                </small>
              )}
              {v.required.map((k) => {
                const f = v.indicators[k];
                return (
                  <div className="research-line" key={k}>
                    <div>
                      <b>{titles[k]}</b>　
                      {f ? (f.unit === 'ratio' ? pct(f.value) : f.value + ' ' + f.unit) : '—'}　
                      {v.reasons[k] ?? (v.grace_fields.includes(k) ? '同步宽限期' : '有效')}
                    </div>
                    {f && (
                      <>
                        <small>
                          {f.series_id} {f.basis} {f.window} · 观测 {bj(f.observed)} · 采集{' '}
                          {bj(f.collected)} · 入库 {bj(f.acquired)}
                        </small>
                        <small>
                          发布 {f.published ? bj(f.published) : '未提供'} · 有效至{' '}
                          {bj(f.valid_until)} · v{f.version} ·{' '}
                          {f.source.startsWith('https://') ? (
                            <a href={f.source} target="_blank" rel="noopener noreferrer">
                              {f.source_name} ↗
                            </a>
                          ) : (
                            f.source_name
                          )}
                        </small>
                      </>
                    )}
                  </div>
                );
              })}
            </details>
          ))}
        </details>
        <details>
          <summary>研究档案 · 只读</summary>
          <pre>{b.profile ? JSON.stringify(b.profile, null, 2) : '未加载'}</pre>
        </details>
      </details>
    </div>
  );
}
