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
