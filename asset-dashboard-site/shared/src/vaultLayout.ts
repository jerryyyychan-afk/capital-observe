export const DESK = { width: 1120, depth: 640 } as const;
// All amounts are fen, all world coordinates are millimetres.
export const BUNDLE = 1_000_000;
export function deskShare(fen: number) {
  const slots = Math.min(20, Math.ceil(fen / BUNDLE));
  return (slots * 155 * 77) / (DESK.width * DESK.depth);
}
export type Part = { id: string; name: string; amount: number };
export type Display = {
  parts: Part[];
  focus: string;
  single: boolean;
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
  const towers = parts.map((p, i) => {
    const count = Math.min(rows * cols, Math.ceil(Math.max(p.amount, goal) / BUNDLE));
    const height = Math.ceil(Math.max(p.amount, goal) / BUNDLE / (cols * rows)) * 10;
    const row = Math.floor(i / across),
      n = Math.min(across, parts.length - row * across);
    return {
      ...p,
      x: ((i % across) - (n - 1) / 2) * (width + 58),
      z: (row - (deep - 1) / 2) * (depth + 60),
      cols,
      rows,
      count,
      height,
    };
  });
  return {
    towers,
    width: (width + 58) * across - 58,
    depth: (depth + 60) * deep - 60,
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
