export type Game = { appId: number; name: string; coverUrl: string; backupUrl?: string };
export type Price = { final: number; initial: number; discount: number };
export const storeUrl = (appId: number) => 'https://store.steampowered.com/app/' + appId + '/';
export const defaultAverage = 15000; // All monetary inputs and outputs use fen.
export function averageFen(s: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s.trim())) return null;
  const n = Math.round(Number(s) * 100);
  return n > 0 ? n : null;
}
export function purchasingPower(total: number, average: number) {
  return average > 0 ? Math.floor(Math.max(0, total) / average) : 0;
}
export function dailyGames(games: readonly Game[], date = new Date()) {
  let seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const deck = [...games];
  for (let i = deck.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
export const wrap = (i: number, n: number) => ((i % n) + n) % n;
export const weights = [1, 0.32, 0.225, 0.15, 0.09, 0.048, 0.02];
export const speed = 0.62;
export function geometry(w: number, h: number) {
  const scale = h / 535,
    W = 284 * scale,
    H = W * 1.57,
    X = Math.cos(0.84),
    Y = Math.sin(0.84) * 0.5,
    Z = Math.cos(Math.PI / 6),
    gap = 32 * scale;
  return {
    w,
    h,
    scale,
    W,
    H,
    X,
    Y,
    Z,
    gap,
    radius: 12 * scale,
    half: Math.ceil((w / gap) * 0.53) + 5,
  };
}
export type Geometry = ReturnType<typeof geometry>;
export type Position = { x: number; y: number; i: number; lift: number };
export function project(g: Geometry, i: number, phase: number, lift: number, out: Position) {
  const along = (i - phase) * g.gap;
  const base = g.h * 0.747 - along * 0.355 - (g.Y * g.W) / 2;
  out.i = i;
  out.lift = lift;
  out.x = g.w * 0.52 + along - (g.X * g.W) / 2;
  out.y = base - lift * Math.min(g.h * 0.553, base - g.h * 0.044);
  return out;
}
// Invert the same affine transform used for painting, including the rounded corners.
export function hit(g: Geometry, visible: Position[], px: number, py: number) {
  if (px < 0 || px > g.w || py < 0 || py > g.h) return null;
  for (let j = visible.length - 1; j >= 0; j--) {
    const p = visible[j],
      x = (px - p.x) / g.X,
      y = (py - p.y - g.Y * x) / g.Z;
    const dx = Math.max(0, Math.abs(x - g.W / 2) - g.W / 2 + g.radius);
    const dy = Math.max(0, Math.abs(y - g.H / 2) - g.H / 2 + g.radius);
    if (dx * dx + dy * dy <= g.radius * g.radius) return p.i;
  }
  return null;
}
export function advance(phase: number, velocity: number, dt: number, play: boolean) {
  const decay = Math.exp(-5 * dt);
  return {
    phase: phase + (play ? speed * dt : 0) + (velocity * (1 - decay)) / 5,
    velocity: velocity * decay,
  };
}

// Projected label stays in the open space between the balance and the queue.
export function labelPose(
  g: HeroGeometry,
  card: Pick<Position, 'x' | 'y'>,
  width: number,
  height: number,
  captionBottom: number,
  balanceBottom: number,
) {
  const gap = g.gap * 0.45;
  const pw = width * g.X,
    ph = height + width * g.Y;
  const scale = Math.min(
    1,
    ((g.small ? 0.3 : 0.165) * g.w) / pw,
    ((g.small ? 0.29 : 0.36) * g.h) / ph,
  );
  const w = pw * scale,
    h = ph * scale;
  const edge = g.small ? 0.303 * g.w : Math.min(0.644 * g.w, 0.37 * g.w + 0.295 * card.x);
  const right = Math.min(edge, card.x - gap);
  const side = right - w < gap;
  const x = side ? (g.small ? g.w - w - gap : Math.max(gap, card.x + g.X * g.W + gap)) : right - w;
  const floor =
    (g.small && side ? balanceBottom : x < g.w * 0.25 || g.small ? captionBottom : balanceBottom) +
    gap * 0.48;
  const y = Math.max(
    floor,
    Math.min(card.y - h * 0.85, g.h * (g.small ? 0.5 : 0.45), g.h - h - gap),
  );
  return { x, y, scale };
}

export type ShelfMode = 'idle' | 'delta' | 'game';
export function periodGames(delta: number | null, average: number) {
  const units = purchasingPower(Math.abs(delta ?? 0), average);
  const negative = delta !== null && delta < 0;
  const sign = negative ? '−' : '+';
  return {
    negative,
    count: Math.min(20, units),
    units,
    label: units ? sign + units.toLocaleString('zh-CN') : '不足 1',
    tag: !delta ? '' : units ? sign + units.toLocaleString('zh-CN') : sign + '<1',
  };
}
export type Period = ReturnType<typeof periodGames>;
export const ease = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
export const heroLift = [1, 0.34, 0.24, 0.16, 0.1, 0.06, 0.03];
export function heroGeometry(w: number, h: number) {
  const small = w <= 650;
  const scale = w / (small ? 710 : 1700);
  const card = (small ? 196 : 192) * scale;
  const X = 1.5 / 1.93;
  return {
    w,
    h,
    scale,
    W: card / X,
    H: card * 1.93,
    X,
    Y: X * 0.508,
    Z: 1,
    gap: (small ? 36 : 56) * scale,
    radius: 10 * scale,
    half: small ? 25 : 31,
    small,
    focus: (small ? 448 : 1350) * scale,
    tagX: (small ? 258 : 1144) * scale,
    tagWidth: (small ? 132 : 142) * scale,
    tagHeight: (small ? 87 : 78) * scale,
  };
}
export type HeroGeometry = ReturnType<typeof heroGeometry>;
export function tagY(g: HeroGeometry, progress: number) {
  return g.h * (g.small ? 0.436 : 0.236) - ease(progress) * g.h * (g.small ? 0.037 : 0.096);
}
// Keep the fractional queue phase on both sides of the transition. The
// compressed pitch applies only to the period group, including its last card.
export function heroPosition(
  g: HeroGeometry,
  slot: Position,
  phase: number,
  solo: number,
  end: number,
  period: Period,
  progress: number,
) {
  const { i, lift } = slot;
  const { h, w, focus, small, gap } = g;
  const remaining = end - i;
  const n = period.count;
  const span = Math.max(1, n - 1);
  const active = remaining >= 0 && remaining < n;
  const pitch = Math.min(gap, (focus - (small ? 44 : 526) * g.scale) / span);
  if (!n) progress = 0;
  const d = ease(progress);
  const offset =
    (end - phase) * gap - (gap - pitch) * Math.min(Math.max(0, n - 1), Math.max(0, remaining));
  const x = focus + (i - phase) * gap - d * offset;
  const base = h * (small ? 0.91 - (0.383 * x) / w : 0.965 - (0.64 * x) / w);
  const safe = h * (small ? 0.37 : x < w * 0.203 ? 0.59 : x < w * 0.57 ? 0.42 : 0.055);
  const normal = base - lift * Math.min(base - safe, h * (small ? 0.305 : 0.38));
  const single = Math.min(base, Math.max(safe, base - h * (small ? 0.365 : 0.52)));
  const y = normal + (single - normal) * solo;
  const wave = active ? ease((progress - (0.21 * (n - 1 - remaining)) / span) / 0.79) : d;
  const stair =
    h * (small ? 0.67 - 0.183 * (x / w - 44 / 710) : 0.49 - 0.447 * (x / w - 526 / 1700));
  const goal = active ? (period.negative ? base + h * 0.23 : stair) : base - h * 0.042;
  slot.x = x;
  slot.y = y + (goal - y) * wave;
  return active;
}
