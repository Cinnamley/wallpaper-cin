// Pure 3D wandering kinetic light beads ("hạt bi sáng đi lạc") with C2-smooth
// velocity-force aerodynamics, perspective projection, curved trail history,
// and two-phase line-transition push -> swoop handoff.
// Zero DOM dependencies so it is unit-tested via node:test and mirrored inline inside index.html.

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
  if (density === 'subtle') return 2;
  if (density === 'rich') return 5;
  return 3;
}

/**
 * Extract a normalized 2D push vector (px, py) representing the direction the previous
 * lyric line is pushed away during retire(c), from its CSS exit transform or theme name.
 */
export function extractExitPushVector(transformStr = '', themeName = '', fallbackDx = 0, fallbackDy = 0) {
  let vx = Number(fallbackDx) || 0;
  let vy = Number(fallbackDy) || 0;
  const s = String(transformStr || '');

  const mXY = /translate\(\s*([-\d.]+)\s*px\s*,\s*([-\d.]+)\s*px/i.exec(s);
  if (mXY) {
    vx += parseFloat(mXY[1]) || 0;
    vy += parseFloat(mXY[2]) || 0;
  } else {
    const mX = /translateX\(\s*([-\d.]+)\s*px/i.exec(s);
    const mY = /translateY\(\s*([-\d.]+)\s*px/i.exec(s);
    if (mX) vx += parseFloat(mX[1]) || 0;
    if (mY) vy += parseFloat(mY[1]) || 0;
  }

  if (Math.hypot(vx, vy) < 1e-3) {
    const th = String(themeName || '').toLowerCase();
    if (th === 'drop' || th === 'gravity' || th === 'cascade' || th === 'gravitywell' || th === 'pendulum3d') { vx = 0.08; vy = 1; }
    else if (th === 'rise' || th === 'wave' || th === 'fade' || th === 'skew' || th === 'scatter' || th === 'dnahelix' || th === 'liquidwarp' || th === 'scatter3d') { vx = -0.06; vy = -1; }
    else if (th === 'wipe' || th === 'curtain' || th === 'stretch' || th === 'timeslice' || th === 'voidportal' || th === 'glitchmatrix') { vx = 1; vy = -0.12; }
    else if (th === 'slam' || th === 'elastic' || th === 'prismfold' || th === 'shatter3d' || th === 'collide3d') { vx = -1; vy = 0.08; }
    else if (th === 'kaleido' || th === 'tesseract' || th === 'vortex3d' || th === 'orbit3d' || th === 'quantum' || th === 'origami') { vx = 0.74; vy = -0.67; }
    else { vx = -0.78; vy = -0.62; }
  }

  const len = Math.hypot(vx, vy) || 1;
  return { px: +(vx / len).toFixed(4), py: +(vy / len).toFixed(4) };
}

/**
 * Create a swarm of wandering 3D kinetic light beads with smooth velocity vectors,
 * depth layers, sleek bead radii, and empty trail histories.
 */
export function createWanderingOrbSwarm(count = 3, seed = 2026) {
  const n = Math.max(1, Math.min(12, Math.round(Number(count) || 3)));
  const rng = mulberry32(seed);
  const orbs = [];

  for (let i = 0; i < n; i++) {
    const angle0 = (i / n) * Math.PI * 2 + rng() * 0.45;
    const x = Math.max(0.10, Math.min(0.90, 0.16 + ((i + 0.5) / n) * 0.68 + (rng() - 0.5) * 0.12));
    const y = Math.max(0.12, Math.min(0.88, 0.16 + (((i * 0.618) % 1) * 0.66) + (rng() - 0.5) * 0.10));
    const z = Math.max(-0.68, Math.min(0.86, -0.52 + (i / Math.max(1, n - 1)) * 1.20 + (rng() - 0.5) * 0.16));
    const speed = 0.165 + rng() * 0.085;

    orbs.push({
      id: i,
      x,
      y,
      z,
      vx: Math.cos(angle0) * speed,
      vy: Math.sin(angle0) * speed,
      heading: angle0,
      turnRate: (rng() < 0.5 ? -1 : 1) * (0.18 + rng() * 0.28),
      speed,
      zPhase: rng() * Math.PI * 2,
      zFreq: 0.28 + rng() * 0.28,
      wanderFreqA: 0.20 + rng() * 0.22,
      wanderFreqB: 0.42 + rng() * 0.28,
      wanderPhA: rng() * Math.PI * 2,
      wanderPhB: rng() * Math.PI * 2,
      radius: 2.3 + rng() * 1.4,
      accentMix: (i === 0 || rng() < 0.55) ? 1 : 0,
      pulsePh: rng() * Math.PI * 2,
      age: rng() * 12,
      trailAcc: 0,
      maxTrail: 30 + Math.floor(rng() * 8),
      trail: [{ x, y, z }],
      handoff: null,
    });
  }

  return orbs;
}

/**
 * Trigger a coordinated two-phase fluid force handoff when a lyric line transitions:
 *   Phase 1 (push): snappier wind impulse sweeps focal streak(s) along the departing line's push vector.
 *   Phase 2 (swoop): distance-adaptive panoramic arc carries focal bead(s) all the way onto the new line,
 *   while peripheral beads stay on wide separated orbits instead of crowding together.
 */
export function triggerOrbLineHandoff(orbs, handoff = {}) {
  if (!Array.isArray(orbs) || !orbs.length) return orbs;
  const rawPx = Number(handoff.pushX) || 0;
  const rawPy = Number(handoff.pushY) || 0;
  const pLen = Math.hypot(rawPx, rawPy);
  const pushX = pLen > 1e-4 ? rawPx / pLen : -0.8;
  const pushY = pLen > 1e-4 ? rawPy / pLen : -0.6;
  const toX = Math.max(0.08, Math.min(0.92, Number(handoff.toX) ?? 0.5));
  const toY = Math.max(0.10, Math.min(0.90, Number(handoff.toY) ?? 0.5));
  const toHeading = Number.isFinite(handoff.toHeading) ? handoff.toHeading : 0;
  const strength = Math.max(0.4, Math.min(1.8, Number(handoff.strength) || 1));
  const orbitScale = Math.max(0.55, Math.min(2.2, Number(handoff.orbitScale) || 1.35));

  const fromX = Number.isFinite(handoff.fromX) ? handoff.fromX : 0.5;
  const fromY = Number.isFinite(handoff.fromY) ? handoff.fromY : 0.5;
  const ranked = orbs
    .map((o, idx) => ({ idx, d: Math.hypot(o.x - fromX, o.y - fromY) }))
    .sort((a, b) => a.d - b.d);

  // Only 1–2 hero streaks chase the new line; siblings carve wide separate perimeter orbits
  const leadCount = orbs.length <= 2 ? 1 : 2;
  for (let r = 0; r < ranked.length; r++) {
    const o = orbs[ranked[r].idx];
    const isLead = r < leadCount;
    const spread = (r - (ranked.length - 1) * 0.5) * (0.48 * Math.min(1.5, orbitScale));
    const cosS = Math.cos(spread);
    const sinS = Math.sin(spread);
    const px = pushX * cosS - pushY * sinS;
    const py = pushX * sinS + pushY * cosS;

    if (!isLead) {
      // Non-lead beads only get a brief panoramic side-gust so they avoid clumping with focal streaks
      const pDur = 0.16 + (r % 2) * 0.04;
      o.handoff = {
        phase: 'push',
        pushLeft: pDur,
        pushTotal: pDur,
        swoopLeft: 0,
        swoopTotal: 0.01,
        graceLeft: 0,
        px,
        py,
        pushAccel: 1.8 * strength,
        toX: o.x,
        toY: o.y,
        toHeading,
        isLead: false,
        glideOnly: true,
        arcSign: r % 2 === 0 ? 1 : -1,
      };
      continue;
    }

    const side = r % 2 === 0 ? 1 : -1;
    const targetOffsetX = side * (0.11 + r * 0.07) * Math.min(1.45, orbitScale);
    const targetOffsetY = (r === 0 ? -1 : 1) * (0.075 + r * 0.04) * Math.min(1.45, orbitScale);
    const pDur = 0.19 + (r % 2) * 0.03;
    const sDur = 0.78 + r * 0.16;

    o.handoff = {
      phase: 'push',
      pushLeft: pDur,
      pushTotal: pDur,
      swoopLeft: sDur,
      swoopTotal: sDur,
      graceLeft: 0.55,
      px,
      py,
      pushAccel: 3.8 * strength,
      toX: Math.max(0.08, Math.min(0.92, toX + targetOffsetX)),
      toY: Math.max(0.10, Math.min(0.90, toY + targetOffsetY)),
      toHeading,
      isLead: true,
      glideOnly: false,
      arcSign: side,
    };
  }

  return orbs;
}

/**
 * Advance all wandering beads by dtSec using C2-smooth velocity-force integration.
 * Ensures large panoramic orbital spacing, pairwise separation so streaks don't clump,
 * and distance-adaptive swoop speed so pulled beads always finish their flight on time.
 */
export function stepWanderingOrbs(orbs, dtSec, opts = {}) {
  if (!Array.isArray(orbs) || !orbs.length) return orbs;
  const totalDt = Math.max(0.001, Math.min(0.05, Number(dtSec) || 0.016));
  const subN = Math.max(1, Math.min(4, Math.ceil(totalDt / 0.014)));
  const dt = totalDt / subN;
  const beat = Math.max(0, Math.min(1.5, Number(opts.beat) || 0));
  const kick = Math.max(0, Math.min(1.5, Number(opts.kick) || 0));
  const speedMul = Math.max(0.4, Math.min(2.6, Number(opts.speedMul) || 1));
  const orbitScale = Math.max(0.55, Math.min(2.4, Number(opts.orbitScale) || 1.35));
  const trailLenMul = Math.max(0.35, Math.min(1.8, Number(opts.trailLenMul) || 1));
  const aspect = Math.max(0.45, Math.min(2.6, Number(opts.aspect) || (16 / 9)));

  const energyBoost = 1 + beat * 0.32 + kick * 0.48;
  const minSep = Math.min(0.46, 0.22 * orbitScale);
  const turnDamp = 1 / Math.max(0.7, Math.pow(orbitScale, 0.45));

  for (let sub = 0; sub < subN; sub++) {
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      o.age += dt;

      let vx = Number.isFinite(o.vx) ? o.vx : Math.cos(o.heading) * o.speed;
      let vy = Number.isFinite(o.vy) ? o.vy : Math.sin(o.heading) * o.speed;
      const curSpd = Math.hypot(vx, vy) || o.speed;
      const ux = vx / curSpd;
      const uy = vy / curSpd;
      const perpX = -uy;
      const perpY = ux;

      let ax = 0;
      let ay = 0;
      const targetSpd = o.speed * speedMul * energyBoost;

      // Soft mutual separation field prevents streaks from piling along the same track
      for (let j = 0; j < orbs.length; j++) {
        if (i === j) continue;
        const other = orbs[j];
        const sdx = o.x - other.x;
        const sdy = (o.y - other.y) / aspect;
        const sd = Math.hypot(sdx, sdy);
        if (sd > 1e-4 && sd < minSep) {
          const pushMag = (1 - sd / minSep) * 0.65 * Math.max(0.85, speedMul);
          ax += (sdx / sd) * pushMag;
          ay += (sdy / sd) * pushMag;
        }
      }

      if (o.handoff) {
        const h = o.handoff;
        if (h.phase === 'push') {
          h.pushLeft -= dt;
          const u = Math.max(0, Math.min(1, h.pushLeft / Math.max(0.01, h.pushTotal)));
          const pushSpd = Math.max(0.32, o.speed * speedMul * energyBoost * (h.isLead ? 2.9 : 1.75)) * (0.72 + 0.28 * u);
          const oppose = Math.max(0, -(ux * h.px + uy * h.py));
          const perpDot = (-h.py) * ux + h.px * uy;
          const bankSign = Math.abs(perpDot) > 0.06 ? (perpDot >= 0 ? 1 : -1) : h.arcSign;
          const bank = Math.min(1.05, (0.48 * Math.min(1.5, orbitScale) + oppose * 0.8) * (0.35 + 0.65 * u));
          const desVx = (h.px - h.py * bankSign * bank) * pushSpd;
          const desVy = (h.py + h.px * bankSign * bank) * pushSpd;
          const blend = 1 - Math.exp(-dt * (h.isLead ? 10.8 : 6.4));
          vx += (desVx - vx) * blend + ax * dt * 0.35;
          vy += (desVy - vy) * blend + ay * dt * 0.35;
          if (h.pushLeft <= 0) {
            if (h.glideOnly) o.handoff = null;
            else h.phase = 'swoop';
          }
        } else {
          if (h.swoopLeft > 0) h.swoopLeft -= dt;
          else h.graceLeft = (h.graceLeft || 0) - dt;

          const dx = h.toX - o.x;
          const dy = (h.toY - o.y) / aspect;
          const dist = Math.hypot(dx, dy) || 1e-4;
          const dirX = dx / dist;
          const dirY = dy / dist;
          const u = h.swoopLeft > 0 ? Math.max(0, Math.min(1, h.swoopLeft / Math.max(0.01, h.swoopTotal))) : 0;

          // Distance-adaptive flight speed ensures pulled beads ALWAYS catch up smoothly across any viewport aspect
          const remTime = h.swoopLeft > 0 ? Math.max(0.18, h.swoopLeft * 0.72) : Math.max(0.16, (h.graceLeft || 0.2) * 0.65);
          const reqSpd = dist / remTime;
          const baseSwoop = Math.max(0.26, o.speed * speedMul * energyBoost * (1.55 + (h.isLead ? 1.55 : 0.7) * u));
          const swoopSpd = Math.min(2.85 * Math.max(1, speedMul), Math.max(baseSwoop, reqSpd * (0.94 + 0.18 * u)));

          const oppose = Math.max(0, -(ux * dirX + uy * dirY));
          const perpDot = (-dirY) * ux + dirX * uy;
          const bankSign = Math.abs(perpDot) > 0.06 ? (perpDot >= 0 ? 1 : -1) : h.arcSign;
          const distTaper = Math.min(1, dist / 0.24);
          const bank = Math.min(0.95, ((h.isLead ? 0.54 * Math.min(1.5, orbitScale) : 0.24) * u * distTaper + oppose * 0.75 * distTaper));
          const desVx = (dirX - dirY * bankSign * bank) * swoopSpd;
          const desVy = (dirY + dirX * bankSign * bank) * swoopSpd;
          const blend = 1 - Math.exp(-dt * (h.isLead ? 9.6 : 5.8));
          vx += (desVx - vx) * blend + ax * dt * 0.28;
          vy += (desVy - vy) * blend + ay * dt * 0.28;

          const doneByArrival = dist < 0.055 && u < 0.65;
          const doneByTimeout = h.swoopLeft <= 0 && ((h.graceLeft || 0) <= 0 || dist < 0.11);
          if (doneByArrival || doneByTimeout) {
            o.handoff = null;
          }
        }
      } else {
        // Low-frequency panoramic orbital curl -> grand graceful sweeping arcs instead of tight loops
        const curl = (
          Math.sin(o.age * o.wanderFreqA + o.wanderPhA) * 0.13 +
          Math.cos(o.age * o.wanderFreqB + o.wanderPhB) * 0.055 +
          Math.sin(o.age * 0.15 + o.id * 2.1) * 0.06 +
          o.turnRate * 0.075 +
          kick * 0.08 * Math.sin(o.age * 2.2 + o.id)
        ) * turnDamp;
        ax += perpX * curl;
        ay += perpY * curl;

        const marginX = 0.09;
        const marginY = 0.11;
        if (o.x < marginX) ax += ((marginX - o.x) / marginX) * 0.78;
        else if (o.x > 1 - marginX) ax -= ((o.x - (1 - marginX)) / marginX) * 0.78;
        if (o.y < marginY) ay += ((marginY - o.y) / marginY) * 0.78;
        else if (o.y > 1 - marginY) ay -= ((o.y - (1 - marginY)) / marginY) * 0.78;

        vx += ax * dt;
        vy += ay * dt;
        const newSpd = Math.hypot(vx, vy) || 1e-4;
        const blendedSpd = newSpd + (targetSpd - newSpd) * Math.min(1, dt * 4.2);
        const cappedSpd = Math.max(o.speed * speedMul * 0.62, Math.min(o.speed * speedMul * 2.3, blendedSpd));
        vx = (vx / newSpd) * cappedSpd;
        vy = (vy / newSpd) * cappedSpd;
      }

      // Smooth angular ceiling preserves clean arcs without hairpin kinks
      const prevHeading = Math.atan2(uy, ux);
      const rawHeading = Math.atan2(vy, vx);
      let dH = rawHeading - prevHeading;
      while (dH > Math.PI) dH -= Math.PI * 2;
      while (dH < -Math.PI) dH += Math.PI * 2;
      const maxTurn = (o.handoff ? 17.5 : 2.6 * turnDamp) * dt;
      const finalHeading = prevHeading + Math.max(-maxTurn, Math.min(maxTurn, dH));
      const finalSpd = Math.max(o.speed * 0.55, Math.hypot(vx, vy));
      vx = Math.cos(finalHeading) * finalSpd;
      vy = Math.sin(finalHeading) * finalSpd;

      o.vx = vx;
      o.vy = vy;
      o.heading = finalHeading;

      o.x = Math.max(-0.14, Math.min(1.14, o.x + vx * dt));
      o.y = Math.max(-0.14, Math.min(1.14, o.y + vy * aspect * dt));

      const zLeadLift = o.handoff && o.handoff.phase === 'swoop' && o.handoff.isLead ? 0.24 : 0;
      o.z = Math.max(-0.68, Math.min(0.88,
        Math.sin(o.age * o.zFreq + o.zPhase) * 0.58 +
        Math.cos(o.age * o.zFreq * 0.47 + o.id) * 0.20 +
        zLeadLift
      ));

      const targetMaxTrail = Math.max(12, Math.min(54, Math.round(o.maxTrail * trailLenMul)));
      o.trailAcc += dt;
      const sampleStep = 0.015;
      if (o.trailAcc >= sampleStep || o.trail.length === 0) {
        o.trailAcc = o.trailAcc % sampleStep;
        o.trail.push({ x: o.x, y: o.y, z: o.z });
        while (o.trail.length > targetMaxTrail) o.trail.shift();
      } else if (o.trail.length > 0) {
        const tip = o.trail[o.trail.length - 1];
        tip.x = o.x;
        tip.y = o.y;
        tip.z = o.z;
      }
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
