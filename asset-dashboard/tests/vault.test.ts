import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUNDLE,
  deskShare,
  DESK,
  coverPiles,
  naturalPiles,
  groupPiles,
  layout,
  studioCapacity,
} from '../src/vaultLayout.ts';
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

test('all distributions preserve every cent, height and existing pile when adding one bundle', () => {
  for (const distribute of [naturalPiles, groupPiles, coverPiles]) {
    for (const n of [0, 1, 35, 98, 112, 235, 401, 2000, 15000]) {
      const sum = n * BUNDLE + 456711;
      const a = distribute(sum),
        next = distribute(sum + BUNDLE);
      assert.equal(
        a.reduce((total, p) => total + p.amount, 0),
        sum,
      );
      assert.equal(a.filter((p) => p.amount % BUNDLE !== 0).length, 1);
      assert.equal(Math.round(a.reduce((total, p) => total + p.height, 0) * 100000), sum);
      assert.deepEqual(distribute(sum), a);
      a.forEach((p, i) => {
        assert.deepEqual([p.x, p.z, p.yaw], [next[i].x, next[i].z, next[i].yaw]);
        assert.ok(next[i].amount >= p.amount);
      });
    }
  }
});
test('all natural piles have clearance including small per-bundle offsets and rotations', () => {
  for (const arrange of [naturalPiles, groupPiles, coverPiles]) {
    const piles = arrange(510 * BUNDLE);
    for (const [i, a] of piles.entries())
      for (const b of piles.slice(0, i)) {
        const dx = a.x - b.x,
          dz = a.z - b.z,
          d = Math.abs(a.yaw - b.yaw);
        // Half widths with margin for individual paper movement and the strap.
        const x = 81,
          z = 41;
        assert.ok(
          [a.yaw, b.yaw].some(
            (yaw) =>
              Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) >
                x * (1 + Math.abs(Math.cos(d))) + z * Math.abs(Math.sin(d)) ||
              Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) >
                z * (1 + Math.abs(Math.cos(d))) + x * Math.abs(Math.sin(d)),
          ),
        );
      }
  }
});

test('the goal overlay uses the same slots as real cash, even for a partial bundle', () => {
  for (const total of [0, 1, 7 * BUNDLE + 52, 192 * BUNDLE + 63, 610 * BUNDLE, 15000 * BUNDLE]) {
    const slots = coverPiles(total);
    const target = 420 * BUNDLE + 85;
    const placeholder = coverPiles(target);
    assert.equal(slots.length, studioCapacity);
    const missing = placeholder.reduce((sum, p, i) => {
      const s = slots[i];
      assert.deepEqual([s.x, s.z, s.yaw], [p.x, p.z, p.yaw]);
      return sum + Math.max(0, p.amount - s.amount);
    }, 0);
    assert.equal(missing, Math.max(0, target - total));
    assert.equal(
      deskShare(total, true, true),
      (slots.filter((p) => p.amount > 0).length * 155 * 77) / (DESK.width * DESK.depth),
    );
  }
});
test('turned category groups stay inside the gap between neighboring clusters', () => {
  const parts = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    name: String(i),
    amount: 91 * BUNDLE + i,
  }));
  const plan = layout({ parts, focus: '', single: false, fixed: false, goal: 0, lock: false });
  for (const t of plan.towers) {
    const piles = groupPiles(t.amount);
    assert.equal(t.height, Math.max(...piles.map((p) => p.height)));
    const sin = Math.sin(t.yaw),
      cos = Math.cos(t.yaw);
    for (const p of piles) {
      const x = Math.abs(p.x * cos + p.z * sin),
        z = Math.abs(p.z * cos - p.x * sin);
      const c = Math.abs(Math.cos(p.yaw + t.yaw)),
        s = Math.abs(Math.sin(p.yaw + t.yaw));
      assert.ok(x + 81 * c + 41 * s < 188);
      assert.ok(z + 81 * s + 41 * c < 168.5);
    }
  }
});
