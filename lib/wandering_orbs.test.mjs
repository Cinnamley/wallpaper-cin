import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveOrbCount,
  extractExitPushVector,
  createWanderingOrbSwarm,
  triggerOrbLineHandoff,
  stepWanderingOrbs,
  projectOrbPoint,
} from './wandering_orbs.mjs';

test('resolveOrbCount maps subtle, balanced, and rich densities cleanly', () => {
  assert.equal(resolveOrbCount('subtle'), 3);
  assert.equal(resolveOrbCount('balanced'), 5);
  assert.equal(resolveOrbCount('rich'), 8);
  assert.equal(resolveOrbCount('unknown'), 5);
});

test('extractExitPushVector parses translate transforms and theme directions accurately', () => {
  const left = extractExitPushVector('translateX(-640px) skewX(12deg)', 'slam');
  assert.ok(left.px < -0.95 && Math.abs(left.py) < 0.1, 'slam left push parsed cleanly');

  const up = extractExitPushVector('', 'rise');
  assert.ok(up.py < -0.95, 'rise theme falls back to upward push vector');

  const down = extractExitPushVector('', 'drop');
  assert.ok(down.py > 0.95, 'drop theme falls back to downward push vector');

  const pan = extractExitPushVector('', 'fade', -220, 40);
  assert.ok(pan.px < -0.9, 'explicit camera pan delta overrides default fallback');
});

test('wandering orbs continuously curve, build bounded trails, and never freeze statically', () => {
  const orbs = createWanderingOrbSwarm(5, 2026);
  assert.equal(orbs.length, 5);
  const start = orbs.map((o) => ({ x: o.x, y: o.y, heading: o.heading }));

  for (let frame = 0; frame < 90; frame++) {
    stepWanderingOrbs(orbs, 1 / 60, { beat: frame % 20 === 0 ? 0.7 : 0.1, aspect: 16 / 9 });
  }

  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    const dist = Math.hypot(o.x - start[i].x, o.y - start[i].y);
    assert.ok(dist > 0.04, `orb ${i} should wander continuously (moved ${dist.toFixed(4)})`);
    assert.ok(Math.abs(o.heading - start[i].heading) > 0.05, `orb ${i} heading should curve smoothly`);
    assert.ok(o.trail.length >= 16 && o.trail.length <= o.maxTrail, `orb ${i} trail bounded (${o.trail.length})`);
    assert.ok(o.x >= -0.15 && o.x <= 1.15 && o.y >= -0.15 && o.y <= 1.15, `orb ${i} stays near stage`);
  }
});

test('triggerOrbLineHandoff pushes streaks with outgoing line first then swoops them onto the new line', () => {
  const orbs = createWanderingOrbSwarm(5, 77);
  // Pre-warm slightly
  for (let k = 0; k < 10; k++) stepWanderingOrbs(orbs, 0.016, { aspect: 16 / 9 });

  // Outgoing line pushed sharply LEFT (-1, 0), new incoming line lands on the RIGHT (0.78, 0.42)
  triggerOrbLineHandoff(orbs, {
    pushX: -1,
    pushY: 0,
    fromX: 0.48,
    fromY: 0.50,
    toX: 0.78,
    toY: 0.42,
    toHeading: 0.15,
    strength: 1.2,
  });

  const lead = orbs.find((o) => o.handoff && o.handoff.isLead);
  assert.ok(lead, 'at least one lead bead enters line-push handoff');
  assert.equal(lead.handoff.phase, 'push');

  const xBeforePush = lead.x;
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let maxStepTurn = 0;
  // Step ~0.24s through Phase 1 (push phase)
  for (let k = 0; k < 15; k++) {
    const h0 = lead.heading;
    stepWanderingOrbs(orbs, 0.016, { aspect: 16 / 9 });
    maxStepTurn = Math.max(maxStepTurn, angDiff(lead.heading, h0));
  }
  assert.ok(lead.x < xBeforePush - 0.015, `lead bead should be pushed left along outgoing line (${xBeforePush.toFixed(3)} -> ${lead.x.toFixed(3)})`);

  const xAfterPush = lead.x;
  // Step another ~0.68s through Phase 2 (swoop toward new line on the right)
  for (let k = 0; k < 42; k++) {
    const h0 = lead.heading;
    stepWanderingOrbs(orbs, 0.016, { aspect: 16 / 9 });
    maxStepTurn = Math.max(maxStepTurn, angDiff(lead.heading, h0));
  }
  assert.ok(lead.x > xAfterPush + 0.03, `lead bead should bank and swoop right toward the new incoming line (${xAfterPush.toFixed(3)} -> ${lead.x.toFixed(3)})`);
  assert.ok(maxStepTurn < 0.35, `heading must carve silky curves without sharp 90deg wire kinks (maxStepTurn=${maxStepTurn.toFixed(3)})`);
});

test('projectOrbPoint applies perspective depth scaling and camera parallax consistently', () => {
  const near = projectOrbPoint({ x: 0.65, y: 0.4, z: 0.65 }, 1280, 720, { px: 0.5, py: -0.3 });
  const far = projectOrbPoint({ x: 0.65, y: 0.4, z: -0.55 }, 1280, 720, { px: 0.5, py: -0.3 });
  assert.ok(near.scale > far.scale, 'near orb projects larger than far orb');
  assert.ok(near.depthAlpha > far.depthAlpha, 'near orb is brighter than far orb');
  assert.ok(near.sx > far.sx, 'near orb experiences stronger parallax shift');
});
