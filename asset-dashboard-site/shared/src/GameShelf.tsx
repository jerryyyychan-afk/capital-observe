import React, { useState, useRef, useEffect } from 'react';
import {
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  Layers3,
  Maximize2,
  Minimize2,
  X,
  Library,
} from 'lucide-react';
import type { State } from './domain';
import { RollingTotal, Vault, cash } from './Vault';
import { averageFen, defaultAverage, purchasingPower, type Price } from './shelfModel';
import type { mountShelf, Slide } from './shelfCanvas';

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
function Details({ slide, close }: { slide: Slide; close: () => void }) {
  const [price, setPrice] = useState<Price | null>();
  const { game, src } = slide;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    panel.current?.querySelector('button')?.focus({ preventScroll: true });
    const hide = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', hide, { signal: controller.signal });
    fetch('/api/steam?appId=' + game.appId, {
      signal: controller.signal,
      referrerPolicy: 'no-referrer',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (!controller.signal.aborted) setPrice(p);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPrice(null);
      });
    return () => controller.abort();
  }, [game.appId]);
  return (
    <div
      className="gs-scrim"
      onClick={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <div className="gs-info" ref={panel} role="dialog" aria-modal="true" aria-label={game.name}>
        <img
          src={src}
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          alt=""
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
        <div>
          <button className="gs-circle" aria-label="关闭游戏详情" onClick={close}>
            <X size={17} />
          </button>
          <small>Steam · 中国区</small>
          <h3>{game.name}</h3>
          <div className="gs-quote" aria-live="polite">
            {price === undefined ? (
              '查询售价…'
            ) : !price ? (
              '售价以商店为准'
            ) : (
              <>
                <strong>{cash(price.final)}</strong>
                {price.discount > 0 && (
                  <>
                    <del>{cash(price.initial)}</del>
                    <b>−{price.discount}%</b>
                  </>
                )}
              </>
            )}
          </div>
          <a
            href={'https://store.steampowered.com/app/' + game.appId + '/'}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            前往 Steam 商店
          </a>
        </div>
      </div>
    </div>
  );
}
export function GameShelf({
  state,
  amount,
  comparison,
}: {
  state: State;
  amount: number;
  comparison: React.ReactNode;
}) {
  const host = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof mountShelf> | null>(null);
  const [full, expand] = useState(false),
    [analysis, openAnalysis] = useState(false),
    [detail, show] = useState<Slide | null>(null);
  const [current, focus] = useState<Slide | null>(null),
    [paused, pause] = useState(false),
    [offline, fail] = useState(false);
  const [average] = useState(readAverage);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    import('./shelfCanvas')
      .then(({ mountShelf }) => {
        if (!cancelled)
          engine.current = mountShelf(canvas.current!, {
            focus,
            detail: show,
            pause,
            offline: fail,
          });
      })
      .catch(() => {
        if (!cancelled) fail(true);
      });
    return () => {
      cancelled = true;
      engine.current?.destroy();
      engine.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    engine.current?.suspend(analysis);
  }, [analysis]);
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
  function close() {
    show(null);
    engine.current?.close();
    canvas.current?.focus({ preventScroll: true });
  }
  const value = purchasingPower(amount, average).toLocaleString('zh-CN');
  return (
    <>
      <dialog
        open
        ref={host}
        aria-label="数字收藏库"
        className={'wv-vault gs-host ' + (full ? 'wv-full' : 'wv-cover')}
        onCancel={(e) => {
          e.preventDefault();
          if (detail) close();
          else expand(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && detail) {
            e.preventDefault();
            close();
          }
        }}
      >
        <div className="gs-stage" inert={!!detail}>
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="Steam 游戏封面，左右键浏览，空格暂停或继续，回车查看详情"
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
        <div inert={!!detail} className={full ? 'wv-cover gs-header' : 'gs-header'}>
          <div className="wv-caption">
            {full && (
              <div className="gs-title">
                <Library size={20} />
                数字收藏库
              </div>
            )}
            <div className="label">总资产</div>
            <RollingTotal amount={amount} />
            {comparison}
            <div className="gs-power" title={'按每款游戏 ' + average / 100 + ' 元的假设均价换算。'}>
              相当于 <b>{value}</b> 款 Steam 游戏
            </div>
          </div>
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
                <button
                  className="gs-name"
                  disabled={!current}
                  onClick={() => engine.current?.select()}
                >
                  {current?.game.name ?? '数字收藏库'}
                </button>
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
        {detail && <Details slide={detail} close={close} />}
      </dialog>
      {analysis && <Vault state={state} onExit={() => openAnalysis(false)} />}
    </>
  );
}
