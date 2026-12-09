import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveOrbCount,
  createWanderingOrbSwarm,
  stepWanderingOrbs,
  projectOrbPoint,
} from './wandering_orbs.mjs';

test('resolveOrbCount maps subtle, balanced, and rich densities cleanly', () => {
  assert.equal(resolveOrbCount('subtle'), 3);
  assert.equal(resolveOrbCount('balanced'), 5);
  assert.equal(resolveOrbCount('rich'), 8);
  assert.equal(resolveOrbCount('other'), 5);
});

test('wandering orbs continuously curve, build bounded trails, and never freeze statically', () => {
  const swarm = createWanderingOrbSwarm(5, 42);
  assert.equal(swarm.length, 5);
  const startPos = swarm.map((o) => ({ x: o.x, y: o.y, h: o.heading }));

  // Advance 1.8 seconds (90 frames at 50Hz)
  for (let i = 0; i < 90; i++) {
    stepWanderingOrbs(swarm, 0.02, { beat: i % 15 === 0 ? 0.8 : 0.15, kick: i % 30 === 0 ? 0.9 : 0 });
  }

  for (let i = 0; i < swarm.length; i++) {
    const o = swarm[i];
    const moved = Math.hypot(o.x - startPos[i].x, o.y - startPos[i].y);
    assert.ok(moved > 0.04, `Orb ${i} should roam smoothly instead of staying static (moved=${moved})`);
    assert.notEqual(o.heading, startPos[i].h, `Orb ${i} heading should curve over time`);
    assert.ok(o.trail.length >= 16 && o.trail.length <= o.maxTrail, `Orb ${i} trail length out of bounds: ${o.trail.length}`);
    assert.ok(o.x >= -0.14 && o.x <= 1.14 && o.y >= -0.14 && o.y <= 1.14, `Orb ${i} wandered out of safety bounds`);
    assert.ok(o.z >= -0.68 && o.z <= 0.88, `Orb ${i} Z depth out of bounds: ${o.z}`);
  }
});

test('projectOrbPoint applies perspective depth scaling and camera parallax consistently', () => {
  const farPt = projectOrbPoint({ x: 0.65, y: 0.4, z: -0.5 }, 1280, 720, { px: 0.5, py: -0.3 });
  const nearPt = projectOrbPoint({ x: 0.65, y: 0.4, z: 0.7 }, 1280, 720, { px: 0.5, py: -0.3 });

  assert.ok(nearPt.scale > farPt.scale, 'Foreground orb should project larger than distant orb');
  assert.ok(nearPt.depthAlpha > farPt.depthAlpha, 'Foreground orb should be brighter than distant orb');
  assert.ok(nearPt.sx > farPt.sx, 'Foreground orb should shift further with positive parallax');
});
