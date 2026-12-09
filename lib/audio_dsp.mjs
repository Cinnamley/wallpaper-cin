/**
 * Adaptive multi-band audio DSP for beat, kick, hi-hat, and drop detection.
 * Performs onset & drop detection in the pre-AGC (raw energy + positive spectral
 * flux) domain so AGC normalization can NEVER erase real volume swells or drops,
 * and separates steady background / secondary audio floor ("âm thanh phụ") from
 * crisp musical transients.
 *
 * Mirrored inline inside index.html for standalone Wallpaper Engine builds.
 */

export function createAudioDspState() {
  return {
    pk: { l: 0.05, m: 0.04, h: 0.035, t: 0.04 },
    prevBins: new Float32Array(64),
    seeded: false,
    rawLowA: 0.02,
    rawHighA: 0.015,
    rawTotSlow: 0.02,
    rawLowFloor: 0,
    rawHighFloor: 0,
    rawTotFloor: 0,
    rawLowDev: 0.008,
    rawHighDev: 0.006,
    rawTotDev: 0.008,
    fluxLowA: 0.004,
    fluxHighA: 0.004,
    lowA: 0.16,
    highA: 0.14,
    totSlow: 0.16,
    lastKick: -1e9,
    lastHat: -1e9,
    lastDrop: -1e9,
  };
}

/**
 * Process one 128-bin Wallpaper Engine / Studio spectrum frame (64L + 64R).
 * Returns normalized bands (0..1), responsive beat envelope, and onset triggers
 * (kick/hat/drop) that fire reliably at low volume, during volume swells, and
 * even when steady secondary audio raises the ambient baseline floor.
 */
