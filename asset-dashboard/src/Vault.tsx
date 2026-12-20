import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Box,
} from 'lucide-react';
import type { State } from './domain';
import { balances, defaultPlan, historyRange } from './wealth';
import { DESK, deskShare, physical, type Display, type Part } from './vaultLayout';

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
type Engine = ReturnType<typeof import('./vaultScene').mount>;
function Stage({
  display,
  select,
  full,
  toggle,
}: {
  display: Display;
  select: (s: string) => void;
  full: boolean;
  toggle: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<Engine | null>(null),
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
              engine.current = mount(el, latest.current, select);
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
  const tabletop = !display.single && display.parts.length === 1 && !fallback;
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
            aria-label="等值百元纸币三维场景，拖动旋转，滚轮或双指缩放，双击复位"
          />
          {!ready && <span className="wv-wait">正在准备桌面…</span>}
        </>
      )}
      {tabletop && (
        <span className="wv-scale" title="按实物纸叠底面积计算，不计间隙">
          桌面 {DESK.width / 10} × {DESK.depth / 10} cm <i />
          纸叠占地 {(deskShare(display.parts[0].amount) * 100).toFixed(1)}%
        </span>
      )}
      <div className="wv-tools">
        {tabletop && (
          <button title="近看纸张" aria-label="近看纸张" onClick={() => engine.current?.inspect()}>
            <ZoomIn size={16} />
          </button>
        )}
        {!fallback && (
          <button title="重置镜头" aria-label="重置镜头" onClick={() => engine.current?.reset()}>
            <RotateCcw size={16} />
          </button>
        )}
        <button
          aria-label={full ? '退出全屏' : '全屏查看'}
          title={full ? '退出全屏' : '全屏查看'}
          onClick={toggle}
        >
          {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
      </div>
      {!fallback && (
        <span className="wv-caption">
          {display.single ? '房门高度 2 m · 刻度单位 m' : '拖动旋转 · 滚轮或双指缩放 · 双击复位'}
        </span>
      )}
    </div>
  );
}
const modes = ['全部财富', '资产解构', '财富时光机', '目标建设'];
const scopes = ['总金融资产', 'FIRE 可投资资产'];
const ranges = ['1 个月', '3 个月', '半年', '1 年', '全部历史'];
const durations = [1, 3, 6, 12, 0];
export type Trial = { after: number; stress: number };
export function Vault({
  state,
  trial,
  goalOnly,
}: {
  state: State;
  trial?: Trial;
  goalOnly?: boolean;
}) {
  const [mode, setMode] = useState(trial || goalOnly ? modes[3] : modes[0]),
    [scope, setScope] = useState(scopes[0]),
    [group, groupBy] = useState('三大类'),
    [arrange, layout] = useState('桌面'),
    [scale, setScale] = useState('自适应');
  const [focus, select] = useState(''),
    [date, setDate] = useState(''),
    [full, open] = useState(false);
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1),
    [range, changeRange] = useState(0),
    [baseline, compare] = useState(false),
    [shown, show] = useState('实际');
  const host = useRef<HTMLDialogElement>(null);
  const timeline = mode === modes[2],
    target = mode === modes[3],
    breakdown = mode === modes[1],
    single = mode === modes[0] && arrange === '单列';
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
  const display = useMemo<Display>(() => {
    let parts: Part[] = [{ id: 'all', name: '全部', amount: value }];
    if (breakdown && group !== '全部') parts = group === '三大类' ? b.modules : b.parts;
    if (timeline) {
      parts = baseline
        ? [
            { id: 'base', name: '起点留存', amount: Math.min(value, start) },
            { id: 'extra', name: '净增加', amount: Math.max(0, value - start) },
          ]
        : b.modules;
    }
    return {
      parts,
      focus: parts.length > 1 ? focus : '',
      fixed: scale === '固定尺度',
      single,
      goal: target ? goal : 0,
      lock: timeline || !!trial || !!goalOnly,
    };
  }, [
    value,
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
  const active = display.parts.find((t) => t.id === display.focus);
  const metrics = physical(active?.amount ?? value);
  useEffect(() => {
    if (!playing) return;
    if (idx >= last) {
      play(false);
      return;
    }
    let timer: number | undefined;
    const manage = () => {
      clearTimeout(timer);
      if (!document.hidden)
        timer = window.setTimeout(() => setDate(history[idx + 1].date), 1600 / speed);
    };
    manage();
    document.addEventListener('visibilitychange', manage);
    return () => {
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
  return (
    <dialog
      ref={host}
      open
      aria-label="私人金库"
      className={'wv-vault' + (full ? ' wv-full' : '')}
      onCancel={(e) => {
        e.preventDefault();
        open(false);
      }}
    >
      <div className="wv-head">
        <h2>
          <Box size={19} /> 私人金库
        </h2>
        {goalOnly ? (
          <small>目标建设 · {s.date}</small>
        ) : !trial ? (
          <Choices
            label="金库模式"
            values={modes}
            value={mode}
            pick={(v) => {
              setMode(v);
              select('');
              play(false);
            }}
          />
        ) : (
          <Choices
            label="模拟对照"
            values={['实际', '建仓后', '压力后']}
            value={shown}
            pick={(v) => {
              show(v);
              setScope(scopes[0]);
            }}
          />
        )}
      </div>
      <div className="wv-row">
        {!simulated && (
          <Choices
            label="资产范围"
            values={scopes}
            value={scope}
            pick={(v) => {
              setScope(v);
              select('');
            }}
          />
        )}
        {breakdown && (
          <Choices
            label="拆分层级"
            values={['全部', '三大类', '子类']}
            value={group}
            pick={(v) => {
              groupBy(v);
              select('');
            }}
          />
        )}
        {mode === modes[0] && (
          <Choices label="堆放方式" values={['桌面', '单列']} value={arrange} pick={layout} />
        )}
        {!trial && !goalOnly && !timeline && (
          <select aria-label="快照日期" value={s.date} onChange={(e) => setDate(e.target.value)}>
            {history.map((h) => (
              <option key={h.date}>{h.date}</option>
            ))}
          </select>
        )}
        {!trial && !goalOnly && (
          <Choices label="镜头尺度" values={['自适应', '固定尺度']} value={scale} pick={setScale} />
        )}
        {simulated && (
          <span>
            模拟总金融资产 · {shown} · {s.date}
          </span>
        )}
      </div>
      <div className="wv-readout">
        <div>
          <small>
            {active
              ? active.name + ' · ' + percent(active.amount, value)
              : timeline
                ? s.date
                : scope}
          </small>
          <strong>{cash(active?.amount ?? value)}</strong>
        </div>
        <div>
          <small>约 {Math.round(metrics.notes).toLocaleString('zh-CN')} 张百元纸币</small>
          <span>
            {metrics.full} 叠{metrics.rest > 0 ? ' + ' + cash(metrics.rest) : ''}
          </span>
        </div>
        <div>
          <small>估算重量 · 体积</small>
          <span>
            {metrics.kg.toFixed(2)} kg · {metrics.litres.toFixed(2)} L
          </span>
        </div>
        <div>
          <small>单列高度</small>
          <span>{(metrics.height / 1000).toFixed(3)} m</span>
        </div>
      </div>
      <Stage display={display} select={select} full={full} toggle={() => open(!full)} />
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
              {p.name} <span>{cash(p.amount)}</span>
            </button>
          ))}
        </div>
      )}
      {breakdown && group === '子类' && !b.known && (
        <small>
          {b.invalid
            ? '沪深 300 补充金额高于所属分类，未拆分。'
            : '未单列沪深 300，保留板块基金原金额。'}
        </small>
      )}
      {target && (
        <div className="wv-row">
          <b>目标 {cash(goal)}</b>
          <span>已建设 {percent(value, goal)}</span>
          <span>
            {value > goal ? '超额 ' : '待建设 '}
            {cash(Math.abs(goal - value))}
          </span>
          <small>线框表示待建设部分</small>
        </div>
      )}
      {timeline && (
        <>
          <div className="wv-track">
            <button aria-label="上一期" disabled={!idx} onClick={() => seek(idx - 1)}>
              <ChevronLeft size={18} />
            </button>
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
              onChange={(e) => seek(+e.target.value)}
            />
            <button aria-label="下一期" disabled={idx === last} onClick={() => seek(idx + 1)}>
              <ChevronRight size={18} />
            </button>
            <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
              {[0.5, 1, 1.5, 2].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </div>
          <div className="wv-row">
            <Choices
              label="时间范围"
              values={ranges}
              value={ranges[durations.indexOf(range)]}
              pick={(v) => {
                changeRange(durations[ranges.indexOf(v)]);
                play(false);
                setDate('');
                select('');
              }}
            />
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
          </div>
          <div className="wv-row">
            <span>
              {s.date} · {cash(b.all)} · {idx ? '较上期 ' + signed(delta) : '区间起点'}
            </span>
            {baseline && (
              <span>
                较 {history[0].date} {signed(value - start)}
              </span>
            )}
            <small>余额变化含资金进出，不等同于投资损益。</small>
          </div>
          {s.note && (
            <details>
              <summary>当期备注</summary>
              <p>{s.note}</p>
            </details>
          )}
        </>
      )}
    </dialog>
  );
}
