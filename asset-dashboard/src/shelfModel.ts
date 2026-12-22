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

// The link is a parallelogram. Its bottom right corner must clear the amount
// even while it crosses the caption during a long jump through the shelf.
export type LabelBounds = {
  left: number;
  top: number;
  width: number;
  height: number;
  captionRight: number;
  captionBottom: number;
  amountTop: number;
};
export function labelPose(g: Geometry, card: Pick<Position, 'x' | 'y'>, bounds: LabelBounds) {
  const { left, top, width, height, captionRight, captionBottom, amountTop } = bounds;
  const gap = Math.max(10, g.gap * 0.8);
  const right = left + card.x - gap;
  const projectedWidth = (width * g.X) / g.Z;
  const projectedHeight = height + (width * g.Y) / g.Z;
  const stacked = top > 0;
  const ceiling = stacked ? captionBottom + 8 : Math.max(8, g.h * 0.033);
  const limit = amountTop - 10;
  const x = right - projectedWidth;
  // Between the two columns use all available width. At the front of
  // the stack, clear the amount vertically instead of clipping the title.
  const free = right - captionRight - gap;
  const above = Math.min(1, (limit - ceiling) / projectedHeight);
  const scale = stacked ? 1 : Math.min(1, Math.max(above, free / projectedWidth));
  const rise = stacked
    ? 0
    : Math.max(
        0,
        Math.min(1, (captionRight + gap - x + gap * 2) / (projectedWidth * (1 - above) + gap * 2)),
      );
  const target = top + card.y - gap * 0.8;
  const y = target - Math.max(0, target - ceiling) * rise;
  return {
    x: Math.max(gap, right - projectedWidth * scale),
    y: Math.max(ceiling, y),
    scale,
  };
}
