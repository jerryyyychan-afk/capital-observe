import assert from 'node:assert/strict';
import test from 'node:test';
import {
  lensGeometry,
  backdropUV,
  glassValues,
  glassWindow,
  defaults,
} from '../src/glassOptics.ts';

test('optical rims leave the center clear and clamp pill radii', () => {
  for (const [w, h] of [
    [48, 36],
    [124, 40],
    [1168, 370],
    [320, 840],
    [18, 18],
  ]) {
    for (const compact of [true, false]) {
      const { depth, radius } = lensGeometry(w, h, 999, compact);
      assert.ok(depth > 0 && depth < Math.min(w, h) / 2);
      assert.equal(radius, Math.min(w, h) / 2);
    }
  }
  assert.equal(lensGeometry(1200, 700, 20, false).depth, 54);
  assert.equal(lensGeometry(120, 60, 30, true).depth, 22);
  assert.equal(lensGeometry(208, 860, 20, false).radius, 20);
});
test('rim samples stay aligned with the rotated and skewed background in either orientation', () => {
  for (const degrees of [11, 26]) {
    const layer = { left: -30, top: 109, width: 1520, height: 1028 };
    const skew = Math.tan((degrees * Math.PI) / 180);
    for (const [u, v] of [
      [0, 1],
      [0.5, 0.5],
      [0.67, 0.18],
      [1, 0],
    ]) {
      const dx = (u - 0.5) * layer.width;
      const x = layer.left + layer.width / 2 - dx;
      const y = layer.top + layer.height * (1 - v) + skew * dx;
      const [a, b] = backdropUV(x, y, layer, { a: -1, b: -skew, c: 0, d: -1 });
      assert.ok(Math.abs(a - u) < 1e-6 && Math.abs(b - v) < 1e-6);
    }
  }
});

test('glass preferences support zero, reject corrupt fields and respect slider limits', () => {
  assert.deepEqual(glassValues(null), defaults);
  assert.deepEqual(glassValues({ blur: -1, light: Infinity, refraction: 123, dispersion: 0 }), {
    blur: 0,
    light: defaults.light,
    refraction: 100,
    dispersion: 0,
  });
  assert.deepEqual(glassValues({ blur: 100, light: 12.9 }), { ...defaults, blur: 24, light: 13 });
});

test('scrolling changes texture coordinates without moving the panel in the document', () => {
  const panelY = 360.25;
  for (const height of [844, 932, 900]) {
    let top = NaN;
    for (const scroll of [0, 0.75, 28, 130.5, 845, 4200.75, 130.25, -52.25, 0]) {
      const tile = glassWindow(scroll, height, top);
      if (scroll === 28) assert.equal(tile.top, top);
      top = tile.top;
      assert.ok(top <= scroll && top + tile.height >= scroll + height);
      const local = panelY - top;
      assert.equal(local + tile.offset, panelY - scroll);
      assert.equal(local + top, panelY);
    }
  }
});
