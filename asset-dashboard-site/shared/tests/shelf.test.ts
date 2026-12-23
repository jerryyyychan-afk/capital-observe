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
  periodGames,
  heroGeometry,
  heroPosition,
  tagY,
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

test('period is floored independently in fen and caps only the demonstration', () => {
  const period = (delta: number | null) => periodGames(delta, 15000);
  assert.equal(period(null).tag, '');
  assert.equal(period(0).tag, '');
  assert.equal(period(-14999).count, 0);
  assert.equal(period(-14999).label, '不足 1');
  assert.equal(period(15000).tag, '+1');
  assert.equal(period(-180001).tag, '−12');
  assert.equal(period(215000).count, 14);
  assert.deepEqual(period(7500000), {
    label: '+500',
    tag: '+500',
    negative: false,
    count: 20,
    units: 500,
  });
  assert.equal(periodGames(7500000, 20000).units, 375);
});
test('group is continuous and staggered, respects the viewport and returns to the exact phase', () => {
  for (const [width, height] of [
    [1700, 536],
    [710, 300],
    [366, 385],
  ]) {
    const g = heroGeometry(width, height);
    const position = (i: number, units: number, progress: number, solo = 0) => {
      const slot = { i, x: 0, y: 0, lift: 0 };
      const selected = heroPosition(
        g,
        slot,
        0.31,
        solo,
        0,
        periodGames(units * 15000, 15000),
        progress,
      );
      return { ...slot, selected };
    };
    const head = position(0, 14, 0);
    assert.ok(tagY(g, 0) > tagY(g, 1));
    assert.equal(head.x, position(0, 14, 0, 1).x);
    // The group slides into alignment along the diagonal before the last cover lifts.
    const last = position(0, 14, 0.18);
    const slope = ((g.small ? 0.383 : 0.64) * height) / width;
    assert.ok(Math.abs(head.y - last.y + (head.x - last.x) * slope) < 0.0001);
    assert.ok(position(-13, 14, 0.18).y < position(-13, 14, 0).y);
    assert.deepEqual(position(0, 0.5, 1), position(0, 0.5, 0));
    for (const units of [14, -12, 500]) {
      const active = Array.from({ length: 40 }, (_, i) => position(i - 30, units, 1)).filter(
        (p) => p.selected,
      );
      assert.equal(active.length, Math.min(20, Math.abs(units)));
      assert.ok(active[0].x > 0 && Math.abs(active.at(-1)!.x - g.focus) < 0.001);
      for (const [j, p] of active.entries()) {
        if (j) assert.ok(p.x > active[j - 1].x && p.y < active[j - 1].y);
        assert.equal(p.y > position(p.i, units, 0).y, units < 0);
      }
    }
  }
});
test('projected links clear the balance and divider across the queue', () => {
  for (const w of [366, 406, 683, 880, 1168, 1443, 1720]) {
    const g = heroGeometry(w, w < 650 ? 385 : Math.max(300, w / 3.16));
    const width = w * (g.small ? 0.37 : 0.18),
      height = w * 0.05 + 45;
    for (let i = -10; i < 100; i++) {
      const card = { x: (w * i) / 100, y: 0.45 * g.h };
      const { x, y, scale } = labelPose(g, card, width, height, g.h * 0.5, g.h * 0.37);
      const right = x + width * g.X * scale;
      assert.ok(x > 0 && right < w && scale > 0 && scale <= 1);
      assert.ok(y >= g.h * 0.37);
      assert.ok(right < g.tagX || x > g.tagX + g.tagWidth);
      if (x < 0.23 * w) assert.ok(y >= g.h * 0.5);
    }
  }
});
