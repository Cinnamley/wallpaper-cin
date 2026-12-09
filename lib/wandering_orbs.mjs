// Pure 3D wandering luminous orbs ("hạt bi sáng đi lạc") physics, perspective projection,
// and curved trail history. Zero DOM dependencies so it is unit-tested via node:test
// and mirrored inline inside index.html for standalone Wallpaper Engine support.

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveOrbCount(density = 'balanced') {
  if (density === 'subtle') return 3;
  if (density === 'rich') return 8;
  return 5;
}

/**
 * Create a swarm of wandering 3D luminous orbs with organic initial positions,
 * curved drift headings, depth layers, sizes, and empty trail histories.
 */
export function createWanderingOrbSwarm(count = 5, seed = 2026) {
  const n = Math.max(1, Math.min(12, Math.round(Number(count) || 5)));
  const rng = mulberry32(seed);
  const orbs = [];

  for (let i = 0; i < n; i++) {
    // Spread starting positions gently across quadrants so they never clump
    const angle0 = (i / n) * Math.PI * 2 + rng() * 0.9;
    const x = 0.14 + ((i + 0.5) / n) * 0.72 + (rng() - 0.5) * 0.14;
    const y = 0.16 + rng() * 0.68;
    const z = -0.55 + (i / Math.max(1, n - 1)) * 1.25 + (rng() - 0.5) * 0.2;
    const zClamped = Math.max(-0.68, Math.min(0.86, z));

    orbs.push({
      id: i,
      x: Math.max(0.06, Math.min(0.94, x)),
      y: Math.max(0.08, Math.min(0.92, y)),
      z: zClamped,
      heading: angle0,
      turnRate: (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.65),
      speed: 0.085 + rng() * 0.075, // normalized screen-widths per second
      zPhase: rng() * Math.PI * 2,
      zFreq: 0.34 + rng() * 0.38,
      wanderFreqA: 0.42 + rng() * 0.46,
      wanderFreqB: 0.87 + rng() * 0.71,
      wanderPhA: rng() * Math.PI * 2,
      wanderPhB: rng() * Math.PI * 2,
      radius: 4.8 + rng() * 3.8, // base bead radius in px at 1080p
      hueShift: (rng() - 0.5) * 26,
      pulsePh: rng() * Math.PI * 2,
      age: rng() * 12,
      trailAcc: 0,
      maxTrail: 28 + Math.floor(rng() * 8),
      trail: [{ x: Math.max(0.06, Math.min(0.94, x)), y: Math.max(0.08, Math.min(0.92, y)), z: zClamped }],
    });
  }

  return orbs;
}

/**
 * Advance all wandering orbs by dtSec with smooth curved wandering steering,
 * soft boundary return forces (no hard bounces or static freezes), 3D depth drift,
 * and subtle audio-beat velocity/curve coupling.
 */
export function stepWanderingOrbs(orbs, dtSec, opts = {}) {
  if (!Array.isArray(orbs) || !orbs.length) return orbs;
  const dt = Math.max(0.001, Math.min(0.08, Number(dtSec) || 0.016));
  const beat = Math.max(0, Math.min(1.5, Number(opts.beat) || 0));
  const kick = Math.max(0, Math.min(1.5, Number(opts.kick) || 0));
  const speedMul = Math.max(0.35, Math.min(2.2, Number(opts.speedMul) || 1));
  const aspect = Math.max(0.45, Math.min(2.6, Number(opts.aspect) || (16 / 9)));

  const energyBoost = 1 + beat * 0.55 + kick * 0.75;

  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    o.age += dt;

    // 1. Multi-frequency organic wandering angular velocity ("đi lạc" curved drift)
    const wanderCurl =
      Math.sin(o.age * o.wanderFreqA + o.wanderPhA) * 1.15 +
      Math.cos(o.age * o.wanderFreqB + o.wanderPhB) * 0.72 +
      Math.sin(o.age * 0.23 + o.id * 1.9) * 0.45;

    let dHeading = (wanderCurl + o.turnRate * 0.35 + kick * 0.85 * Math.sin(o.age * 3.1 + o.id)) * dt;

    // 2. Soft boundary steering: gently bend trajectory back inward when drifting near screen edges
    const marginX = 0.07;
    const marginY = 0.09;
    let pullX = 0;
    let pullY = 0;
    if (o.x < marginX) pullX = (marginX - o.x) / marginX;
    else if (o.x > 1 - marginX) pullX = -((o.x - (1 - marginX)) / marginX);
    if (o.y < marginY) pullY = (marginY - o.y) / marginY;
    else if (o.y > 1 - marginY) pullY = -((o.y - (1 - marginY)) / marginY);

    if (pullX !== 0 || pullY !== 0) {
      const targetAngle = Math.atan2(pullY, pullX);
      let diff = targetAngle - o.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const strength = Math.min(1.8, Math.hypot(pullX, pullY) * 2.4);
      dHeading += diff * strength * dt * 2.6;
    }

    o.heading += dHeading;

    // 3. Advance position in aspect-balanced 2D + smooth 3D Z-depth oscillation
    const v = o.speed * speedMul * energyBoost;
    const vx = Math.cos(o.heading) * v;
    const vy = Math.sin(o.heading) * v * aspect;
    o.x += vx * dt;
    o.y += vy * dt;

    // Soft safety clamp far outside viewport so no orb can ever drift to infinity
    o.x = Math.max(-0.14, Math.min(1.14, o.x));
    o.y = Math.max(-0.14, Math.min(1.14, o.y));

    // Smooth 3D depth weave between foreground and background Z-planes
    o.z = Math.max(-0.68, Math.min(0.88,
      Math.sin(o.age * o.zFreq + o.zPhase) * 0.62 +
      Math.cos(o.age * o.zFreq * 0.47 + o.id) * 0.22
    ));

    // 4. Record trail sample at consistent cadence so curved tail stays lush & uniform at any FPS
    o.trailAcc += dt;
    const sampleStep = 0.024;
    if (o.trailAcc >= sampleStep || o.trail.length === 0) {
      o.trailAcc = o.trailAcc % sampleStep;
      o.trail.push({ x: o.x, y: o.y, z: o.z });
      while (o.trail.length > o.maxTrail) o.trail.shift();
    } else if (o.trail.length > 0) {
      // Keep the very tip glued to current orb head for crisp 60/120Hz fluidity
      const tip = o.trail[o.trail.length - 1];
      tip.x = o.x;
      tip.y = o.y;
      tip.z = o.z;
    }
  }

  return orbs;
}

/**
 * Project a 3D orb coordinate (x, y in 0..1, z in -0.7..0.9) into canvas pixel
 * space with perspective scaling and 3D camera parallax coupling.
 */
export function projectOrbPoint(pt, width, height, cam = {}) {
  const w = Math.max(1, Number(width) || 1280);
  const h = Math.max(1, Number(height) || 720);
  const z = Math.max(-0.75, Math.min(0.92, Number(pt.z) || 0));
  const pScale = 1 / (1 - z * 0.34);
  const camX = Number(cam.px) || 0;
  const camY = Number(cam.py) || 0;
  const depthParallax = 0.35 + (z + 0.7) * 0.55;

  const dx = (pt.x - 0.5) * pScale + camX * depthParallax * 0.08;
  const dy = (pt.y - 0.5) * pScale + camY * depthParallax * 0.08;
  return {
    sx: (0.5 + dx) * w,
    sy: (0.5 + dy) * h,
    scale: pScale,
    depthAlpha: Math.max(0.32, Math.min(1, 0.56 + z * 0.44)),
  };
}
