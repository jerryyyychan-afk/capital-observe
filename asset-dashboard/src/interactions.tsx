import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical, X } from 'lucide-react';
import { LiquiGlass } from '@liqui-design/glass';
import {
  mountOptics,
  readGlass,
  glassKey,
  defaults,
  type Glass,
  type Scheme,
  readSchemes,
  glassMax,
  tiltKey,
  savedKey,
  presets,
} from './glassOptics';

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
  [
    ['blur', '背景模糊'],
    ['refraction', '折射强度'],
    ['light', '边缘高光'],
    ['dispersion', '边缘色散'],
  ],
  [
    ['thickness', '玻璃厚度'],
    ['bevel', '倒角宽度'],
    ['sharpness', '高光锐度'],
    ['seam', '内缘暗线'],
  ],
  [
    ['reflection', '环境反射'],
    ['motion', '动态光源'],
    ['tint', '玻璃染色'],
  ],
] as const;
function preview(value: Glass) {
  window.dispatchEvent(new CustomEvent(glassKey, { detail: value }));
}
function TiltControl({ disabled }: { disabled: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    setEnabled(document.querySelector('.app')?.getAttribute('data-tilt') === 'on');
  }, []);
  async function toggle() {
    const motion = window.DeviceOrientationEvent as
      (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
    if (!enabled) {
      if (!motion || !window.isSecureContext) {
        setMessage('此浏览器不支持设备倾斜');
        return;
      }
      try {
        if (motion.requestPermission && (await motion.requestPermission()) !== 'granted') {
          setMessage('设备未授权，倾斜跟光已关闭');
          return;
        }
      } catch {
        setMessage('无法开启倾斜跟光');
        return;
      }
    }
    setMessage('');
    window.dispatchEvent(new CustomEvent(tiltKey, { detail: !enabled }));
    setEnabled(!enabled);
  }
  return (
    <div className="tilt-control">
      <button type="button" disabled={disabled && !enabled} aria-pressed={enabled} onClick={toggle}>
        {enabled ? '关闭倾斜跟光' : '开启倾斜跟光'}
      </button>
      {message && <small role="status">{message}</small>}
    </div>
  );
}

