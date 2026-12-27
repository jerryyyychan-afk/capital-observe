import { GlassLens } from './interactions';
import React, { useState, useRef, useEffect } from 'react';
import {
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  Layers3,
  Maximize2,
  Minimize2,
  ArrowUpRight,
  Library,
} from 'lucide-react';
import type { State } from './domain';
import { RollingTotal, Vault, cash, signed } from './Vault';
import {
  averageFen,
  defaultAverage,
  purchasingPower,
  storeUrl,
  type Game,
  type Price,
  periodGames,
  type ShelfMode,
} from './shelfModel';
import type { mountShelf } from './shelfCanvas';

const key = 'capital.shelf.cny.v1';
function readAverage() {
  try {
    return averageFen(localStorage.getItem(key) ?? '') ?? defaultAverage;
  } catch {
    return defaultAverage;
  }
}
export function ShelfSettings({ notify }: { notify: (message: string) => void }) {
  const [value, setValue] = useState(() => String(readAverage() / 100));
  const price = averageFen(value);
  return (
    <section className="panel gs-pref">
      <h2>数字收藏库</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (price === null) return;
          try {
            localStorage.setItem(key, String(price / 100));
            notify('游戏均价已保存至本机');
          } catch {
            notify('浏览器未允许保存偏好');
          }
        }}
      >
        <label>
          假设游戏均价（元）
          <input
            inputMode="decimal"
            value={value}
            aria-invalid={!price}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button disabled={!price}>保存均价</button>
      </form>
      <small>
        {price
          ? '仅在本机换算总资产的等值购买力，默认每款 150 元。'
          : '请输入大于零的金额，至多两位小数。'}
      </small>
    </section>
  );
}
function Quote({ appId }: { appId: number }) {
  const [price, setPrice] = useState<Price | null>();
  useEffect(() => {
    // Skip transient covers during a swipe or a fast pass with the mouse.
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/steam?appId=' + appId, {
          signal: controller.signal,
          referrerPolicy: 'no-referrer',
        });
        const value = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setPrice(value as Price | null);
      } catch {
        if (!controller.signal.aborted) setPrice(null);
      }
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [appId]);
  return (
    <span className="gs-quote">
      {price ? (
        <>
          <strong>{cash(price.final)}</strong>
          {price.discount > 0 && (
            <>
              <del>{cash(price.initial)}</del>
              <b>−{price.discount}%</b>
            </>
          )}
        </>
      ) : price === null ? (
        '售价以商店为准'
      ) : (
        '查看商店'
      )}
    </span>
  );
}
export function GameShelf({
  state,
  amount,
  delta,
}: {
  state: State;
  amount: number;
  delta: number | null;
}) {
  const host = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof mountShelf> | null>(null);
  const [full, expand] = useState(false),
    [analysis, openAnalysis] = useState(false),
    [view, setView] = useState<ShelfMode>('idle'),
    [pinned, pin] = useState(false);
  const [current, focus] = useState<Game | null>(null),
    [paused, pause] = useState(false),
    [offline, fail] = useState(false);
  const [average] = useState(readAverage);
  const period = React.useMemo(() => periodGames(delta, average), [delta, average]);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    import('./shelfCanvas')
      .then(({ mountShelf }) => {
        if (!cancelled)
          engine.current = mountShelf(
            canvas.current!,
            {
              focus,
              open: (game) => window.open(storeUrl(game.appId), '_blank', 'noopener,noreferrer'),
              pause,
              offline: fail,
              mode: (mode, locked) => {
                setView(mode);
                pin(locked);
              },
            },
            period,
          );
      })
      .catch(() => {
        if (!cancelled) fail(true);
      });
    return () => {
      cancelled = true;
      engine.current?.destroy();
      engine.current = null;
    };
  }, [attempt, period]);
  useEffect(() => {
    engine.current?.suspend(analysis);
  }, [analysis]);
  useEffect(() => {
    engine.current?.reset();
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
  const attachLabel = React.useCallback((el: HTMLAnchorElement | null) => {
    engine.current?.attachLabel(el);
  }, []);
  const info = current && (view === 'game' || full) && (
    <a
      className="gs-info"
      ref={full ? undefined : attachLabel}
      aria-label={current.name + '，在新标签页打开 Steam 商店'}
      href={storeUrl(current.appId)}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      onPointerEnter={() => engine.current?.hold(true)}
      onPointerLeave={() => engine.current?.hold(false)}
      onFocus={() => engine.current?.hold(true)}
      onBlur={() => engine.current?.hold(false)}
    >
      <span className="gs-copy" key={current.appId}>
        <span className="gs-store">
          Steam · 国区 <ArrowUpRight size={15} />
        </span>
        <span className="gs-name">{current.name}</span>
        <Quote appId={current.appId} />
      </span>
    </a>
  );
  const value = purchasingPower(amount, average).toLocaleString('zh-CN');
  return (
    <>
      <dialog
        open
        ref={host}
        aria-label="数字收藏库"
        className={'wv-vault gs-host ' + (full ? 'wv-full' : 'wv-cover')}
        data-view={view}
        data-pinned={pinned}
        onPointerLeave={() => engine.current?.leave()}
        onCancel={(e) => {
          e.preventDefault();
          expand(false);
        }}
      >
        {!full && <GlassLens />}
        <div className="gs-stage">
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label={`Steam 游戏封面，${current?.name ?? ''}，左右键浏览，空格暂停或继续，${full ? '回车打开商店' : '回车固定，Tab 前往商店链接，Esc 退出'}`}
          />
          {!current &&
            (offline ? (
              <button
                className="gs-retry"
                onClick={() => {
                  fail(false);
                  retry((n) => n + 1);
                }}
              >
                封面未能加载 · 重试
              </button>
            ) : (
              <span className="gs-loading">正在加载游戏封面…</span>
            ))}
        </div>
        <div className={full ? 'wv-cover gs-header' : 'gs-header'}>
          <div className="wv-caption">
            {full && (
              <div className="gs-title">
                <Library size={20} />
                数字收藏库
              </div>
            )}
            {full ? (
              <>
                <RollingTotal amount={amount} />
                <div
                  className="gs-power"
                  title={'按每款游戏 ' + average / 100 + ' 元的假设均价换算。'}
                >
                  相当于 <b>{value}</b> 款 Steam 游戏
                </div>
              </>
            ) : (
              <div
                className="gs-summary"
                data-negative={period.negative}
                style={
                  {
                    '--power-length': Math.max(value.length, 6),
                    '--count-length': Math.max(period.label.length, 3),
                  } as React.CSSProperties
                }
              >
                <div className="gs-default" aria-hidden={view === 'delta'}>
                  <div className="label">总资产</div>
                  <div className="gs-balance">
                    <RollingTotal amount={amount} />
                    <span className="gs-equivalent">
                      ≈ {value}
                      <small>款游戏</small>
                    </span>
                  </div>
                  <button
                    className="gs-change"
                    disabled={!delta}
                    tabIndex={view === 'idle' ? 0 : -1}
                    onPointerEnter={(e) => {
                      if (delta && e.pointerType !== 'touch') engine.current?.period();
                    }}
                    onClick={() => engine.current?.period(true)}
                  >
                    {delta === null ? '首期记录' : '本期 ' + signed(delta)}
                  </button>
                </div>
                {!!delta && (
                  <div className="gs-explain" aria-live="polite" aria-hidden={view !== 'delta'}>
                    <span className="gs-delta-title">本期 {signed(delta)}</span>
                    <div className="gs-count">
                      {period.label}
                      <small>款游戏</small>
                    </div>
                    <div className="gs-desc">
                      按 ¥{average / 100} / 款换算{period.units > 20 && ' · 仅展示 20 款'}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          {!full && info}
          {full ? (
            <>
              <div className="gs-tools">
                <button onClick={() => openAnalysis(true)}>
                  <Layers3 size={16} />
                  资产分析
                </button>
                <button
                  className="gs-circle"
                  aria-label="返回资产总览"
                  onClick={() => expand(false)}
                >
                  <Minimize2 size={18} />
                </button>
              </div>
              <div className="gs-dock">
                <button aria-label="上一款" onClick={() => engine.current?.step(-1)}>
                  <ChevronLeft size={19} />
                </button>
                <button
                  aria-label={paused ? '继续推进' : '暂停推进'}
                  onClick={() => engine.current?.toggle()}
                >
                  {paused ? <Play size={17} /> : <Pause size={17} />}
                </button>
                <button aria-label="下一款" onClick={() => engine.current?.step(1)}>
                  <ChevronRight size={19} />
                </button>
                {info}
              </div>
            </>
          ) : (
            <button
              className="wv-enter"
              title="展开数字收藏库"
              aria-label="展开数字收藏库"
              onClick={() => expand(true)}
            >
              <Maximize2 size={18} strokeWidth={1.55} />
            </button>
          )}
        </div>
      </dialog>
      {analysis && <Vault state={state} onExit={() => openAnalysis(false)} />}
    </>
  );
}
