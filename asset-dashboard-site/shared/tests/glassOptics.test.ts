import assert from 'node:assert/strict';
import test from 'node:test';
import { lensGeometry, backdropUV } from '../src/glassOptics.ts';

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
