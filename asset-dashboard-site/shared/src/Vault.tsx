import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Box,
  Layers3,
  History,
  Target,
} from 'lucide-react';
import type { State } from './domain';
import { balances, defaultPlan, historyRange } from './wealth';
import {
  DESK,
  deskShare,
  coverPiles,
  groupPiles,
  physical,
  type Display,
  type Part,
} from './vaultLayout';

export const cash = (v: number) =>
  '¥' + (v / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const percent = (v: number, base: number) =>
  base ? ((100 * v) / base).toFixed(2) + '%' : '—';
export const signed = (v: number) => (v < 0 ? '−' : v > 0 ? '+' : '') + cash(Math.abs(v));
export function Choices({
  label,
  values,
  value,
  pick,
}: {
  label: string;
  values: string[];
  value: string;
  pick: (v: string) => void;
}) {
  return (
    <div className="wv-choices" role="group" aria-label={label}>
      {values.map((v) => (
        <button key={v} aria-pressed={value === v} onClick={() => pick(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
// One welcome per page load, even when the overview is revisited or unmasked.
let greeted = false;
function RollingTotal({ amount }: { amount: number }) {
  const formatted = cash(amount);
  return (
    <div
      className="wv-total"
      style={{ '--digits': Math.max(13, formatted.length) } as React.CSSProperties}
      aria-label={formatted}
      role="img"
      key={formatted}
    >
      {Array.from(formatted, (ch, i) =>
        /[0-9]/.test(ch) ? (
          <span key={i} aria-hidden="true" className="wv-digit">
            <span
              className="wv-reel"
              data-roll={Array.from({ length: 10 }, (_, j) => (Number(ch) + j) % 10).join('\n')}
            >
              {ch}
            </span>
          </span>
        ) : (
          <span aria-hidden="true" key={i}>
            {ch}
          </span>
        ),
      )}
    </div>
  );
}
function roll(canvas: HTMLCanvasElement) {
  const reels = canvas.closest('dialog')?.querySelectorAll('.wv-reel');
  reels?.forEach((reel, index) =>
    reel.animate([{ transform: 'translateY(10em)' }, { transform: 'translateY(0)' }], {
      duration: 895 + Math.min(index, 10) * 59,
      easing: 'cubic-bezier(.18,.55,.24,1)',
    }),
  );
}
type Engine = ReturnType<typeof import('./vaultScene').mount>;
function Stage({
  display,
  select,
  engine,
}: {
  display: Display;
  select: (s: string) => void;
  engine: React.RefObject<Engine | null>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    latest = useRef(display);
  const [failed, fail] = useState(false),
    [ready, setReady] = useState(false);
  const tooLarge =
    display.parts.reduce((n, p) => n + Math.ceil(p.amount / 1e6), 0) > 15000 ||
    display.goal > 15000000000;
  const fallback = failed || tooLarge;
  useEffect(() => {
    latest.current = display;
    engine.current?.update(display);
  }, [display]);
  useEffect(() => {
    if (fallback) return;
    const el = canvas.current!;
    let gone = false;
    const error = () => fail(true);
    el.addEventListener('vault-failed', error);
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        obs.disconnect();
        import('./vaultScene')
          .then(({ mount }) => {
            if (!gone) {
              const welcome = latest.current.cover && !greeted;
              engine.current = mount(
                el,
                latest.current,
                select,
                welcome ? () => roll(el) : undefined,
              );
              if (welcome) greeted = true;
              setReady(true);
            }
          })
          .catch(() => {
            if (!gone) error();
          });
      },
      { rootMargin: '240px' },
    );
    obs.observe(el);
    return () => {
      gone = true;
      obs.disconnect();
      el.removeEventListener('vault-failed', error);
      engine.current?.dispose();
      engine.current = null;
    };
  }, [fallback, select]);

  const max = Math.max(1, display.goal, ...display.parts.map((t) => t.amount));
  return (
    <div className="wv-stage">
      {fallback ? (
        <div className="wv-flat">
          <p>等值体量 · 二维视图</p>
          {display.parts.map((t) => (
            <button key={t.id} onClick={() => select(t.id)}>
              <span>
                {t.name} · {cash(t.amount)}
              </span>
              <i style={{ width: percent(t.amount, max) }} />
            </button>
          ))}
          {display.goal > 0 && <span>目标 {cash(display.goal)}</span>}
        </div>
      ) : (
        <>
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="等值百元纸币三维场景，拖动旋转，滚轮或双指缩放，双击复位，方向键旋转，加减键缩放，0 键复位"
          />
          {!ready && <span className="wv-wait">正在准备桌面…</span>}
        </>
      )}
    </div>
  );
}
const modes = ['全部财富', '资产解构', '财富时光机', '目标建设'];
const modeIcons = [Box, Layers3, History, Target];
const scopes = ['总金融资产', 'FIRE 可投资资产'];
const ranges = ['1 个月', '3 个月', '半年', '1 年', '全部历史'];
const durations = [1, 3, 6, 12, 0];
export type Trial = { after: number; stress: number };
export function Vault({
  state,
  trial,
  goalOnly,
  overview,
}: {
  state: State;
  trial?: Trial;
  goalOnly?: boolean;
  overview?: { amount: number; comparison: React.ReactNode };
}) {
  const [mode, setMode] = useState(trial || goalOnly ? modes[3] : modes[0]),
    [scope, setScope] = useState(scopes[0]),
    [group, groupBy] = useState('三大类'),
    [arrange, layout] = useState('自然堆叠'),
    [panel, popup] = useState(''),
    [detail, expand] = useState(false),
    [props, showProps] = useState(true),
    [quality, renderQuality] = useState<NonNullable<Display['quality']>>('自动'),
    [scale, setScale] = useState('自适应');
  const [focus, select] = useState(''),
    [date, setDate] = useState(''),
    [full, open] = useState(false);
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1),
    [range, changeRange] = useState(0),
    [baseline, compare] = useState(false),
    [groupPlayback, setGroupPlayback] = useState(false),
    [shown, show] = useState('实际');
  const engine = useRef<Engine | null>(null);
  const hit = React.useCallback((id: string) => {
    if (id === 'all') popup('资产详情');
    else select(id);
  }, []);
  const host = useRef<HTMLDialogElement>(null);
  const timeline = mode === modes[2],
    target = mode === modes[3],
    breakdown = mode === modes[1],
    single = mode === modes[0] && arrange === '单列高度';
  const history = useMemo(
    () => historyRange(state.snapshots, timeline ? range : 0),
    [range, timeline, state],
  );
  const last = history.length - 1,
    found = history.findIndex((s) => s.date === date),
    idx = found < 0 ? last : found;
  const s = history[idx],
    fire = scope === scopes[1],
    b = useMemo(() => balances(state, s, fire), [state, s, fire]);
  const start = balances(state, history[0], fire).all;
  const delta = idx ? b.all - balances(state, history[idx - 1], fire).all : 0;
  const simulated = trial && shown !== '实际';
  const value = simulated ? (shown === '建仓后' ? trial.after : trial.stress) : b.all;
  const goal = (state.blueprint ?? defaultPlan).goal;
  const cover = !!overview && !full;
  const ModeIcon = modeIcons[modes.indexOf(mode)];
  const frameHeight = useMemo(() => {
    if (!timeline) return;
    const peak = history.reduce((max, item) => {
      const sums = balances(state, item, fire);
      if (baseline) return Math.max(max, Math.min(start, sums.all), sums.all - start);
      if (groupPlayback) return Math.max(max, ...sums.modules.map((m) => m.amount));
      return Math.max(max, sums.all);
    }, 0);
    const distribute = baseline || groupPlayback ? groupPiles : coverPiles;
    return Math.max(...distribute(Math.min(peak, 15000 * 1e6)).map((p) => p.height));
  }, [timeline, baseline, groupPlayback, history, state, fire, start]);
  const display = useMemo<Display>(() => {
    let parts: Part[] = [{ id: 'all', name: '全部', amount: value }];
    if (breakdown && group !== '全部') parts = group === '三大类' ? b.modules : b.parts;
    if (timeline && (baseline || groupPlayback)) {
      parts = baseline
        ? [
            { id: 'base', name: '起点留存', amount: Math.min(value, start) },
            { id: 'extra', name: '净增加', amount: Math.max(0, value - start) },
          ]
        : b.modules;
    }
    return {
      // The still life is a layout, independent of the dialog's presentation.
      cover: !!overview && !target && parts.length === 1 && (timeline || arrange === '自然堆叠'),
      frameHeight,
      parts,
      focus: parts.length > 1 ? focus : '',
      natural: (timeline || arrange === '自然堆叠') && parts.length === 1,
      props,
      quality,
      fixed: scale === '固定尺度',
      single,
      goal: target ? goal : 0,
      lock: timeline || !!trial || !!goalOnly,
    };
  }, [
    !!overview,
    groupPlayback,
    frameHeight,
    mode,
    value,
    arrange,
    props,
    quality,
    b,
    group,
    focus,
    breakdown,
    timeline,
    baseline,
    start,
    single,
    target,
    goal,
    scale,
    trial,
    goalOnly,
  ]);
  function exit() {
    play(false);
    popup('');
    open(false);
    if (overview) {
      // The dashboard always refers to the latest unfiltered total.
      setMode(modes[0]);
      setDate('');
      select('');
      setScope(scopes[0]);
      layout('自然堆叠');
    }
  }
  const active = display.parts.find((t) => t.id === display.focus);
  const metrics = physical(active?.amount ?? value);
  useEffect(() => {
    if (!playing) return;
    if (idx >= last) {
      play(false);
      return;
    }
    let timer: number | undefined;
    let visible = false;
    const manage = () => {
      clearTimeout(timer);
      if (visible && !document.hidden)
        timer = window.setTimeout(() => setDate(history[idx + 1].date), 1600 / speed);
    };
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      manage();
    });
    observer.observe(host.current!);
    document.addEventListener('visibilitychange', manage);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', manage);
    };
  }, [idx, last, speed, playing, history]);
  useEffect(() => {
    if (!full) return;
    const el = host.current!,
      y = scrollY,
      overflow = document.body.style.overflow;
    el.close();
    el.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      el.close();
      el.setAttribute('open', '');
      document.body.style.overflow = overflow;
      window.scrollTo(0, y);
    };
  }, [full]);
  function seek(i: number) {
    play(false);
    setDate(history[i].date);
  }
  const summary = active?.amount ?? value;
  const info = (
    <div className="wv-info">
      <span>
        {metrics.full} 整叠 · 余 {cash(metrics.rest)}
      </span>
      <span>
        约 {Math.round(metrics.notes).toLocaleString('zh-CN')} 张 · 单列{' '}
        {(metrics.height / 1000).toFixed(3)} m
      </span>
      <span>
        {metrics.kg.toFixed(2)} kg · {metrics.litres.toFixed(2)} L
      </span>
      {!single && display.parts.length === 1 && (
        <span>
          按 {DESK.width / 10} × {DESK.depth / 10} cm 桌面折算，纸叠占地{' '}
          {(deskShare(value, display.natural, display.cover || target) * 100).toFixed(1)}
          %（不计间隙）
        </span>
      )}
    </div>
  );
  const dateLabel = s.date.replaceAll('-', '.');
  const closePanel = () => popup('');
  function changeMode(v: string) {
    setMode(v);
    play(false);
    select('');
  }
  const scrollToDate = (node: HTMLButtonElement | null) => {
    if (node && node.parentElement)
      node.parentElement.scrollTop = node.offsetTop - node.parentElement.clientHeight / 2;
  };
  return (
    <dialog
      ref={host}
      open
      aria-label="私人金库"
      className={'wv-vault' + (full ? ' wv-full' : cover ? ' wv-cover' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && panel) {
          e.preventDefault();
          closePanel();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (panel) closePanel();
        else exit();
      }}
    >
      <Stage display={display} select={hit} engine={engine} />
      {cover && overview ? (
        <>
          <div className="wv-caption">
            <div className="label">总资产</div>
            <RollingTotal amount={overview.amount} />
            {overview.comparison}
          </div>
          <button
            className="wv-enter"
            title="打开私人金库"
            onClick={() => open(true)}
            aria-label="打开私人金库"
          >
            <Maximize2 size={18} strokeWidth={1.55} />
          </button>
        </>
      ) : (
        <div className="wv-overlay" inert={!!panel}>
          {full && (
            <button className="wv-settings wv-leave" onClick={exit} aria-label="退出全屏">
              <Minimize2 size={19} />
            </button>
          )}
          <div className="wv-top">
            <div className="wv-title">
              <ModeIcon strokeWidth={1.5} />
              {mode === modes[0] ? '私人金库' : mode}
            </div>
            <strong
              className="wv-money"
              key={summary}
              style={summary >= 10000000000 ? { fontSize: 'var(--font-title)' } : undefined}
            >
              {cash(summary)}
            </strong>
            <div className="wv-units">
              约 {Math.round(summary / 1e6).toLocaleString('zh-CN')} 叠　·　{metrics.kg.toFixed(1)}{' '}
              kg　·　{metrics.litres.toFixed(1)} L
            </div>
            {active ? (
              <button className="wv-tag" onClick={() => select('')}>
                {active.name} · {percent(active.amount, value)} <X size={13} />
              </button>
            ) : (
              (simulated || fire || single) && (
                <div className="wv-tag">
                  {simulated ? shown : scope}
                  {single ? ' · 房门 2 m' : ''}
                </div>
              )
            )}
          </div>
          <button
            className="wv-settings"
            title="金库设置"
            aria-label="金库设置"
            onClick={() => {
              popup('金库设置');
              play(false);
            }}
          >
            <SlidersHorizontal strokeWidth={1.65} size={22} />
          </button>
          <div className="wv-bottom">
            {breakdown && (
              <div className="wv-extra wv-breakdown">
                <Choices
                  label="拆分层级"
                  values={['全部', '三大类', '子类']}
                  value={group}
                  pick={(v) => {
                    groupBy(v);
                    select('');
                  }}
                />
                {display.parts.length > 1 && (
                  <div className="wv-strip" aria-label="资产选择">
                    <button aria-pressed={!focus} onClick={() => select('')}>
                      全部资产
                    </button>
                    {display.parts.map((p) => (
                      <button
                        key={p.id}
                        aria-pressed={focus === p.id}
                        onClick={() => select(focus === p.id ? '' : p.id)}
                      >
                        <strong>
                          {p.name} <small>{percent(p.amount, value)}</small>
                        </strong>
                        <span>{cash(p.amount)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {group === '子类' && !b.known && (
                  <small>
                    {b.invalid
                      ? '补充金额超出板块基金，暂未拆分。'
                      : '沪深 300 未单列，保留板块基金原金额。'}
                  </small>
                )}
              </div>
            )}
            {timeline && (
              <div className="wv-extra wv-replay">
                <div className="wv-run">
                  <button
                    onClick={() => {
                      popup('回放选项');
                      play(false);
                    }}
                  >
                    {ranges[durations.indexOf(range)]} · {speed}×
                  </button>
                  <span>
                    {baseline
                      ? '较起点 ' + signed(value - start)
                      : idx
                        ? '较上期 ' + signed(delta)
                        : '区间起点'}
                  </span>
                  {s.note && (
                    <button
                      onClick={() => {
                        play(false);
                        popup('当期备注');
                      }}
                    >
                      备注
                    </button>
                  )}
                </div>
                <div className="wv-track">
                  <button
                    aria-label={playing ? '暂停' : idx === last ? '重播' : '播放'}
                    onClick={() => {
                      if (!playing && idx === last) setDate(history[0].date);
                      play(!playing);
                    }}
                    disabled={!last}
                  >
                    {playing ? <Pause size={16} /> : <Play size={16} />}
                  </button>
                  <input
                    aria-label="历史时间轴"
                    type="range"
                    min={0}
                    max={last}
                    value={idx}
                    aria-valuetext={dateLabel}
                    style={{ '--elapsed': percent(idx, Math.max(1, last)) } as React.CSSProperties}
                    onChange={(e) => seek(+e.target.value)}
                  />
                </div>
              </div>
            )}
            {target && (
              <div className="wv-extra wv-progress">
                <strong>{percent(value, goal)}</strong>
                <div className="wv-goal">
                  <div>
                    <span>目标 {cash(goal)}</span>
                    <span>
                      {value > goal ? '超额 ' : '待建设 '}
                      {cash(Math.abs(goal - value))}
                    </span>
                  </div>
                  <div className="wv-meter" aria-hidden="true">
                    <i style={{ width: percent(Math.min(goal, value), goal) }} />
                  </div>
                </div>
              </div>
            )}
            {trial ? (
              <Choices
                label="模拟对照"
                values={['实际', '建仓后', '压力后']}
                value={shown}
                pick={(v) => {
                  show(v);
                  setScope(scopes[0]);
                }}
              />
            ) : goalOnly ? (
              <span>{dateLabel} · 目标建设</span>
            ) : (
              <>
                <div className="wv-date">
                  <button aria-label="上一期" disabled={!idx} onClick={() => seek(idx - 1)}>
                    <ChevronLeft />
                  </button>
                  <button
                    aria-label="选择历史日期"
                    onClick={() => {
                      play(false);
                      popup('选择历史日期');
                    }}
                  >
                    {dateLabel}
                  </button>
                  <button aria-label="下一期" disabled={idx === last} onClick={() => seek(idx + 1)}>
                    <ChevronRight />
                  </button>
                </div>
                <div className="wv-choices wv-modes" role="group" aria-label="金库模式">
                  {modes.map((item, i) => {
                    const Icon = modeIcons[i];
                    return (
                      <button
                        key={item}
                        aria-pressed={mode === item}
                        onClick={() => changeMode(item)}
                      >
                        <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
                        {item}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {panel && (
        <div
          className="wv-scrim"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePanel();
          }}
        >
          <section className="wv-sheet" role="dialog" aria-label={panel}>
            <div className="wv-head">
              <h2>{panel}</h2>
              <button autoFocus aria-label="关闭面板" onClick={closePanel}>
                <X size={18} />
              </button>
            </div>
            {panel === '金库设置' && (
              <>
                {!simulated && (
                  <div>
                    资产口径
                    <Choices
                      label="资产口径"
                      values={scopes}
                      value={scope}
                      pick={(v) => {
                        setScope(v);
                        select('');
                      }}
                    />
                  </div>
                )}
                {!timeline && (!breakdown || group === '全部') && (
                  <div>
                    现金布局
                    <Choices
                      label="现金布局"
                      values={
                        mode === modes[0]
                          ? ['自然堆叠', '整齐码放', '单列高度']
                          : ['自然堆叠', '整齐码放']
                      }
                      value={display.natural ? '自然堆叠' : single ? '单列高度' : '整齐码放'}
                      pick={layout}
                    />
                  </div>
                )}
                <div>
                  镜头模式
                  <Choices
                    label="镜头模式"
                    values={['自适应', '固定尺度']}
                    value={scale}
                    pick={setScale}
                  />
                </div>
                <div>
                  场景参照物
                  <Choices
                    label="场景参照物"
                    values={['显示', '隐藏']}
                    value={props ? '显示' : '隐藏'}
                    pick={(v) => showProps(v === '显示')}
                  />
                </div>
                <div>
                  渲染质量
                  <Choices
                    label="渲染质量"
                    values={['自动', '高', '性能优先']}
                    value={quality}
                    pick={(v) => renderQuality(v as typeof quality)}
                  />
                </div>
                <button aria-expanded={detail} onClick={() => expand(!detail)}>
                  详细物理指标 · {detail ? '收起' : '展开'}
                </button>
                {detail && info}
                {timeline && <button onClick={() => popup('回放选项')}>回放选项</button>}
                <div className="wv-shortcuts">
                  <button
                    onClick={() => {
                      engine.current?.reset();
                      closePanel();
                    }}
                  >
                    <RotateCcw size={16} />
                    恢复视角
                  </button>
                  {!single && (
                    <button
                      onClick={() => {
                        engine.current?.inspect();
                        closePanel();
                      }}
                    >
                      <ZoomIn size={16} />
                      近看纸张
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (full) exit();
                      else open(true);
                      closePanel();
                    }}
                  >
                    {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    {full ? '退出全屏' : '全屏查看'}
                  </button>
                </div>
                <small>拖动旋转，双指或滚轮缩放，双击复位。点击现金查看详情。</small>
              </>
            )}
            {panel === '选择历史日期' && (
              <div className="wv-picker">
                {history.map((item, i) => (
                  <button
                    key={item.date}
                    aria-pressed={idx === i}
                    ref={idx === i ? scrollToDate : undefined}
                    onClick={() => {
                      seek(i);
                      closePanel();
                    }}
                  >
                    {item.date.replaceAll('-', '.')}
                  </button>
                ))}
              </div>
            )}
            {panel === '回放选项' && (
              <>
                <Choices
                  label="时间范围"
                  values={ranges}
                  value={ranges[durations.indexOf(range)]}
                  pick={(v) => {
                    changeRange(durations[ranges.indexOf(v)]);
                    setDate('');
                    select('');
                  }}
                />
                <Choices
                  label="播放速度"
                  values={['0.5×', '1×', '1.5×', '2×']}
                  value={speed + '×'}
                  pick={(v) => setSpeed(parseFloat(v))}
                />
                {!baseline && (
                  <div>
                    回放布局
                    <Choices
                      label="回放布局"
                      values={['全部财富', '三大类']}
                      value={groupPlayback ? '三大类' : '全部财富'}
                      pick={(v) => {
                        setGroupPlayback(v === '三大类');
                        select('');
                      }}
                    />
                  </div>
                )}
                <label className="wv-check">
                  <input
                    type="checkbox"
                    checked={baseline}
                    onChange={(e) => {
                      compare(e.target.checked);
                      select('');
                    }}
                  />
                  固定起点对比
                </label>
                <small>余额变化含资金进出，不等同于投资损益。</small>
              </>
            )}
            {panel === '当期备注' && <p>{s.note}</p>}
            {panel === '资产详情' && (
              <>
                <span>
                  {simulated ? shown : scope} · {dateLabel}
                </span>
                <b>{cash(summary)}</b>
                {info}
              </>
            )}
          </section>
        </div>
      )}
    </dialog>
  );
}
