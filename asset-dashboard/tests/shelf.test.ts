import assert from 'node:assert/strict';
import test from 'node:test';
import {
  averageFen,
  purchasingPower,
  advance,
  dailyGames,
  wrap,
  geometry,
  weights,
  project,
  labelPose,
  hit,
} from '../src/shelfModel.ts';
import { catalog } from '../src/steamCatalog.ts';
import { parsePrice, quote } from '../server/steam.ts';
test('shelf uses integer fen, including the exact next game boundary', () => {
  assert.equal(purchasingPower(14999, 15000), 0);
  assert.equal(purchasingPower(15000, 15000), 1);
  assert.equal(purchasingPower(301_520_120, 15000), 20101);
  assert.equal(averageFen('88.02'), 8802);
  for (const input of ['', '0', '0.001', '-1', 'NaN', '1e5']) assert.equal(averageFen(input), null);
});
test('daily cyclic deck contains unique games even across reverse and forward seams', () => {
  const date = new Date(2025, 9, 19);
  const deck = dailyGames(catalog, date);
  assert.deepEqual(deck, dailyGames(catalog, date));
  assert.notDeepEqual(deck, dailyGames(catalog, new Date(2025, 9, 20)));
  assert.ok(deck.length >= 100);
  assert.equal(new Set(deck.map((g) => g.appId)).size, deck.length);
  for (const g of deck) {
    assert.equal(new URL(g.coverUrl).hostname, 'shared.akamai.steamstatic.com');
    assert.ok(g.coverUrl.includes('/' + g.appId + '/library_600x900_2x.jpg'));
    assert.ok(g.backupUrl?.startsWith('https://shared.fastly.steamstatic.com/'));
  }
  for (let j = -40; j <= deck.length; j++)
    assert.equal(
      new Set(Array.from({ length: 30 }, (_, i) => deck[wrap(j + i, deck.length)].appId)).size,
      30,
    );
});
test('original orthographic lift, slope, spacing and frontmost hit', () => {
  const g = geometry(1040, 535);
  const point = (i: number, lift: number) => project(g, i, 0, lift, { i, x: 0, y: 0, lift: 0 });
  const front = point(0, 0),
    back = point(1, 0),
    raised = point(0, 1);
  assert.equal(g.W, 284);
  assert.equal(g.gap, 32);
  assert.equal(front.x, raised.x);
  assert.ok(Math.abs(front.y - raised.y - 535 * 0.553) < 1e-6);
  assert.ok(Math.abs(front.y - back.y - 32 * 0.355) < 1e-6);
  assert.deepEqual(weights, [1, 0.32, 0.225, 0.15, 0.09, 0.048, 0.02]);
  assert.equal(hit(g, [back, front], front.x + 68, front.y + 83), 0);
  assert.equal(hit(g, [raised], raised.x, raised.y), null);
  assert.equal(hit(g, [raised], raised.x + 40, raised.y + 80), 0);
});
test('auto speed and bidirectional exponential wheel decay are time based', () => {
  for (const hz of [30, 60, 120]) {
    for (const start of [0, -38, 38]) {
      let state = { phase: 0, velocity: start };
      for (let i = 0; i < hz * 2; i++) state = advance(state.phase, state.velocity, 1 / hz, true);
      assert.ok(Math.abs(state.phase - (1.24 + (start * (1 - Math.exp(-10))) / 5)) < 1e-8);
    }
  }
  assert.equal(advance(4, 0, 1, false).phase, 4);
});
test('prices only accept valid CNY responses and catalogue IDs', async () => {
  const p = { currency: 'CNY', initial: 4200, final: 2100, discount_percent: 50 };
  assert.deepEqual(parsePrice(p), { initial: 4200, final: 2100, discount: 50 });
  assert.equal(parsePrice({ ...p, currency: 'USD' }), null);
  assert.equal(parsePrice({ ...p, final: -1 }), null);
  assert.equal(await quote('1&cc=jp'), null);
  assert.equal(await quote('0'), null);
});

test('projected link follows the upper left corner and clears the total throughout a handoff', () => {
  for (const w of [682, 880, 1168, 1443, 1720]) {
    const g = geometry(0.638 * w, Math.max(300, w / 3.16));
    for (const width of [0.16 * w, 0.21 * w]) {
      const bounds = {
        left: 0.362 * w,
        top: 0,
        captionRight: w * 0.39,
        amountTop: g.h * 0.34,
        captionBottom: g.h * 0.71,
        width,
        height: w * 0.05 + 45,
      };
      for (let i = 0; i <= 100; i++) {
        const card = {
          x: g.w * (0.03 + i * 0.009),
          y: g.h * (0.05 + 0.58 * Math.sin((i * Math.PI) / 100)),
        };
        const { x, y, scale } = labelPose(g, card, bounds);
        const right = x + ((width * g.X) / g.Z) * scale;
        const bottom = y + (bounds.height + (width * g.Y) / g.Z) * scale;
        assert.ok(x >= 0 && y >= 0 && scale > 0 && scale <= 1);
        assert.ok(right < bounds.left + card.x);
        assert.ok(x >= bounds.captionRight || bottom <= bounds.amountTop);
      }
    }
  }
});
test('stacked shelf keeps the label below the caption', () => {
  const g = geometry(366, 253);
  const bounds = {
    left: 0,
    top: 132,
    captionRight: 240,
    captionBottom: 143,
    amountTop: 50,
    width: 122,
    height: 85,
  };
  const a = labelPose(g, { x: 130, y: 15 }, bounds);
  const b = labelPose(g, { x: 250, y: 18 }, bounds);
  assert.ok(a.y > bounds.captionBottom && b.y > bounds.captionBottom);
  assert.ok(Math.abs(b.x - a.x - 120) < 1e-8);
});
