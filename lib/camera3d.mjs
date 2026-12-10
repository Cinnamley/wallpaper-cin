// Pure 3D pro-editor camera choreography & multi-layer Z-depth math
// Mirrored in /index.html so Wallpaper Engine stays 100% standalone.

export const EDITOR_SHOTS = [
  'threeQuarterL',
  'threeQuarterR',
  'lowHero',
  'craneDive',
  'whipBankL',
  'whipBankR',
  'dutchSnap',
  'orbitalArc',
  'spiralPush',
  'diagonalCrane',
  'snapFlip',
  'pullWide',
  'pendulum3d',
  'overShoulder',
  'heroPunch',
  'corkscrewRoll',
  'vertigoDolly',
  'kaleidoTilt',
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function computeLensPerspective(text3d = 1, lowPower = false) {
  const amt = lowPower ? 0 : clamp(Number(text3d) || 0, 0, 1);
  // Balanced 35mm-50mm cinema lens (820px at max 3D, 1240px when flat) — rich depth without fisheye stretching
  return amt < 0.04 ? 1240 : Math.round(1240 - amt * 420);
}

export function computeViewport3DMetrics({
  vpW = 1920,
  vpH = 1080,
  text3d = 1,
  camLayers = 1,
  lowPower = false,
} = {}) {
  const vw = Math.max(160, Number(vpW) || 1920);
  const vh = Math.max(160, Number(vpH) || 1080);
  const minDim = Math.min(vw, vh);
  const vfxScale = +clamp(minDim / 1080, 0.36, 1.15).toFixed(4);
  const basePersp = computeLensPerspective(text3d, lowPower);
  const persp = Math.max(320, Math.round(basePersp * vfxScale));
  // Keep z / persp ratio invariant across 1080p PC and 390px mobile so 3D framing matches 1:1
  const zScale = +(persp / basePersp).toFixed(4);
  const lightSize = Math.min(960, Math.round(Math.max(220, minDim * 0.90)));
  const depths = computeLayerDepths(camLayers, text3d, persp, lowPower, zScale);
  return { vw, vh, minDim, vfxScale, basePersp, persp, zScale, lightSize, depths };
}

export function computeLayerDepths(camLayers = 1, text3d = 1, persp = 820, lowPower = false, zScale = 1) {
  const l = lowPower ? 0 : clamp(Number(camLayers) || 0, 0, 1);
  const t = lowPower ? 0 : clamp(Number(text3d) || 0, 0, 1);
  const eff = l * (0.35 + 0.65 * t);
  const zs = clamp(Number(zScale) || 1, 0.25, 1.25);
  const p = Math.max(280, Number(persp) || 820);

  const zFar = Math.round(-430 * eff * zs) || 0;
  const zEcho = Math.round(-300 * eff * zs) || 0;
  const zMidBack = Math.round(-175 * eff * zs) || 0;
  const zParked1 = Math.round(-145 * eff * zs) || 0;
  const zParked2 = Math.round(-275 * eff * zs) || 0;
  const zUnitDeco = Math.round(-148 * eff * zs) || 0;
  const zUnitSupport = Math.round(-28 * eff * zs) || 0;
  const zUnitMain = Math.round(46 * eff * zs) || 0;
  const zUnitHero = Math.round(128 * eff * zs) || 0;
  const zFore = Math.round(165 * eff * zs) || 0;

  // Perspective-compensated scales keep full-bleed layers proportional without visual stretching
  const sFar = +(1 + Math.abs(zFar) / p).toFixed(4);
  const sMidBack = +(1 + Math.abs(zMidBack) / p).toFixed(4);
  const sFore = +Math.max(0.68, 1 - zFore / p).toFixed(4);

  return {
    eff,
    zFar,
    zEcho,
    zMidBack,
    zParked1,
    zParked2,
    zUnitDeco,
    zUnitSupport,
    zUnitMain,
    zUnitHero,
    zFore,
    sFar,
    sMidBack,
    sFore,
  };
}

export function computeEditorShotAngles({
  shot = 'threeQuarterR',
  style = 'editor',
  sec = 'verse',
  camAngle = 1,
  cinemaK = 1,
  dirX = 1,
  dirY = 1,
  rollDir = 1,
  curRy = 0,
  isPath = false,
  isFollow = false,
  lineDur = 3,
} = {}) {
  const ang = clamp(Number(camAngle) ?? 1, 0, 1);
  const k = clamp(Number(cinemaK) ?? 1, 0, 1.8);
  const dur = Math.max(1.0, Number(lineDur) || 3);

  const styleMul =
    style === 'dynamic' ? 1.18 : style === 'cinema' ? 0.86 : style === 'orbit' ? 1.05 : 1.0;
  const secMul =
    sec === 'chorus' ? 1.16 : sec === 'pre' ? 1.04 : sec === 'bridge' ? 0.88 : 0.92;
  const subTilt = isPath ? 0.56 : isFollow ? 0.84 : 1.0;
  const subRoll = isPath ? 0.45 : isFollow ? 0.82 : 1.0;
  const M = ang * Math.min(1.25, k) * styleMul * secMul;

  let rx = 0;
  let ry = 0;
  let rz = 0;
  let z = 0;
  let yawVel = 0;
  let pitchVel = 0;
  let rollVel = 0;
  let dollyVel = 0;
  let vrxKick = 0;
  let vryKick = 0;
  let vrzKick = 0;

  switch (shot) {
    case 'threeQuarterL':
      rx = 6.5 * M * subTilt;
      ry = -23.5 * M * subTilt;
      rz = -5.5 * M * subRoll;
      z = 30 * M;
      yawVel = 7.5 * M * subTilt / dur;
      rollVel = 2.2 * M * subRoll / dur;
      break;
    case 'threeQuarterR':
      rx = 6.5 * M * subTilt;
      ry = 23.5 * M * subTilt;
      rz = 5.5 * M * subRoll;
      z = 30 * M;
      yawVel = -7.5 * M * subTilt / dur;
      rollVel = -2.2 * M * subRoll / dur;
      break;
    case 'lowHero':
      rx = 16.5 * M * subTilt;
      ry = dirX * 11.5 * M * subTilt;
      rz = -dirX * 4.2 * M * subRoll;
      z = 52 * M;
      pitchVel = 3.2 * M * subTilt / dur;
      dollyVel = 0.042 * k / dur;
      break;
    case 'craneDive':
      rx = -16.5 * M * subTilt;
      ry = dirX * 15.5 * M * subTilt;
      rz = dirX * 5.2 * M * subRoll;
      z = -24 * M;
      pitchVel = 5.4 * M * subTilt / dur;
      yawVel = -dirX * 6.5 * M * subTilt / dur;
      dollyVel = 0.046 * k / dur;
      break;
    case 'whipBankL':
    case 'whipBankR': {
      const s = shot === 'whipBankL' ? -1 : 1;
      rx = dirY * 6.0 * M * subTilt;
      ry = s * 22.0 * M * subTilt;
      rz = s * 13.5 * M * subRoll;
      z = 34 * M;
      vryKick = s * 36.0 * M * subTilt;
      vrzKick = s * 18.0 * M * subRoll;
      rollVel = -s * 6.2 * M * subRoll / dur;
      break;
    }
    case 'dutchSnap':
      rx = -dirY * 7.5 * M * subTilt;
      ry = rollDir * 15.0 * M * subTilt;
      rz = rollDir * 14.8 * M * subRoll;
      z = 42 * M;
      vrzKick = rollDir * 16.5 * M * subRoll;
      rollVel = -rollDir * 4.8 * M * subRoll / dur;
      break;
    case 'orbitalArc':
      rx = dirY * 9.5 * M * subTilt;
      ry = -dirX * 21.0 * M * subTilt;
      rz = -dirX * 6.5 * M * subRoll;
      z = 16 * M;
      yawVel = dirX * 26.0 * M * subTilt / dur;
      pitchVel = -dirY * 6.0 * M * subTilt / dur;
      rollVel = dirX * 5.2 * M * subRoll / dur;
      break;
    case 'spiralPush':
      rx = 11.0 * M * subTilt;
      ry = dirX * 18.5 * M * subTilt;
      rz = rollDir * 10.5 * M * subRoll;
      z = 58 * M;
      yawVel = -dirX * 10.0 * M * subTilt / dur;
      rollVel = rollDir * 4.5 * M * subRoll / dur;
      dollyVel = 0.056 * k / dur;
      break;
    case 'diagonalCrane':
      rx = dirY * 13.5 * M * subTilt;
      ry = dirX * 21.5 * M * subTilt;
      rz = -dirX * 8.2 * M * subRoll;
      z = 22 * M;
      pitchVel = -dirY * 7.2 * M * subTilt / dur;
      yawVel = -dirX * 11.0 * M * subTilt / dur;
      break;
    case 'snapFlip': {
      const s = curRy >= 0 ? -1 : 1;
      rx = (curRy >= 0 ? 8.5 : -7.5) * M * subTilt;
      ry = s * 25.0 * M * subTilt;
      rz = s * 11.5 * M * subRoll;
      z = 46 * M;
      vryKick = s * 44.0 * M * subTilt;
      vrzKick = s * 16.0 * M * subRoll;
      vrxKick = (rx >= 0 ? 12 : -12) * M * subTilt;
      rollVel = -s * 4.2 * M * subRoll / dur;
      break;
    }
    case 'pullWide':
      rx = -8.5 * M * subTilt;
      ry = dirX * 16.5 * M * subTilt;
      rz = -rollDir * 6.5 * M * subRoll;
      z = -72 * M;
      dollyVel = -0.058 * k / dur;
      break;
    case 'pendulum3d':
      rx = 5.5 * M * subTilt;
      ry = dirX * 19.5 * M * subTilt;
      rz = dirX * 10.5 * M * subRoll;
      z = 12 * M;
      yawVel = -dirX * 22.0 * M * subTilt / dur;
      rollVel = -dirX * 9.5 * M * subRoll / dur;
      break;
    case 'overShoulder':
      rx = -5.5 * M * subTilt;
      ry = dirX * 26.5 * M * subTilt;
      rz = -dirX * 6.5 * M * subRoll;
      z = 26 * M;
      yawVel = -dirX * 6.0 * M * subTilt / dur;
      break;
    case 'heroPunch':
      rx = 11.5 * M * subTilt;
      ry = dirX * 8.5 * M * subTilt;
      rz = rollDir * 7.5 * M * subRoll;
      z = 74 * M;
      vrxKick = 14.0 * M * subTilt;
      dollyVel = -0.025 * k / dur;
      break;
    case 'corkscrewRoll':
      rx = -11.0 * M * subTilt;
      ry = dirX * 26.5 * M * subTilt;
      rz = rollDir * 16.5 * M * subRoll;
      z = 64 * M;
      yawVel = -dirX * 18.0 * M * subTilt / dur;
      rollVel = -rollDir * 11.5 * M * subRoll / dur;
      vryKick = dirX * 24.0 * M * subTilt;
      vrzKick = rollDir * 16.0 * M * subRoll;
      dollyVel = 0.05 * k / dur;
      break;
    case 'vertigoDolly':
      rx = 13.5 * M * subTilt;
      ry = -dirX * 17.5 * M * subTilt;
      rz = rollDir * 8.5 * M * subRoll;
      z = 92 * M;
      pitchVel = -7.2 * M * subTilt / dur;
      yawVel = dirX * 11.0 * M * subTilt / dur;
      dollyVel = -0.068 * k / dur;
      break;
    case 'kaleidoTilt': {
      const s = curRy >= 0 ? -1 : 1;
      rx = -dirY * 12.5 * M * subTilt;
      ry = s * 25.5 * M * subTilt;
      rz = -s * 15.8 * M * subRoll;
      z = 48 * M;
      vrxKick = -dirY * 15.0 * M * subTilt;
      vryKick = s * 34.0 * M * subTilt;
      vrzKick = -s * 20.0 * M * subRoll;
      rollVel = s * 9.0 * M * subRoll / dur;
      break;
    }
    default:
      rx = -dirY * 8.0 * M * subTilt;
      ry = dirX * 16.0 * M * subTilt;
      rz = rollDir * 6.0 * M * subRoll;
      z = 10 * M;
      break;
  }

  return {
    rx: clamp(rx, -24, 24),
    ry: clamp(ry, -34, 34),
    rz: clamp(rz, -20, 20),
    z: clamp(z, -160, 140),
    yawVel,
    pitchVel,
    rollVel,
    dollyVel,
    vrxKick,
    vryKick,
    vrzKick,
  };
}

export function composeCameraGimbal(autoPose, userGimbal) {
  const a = autoPose || { rx: 0, ry: 0, rz: 0, z: 0 };
  const u = userGimbal || { rx: 0, ry: 0, rz: 0, z: 0, lock: false };
  if (u.lock) {
    return {
      rx: clamp(Number(u.rx) || 0, -32, 32),
      ry: clamp(Number(u.ry) || 0, -42, 42),
      rz: clamp(Number(u.rz) || 0, -28, 28),
      z: clamp(Number(u.z) || 0, -240, 220),
    };
  }
  return {
    rx: clamp((Number(a.rx) || 0) + (Number(u.rx) || 0), -32, 32),
    ry: clamp((Number(a.ry) || 0) + (Number(u.ry) || 0), -42, 42),
    rz: clamp((Number(a.rz) || 0) + (Number(u.rz) || 0), -28, 28),
    z: clamp((Number(a.z) || 0) + (Number(u.z) || 0), -240, 220),
  };
}

export const HYPER_ARTIST = /\b(femtanyl|fentanyl)\b/i;

export function resolveFxMode(fxFilter = 'auto', title = '', artist = '', lowPower = false) {
  if (lowPower || fxFilter === 'off') return 'off';
  if (fxFilter === 'extreme' || fxFilter === 'cinematic') return fxFilter;
  // auto: clean cinematic motion for normal tracks; overdrive strictly reserved for femtanyl tracks
  return HYPER_ARTIST.test(`${artist || ''} ${title || ''}`) ? 'extreme' : 'cinematic';
}

export function computeBgOverscanTransform({
  px = 0,
  py = 0,
  rx = 0,
  ry = 0,
  roll = 0,
  sc = 1,
  vw = 1920,
  vh = 1080,
} = {}) {
  const w = Math.max(320, Number(vw) || 1920);
  const h = Math.max(240, Number(vh) || 1080);
  // Clamp parallax translation strictly within safe overscan margin (bgWrap has inset: -18%)
  const maxShiftX = w * 0.085;
  const maxShiftY = h * 0.085;
  const tx = clamp(-px * 0.24 - ry * 2.1, -maxShiftX, maxShiftX);
  const ty = clamp(-py * 0.24 + rx * 1.7, -maxShiftY, maxShiftY);
  const rotDeg = clamp(-roll * 0.26, -8.5, 8.5);
  // Compute minimum scale so even rotated + translated bgWrap (1.36x viewport base) covers 100% of corners
  const rad = Math.abs(rotDeg) * (Math.PI / 180);
  const rotNeed = Math.cos(rad) + Math.sin(rad) * (Math.max(w, h) / Math.min(w, h));
  const baseScale = Math.max(1.16, rotNeed * 0.92 + Math.abs(sc - 1) * 0.24);
  return {
    tx: +tx.toFixed(1),
    ty: +ty.toFixed(1),
    scale: +baseScale.toFixed(4),
    rotDeg: +rotDeg.toFixed(3),
  };
}

export const GLINT_MAX_ACTIVE = 5;
export const GLINT_MIN_DIST = 0.24;
export const GLINT_COOLDOWN_MS = 420;

export function planGlintSpawns(existing = [], {
  now = 1000,
  lastAt = 0,
  lastPos = null,
  count = 1,
  power = 1,
  rng = Math.random,
} = {}) {
  if (lastAt && now - lastAt < GLINT_COOLDOWN_MS) return [];
  const cap = Math.max(0, GLINT_MAX_ACTIVE - existing.length);
  const target = Math.min(2, Math.max(1, count | 0), cap);
  if (target <= 0) return [];

  const placed = [];
  const allPts = existing.map((g) => ({ x: g.x, y: g.y }));
  if (lastPos && Number.isFinite(lastPos.x) && Number.isFinite(lastPos.y)) {
    allPts.push({ x: lastPos.x, y: lastPos.y });
  }

  const p = clamp(Number(power) || 1, 0.4, 1.3);
  for (let i = 0; i < target; i++) {
    let chosen = null;
    for (let attempt = 0; attempt < 18; attempt++) {
      const x = 0.08 + rng() * 0.84;
      const y = 0.1 + rng() * 0.8;
      let farEnough = true;
      for (const pt of allPts) {
        if (Math.hypot(x - pt.x, y - pt.y) < GLINT_MIN_DIST) {
          farEnough = false;
          break;
        }
      }
      if (farEnough) {
        chosen = { x, y };
        break;
      }
    }
    if (!chosen) continue;
    allPts.push(chosen);
    placed.push({
      x: +chosen.x.toFixed(4),
      y: +chosen.y.toFixed(4),
      vx: +((rng() - 0.5) * 0.012).toFixed(5),
      vy: +(-0.008 - rng() * 0.012).toFixed(5),
      z: +(0.45 + rng() * 0.45).toFixed(3),
      age: 0,
      life: +(0.55 + rng() * 0.45).toFixed(3),
      // Delicate pinpoint optical sparkle (2.4..5.2 in 236-unit foreground canvas = ~1.8%..4.2% of screen height)
      sz: +((2.4 + rng() * 2.1) * (0.85 + p * 0.22)).toFixed(2),
      rot: +((rng() - 0.5) * 0.28).toFixed(3),
    });
  }
  return placed;
}