export function GlassSettings({ close, inactive }: { close?: () => void; inactive?: boolean }) {
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{
    id: number;
    dx: number;
    dy: number;
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null>(null);
  const floating = !!close;
  useEffect(() => {
    if (!close || inactive) return;
    function escape(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open], .modal, .wv-full')
      )
        close?.();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [close, inactive]);
  useLayoutEffect(() => {
    if (!floating) return;
    const node = panel.current!;
    let width = window.innerWidth;
    const fit = () => {
      if (window.innerWidth === width && node.getBoundingClientRect().bottom <= window.innerHeight)
        return;
      width = window.innerWidth;
      node.style.removeProperty('left');
      node.style.removeProperty('top');
      drag.current = null;
    };
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [floating]);
  function move(e: React.PointerEvent) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    const node = panel.current!;
    node.style.left = Math.min(start.right, Math.max(start.left, e.clientX - start.dx)) + 'px';
    node.style.top = Math.min(start.bottom, Math.max(start.top, e.clientY - start.dy)) + 'px';
  }
  const [value, setValue] = useState(defaults);
  const [before, setBefore] = useState(defaults);
  const [comparing, compare] = useState(false);
  const [custom, setCustom] = useState<Scheme[]>([]);
  const [tab, select] = useState(0);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [warning, warn] = useState('');
  const [savedName, setSavedName] = useState('');
  const current = useRef(defaults);
  useEffect(() => {
    const saved = readGlass();
    current.current = saved;
    setBefore(saved);
    setValue(saved);
    setCustom(readSchemes());
    return () => preview(current.current);
  }, []);
  const options = [...presets, ...custom];
  const shown = comparing ? before : value;
  const equals = (a: Glass, b: Glass) =>
    Object.keys(defaults).every((k) => a[k as keyof Glass] === b[k as keyof Glass]);
  function update(next: Glass) {
    compare(false);
    current.current = next;
    setValue(next);
    preview(next);
    try {
      localStorage.setItem(glassKey, JSON.stringify(next));
      warn('');
    } catch {
      warn('浏览器未允许保存，当前调整仅供预览');
    }
  }
  function save() {
    const label = name.trim();
    if (!label) return;
    if (options.some((o) => o.name === label)) {
      warn('已有同名方案，请换个名字');
      return;
    }
    const next = [...custom, { name: label, value }];
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
      setCustom(next);
      setNaming(false);
      setSavedName(label);
      setName('');
      warn('');
    } catch {
      warn('浏览器未允许保存方案');
    }
  }
  const active = options.find((o) => equals(o.value, shown));
  const selected = options.find((o) => o.name === savedName && equals(o.value, shown)) ?? active;

  return (
    <section
      ref={panel}
      id={close ? 'glass-tuner' : undefined}
      inert={inactive}
      className={close ? 'glass-settings glass-tuner' : 'panel glass-settings'}
      aria-label="玻璃材质"
    >
      <div className={close ? 'tuner-heading' : 'section-heading'}>
        <div
          className={close ? 'tuner-grip' : undefined}
          onPointerDown={(e) => {
            if (!close || !e.isPrimary || e.button !== 0) return;
            e.preventDefault();
            const box = panel.current!.getBoundingClientRect();
            const nav = panel
              .current!.parentElement!.querySelector('.sidebar')
              ?.getBoundingClientRect();
            const phone = window.matchMedia('(max-width:600px)').matches;
            drag.current = {
              id: e.pointerId,
              dx: e.clientX - box.left,
              dy: e.clientY - box.top,
              left: 8 + (!phone && nav ? nav.right : 0),
              top: 8 + (phone && nav ? nav.bottom : 0),
              right: document.documentElement.clientWidth - box.width - 8,
              bottom: window.innerHeight - box.height - 8,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={close ? move : undefined}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          {close && <GripVertical aria-hidden="true" size={17} />}
          <h2>玻璃材质</h2>
          {!close && <p>实时预览 · 仅保存在此设备</p>}
        </div>
        <button
          className="glass-reset"
          disabled={comparing}
          type="button"
          onClick={() => update({ ...defaults })}
        >
          恢复默认
        </button>
        {close && (
          <button type="button" aria-label="关闭调节面板" onClick={close}>
            <X size={17} />
          </button>
        )}
      </div>
      <div className="glass-tabs" role="group" aria-label="调节分组">
        {['基础', '轮廓', '环境'].map((label, i) => (
          <button type="button" key={label} aria-pressed={tab === i} onClick={() => select(i)}>
            {label}
          </button>
        ))}
      </div>
      {glassFields.map((fields, index) => (
        <div key={index} data-group={index} hidden={tab !== index} className="glass-fields">
          {fields.map(([key, name]) => {
            const max = glassMax(key),
              min = key === 'bevel' ? 3 : 0;
            const px = key === 'blur' || key === 'bevel';
            return (
              <label key={key}>
                <span>{name}</span>
                <output aria-hidden="true">
                  {shown[key]}
                  {px ? ' px' : '%'}
                </output>
                <input
                  aria-label={name}
                  type="range"
                  min={min}
                  max={max}
                  value={shown[key]}
                  disabled={comparing}
                  aria-valuetext={shown[key] + (px ? ' 像素' : '%')}
                  style={
                    {
                      '--amount': ((shown[key] - min) / (max - min)) * 100 + '%',
                    } as React.CSSProperties
                  }
                  onChange={(e) => update({ ...value, [key]: e.currentTarget.valueAsNumber })}
                />
              </label>
            );
          })}
          {index === 2 && (
            <>
              <TiltControl disabled={comparing || !shown.motion} />
              <small className="pointer-note">
                {shown.motion ? '移动指针查看边缘反光' : '动态光源已关闭'}
              </small>
              <small className="motion-note">系统已开启减少动态效果</small>
            </>
          )}
        </div>
      ))}
      <div className="glass-schemes">
        {naming ? (
          <>
            <input
              autoFocus
              aria-label="方案名称"
              placeholder="方案名称"
              maxLength={24}
              value={name}
              onChange={(e) => {
                setName(e.currentTarget.value);
                warn('');
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') save();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setNaming(false);
                  warn('');
                }
              }}
            />
            <button type="button" onClick={save} disabled={!name.trim()}>
              确认保存
            </button>
            <button
              type="button"
              onClick={() => {
                setNaming(false);
                warn('');
              }}
            >
              取消
            </button>
          </>
        ) : (
          <>
            <select
              disabled={comparing}
              aria-label="玻璃方案"
              value={selected?.name ?? ''}
              onChange={(e) => {
                const scheme = options.find((o) => o.name === e.currentTarget.value);
                if (scheme) {
                  update(scheme.value);
                  setSavedName(scheme.name);
                }
              }}
            >
              <option value="" disabled>
                自定义
              </option>
              <optgroup label="预设">
                {presets.map((o) => (
                  <option key={o.name}>{o.name}</option>
                ))}
              </optgroup>
              {custom.length > 0 && (
                <optgroup label="我的方案">
                  {custom.map((o) => (
                    <option key={o.name}>{o.name}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <button
              type="button"
              disabled={comparing}
              onClick={() => {
                setNaming(true);
                warn('');
              }}
            >
              保存方案
            </button>
            <button
              type="button"
              aria-pressed={comparing}
              disabled={!comparing && equals(before, value)}
              title="对比打开面板时的参数"
              onClick={() => {
                preview(comparing ? value : before);
                compare(!comparing);
              }}
            >
              {comparing ? '返回当前' : '对比调前'}
            </button>
          </>
        )}
      </div>
      {warning && <p role="status">{warning}</p>}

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
      if (
        e.currentTarget.dataset.optics ||
        e.pointerType === 'touch' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      )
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