export function processAudioFrame(bins128, state, nowMs = 0, opts = {}) {
  const st = state || createAudioDspState();
  const playing = opts.playing !== false;
  const sensitivity = Math.max(0.4, Math.min(2.0, Number.isFinite(opts.sensitivity) ? opts.sensitivity : 1));
  const n = bins128 ? bins128.length : 0;

  let rl = 0;
  let rm = 0;
  let rh = 0;
  let rt = 0;
  let fluxLow = 0;
  let fluxHigh = 0;

  for (let k = 0; k < 64; k++) {
    const lv = n >= 128 ? +bins128[k] : n > 0 ? +bins128[k % n] : 0;
    const rv = n >= 128 ? +bins128[64 + k] : lv;
    const cl = lv > 0 && lv < 50 ? lv : 0;
    const cr = rv > 0 && rv < 50 ? rv : 0;
    const mono = (cl + cr) * 0.5;

    const prev = st.prevBins[k] || 0;
    const diff = mono > prev ? mono - prev : 0;
    st.prevBins[k] = mono;

    rt += mono;
    if (k < 6) {
      rl += mono;
      fluxLow += diff;
    } else if (k >= 8 && k < 30) {
      rm += mono;
    } else if (k >= 34 && k < 63) {
      rh += mono;
      fluxHigh += diff;
    }
  }

  rl /= 6;
  rm /= 22;
  rh /= 29;
  rt /= 64;
  fluxLow /= 6;
  fluxHigh /= 29;

  // Soft noise gate: ignores dead silence / DC hiss (<0.0028) while letting quiet music breathe
  const envGate = rt <= 0.0028 ? 0 : Math.min(1, (rt - 0.0028) / 0.02);
  const quiet = envGate <= 0;

  // Seed adaptive baselines on first active audio frame so startup never fires a bogus drop cooldown
  if (!quiet && !st.seeded) {
    st.seeded = true;
    st.rawLowA = rl;
    st.rawHighA = rh;
    st.rawTotSlow = rt;
    st.rawLowFloor = rl * 0.85;
    st.rawHighFloor = rh * 0.85;
    st.rawTotFloor = rt * 0.85;
    fluxLow = 0;
    fluxHigh = 0;
  }

  // ---- PRE-AGC ONSET DETECTION (immune to AGC saturation & steady secondary audio!) ----
  const thrMul = 1 / Math.sqrt(sensitivity);
  const baseLow = Math.max(st.rawLowA, 0.009);
  const baseHigh = Math.max(st.rawHighA, 0.007);
  const baseTot = Math.max(st.rawTotSlow, 0.01);

  const rawLowDelta = rl - st.rawLowA;
  const rawHighDelta = rh - st.rawHighA;
  const rawTotDelta = rt - st.rawTotSlow;

  const rawLowLift = Math.max(0, rl - st.rawLowFloor * 0.85);
  const rawHighLift = Math.max(0, rh - st.rawHighFloor * 0.85);
  const rawTotLift = Math.max(0, rt - st.rawTotFloor * 0.82);

  // KICK: triggers when bass surges above local average OR sharp positive bass spectral flux hits
  const kickDeltaThr = Math.max(baseLow * 0.24, st.rawLowDev * 1.45, 0.012) * thrMul;
  const kickFluxThr = Math.max(st.fluxLowA * 1.85, baseLow * 0.16, 0.008) * thrMul;
  let kick = 0;
  if (
    !quiet &&
    nowMs - st.lastKick > 145 &&
    rl > 0.016 * thrMul &&
    rawLowLift > 0.01 * thrMul &&
    (
      (rawLowDelta > kickDeltaThr && fluxLow > kickFluxThr * 0.45) ||
      (fluxLow > kickFluxThr * 1.3 && rawLowDelta > kickDeltaThr * 0.55)
    )
  ) {
    const ratio = Math.max(rawLowDelta / Math.max(kickDeltaThr, 1e-4), fluxLow / Math.max(kickFluxThr, 1e-4));
    kick = Math.max(0.32, Math.min(1, 0.3 + (ratio - 1) * 0.48));
    st.lastKick = nowMs;
  }

  // HI-HAT / HIGH TRANSIENT
  const hatDeltaThr = Math.max(baseHigh * 0.26, st.rawHighDev * 1.5, 0.009) * thrMul;
  const hatFluxThr = Math.max(st.fluxHighA * 1.9, baseHigh * 0.18, 0.007) * thrMul;
  let hat = 0;
  if (
    !quiet &&
    nowMs - st.lastHat > 105 &&
    rh > 0.012 * thrMul &&
    rawHighLift > 0.008 * thrMul &&
    (
      (rawHighDelta > hatDeltaThr && fluxHigh > hatFluxThr * 0.45) ||
      (fluxHigh > hatFluxThr * 1.35 && rawHighDelta > hatDeltaThr * 0.5)
    )
  ) {
    hat = 1;
    st.lastHat = nowMs;
  }

  // DROP / CHORUS SURGE: compares raw total energy against slow pre-AGC baseline!
  // Fires reliably even when steady secondary audio held the baseline elevated!
  const dropRatio = rt / baseTot;
  const dropDeltaThr = Math.max(baseTot * 0.36, st.rawTotDev * 2.0, 0.025) * thrMul;
  let drop = 0;
  if (
    !quiet &&
    nowMs - st.lastDrop > 3200 &&
    rt > 0.04 * thrMul &&
    dropRatio > 1.34 * Math.pow(thrMul, 0.5) &&
    rawTotDelta > dropDeltaThr &&
    rawTotLift > Math.max(baseTot * 0.28, 0.022) * thrMul &&
    (kick > 0 || rawLowDelta > kickDeltaThr * 0.75 || fluxLow > kickFluxThr * 0.9)
  ) {
    drop = 1;
    st.lastDrop = nowMs;
  }

  // ---- FAST-RECOVERING AGC FOR VISUALIZER BANDS (0..1) ----
  const activeAudio = playing || rt > 0.004;
  const pk = st.pk;
  const decayL = activeAudio ? (rl < pk.l * 0.55 ? 0.014 : 0.005) : 0;
  const decayM = activeAudio ? (rm < pk.m * 0.55 ? 0.014 : 0.005) : 0;
  const decayH = activeAudio ? (rh < pk.h * 0.55 ? 0.014 : 0.005) : 0;
  const decayT = activeAudio ? (rt < pk.t * 0.55 ? 0.011 : 0.004) : 0;

  // Cap single-frame spike pull so one loud notification/SFX doesn't blind AGC
  const cappedRl = Math.min(rl, pk.l * 2.5 + 0.12);
  const cappedRm = Math.min(rm, pk.m * 2.5 + 0.10);
  const cappedRh = Math.min(rh, pk.h * 2.5 + 0.09);
  const cappedRt = Math.min(rt, pk.t * 2.3 + 0.10);

  pk.l = Math.max(0.032, pk.l * (1 - decayL), cappedRl);
  pk.m = Math.max(0.026, pk.m * (1 - decayM), cappedRm);
  pk.h = Math.max(0.022, pk.h * (1 - decayH), cappedRh);
  pk.t = Math.max(0.028, pk.t * (1 - decayT), cappedRt);

  const low = quiet ? 0 : Math.min(1, (rl / Math.max(pk.l, 0.032)) * envGate);
  const mid = quiet ? 0 : Math.min(1, (rm / Math.max(pk.m, 0.026)) * envGate);
  const high = quiet ? 0 : Math.min(1, (rh / Math.max(pk.h, 0.022)) * envGate);
  const tot = quiet ? 0 : Math.min(1, (rt / Math.max(pk.t, 0.028)) * envGate);

  // Update pre-AGC adaptive baselines AFTER onset evaluation so current transients stay crisp
  st.rawLowFloor = rl < st.rawLowFloor ? st.rawLowFloor * 0.84 + rl * 0.16 : st.rawLowFloor * 0.99 + rl * 0.01;
  st.rawHighFloor = rh < st.rawHighFloor ? st.rawHighFloor * 0.84 + rh * 0.16 : st.rawHighFloor * 0.99 + rh * 0.01;
  st.rawTotFloor = rt < st.rawTotFloor ? st.rawTotFloor * 0.86 + rt * 0.14 : st.rawTotFloor * 0.992 + rt * 0.008;

  st.rawLowDev = st.rawLowDev * 0.92 + Math.abs(rl - st.rawLowA) * 0.08;
  st.rawHighDev = st.rawHighDev * 0.92 + Math.abs(rh - st.rawHighA) * 0.08;
  st.rawTotDev = st.rawTotDev * 0.95 + Math.abs(rt - st.rawTotSlow) * 0.05;

  st.rawLowA = st.rawLowA * 0.88 + rl * 0.12;
  st.rawHighA = st.rawHighA * 0.86 + rh * 0.14;
  st.rawTotSlow = st.rawTotSlow * 0.982 + rt * 0.018;
  st.fluxLowA = st.fluxLowA * 0.89 + fluxLow * 0.11;
  st.fluxHighA = st.fluxHighA * 0.89 + fluxHigh * 0.11;

  st.lowA = st.lowA * 0.88 + low * 0.12;
  st.highA = st.highA * 0.86 + high * 0.14;
  st.totSlow = st.totSlow * 0.982 + tot * 0.018;

  // Beat envelope: floor-subtracted bass dynamic lift + spectral flux + kick pulse
  const normLift = quiet ? 0 : Math.min(1, (rawLowLift / Math.max(pk.l * 0.65, 0.025)) * envGate);
  const normFlux = quiet ? 0 : Math.min(1, (fluxLow / Math.max(pk.l * 0.48, 0.02)) * envGate);
  const beat = quiet ? 0 : Math.min(1, Math.max(normLift * 0.95, normFlux * 1.05, kick * 0.96));

  return {
    low,
    mid,
    high,
    tot,
    raw: rt,
    envGate,
    quiet,
    beat,
    lowLift: normLift,
    totLift: quiet ? 0 : Math.min(1, rawTotLift / Math.max(pk.t * 0.65, 0.025)),
    fluxLow: normFlux,
    kick,
    hat,
    drop,
  };
}
