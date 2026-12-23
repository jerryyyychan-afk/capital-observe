import {
  advance,
  dailyGames,
  geometry,
  hit,
  project,
  labelPose,
  heroGeometry,
  heroPosition,
  tagY,
  heroLift,
  ease,
  type Period,
  type ShelfMode,
  type HeroGeometry,
  weights,
  wrap,
  type Game,
  type Geometry,
  type Position,
} from './shelfModel';
import { catalog } from './steamCatalog';

type Texture = { game: Game; image: HTMLImageElement; sprite?: HTMLCanvasElement; color: string };
type Events = {
  focus: (game: Game | null) => void;
  open: (game: Game) => void;
  pause: (v: boolean) => void;
  mode: (mode: ShelfMode, locked: boolean) => void;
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
export function mountShelf(canvas: HTMLCanvasElement, events: Events, period: Period) {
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
    holding = false,
    releaseTimer = 0,
    focused: Game | null = null;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  const abort = new AbortController(),
    signal = abort.signal;
  let drag: { x: number; y: number; phase: number; moved: boolean; id: number } | null = null;
  const items: Position[] = [],
    slots = new Map<number, Position & { solo: number }>();
  const gameAt = (i: number) => games[wrap(i, games.length)];
  const texAt = (i: number) => pool.get(gameAt(i)?.appId);
  const active = () => !destroyed && visible && !document.hidden && !suspended;
  function invalidate() {
    if (active() && !frame) frame = requestAnimationFrame(draw);
  }
  const caption = canvas.closest('.gs-host')!.querySelector<HTMLElement>('.wv-caption')!;
  const total = () => caption.querySelector<HTMLElement>('.wv-total')!;
  let label: HTMLElement | null = null;
  let hero: HeroGeometry | null = null;
  let delta = false,
    pinned = false,
    progress = 0,
    end = 0;
  let tag: Path2D | undefined, guide: Path2D | undefined;
  const host = canvas.closest('.gs-host')!;
  function drawTag(h: HeroGeometry) {
    tag = guide = undefined;
    if (!period.tag) return;
    const { scale: s, tagX: x, tagWidth: w, tagHeight: b } = h,
      y = tagY(h, progress);
    const shape = new Path2D();
    shape.moveTo(-30 * s, b + 390 * s);
    shape.lineTo(-30 * s, b + 18 * s);
    shape.quadraticCurveTo(-30 * s, b + 5 * s, -15 * s, b);
    shape.quadraticCurveTo(0, b, 0, b - 20 * s);
    shape.lineTo(0, 15 * s);
    shape.quadraticCurveTo(0, 0, 16 * s, 0);
    shape.lineTo(w - 15 * s, 0);
    shape.quadraticCurveTo(w, 0, w, 16 * s);
    shape.lineTo(w, b + 390 * s);
    shape.closePath();
    tag = new Path2D();
    tag.addPath(shape, new DOMMatrix([1, -0.225, 0, 1, x, y]));
    ctx.save();
    const accent = period.negative ? '#ffaba0' : '#edff4c';
    if (progress > 0) {
      const origin = canvas.getBoundingClientRect();
      const r = host
        .querySelector(h.small ? '.gs-desc' : '.gs-delta-title')
        ?.getBoundingClientRect();
      if (!r) {
        ctx.restore();
        return;
      }
      const ax = h.small ? r.left - origin.left : r.right - origin.left + 16 * s;
      const ay = h.small ? r.bottom - origin.top + 12 * s : (r.top + r.bottom) / 2 - origin.top;
      const bx = x - 12 * s,
        by = y + 24 * s;
      guide = new Path2D();
      guide.moveTo(ax, ay);
      guide.lineTo(Math.max(ax, bx - Math.abs(by - ay)), ay);
      guide.lineTo(bx, by);
      ctx.save();
      ctx.globalAlpha = ease(progress);
      ctx.strokeStyle = ctx.fillStyle = accent;
      ctx.lineWidth = Math.max(1, 1.45 * s);
      ctx.stroke(guide);
      ctx.beginPath();
      ctx.arc(bx, by, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const gradient = ctx.createLinearGradient(x, y, x, y + 210 * s);
    gradient.addColorStop(0, accent);
    gradient.addColorStop(0.43, period.negative ? '#ff796c' : '#c8ed13');
    gradient.addColorStop(1, period.negative ? '#77212b' : '#718a0d');
    ctx.fillStyle = gradient;
    ctx.shadowColor = '#000b';
    ctx.shadowBlur = 16 * s;
    ctx.fill(tag);
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 3 * s;
    ctx.strokeStyle = '#ffffff99';
    ctx.stroke(tag);
    ctx.transform(1, -0.225, 0, 1, x, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111909';
    ctx.font = 'bold ' + (period.units > 99 ? 40 : 50) * s + 'px Arial';
    ctx.fillText(period.tag, w / 2, b * 0.72, w - 12 * s);
    ctx.restore();
  }
  let bounds = { width: 0, height: 0, bottom: 0, balance: 0 };
  let anchor: { x: number; y: number } | undefined;
  let flight: { from: { x: number; y: number }; start: number } | undefined;
  function measureLabel() {
    if (!label) return;
    const top = canvas.getBoundingClientRect().top;
    bounds = {
      width: label.offsetWidth,
      height: label.offsetHeight,
      bottom: caption.getBoundingClientRect().bottom - top,
      balance: total().getBoundingClientRect().bottom - top,
    };
    invalidate();
  }
  const labelObserver = new ResizeObserver(measureLabel);
  function follow(slot: Position, t: number) {
    if (!label || !hero) return;
    // Re-target from the current on-screen location, including during fast scrubbing.
    const f = flight && !motion.matches ? Math.min(1, (t - flight.start) / 275) : 1;
    if (flight && f < 1) {
      const k = f * f * (3 - 2 * f);
      anchor = {
        x: flight.from.x + (slot.x - flight.from.x) * k,
        y: flight.from.y + (slot.y - flight.from.y) * k,
      };
    } else {
      flight = undefined;
      anchor = { x: slot.x, y: slot.y };
    }
    const { x, y, scale } = labelPose(
      hero,
      anchor,
      bounds.width,
      bounds.height,
      bounds.bottom,
      bounds.balance,
    );
    label.style.transform = `translate3d(${x}px,${y}px,0) matrix(${g.X / g.Z},${g.Y / g.Z},0,1,0,0) scale(${scale})`;
    if (flight) invalidate();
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
            pool.set(id, { game, image: img, color });
            return;
          } catch {
            /* Try the alternate public CDN. */
          } finally {
            clearTimeout(timer);
          }
        }
        if (destroyed) return;
        missing.add(id);
        const anchor = hover ?? Math.round(phase);
        const locked = gameAt(anchor);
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
    const left = hero ? g.half : Math.min(g.half, 19);
    const right = hero ? Math.ceil((g.w - hero.focus) / g.gap) + 2 : g.half;
    const lead = Math.abs(velocity) > 5 ? 10 : 5;
    for (let d = 0; d <= g.half + lead; d++) {
      for (const offset of [d * ahead, -d * ahead]) {
        if (Math.abs(offset) <= (offset < 0 ? left : right) + (offset * ahead > 0 ? lead : 1))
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
    const transition = (v: number, on: boolean, duration: number) =>
      motion.matches ? Number(on) : Math.max(0, Math.min(1, v + ((on ? 1 : -1) * dt) / duration));
    progress = transition(progress, delta, 0.48);

    const running =
      !delta &&
      !progress &&
      !paused &&
      hover === null &&
      !holding &&
      !drag &&
      pool.size >= Math.min(5, games.length);
    if (!holding && !drag) {
      const state = advance(phase, velocity, dt, running);
      phase = state.phase;
      velocity = Math.abs(state.velocity) < 0.035 ? 0 : state.velocity;
    }
    const center = Math.round(phase);
    request(center);
    const focus = hover ?? center;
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
    if (current && focused !== current.game) {
      focused = current.game;
      events.focus(current.game);
      if (anchor) flight = { from: anchor, start: t };
      canvas.parentElement?.style.setProperty('--shelf-light', current.color);
    }
    ctx.clearRect(0, 0, g.w, g.h);
    if (hero) drawTag(hero);
    let moving = progress !== Number(delta);
    const pad = margin * g.scale;
    items.length = 0;
    for (let i = center + g.half; i >= center - g.half; i--) {
      const texture = texAt(i);
      if (!texture) continue;
      const target =
        hero && hover !== null
          ? Number(i === hover)
          : ((hero ? heroLift : weights)[Math.abs(i - ready)] ?? 0);
      let slot = slots.get(i);
      if (!slot) {
        slot = { i, x: 0, y: 0, lift: target, solo: 0 };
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
      slot.lift = lift;
      slot.solo = transition(slot.solo, i === hover, 0.35);
      if (slot.solo !== Number(i === hover)) moving = true;
      const selected =
        hero && heroPosition(hero, slot, phase, ease(slot.solo), end, period, progress);
      if (!hero) project(g, i, phase, lift, slot);
      if (i === ready) follow(slot, t);
      if (slot.x > g.w + pad || slot.x + g.X * g.W < -pad || slot.y > g.h + pad) continue;
      const tile = (texture.sprite ??= bake(texture, g, ratio));
      ctx.drawImage(
        tile,
        slot.x - pad,
        slot.y - pad,
        g.X * g.W + 2 * pad,
        g.Y * g.W + g.Z * g.H + 2 * pad,
      );
      const tint = period.count ? ease(progress) : 0;
      if (lift < 0.999 || tint) {
        ctx.save();
        ctx.transform(g.X, g.Y, 0, g.Z, slot.x, slot.y);
        ctx.fillStyle = '#000c20';
        ctx.globalAlpha =
          (hero ? 0.24 : 0.29) * (1 - lift) * (1 - tint) +
          (selected && !period.negative ? 0 : 0.54) * tint;
        ctx.beginPath();
        ctx.roundRect(0, 0, g.W, g.H, g.radius);
        ctx.fill();
        if (selected && tint) {
          ctx.globalAlpha = tint;
          ctx.lineWidth = 4 * g.scale;
          ctx.strokeStyle = period.negative ? '#ff887b' : '#e5ff5b';
          ctx.stroke();
        }
        ctx.restore();
      }
      items.push(slot);
    }
    for (const i of slots.keys()) if (Math.abs(i - center) > g.half) slots.delete(i);
    if (running || velocity || moving) invalidate();
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    ratio = Math.min(2, devicePixelRatio, Math.sqrt(3400000 / (w * h)));
    const previous = hero;
    hero = host.classList.contains('wv-cover') ? heroGeometry(w, h) : null;
    if (!!hero !== !!previous) {
      progress = 0;
      slots.clear();
      clearHover();
    }
    if (hero && previous && hero.small !== previous.small && hover !== null) {
      const x = hero.focus + (hover - phase) * hero.gap;
      if (x < 0 || x > hero.w - hero.gap) phase = hover;
    }
    g = hero ?? geometry(w, h);
    lastRequested = '';
    tag = guide = undefined;
    anchor = flight = undefined;
    measureLabel();
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const texture of pool.values()) release(texture);
    invalidate();
  }
  function stay() {
    clearTimeout(releaseTimer);
    releaseTimer = 0;
  }
  let previousPointer: { x: number; y: number } | undefined;
  // A diagonal trip to the projected link may cross several exposed spines.
  // Keep the selection only while moving toward that link, never on a horizontal scrub.
  function towardLink(x: number, y: number) {
    const prev = previousPointer;
    previousPointer = { x, y };
    if (!label || !prev || hover === null || !hero) return false;
    const dx = x - prev.x,
      dy = y - prev.y;
    const link = label.getBoundingClientRect(),
      c = canvas.getBoundingClientRect();
    const tx = link.left + link.width / 2 - c.left - prev.x,
      ty = link.top + link.height / 2 - c.top - prev.y;
    return (
      Math.abs(dy) > 0.13 * Math.abs(dx) &&
      dx * tx + dy * ty > 0.89 * Math.hypot(dx, dy) * Math.hypot(tx, ty)
    );
  }
  function select(next: number | 'delta' | null, lock = false) {
    stay();
    if (next === 'delta' && !delta) end = Math.round(phase);
    delta = next === 'delta';
    hover = typeof next === 'number' ? next : null;
    pinned = lock;
    holding = false;
    if (next !== null) velocity = 0;
    if (hover !== null && texAt(hover)) events.focus(gameAt(hover));
    if (hover === null) previousPointer = undefined;
    events.mode(delta ? 'delta' : hover !== null ? 'game' : 'idle', pinned);
    canvas.style.cursor = next === null ? 'grab' : 'pointer';
    invalidate();
  }
  function clearHover() {
    select(null);
  }
  function leaveCover() {
    if (!pinned && !holding && (hover !== null || delta) && !releaseTimer)
      releaseTimer = window.setTimeout(clearHover, 150);
  }
  function local(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function inside(node: Element | null, x: number, y: number, pad = 0) {
    if (!node) return false;
    const r = node.getBoundingClientRect(),
      c = canvas.getBoundingClientRect();
    return (
      x + c.left >= r.left - pad &&
      x + c.left <= r.right + pad &&
      y + c.top >= r.top - pad &&
      y + c.top <= r.bottom + pad
    );
  }
  function pick(x: number, y: number, travel = false) {
    const card = hit(g, items, x, y);
    if (!hero) return card;
    if (card !== null) {
      if (delta && card <= end && end - card < period.count) return 'delta';
      return card;
    }
    if (tag && ctx.isPointInPath(tag, x * ratio, y * ratio)) return 'delta';
    if (delta) {
      if (
        inside(host.querySelector('.gs-change'), x, y, 8) ||
        inside(host.querySelector('.gs-delta-title'), x, y, 8)
      )
        return 'delta';
      if (guide) {
        ctx.save();
        ctx.lineWidth = travel ? 44 : 12;
        const onLine = ctx.isPointInStroke(guide, x * ratio, y * ratio);
        ctx.restore();
        if (onLine) return 'delta';
      }
      if (
        travel &&
        ((x >= hero.tagX - 30 * g.scale &&
          x <= hero.tagX + hero.tagWidth &&
          y >= tagY(hero, 1) - hero.tagWidth * 0.225 &&
          y <= tagY(hero, 0) + hero.tagHeight * 2) ||
          (x < hero.tagX && y < g.h * (hero.small ? 0.48 : 0.31) && y > g.h * 0.07) ||
          inside(host.querySelector('.gs-explain'), x, y, 10))
      )
        return 'delta';
    }
    return null;
  }
  function step(dir: number) {
    clearHover();
    velocity = 0;
    phase = Math.round(phase) + dir;
    if (hero && texAt(phase)) select(phase);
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
    if (e.button !== 0 || drag) return;
    stay();
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, phase, moved: false, id: e.pointerId };
    velocity = 0;
  });
  on('pointermove', (e) => {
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
    if (e.pointerType === 'touch' || pinned || holding) return;
    const { x, y } = local(e),
      next = pick(x, y, true);
    if (towardLink(x, y) && next !== hover) {
      stay();
      // If the pointer stops on a different cover en route, honour that hit.
      // Reaching the link cancels this handoff just like any other delayed exit.
      releaseTimer = window.setTimeout(() => select(next), 150);
      return;
    }
    if (next === null) return leaveCover();
    if (next !== 'delta' && Math.abs(velocity) > 1) return;
    if (next === hover || (delta && next === 'delta')) return stay();
    select(next);
  });
  on('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { x, y } = local(e);
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 5) {
      const target = pick(x, y);
      if (!hero && typeof target === 'number') events.open(gameAt(hover ?? target));
      else if (target === null) clearHover();
      else if (!pinned) select(target, true);
    }
    drag = null;
    invalidate();
  });
  on('pointercancel', () => {
    drag = null;
    clearHover();
  });
  on('pointerleave', () => {
    stay();
    leaveCover();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (hero && e.key === 'Escape' && (delta || hover !== null)) clearHover();
    },
    { signal },
  );
  let entered = 0,
    wheelEnd = 0,
    startWheel = 0;
  on('pointerenter', () => {
    entered = performance.now();
  });
  on('wheel', (e) => {
    if (drag || pinned || delta || e.ctrlKey || e.metaKey) return;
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
    const wheelDelta = (horizontal ? e.deltaX : e.deltaY) * (e.deltaMode ? 3 : 0.13);
    if (motion.matches) {
      phase = Math.round(phase) + Math.sign(wheelDelta);
      velocity = 0;
      invalidate();
    } else velocity = Math.max(-38, Math.min(38, velocity + wheelDelta));
  });
  on('keydown', (e) => {
    if (![' ', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (pinned) return;
    if (e.key === ' ') {
      clearHover();
      toggle();
    } else if (e.key === 'Enter') {
      if (focused && !e.repeat) {
        if (!hero) events.open(focused);
        else if (delta) select('delta', true);
        else if (hover !== null) select(hover, true);
        else if (texAt(Math.round(phase))) select(Math.round(phase), true);
      }
    } else step(e.key === 'ArrowLeft' ? -1 : 1);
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
    reset: clearHover,
    leave: leaveCover,
    period(lock = false) {
      if (hero && !pinned && period.tag) select('delta', lock);
    },
    attachLabel(el: HTMLElement | null) {
      labelObserver.disconnect();
      label = el;
      anchor = flight = undefined;
      if (label) {
        for (const node of [label, caption, total()]) labelObserver.observe(node);
        measureLabel();
      }
    },
    hold(value: boolean) {
      holding = value;
      if (holding) {
        clearTimeout(releaseTimer);
        releaseTimer = 0;
        velocity = 0;
      } else leaveCover();
      last = 0;
    },
    suspend(v: boolean) {
      suspended = v;
      resume();
    },
    destroy() {
      destroyed = true;
      clearTimeout(releaseTimer);
      resume();
      abort.abort();
      resizeObserver.disconnect();
      labelObserver.disconnect();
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
