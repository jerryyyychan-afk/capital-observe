import type { Box } from '../server/import.ts';
export type OCRWord = {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};
/** Rejoin Chinese header glyphs and split dates, without joining neighboring numeric cells. */
export function wordsToBoxes(words: OCRWord[], width: number, height: number): Box[] {
  const rows: OCRWord[][] = [];
  for (const word of words.filter((w) => w.text.trim()).sort((a, b) => a.bbox.y0 - b.bbox.y0)) {
    const cy = (word.bbox.y0 + word.bbox.y1) / 2;
    const row = rows.find(
      (r) =>
        Math.abs(cy - (r[0].bbox.y0 + r[0].bbox.y1) / 2) <
        Math.max(3, (r[0].bbox.y1 - r[0].bbox.y0) * 0.45),
    );
    if (row) row.push(word);
    else rows.push([word]);
  }
  return rows.flatMap((row) => {
    const cells: OCRWord[] = [];
    for (const raw of row.sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
      const w = { ...raw, bbox: { ...raw.bbox } },
        p = cells.at(-1);
      const gap = p ? w.bbox.x0 - p.bbox.x1 : Infinity;
      const near = p && gap < Math.max(2, (w.bbox.y1 - w.bbox.y0) * 0.65);
      const bothNumbers = p && /\d$/.test(p.text) && /^\d/.test(w.text);
      // Numeric words are independent amounts unless part of an incomplete date.
      const partialDate = p && /^20\d{2}[\/.-]\d{0,2}[\/.-]?$/.test(p.text);
      if (near && (!bothNumbers || partialDate)) {
        p.text += w.text;
        p.bbox.x1 = w.bbox.x1;
        p.bbox.y0 = Math.min(p.bbox.y0, w.bbox.y0);
        p.bbox.y1 = Math.max(p.bbox.y1, w.bbox.y1);
        p.confidence = Math.min(p.confidence, w.confidence);
      } else cells.push(w);
    }
    return cells.map((w) => ({
      text: w.text,
      x: w.bbox.x0 / width,
      y: row[0].bbox.y0 / height,
      w: (w.bbox.x1 - w.bbox.x0) / width,
      h: (w.bbox.y1 - w.bbox.y0) / height,
      confidence: w.confidence / 100,
    }));
  });
}
