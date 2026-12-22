import {
  advance,
  dailyGames,
  geometry,
  hit,
  project,
  weights,
  wrap,
  type Game,
  type Geometry,
  type Position,
} from './shelfModel';
import { catalog } from './steamCatalog';

export type Slide = { game: Game; src: string };
type Texture = Slide & { image: HTMLImageElement; sprite?: HTMLCanvasElement; color: string };
type Events = {
  focus: (slide: Slide | null) => void;
  detail: (slide: Slide) => void;
  pause: (v: boolean) => void;
  offline: (v: boolean) => void;
};
const margin = 14;
// Bake the bevel, spine, side reflection and contact shadow only once per size.
function bake(texture: Texture, g: Geometry, ratio: number) {
  const { scale, W, H, X, Y, Z } = g,
    pad = margin * scale;
  const tile = document.createElement('canvas');
  const density = Math.min(Math.max(1.35, ratio), 910 / H);
  tile.width = Math.ceil((X * W + pad * 2) * density);
  tile.height = Math.ceil((Y * W + Z * H + pad * 2) * density);
  const ctx = tile.getContext('2d')!;
  ctx.setTransform(X * density, Y * density, 0, Z * density, pad * density, pad * density);
  const face = new Path2D();
  face.roundRect(0, 0, W, H, g.radius);
  ctx.shadowColor = '#000d';
  ctx.shadowBlur = 9 * scale * density;
  ctx.shadowOffsetX = 4 * scale * density;
  ctx.shadowOffsetY = 5 * scale * density;
  ctx.lineWidth = 9 * scale;
  ctx.strokeStyle = '#040c16';
  ctx.stroke(face);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = texture.color;
  ctx.lineWidth = 6 * scale;
  ctx.stroke(face);
  ctx.clip(face);
  const img = texture.image;
  // Cover crop in the card's local plane, never stretch the Steam artwork.
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  ctx.drawImage(
    img,
    (W - img.naturalWidth * s) / 2,
    (H - img.naturalHeight * s) / 2,
    img.naturalWidth * s,
    img.naturalHeight * s,
  );
  const sheen = ctx.createLinearGradient(0, 0, W, H * 0.28);
  sheen.addColorStop(0, '#010a2126');
  sheen.addColorStop(0.5, '#11213503');
  sheen.addColorStop(0.96, '#acffff16');
  sheen.addColorStop(1, '#deffff53');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  const edge = ctx.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, '#fffef2dc');
  edge.addColorStop(0.15, '#bfd7f76e');
  edge.addColorStop(1, '#7cbccd44');
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.6 * scale;
  ctx.stroke(face);
  return tile;
}
function tone(img: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return 'rgb(' + [r + 34, g + 38, b + 45].join(',') + ')';
}
export function mountShelf(canvas: HTMLCanvasElement, events: Events) {
  const ctx = canvas.getContext('2d')!;
  const deck = dailyGames(catalog);
  const pool = new Map<number, Texture>(),
    loading = new Map<number, HTMLImageElement>(),
    missing = new Set<number>();
  let games = deck,
    pending: Game[] = [],
    lastRequested = '',
    destroyed = false;
  let g = geometry(1, 1),
    ratio = 1,
    frame = 0,
    last = 0,
    phase = 0,
    velocity = 0,
    visible = false,
    suspended = false;
  let hover: number | null = null,
    pin: number | null = null,
    shown = -1,
    resting = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  const abort = new AbortController(),
    signal = abort.signal;
  let drag: { x: number; y: number; phase: number; moved: boolean; id: number } | null = null;
  let pointer: { x: number; y: number; anchor: number } | null = null;
  const items: Position[] = [],
    slots = new Map<number, Position>();
  const gameAt = (i: number) => games[wrap(i, games.length)];
  const texAt = (i: number) => pool.get(gameAt(i)?.appId);
  const active = () => !destroyed && visible && !document.hidden && !suspended;
  function invalidate() {
    if (active() && !frame) frame = requestAnimationFrame(draw);
  }
  function release(t: Texture) {
    if (t.sprite) t.sprite.width = 0;
    t.sprite = undefined;
  }
  function pump() {
    if (!active() || (!pool.size && missing.size >= 10)) return;
    while (pending.length && loading.size < 7) {
      const game = pending.shift()!,
        id = game.appId;
      if (loading.has(id) || pool.has(id) || missing.has(id)) continue;
      const img = new Image();
      loading.set(id, img);
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.fetchPriority = pool.size < 3 ? 'high' : 'auto';
      async function fetchCover() {
        for (const url of [game.coverUrl, game.backupUrl]) {
          if (!url || destroyed) continue;
          const timer = setTimeout(() => img.removeAttribute('src'), 7000);
          try {
            img.src = url;
            await img.decode();
            if (destroyed) return;
            if (
              img.naturalWidth < 160 ||
              Math.abs(img.naturalWidth / img.naturalHeight - 2 / 3) > 0.04
            )
              continue;
            const color = tone(img);
            pool.set(id, { game, src: url, image: img, color });
            return;
          } catch {
            /* Try the alternate public CDN. */
          } finally {
            clearTimeout(timer);
          }
        }
        if (destroyed) return;
        missing.add(id);
        const locked = gameAt(pin ?? Math.round(phase));
        const anchor = pin ?? Math.round(phase);
        games = deck.filter((t) => !missing.has(t.appId));
        if (games.length) {
          const index = games.indexOf(locked);
          if (index >= 0)
            games = games
              .slice(wrap(index - anchor, games.length))
              .concat(games.slice(0, wrap(index - anchor, games.length)));
        }
        lastRequested = '';
        if (!games.length || (!pool.size && missing.size >= 10)) events.offline(true);
      }
      void fetchCover().finally(() => {
        loading.delete(id);
        invalidate();
        pump();
      });
    }
  }
  function request(center: number) {
    const key = center + ':' + g.half + ':' + Math.sign(velocity) + ':' + (Math.abs(velocity) > 5);
    if (key === lastRequested || !games.length) return;
    lastRequested = key;
    const ahead = velocity < 0 ? -1 : 1;
    const wanted = new Set<Game>();
    // The lower-left tail disappears below the crop. Limit both decoded
    // images and offscreen buffers regardless of asset value.
    const left = Math.min(g.half, 19);
    const lead = Math.abs(velocity) > 5 ? 10 : 5;
    for (let d = 0; d <= g.half + lead; d++) {
      for (const offset of [d * ahead, -d * ahead]) {
        if (Math.abs(offset) <= (offset < 0 ? left : g.half) + (offset * ahead > 0 ? lead : 1))
          wanted.add(gameAt(center + offset));
      }
    }
    pending = Array.from(wanted).filter((t) => !pool.has(t.appId) && !loading.has(t.appId));
    for (const [id, t] of pool) {
      if (pool.size <= Math.min(64, wanted.size + 5)) break;
      if (!wanted.has(t.game)) {
        release(t);
        pool.delete(id);
      }
    }
    pump();
  }
  function draw(t: number) {
    frame = 0;
    if (!active() || !games.length) return;
    const dt = last ? Math.min(0.08, (t - last) / 1000) : 1 / 60;
    last = t;
    const running = !paused && pin === null && !drag && pool.size >= Math.min(5, games.length);
    if (pin === null && !drag) {
      const state = advance(phase, velocity, dt, running);
      phase = state.phase;
      velocity = Math.abs(state.velocity) < 0.035 ? 0 : state.velocity;
    }
    const center = Math.round(phase);
    request(center);
    const focus = pin ?? hover ?? center;
    // Keep an available neighbour raised during cold loads and rapid wheel browsing.
    let ready = focus;
    if (!texAt(ready))
      for (let d = 1; d <= g.half; d++) {
        if (texAt(focus + d)) {
          ready = focus + d;
          break;
        }
        if (texAt(focus - d)) {
          ready = focus - d;
          break;
        }
      }
    const current = texAt(ready);
    if (current && shown !== current.game.appId) {
      shown = current.game.appId;
      events.focus({ game: current.game, src: current.src });
      canvas.parentElement?.style.setProperty('--shelf-light', current.color);
    }
    ctx.clearRect(0, 0, g.w, g.h);
    let moving = false;
    const pad = margin * g.scale;
    items.length = 0;
    for (let i = center + g.half; i >= center - g.half; i--) {
      const texture = texAt(i);
      if (!texture) continue;
      const target = weights[Math.abs(i - ready)] ?? 0;
      let slot = slots.get(i);
      if (!slot) {
        slot = { i, x: 0, y: 0, lift: target };
        slots.set(i, slot);
      }
      let lift = slot.lift;
      if (motion.matches || Math.abs(lift - target) < 0.001) lift = target;
      else {
        const k = target > lift ? 16 : 11;
        lift += (target - lift) * (1 - Math.exp(-dt * k));
        moving = true;
        if (i === ready && Math.abs(velocity) > 5) lift = Math.max(lift, 0.9);
      }
      project(g, i, phase, lift, slot);
      if (slot.x > g.w + pad || slot.x + g.X * g.W < -pad || slot.y > g.h + pad) continue;
      const tile = (texture.sprite ??= bake(texture, g, ratio));
      ctx.drawImage(
        tile,
        slot.x - pad,
        slot.y - pad,
        g.X * g.W + 2 * pad,
        g.Y * g.W + g.Z * g.H + 2 * pad,
      );
      if (lift < 0.999) {
        ctx.save();
        ctx.transform(g.X, g.Y, 0, g.Z, slot.x, slot.y);
        ctx.fillStyle = '#000c20';
        ctx.globalAlpha = 0.29 * (1 - lift);
        ctx.beginPath();
        ctx.roundRect(0, 0, g.W, g.H, g.radius);
        ctx.fill();
        ctx.restore();
      }
      items.push(slot);
    }
    for (const i of slots.keys()) if (Math.abs(i - center) > g.half) slots.delete(i);
    // Ignore vertical movement caused by lift itself. Re-evaluate the visible
    // top surface once the queue has actually travelled under a resting cursor.
    if (
      pointer &&
      !drag &&
      pin === null &&
      !velocity &&
      t > resting &&
      Math.abs(phase - pointer.anchor) > 0.55
    ) {
      const next = hit(g, items, pointer.x, pointer.y);
      if (next !== hover) {
        hover = next;
        moving = true;
      }
      pointer.anchor = phase;
    }
    if (running || velocity || moving) invalidate();
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    ratio = Math.min(2, devicePixelRatio, Math.sqrt(3400000 / (w * h)));
    g = geometry(w, h);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const texture of pool.values()) release(texture);
    clearHover();
    invalidate();
  }
  function clearHover() {
    hover = null;
    pointer = null;
    canvas.style.cursor = 'grab';
    invalidate();
  }
  function local(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, anchor: phase };
  }
  function pick(i: number | null) {
    if (i === null) return;
    const slide = texAt(i);
    if (!slide) return;
    pin = i;
    velocity = 0;
    clearHover();
    events.detail({ game: slide.game, src: slide.src });
  }
  function step(dir: number) {
    clearHover();
    velocity = 0;
    phase = Math.round(phase) + dir;
    invalidate();
  }
  function toggle() {
    paused = !paused;
    velocity = 0;
    events.pause(paused);
    invalidate();
  }
  function on<K extends keyof HTMLElementEventMap>(
    name: K,
    fn: (event: HTMLElementEventMap[K]) => void,
  ) {
    canvas.addEventListener(name, fn, { signal, passive: false });
  }
  on('pointerdown', (e) => {
    if (e.button !== 0 || pin !== null || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, phase, moved: false, id: e.pointerId };
    velocity = 0;
  });
  on('pointermove', (e) => {
    if (pin !== null) return;
    if (drag) {
      if (drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      if (drag.moved && (e.pointerType !== 'touch' || Math.abs(dx) > Math.abs(dy))) {
        phase = drag.phase - dx / g.gap;
        clearHover();
      }
      return;
    }
    if (e.pointerType === 'touch' || Math.abs(velocity) > 1) return;
    const q = local(e),
      next = hit(g, items, q.x, q.y);
    if (pointer && Math.hypot(q.x - pointer.x, q.y - pointer.y) < 2) return;
    pointer = q;
    hover = next;
    canvas.style.cursor = next === null ? 'grab' : 'pointer';
    resting = performance.now() + 220;
    invalidate();
  });
  on('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const q = local(e);
    if (!drag.moved) pick(hit(g, items, q.x, q.y));
    drag = null;
    invalidate();
  });
  on('pointercancel', () => {
    drag = null;
    clearHover();
  });
  on('pointerleave', clearHover);
  let entered = 0,
    wheelEnd = 0,
    startWheel = 0;
  on('pointerenter', () => {
    entered = performance.now();
  });
  on('wheel', (e) => {
    if (pin !== null || drag || e.ctrlKey || e.metaKey) return;
    const q = local(e),
      t = performance.now();
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const full = canvas.closest('.wv-full');
    if (t > wheelEnd) startWheel = t;
    if (!full && !horizontal && !e.shiftKey) {
      if (t > wheelEnd && (t - entered < 180 || hit(g, items, q.x, q.y) === null)) return;
      // Let a sustained vertical page-scroll escape the shelf.
      if (t - startWheel > 560) {
        wheelEnd = t + 180;
        return;
      }
    }
    e.preventDefault();
    wheelEnd = t + 180;
    clearHover();
    const delta = (horizontal ? e.deltaX : e.deltaY) * (e.deltaMode ? 3 : 0.13);
    if (motion.matches) step(Math.sign(delta));
    else velocity = Math.max(-38, Math.min(38, velocity + delta));
  });
  on('keydown', (e) => {
    if (pin !== null || ![' ', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === ' ') toggle();
    else if (e.key === 'Enter') pick(hover ?? Math.round(phase));
    else step(e.key === 'ArrowLeft' ? -1 : 1);
  });
  function resume() {
    last = 0;
    if (active()) {
      pump();
      invalidate();
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  motion.addEventListener(
    'change',
    () => {
      paused = motion.matches;
      velocity = 0;
      events.pause(paused);
      resume();
    },
    { signal },
  );
  document.addEventListener('visibilitychange', resume, { signal });
  const resizeObserver = new ResizeObserver(resize);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    resume();
  });
  resizeObserver.observe(canvas);
  observer.observe(canvas);
  resize();
  events.pause(paused);
  return {
    toggle,
    step,
    select: () => pick(hover ?? Math.round(phase)),
    close() {
      pin = null;
      clearHover();
      last = 0;
    },
    suspend(v: boolean) {
      suspended = v;
      resume();
    },
    destroy() {
      destroyed = true;
      resume();
      abort.abort();
      resizeObserver.disconnect();
      observer.disconnect();
      for (const img of loading.values()) img.removeAttribute('src');
      for (const t of pool.values()) release(t);
      slots.clear();
      pool.clear();
      pending = [];
      canvas.width = canvas.height = 1;
    },
  };
}
