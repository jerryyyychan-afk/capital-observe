export const DESK = { width: 1120, depth: 640 } as const;
// All amounts are fen, all world coordinates are millimetres.
export const BUNDLE = 1_000_000;
export function deskShare(fen: number, natural = false, studio = false) {
  const slots = natural
    ? (studio ? coverPiles : naturalPiles)(Math.min(fen, 500 * BUNDLE)).filter((p) => p.amount > 0)
        .length
    : Math.min(20, Math.ceil(fen / BUNDLE));
  return (slots * 155 * 77) / (DESK.width * DESK.depth);
}
export type Part = { id: string; name: string; amount: number };
export type Display = {
  cover?: boolean;
  frameHeight?: number;
  parts: Part[];
  focus: string;
  single: boolean;
  natural?: boolean;
  props?: boolean;
  quality?: '自动' | '高' | '性能优先';
  fixed: boolean;
  goal: number;
  lock: boolean;
};
export function physical(amount: number) {
  const notes = amount / 10000;
  return {
    full: Math.floor(amount / BUNDLE),
    rest: amount % BUNDLE,
    notes,
    height: amount / 100000,
    kg: (notes * 1.15) / 1000,
    litres: (notes * 155 * 77 * 0.1) / 1000000,
  };
}
export function layout({ parts, focus, single, goal }: Display) {
  const split = parts.length > 1;
  const rows = single ? 1 : split ? 3 : 5,
    cols = single ? 1 : split ? 2 : 4;
  const across = Math.ceil(Math.sqrt(parts.length * 0.84)),
    deep = Math.ceil(parts.length / across);
  const width = cols * 159,
    depth = rows * 81;
  const rowGap = split ? 94 : 60;
  const towers = parts.map((p, i) => {
    const count = Math.min(rows * cols, Math.ceil(Math.max(p.amount, goal) / BUNDLE));
    const height = split
      ? Math.max(...groupPiles(p.amount).map((slot) => slot.height))
      : Math.ceil(Math.max(p.amount, goal) / BUNDLE / (cols * rows)) * 10;
    const row = Math.floor(i / across),
      n = Math.min(across, parts.length - row * across);
    return {
      ...p,
      x: ((i % across) - (n - 1) / 2) * (width + 58),
      z: (row - (deep - 1) / 2) * (depth + rowGap),
      yaw: split ? [-0.136, 0.116, 0.135, -0.09][i % 4] : 0,
      cols,
      rows,
      count,
      height,
    };
  });
  return {
    towers,
    width: (width + 58) * across - 58,
    depth: (depth + rowGap) * deep - rowGap,
    height: Math.max(0, ...towers.map((t) => t.height)),
    focus: towers.find((t) => t.id === focus),
  };
}
export function pile(amount: number, slot: number, capacity: number) {
  const layers = Math.floor(amount / (capacity * BUNDLE));
  return (
    layers * 10 +
    Math.max(0, Math.min(10, (((amount % (capacity * BUNDLE)) - slot * BUNDLE) * 10) / BUNDLE))
  );
}

// Weighted fair scheduling assigns each next bundle to one pile, including the last partial one.
// Heights grow monotonically. Slot coordinates do not depend on the balance or the record date.
// Non-overlapping footprints, back to front. The foremost bundle is turned across the grain.
const slots = [
  [-7, -277, 0.054],
  [134, -183, -0.07],
  [246, -84, 0.05],
  [186, 68, 0.02],
  [8, -72, -0.04],
  [14, 24, 0.065],
  [-216, -168, 0.12],
  [-53, 118, 0.04],
  [115, 162, -0.06],
  [-229, 68, 0.09],
  [-8, 243, -0.06],
  [-179, 212, -0.06],
  [-246, 348, -1.19],
  [372, 15, -0.09],
  [-345, -35, 0.03],
].map(([x, z, yaw], i) => {
  const tier = Math.floor(i / 3);
  const weight =
    Math.pow(5 - tier, 1.3) *
    (1.15 - (i % 3) * 0.15) *
    (tier === 4 ? 0.74 : i === 3 ? 0.8 : i === 4 ? 0.85 : i === 0 ? 1.075 : i === 1 ? 1.04 : 1);
  return { x, z, yaw, weight };
});
function schedule(slots: { x: number; z: number; yaw: number; weight: number }[]) {
  const sequence: number[] = [];
  const issued = slots.map(() => 0);
  return (amount: number) => {
    const n = Math.ceil(amount / BUNDLE);
    while (sequence.length < n) {
      let winner = 0,
        cost = Infinity;
      for (let i = 0; i < slots.length; i++) {
        const score = (issued[i] + 0.5) / slots[i].weight;
        if (score < cost) {
          winner = i;
          cost = score;
        }
      }
      sequence.push(winner);
      issued[winner]++;
    }
    const sums = slots.map(() => 0);
    for (let i = 0; i < n; i++) sums[sequence[i]] += Math.min(BUNDLE, amount - i * BUNDLE);
    return slots.map(({ x, z, yaw }, i) => ({
      x,
      z,
      yaw,
      amount: sums[i],
      height: sums[i] / 100000,
    }));
  };
}
export const naturalPiles = schedule(slots);
export const groupPiles = schedule(
  Array.from({ length: 6 }, (_, i) => ({
    x: ((i % 2) - 0.5) * 168,
    z: (Math.floor(i / 2) - 1) * 94,
    yaw: 0.045 * Math.sin(i * 3.6),
    weight: [1.7, 1.29, 1.08, 0.87, 0.61, 0.36][i],
  })),
);

// Framed still life. The near stacks lead into staggered rows behind the focus plane.
// Start at the front for small balances, then distribute further bundles by weight.
const portraitSlots = [
  [0, 111, -0.375, 1.3],
  [-125, -25, -0.38, 2.3],
  [210, 4, 0.46, 4.2],
  [109, -101, 0.54, 8.1],
  [-96, -150, -0.34, 5.5],
  [283, -144, -0.28, 7.8],
  [35, -280, -0.33, 12.5],
  [-161, -282, 0.23, 6.3],
  [228, -280, -0.17, 9.4],
  [32, 30, -0.375, 1.85],
  ...Array.from({ length: 15 }, (_, i) => [
    ((i % 3) - 1) * 213 + 42 * Math.sin(i * 0.63),
    -433 - Math.floor(i / 3) * 121,
    0.19 * Math.sin(i * 2.3),
    9.6 + (i % 3) * 1.3,
  ]),
].map(([x, z, yaw, weight]) => ({ x, z, yaw, weight }));
const backgroundPiles = schedule(portraitSlots);
export const studioCapacity = portraitSlots.length;
export function coverPiles(fen: number) {
  const base = backgroundPiles(Math.max(0, fen - 4 * BUNDLE));
  for (const [index, i] of [0, 3, 1, 2].entries()) {
    base[i].amount += Math.max(0, Math.min(BUNDLE, fen - index * BUNDLE));
    base[i].height = base[i].amount / 100000;
  }
  return base;
}
