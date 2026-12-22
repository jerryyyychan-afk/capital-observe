import { catalog } from '../src/steamCatalog.ts';
import type { Price } from '../src/shelfModel.ts';
const valid = new Set<number>(catalog.map((item) => item.appId));
const prices = new Map<number, { until: number; value: Promise<Price | null> }>();
export function parsePrice(value: unknown): Price | null {
  const p = value as { currency: string; final: number; initial: number; discount_percent: number };
  if (
    !p ||
    p.currency !== 'CNY' ||
    ![p.final, p.initial, p.discount_percent].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    p.final > p.initial ||
    p.discount_percent > 100
  )
    return null;
  return { final: p.final, initial: p.initial, discount: p.discount_percent };
}
export async function quote(raw: string | null) {
  const id = Number(raw);
  if (!valid.has(id) || String(id) !== raw) return null;
  const cached = prices.get(id);
  if (cached && cached.until > Date.now()) return cached.value;
  const value = (async () => {
    try {
      const response = await fetch(
        'https://store.steampowered.com/api/appdetails?appids=' +
          id +
          '&cc=cn&l=schinese&filters=price_overview',
        { signal: AbortSignal.timeout(5000), redirect: 'error', credentials: 'omit' },
      );
      if (!response.ok) return null;
      const item = (
        (await response.json()) as Record<
          string,
          { success: boolean; data?: { price_overview: unknown } }
        >
      )[id];
      return item?.success ? parsePrice(item.data?.price_overview) : null;
    } catch {
      return null;
    }
  })();
  const record = { until: Date.now() + 900000, value };
  prices.set(id, record);
  if (!(await value)) record.until = Date.now() + 60000;
  return value;
}
