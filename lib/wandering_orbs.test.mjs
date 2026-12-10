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
  assert.equal(resolveOrbCount('subtle'), 2);
  assert.equal(resolveOrbCount('balanced'), 3);
  assert.equal(resolveOrbCount('rich'), 5);
  assert.equal(resolveOrbCount('unknown'), 3);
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

test('wandering orbs continuously curve, space apart, and build bounded trails', () => {
  const orbs = createWanderingOrbSwarm(3, 2026);
  assert.equal(orbs.length, 3);
  const start = orbs.map((o) => ({ x: o.x, y: o.y, heading: o.heading }));

  for (let frame = 0; frame < 90; frame++) {
    stepWanderingOrbs(orbs, 1 / 60, { beat: frame % 20 === 0 ? 0.7 : 0.1, speedMul: 1.35, orbitScale: 1.35, aspect: 16 / 9 });
  }

  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    const dist = Math.hypot(o.x - start[i].x, o.y - start[i].y);
    assert.ok(dist > 0.06, `orb ${i} should wander continuously (moved ${dist.toFixed(4)})`);
    assert.ok(Math.abs(o.heading - start[i].heading) > 0.03, `orb ${i} heading should curve smoothly`);
    assert.ok(o.trail.length >= 14 && o.trail.length <= o.maxTrail, `orb ${i} trail bounded (${o.trail.length})`);
    assert.ok(o.x >= -0.15 && o.x <= 1.15 && o.y >= -0.15 && o.y <= 1.15, `orb ${i} stays near stage`);
  }
});

test('triggerOrbLineHandoff focuses at most 2 streaks and catches up across viewport cleanly', () => {
  const orbs = createWanderingOrbSwarm(5, 77);
  for (let k = 0; k < 10; k++) stepWanderingOrbs(orbs, 0.016, { speedMul: 1.35, orbitScale: 1.35, aspect: 16 / 9 });

  triggerOrbLineHandoff(orbs, {
    pushX: -1,
    pushY: 0,
    fromX: 0.48,
    fromY: 0.50,
    toX: 0.80,
    toY: 0.42,
    toHeading: 0.15,
    strength: 1.2,
    orbitScale: 1.35,
  });

  const leads = orbs.filter((o) => o.handoff && o.handoff.isLead);
  assert.ok(leads.length >= 1 && leads.length <= 2, `at most 2 hero streaks should swoop instead of crowding (${leads.length})`);
  const lead = leads[0];
  assert.equal(lead.handoff.phase, 'push');

  const xBeforePush = lead.x;
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let maxStepTurn = 0;
  for (let k = 0; k < 13; k++) {
    const h0 = lead.heading;
    stepWanderingOrbs(orbs, 0.016, { speedMul: 1.35, orbitScale: 1.35, aspect: 16 / 9 });
    maxStepTurn = Math.max(maxStepTurn, angDiff(lead.heading, h0));
  }
  assert.ok(lead.x < xBeforePush - 0.015, `lead bead should push left with outgoing line (${xBeforePush.toFixed(3)} -> ${lead.x.toFixed(3)})`);

  const targetX = lead.handoff.toX;
  const targetY = lead.handoff.toY;
  // Step ~0.88s through swoop -> distance-adaptive catch-up must bring lead near the new line
  for (let k = 0; k < 55; k++) {
    const h0 = lead.heading;
    stepWanderingOrbs(orbs, 0.016, { speedMul: 1.35, orbitScale: 1.35, aspect: 16 / 9 });
    maxStepTurn = Math.max(maxStepTurn, angDiff(lead.heading, h0));
  }
  const endDist = Math.hypot(lead.x - targetX, lead.y - targetY);
  assert.ok(endDist < 0.24, `lead bead must catch up cleanly instead of stalling mid-way (endDist=${endDist.toFixed(3)})`);
  assert.ok(maxStepTurn < 0.42, `heading must carve silky curves without sharp kinks (maxStepTurn=${maxStepTurn.toFixed(3)})`);
});

test('portrait viewport handoff still catches up across vertical span without stalling', () => {
  const orbs = createWanderingOrbSwarm(3, 108);
  triggerOrbLineHandoff(orbs, {
    pushX: 0,
    pushY: -1,
    fromX: 0.5,
    fromY: 0.2,
    toX: 0.5,
    toY: 0.82,
    strength: 1,
    orbitScale: 1.35,
  });
  const lead = orbs.find((o) => o.handoff && o.handoff.isLead);
  const targetX = lead.handoff.toX;
  const targetY = lead.handoff.toY;
  for (let k = 0; k < 68; k++) {
    stepWanderingOrbs(orbs, 0.016, { speedMul: 1.35, orbitScale: 1.35, aspect: 9 / 16 });
  }
  const distPortrait = Math.hypot(lead.x - targetX, lead.y - targetY);
  assert.ok(distPortrait < 0.25, `portrait vertical handoff should arrive near target (dist=${distPortrait.toFixed(3)})`);
});

test('projectOrbPoint applies perspective depth scaling and camera parallax consistently', () => {
  const near = projectOrbPoint({ x: 0.65, y: 0.4, z: 0.65 }, 1280, 720, { px: 0.5, py: -0.3 });
  const far = projectOrbPoint({ x: 0.65, y: 0.4, z: -0.55 }, 1280, 720, { px: 0.5, py: -0.3 });
  assert.ok(near.scale > far.scale, 'near orb projects larger than far orb');
  assert.ok(near.depthAlpha > far.depthAlpha, 'near orb is brighter than far orb');
  assert.ok(near.sx > far.sx, 'near orb experiences stronger parallax shift');
});

test('extractExitPushVector supports all exotic transition theme directions', () => {
  const grav = extractExitPushVector('', 'gravitywell');
  assert.ok(grav.py > 0.9, 'gravitywell pushes downward');

  const orb = extractExitPushVector('', 'orbit3d');
  assert.ok(orb.px > 0.6 && orb.py < -0.5, 'orbit3d pushes diagonally up-right');

  const shat = extractExitPushVector('', 'shatter3d');
  assert.ok(shat.px < -0.9, 'shatter3d pushes leftward');

  const ts = extractExitPushVector('', 'timeslice');
  assert.ok(ts.px > 0.9, 'timeslice pushes rightward');
});
