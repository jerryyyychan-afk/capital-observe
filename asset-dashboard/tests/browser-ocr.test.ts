import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsToBoxes, type OCRWord } from '../src/ocr-boxes.ts';
import { parseOCR } from '../server/import.ts';
import { initialCategories } from '../src/domain.ts';
const w = (text: string, x0: number, y0: number, width: number, confidence = 95): OCRWord => ({
  text,
  confidence,
  bbox: { x0, y0, x1: x0 + width, y1: y0 + 20 },
});
test('joins Chinese header glyphs and split date punctuation without merging numeric cells', () => {
  const words = [
    w('日期', 0, 0, 40),
    w('纯', 200, 0, 20),
    w('债', 222, 0, 20),
    w('基金', 244, 0, 40),
    w('黄金', 400, 0, 40),
    w('总计', 600, 0, 40),
    w('2026/', 0, 40, 60),
    w('10/', 62, 40, 30),
    w('24', 94, 40, 20),
    w('1,234.56', 200, 40, 90),
    w('25.00', 400, 40, 60),
    w('1,259.56', 600, 40, 90),
  ];
  const boxes = wordsToBoxes(words, 1000, 200);
  const cats = initialCategories.filter((c) => ['pure_bond', 'gold'].includes(c.id));
  const drafts = parseOCR(boxes, cats);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].date, '2026-10-24');
  assert.deepEqual(drafts[0].values, { pure_bond: '1234.56', gold: '25.00' });
  assert.equal(drafts[0].reportedTotal, '1259.56');
});
test('adjacent numeric cells remain distinct even with a narrow gap', () => {
  const boxes = wordsToBoxes([w('100.00', 0, 40, 60), w('200.00', 65, 40, 60)], 1000, 200);
  assert.deepEqual(
    boxes.map((b) => b.text),
    ['100.00', '200.00'],
  );
});
test('low confidence headers and amounts retain confidence for review warnings', () => {
  const boxes = wordsToBoxes([w('纯', 0, 0, 20, 95), w('债', 22, 0, 20, 60)], 100, 100);
  assert.equal(boxes[0].text, '纯债');
  assert.equal(boxes[0].confidence, 0.6);
});
test('missing dates do not create a fabricated record', () =>
  assert.throws(
    () => parseOCR(wordsToBoxes([w('1234.56', 0, 0, 80)], 100, 100), initialCategories),
    /日期/,
  ));
