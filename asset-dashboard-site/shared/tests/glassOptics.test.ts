import assert from 'node:assert/strict';
import test from 'node:test';
import {
  lensGeometry,
  backdropUV,
  glassValues,
  glassWindow,
  defaults,
  lightAngle,
  pointerBeam,
  presets,
  glassMax,
  glassKey,
  savedKey,
} from '../src/glassOptics.ts';

test('optical rims leave the center clear and clamp pill radii', () => {
  for (const [w, h] of [
    [48, 36],
    [124, 40],
    [1168, 370],
    [320, 840],
    [18, 18],
  ]) {
    const { depth, radius } = lensGeometry(w, h, 999);
    assert.ok(depth > 0 && depth < Math.min(w, h) / 2);
    assert.equal(radius, Math.min(w, h) / 2);
  }
  assert.equal(lensGeometry(208, 860, 44.16, true).radius, 44.16);
  assert.ok(lensGeometry(1200, 700, 20).depth >= glassMax('bevel'));
});
test('continuous rims respect CSS scale, concentric insets and the physical half-side', () => {
  for (const native of [true, false]) {
    const scale = native ? 1.84 : 1;
    const inset = native ? 1.75 : 1;
    const cut = 1 - 2 ** (-1 / (native ? 4 : 2.5));
    const outer = lensGeometry(180, 40, 10 * scale, native);
    const inner = lensGeometry(60, 32, 10 * scale - 4 * inset, native);
    assert.equal(outer.nativeCurve, native);
    assert.ok(Math.abs(outer.radius * cut - 10 * (1 - Math.SQRT1_2)) < 0.01);
    const gap = Math.SQRT2 * (4 + (inner.radius - outer.radius) * cut);
    assert.ok(Math.abs(gap - 4) < 0.1);
    assert.equal(lensGeometry(26, 44, 24 * scale, native).radius, 13);
    assert.equal(lensGeometry(100, 100, 0, native).radius, 0);
  }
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
    ...defaults,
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

test('legacy settings keep all four values and inherit only the added controls', () => {
  const legacy = { blur: 8, refraction: 91, light: 0, dispersion: 24 };
  assert.deepEqual(glassValues(legacy), { ...defaults, ...legacy });
  assert.equal(Object.keys(defaults).length, 11);
  assert.deepEqual(glassValues({ thickness: -1, bevel: 0, seam: 220, reflection: NaN, tint: 0 }), {
    ...defaults,
    thickness: 0,
    bevel: 3,
    seam: 100,
    tint: 0,
  });
  assert.equal(glassValues({ bevel: 60 }).bevel, 48);
  for (const profile of presets) assert.deepEqual(glassValues(profile.value), profile.value);
});
test('the light stays within fifteen degrees and motion zero fixes the direction', () => {
  for (const input of [-4, -1, 0, 0.3, 1, 4]) {
    assert.ok(Math.abs(lightAngle(input, 100)) <= Math.PI / 12);
    assert.equal(Math.abs(lightAngle(input, 0)), 0);
  }
  assert.ok(lightAngle(0.5, 30) < lightAngle(0.5, 80));
});

test('confirmed V3 calibration is shared by fresh visits and reset, retaining named schemes', () => {
  assert.deepEqual(defaults, {
    blur: 6,
    refraction: 100,
    light: 100,
    dispersion: 100,
    thickness: 100,
    bevel: 48,
    sharpness: 100,
    seam: 0,
    reflection: 100,
    motion: 100,
    tint: 30,
  });
  assert.notEqual(glassKey, 'capital.glass.v2');
  assert.equal(savedKey, 'capital.glass.v2.presets');
  assert.deepEqual(presets[0].value, defaults);
});

test('pointer reflection reaches the nearest rim without illuminating the entire perimeter', () => {
  for (const [w, h] of [
    [70, 40],
    [360, 120],
    [1440, 390],
    [190, 780],
  ]) {
    const near = pointerBeam(w / 2, 3, w, h)!;
    const center = pointerBeam(w / 2, h / 2, w, h)!;
    assert.ok(near.power > center.power && near.power <= 1);
    assert.ok(near.reach < h - 3 || near.reach < w / 2);
    assert.ok(center.core >= Math.min(w, h) / 2);
    assert.ok(center.reach > center.core && center.reach < Math.hypot(w, h) / 2);
  }
});
test('the light follows both axes and rejects off-panel pointer captures', () => {
  const a = pointerBeam(30, 80, 780, 350)!;
  const b = pointerBeam(750, 270, 780, 350)!;
  assert.equal(a.power, b.power);
  assert.deepEqual([a.x, a.y, b.x, b.y], [30, 80, 750, 270]);
  assert.equal(pointerBeam(-1, 20, 300, 200), null);
  assert.equal(pointerBeam(101, 20, 100, 200), null);
  assert.equal(pointerBeam(0, 0, 0, 0), null);
});
