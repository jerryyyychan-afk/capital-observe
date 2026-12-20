import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUNDLE, deskShare, DESK } from '../src/vaultLayout.ts';
import { bundleGeometry } from '../src/vaultPaper.ts';

test('desk coverage counts only occupied positions and stops increasing after the first layer', () => {
  const footprint = 155 * 77;
  assert.equal(deskShare(0), 0);
  assert.equal(deskShare(1), footprint / (DESK.width * DESK.depth));
  assert.equal(deskShare(7 * BUNDLE + 1), deskShare(8 * BUNDLE));
  assert.equal(deskShare(400 * BUNDLE), deskShare(20 * BUNDLE));
  assert.equal((deskShare(20 * BUNDLE) * 100).toFixed(1), '33.3');
});
test('cut edges, raised wrapper and top leaves share a bounded atlas and fit the physical spacing', () => {
  for (const leaves of [true, false]) {
    const geo = bundleGeometry(leaves);
    geo.computeBoundingBox();
    const { max, min } = geo.boundingBox!;
    assert.ok(max.x - min.x < 159 && max.z - min.z < 81);
    if (leaves) assert.ok(max.y > 5 && min.y > 4);
    else assert.equal(min.y, -5);
    const uv = geo.getAttribute('uv');
    assert.ok(Array.from(uv.array).every((x) => x >= 0 && x <= 1));
    assert.equal(
      Array.from(uv.array).some((v, i) => i % 2 === 1 && v < 0.3),
      !leaves,
    );
    for (const attr of Object.values(geo.attributes))
      assert.ok(Array.from(attr.array).every(Number.isFinite));
    geo.dispose();
  }
});
