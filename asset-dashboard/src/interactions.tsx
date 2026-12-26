import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LiquiGlass } from '@liqui-design/glass';
import { mountOptics, readGlass, glassKey, defaults, type Glass } from './glassOptics';

export function GlassBackground() {
  const canvas = useRef<HTMLCanvasElement>(null),
    fixed = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountOptics(canvas.current!, fixed.current!), []);
  return (
    <>
      <div className="glass-window" aria-hidden="true">
        <canvas className="glass-optics" ref={canvas} />
      </div>
      <canvas className="glass-fixed" ref={fixed} aria-hidden="true" />
    </>
  );
}

const glassFields = [
  ['blur', '背景模糊'],
  ['refraction', '折射强度'],
  ['light', '边缘高光'],
  ['dispersion', '边缘色散'],
] as const;

export function GlassSettings() {
  const [value, setValue] = useState(defaults);
  useEffect(() => setValue(readGlass()), []);
  function update(next: Glass) {
    setValue(next);
    window.dispatchEvent(new CustomEvent(glassKey, { detail: next }));
    try {
      localStorage.setItem(glassKey, JSON.stringify(next));
    } catch {
      /* Private browsing can disallow storage. */
    }
  }
  return (
    <section className="panel glass-settings" aria-label="玻璃材质">
      <div className="section-heading">
        <div>
          <h2>玻璃材质</h2>
          <p>实时预览 · 仅保存在此设备</p>
        </div>
        <button type="button" onClick={() => update({ ...defaults })}>
          恢复默认
        </button>
      </div>
      <div className="glass-fields">
        {glassFields.map(([key, name]) => {
          const max = key === 'blur' ? 24 : 100;
          return (
            <label key={key}>
              <span>{name}</span>
              <output aria-hidden="true">
                {value[key]}
                {key === 'blur' ? ' px' : '%'}
              </output>
              <input
                aria-label={name}
                type="range"
                min={0}
                max={max}
                value={value[key]}
                aria-valuetext={value[key] + (key === 'blur' ? ' 像素' : '%')}
                style={{ '--amount': (value[key] / max) * 100 + '%' } as React.CSSProperties}
                onChange={(e) => update({ ...value, [key]: e.currentTarget.valueAsNumber })}
              />
            </label>
          );
        })}
      </div>
      <p className="glass-basic">当前使用基础玻璃，仅支持调整模糊。</p>
      <p className="glass-reduced">系统已开启减少透明度，玻璃效果已暂停。</p>
    </section>
  );
}

// Liqui supplies an independent fallback if the shared renderer is unavailable.
export function GlassLens({ capsule = false }: { capsule?: boolean }) {
  return (
    <LiquiGlass
      aria-hidden="true"
      className="glass-lens"
      finish="prism"
      radius={capsule ? 24 : 20}
      corner="round"
      bezel={capsule ? 9 : 15}
      refraction={capsule ? 40 : 54}
      dispersion={0}
      frost={0.14}
      tintFloor={0.52}
      blur={capsule ? 2 : 3}
      specular={0.68}
      brightness={1.04}
    />
  );
}

export type DetailRow = readonly [string, string];
/** One detail surface for pointer, keyboard and touch, outside clipped chart/card containers. */
export function DataHint({
  label,
  rows,
  note,
  children,
  className = '',
}: {
  label: string;
  rows: readonly DetailRow[];
  note?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, ready: false });
  const cancel = () => clearTimeout(timer.current);
  const show = () => {
    cancel();
    setOpen(true);
  };
  const leave = () => {
    cancel();
    timer.current = setTimeout(() => setOpen(false), 140);
  };
  const close = () => {
    cancel();
    setOpen(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!open || !trigger.current || !tip.current) return;
    const anchor = trigger.current.getBoundingClientRect(),
      box = tip.current.getBoundingClientRect();
    const above = anchor.top - box.height - 10;
    setPosition({
      left: Math.max(
        12,
        Math.min(innerWidth - box.width - 12, anchor.left + anchor.width / 2 - box.width / 2),
      ),
      top: Math.max(
        12,
        Math.min(innerHeight - box.height - 12, above >= 12 ? above : anchor.bottom + 10),
      ),
      ready: true,
    });
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const outside = (e: PointerEvent) => {
      if (!trigger.current?.contains(e.target as Node) && !tip.current?.contains(e.target as Node))
        close();
    };
    const scrolled = (e: Event) => {
      if (!tip.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown', dismiss);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', dismiss);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`data-hint-trigger static ${className}`}
        aria-label={`${label}，查看详情`}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') show();
        }}
        onPointerLeave={leave}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) show();
        }}
        onBlur={close}
        onClick={show}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            ref={tip}
            id={id}
            role="tooltip"
            className="data-hint"
            style={{
              left: position.left,
              top: position.top,
              visibility: position.ready ? 'visible' : 'hidden',
            }}
            onPointerEnter={cancel}
            onPointerLeave={leave}
          >
            <div className="data-hint-heading">
              <span className="data-hint-dot" />
              {label}
            </div>
            <dl>
              {rows.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {note && <p>{note}</p>}
          </div>,
          document.body,
        )}
    </>
  );
}

const cardSelector =
  '.wealth, .metric, .insight, .fire-metrics > div, .panel, .chart-section, .allocation-instrument';
/** Pointer movement only changes the decorative light layer, never the data or layout. */
export function useCardLight() {
  const current = useRef<HTMLElement | null>(null);
  const frame = useRef(0);
  const clear = () => {
    cancelAnimationFrame(frame.current);
    if (current.current) delete current.current.dataset.lightActive;
    current.current = null;
  };
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', clear);
    window.addEventListener('blur', clear);
    return () => {
      clear();
      preference.removeEventListener('change', clear);
      window.removeEventListener('blur', clear);
    };
  }, []);
  return {
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches)
        return;
      const card = (e.target as Element).closest<HTMLElement>(cardSelector);
      if (card !== current.current) {
        clear();
        current.current = card;
      }
      if (!card) return;
      const { clientX, clientY } = e;
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        const box = card.getBoundingClientRect();
        card.style.setProperty('--light-x', `${clientX - box.left}px`);
        card.style.setProperty('--light-y', `${clientY - box.top}px`);
        card.dataset.lightActive = 'true';
      });
    },
    onPointerLeave: clear,
  };
}
