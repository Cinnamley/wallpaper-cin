// Pure Butterchurn (MilkDrop WebGL2) audio bridge, preset director, and resolution scaler.
// Converts 128-bin stereo audio spectrum (WE wallpaperRegisterAudioListener / Studio Analyser)
// into Butterchurn's 1024-sample timeByteArray / L / R waveforms with zero per-frame allocations.

export const BUTTERCHURN_FFT_SIZE = 1024;

// 12 log-spaced bin anchors spanning 0..63 (bass -> sub-mid -> mid -> treble)
const BAND_BINS = [0, 1, 2, 4, 7, 11, 16, 23, 31, 41, 52, 62];
// Harmonic angular frequencies (cycles per 1024-sample frame) matching MilkDrop FFT bands
const BAND_CYCLES = [2, 4, 7, 11, 18, 28, 44, 68, 102, 148, 210, 290];
const BAND_WEIGHTS = [1.0, 0.95, 0.9, 0.85, 0.78, 0.72, 0.65, 0.58, 0.52, 0.45, 0.38, 0.32];

export function createButterchurnAudioBuffers() {
  return {
    timeByteArray: new Uint8Array(BUTTERCHURN_FFT_SIZE),
    timeByteArrayL: new Uint8Array(BUTTERCHURN_FFT_SIZE),
    timeByteArrayR: new Uint8Array(BUTTERCHURN_FFT_SIZE)
  };
}

function clampByte(v) {
  const n = Math.round(v);
  if (n < 0) return 0;
  if (n > 255) return 255;
  return n;
}

export function createButterchurnLyricState() {
  return {
    bass: 0,
    mid: 0,
    treble: 0,
    warp: 0,
    stereo: 0,
    pulse: 0,
    chorus: false,
    instrumental: false,
    polarity: 1,
    lastCue: ''
  };
}

export function triggerButterchurnLyricCue(state, cue = {}) {
  if (!state) return state;
  const kind = String(cue.kind || 'word');
  const clamp = (v, hi = 1.35) => Math.max(0, Math.min(hi, v));
  state.lastCue = kind;

  if (kind === 'section') {
    const secType = String(cue.sectionType || 'verse');
    state.chorus = secType === 'chorus' || secType === 'drop';
    const power = state.chorus ? 0.62 : 0.32;
    state.bass = clamp(state.bass + power * 0.72);
    state.mid = clamp(state.mid + power * 0.65);
    state.treble = clamp(state.treble + power * 0.45);
    state.warp = clamp(state.warp + power * 0.6);
    state.pulse = clamp(state.pulse + power * 0.7);
    state.polarity = -state.polarity;
    state.stereo = clamp(state.stereo + 0.42);
    return state;
  }

  if (kind === 'instrumental') {
    const active = Boolean(cue.active);
    state.instrumental = active;
    if (!active) {
      // Vocals returning from an instrumental break: gentle harmonic swell
      state.mid = clamp(state.mid + 0.28);
      state.pulse = clamp(state.pulse + 0.24);
    }
    return state;
  }

  if (kind === 'line') {
    const chorusBoost = cue.chorus ? 0.2 : 0;
    const density = Math.min(1, Math.max(0.25, (Number(cue.wordCount) || 4) / 8));
    state.instrumental = false;
    state.chorus = Boolean(cue.chorus);
    state.polarity = -state.polarity;
    state.bass = clamp(state.bass + 0.28 + chorusBoost);
    state.mid = clamp(state.mid + 0.36 + density * 0.16);
    state.treble = clamp(state.treble + 0.22 + chorusBoost * 0.5);
    state.warp = clamp(state.warp + 0.24 + chorusBoost * 0.55);
    state.pulse = clamp(state.pulse + 0.36 + chorusBoost * 0.6);
    state.stereo = clamp(state.stereo + 0.32);
    return state;
  }

  if (kind === 'emphasis') {
    const lvl = Math.max(1, Math.min(3, Number(cue.level) || 1));
    const scale = 0.46 + lvl * 0.22;
    state.instrumental = false;
    state.polarity = -state.polarity;
    state.bass = clamp(state.bass + scale * 0.85);
    state.mid = clamp(state.mid + scale * 0.72);
    state.treble = clamp(state.treble + scale * 0.8);
    state.warp = clamp(state.warp + scale * 0.68);
    state.pulse = clamp(state.pulse + scale * 0.92);
    state.stereo = clamp(state.stereo + 0.62);
    return state;
  }

  // Default: 'word'
  const emph = Math.max(0, Math.min(2, Number(cue.emphasis) || 0));
  const hold = Math.max(0, Math.min(2.5, Number(cue.hold) || 0));
  const holdBoost = hold > 0.55 ? Math.min(0.24, (hold - 0.55) * 0.18) : 0;
  const wordCue = String(cue.wordCue || '');
  const fxBoost = wordCue ? 0.18 : 0;
  state.instrumental = false;
  state.bass = clamp(state.bass + 0.08 + emph * 0.14 + fxBoost * 0.6);
  state.mid = clamp(state.mid + 0.24 + emph * 0.16 + holdBoost + fxBoost * 0.5);
  state.treble = clamp(state.treble + 0.18 + emph * 0.16 + fxBoost * 0.75);
  state.warp = clamp(state.warp + 0.11 + emph * 0.14 + fxBoost * 0.4);
  state.pulse = clamp(state.pulse + 0.22 + emph * 0.18 + holdBoost + fxBoost * 0.55);
  state.stereo = clamp(state.stereo + 0.18 + emph * 0.12);
  return state;
}

export function stepButterchurnLyricState(state, dt = 0.016) {
  if (!state) {
    return {
      bassBoost: 0,
      midBoost: 0,
      trebleBoost: 0,
      timeScale: 1,
      phaseBoost: 0,
      stereoShift: 0,
      opticalPulse: 0
    };
  }
  const safeDt = Math.max(0.001, Math.min(0.25, Number(dt) || 0.016));
  const decay = (v, rate) => {
    const next = v * Math.exp(-safeDt * rate);
    return next < 1e-4 ? 0 : next;
  };
  state.bass = decay(state.bass || 0, 4.4);
  state.mid = decay(state.mid || 0, 5.8);
  state.treble = decay(state.treble || 0, 7.2);
  state.warp = decay(state.warp || 0, 3.8);
  state.pulse = decay(state.pulse || 0, 4.6);
  state.stereo = decay(state.stereo || 0, 4.0);

  const chorusLift = state.chorus && !state.instrumental ? 0.12 : 0;
  const timeScale = Math.max(0.8, Math.min(2.15, 1 + state.warp * 0.72 + chorusLift));
  const phaseBoost = state.mid * 2.1 + state.treble * 1.35 + state.bass * 0.9;
  const stereoShift = state.stereo * (state.polarity || 1) * 0.42;
  const opticalPulse = Math.min(1, state.pulse * 0.75 + state.bass * 0.32);

  return {
    bassBoost: state.bass,
    midBoost: state.mid,
    trebleBoost: state.treble,
    timeScale: +timeScale.toFixed(4),
    phaseBoost: +phaseBoost.toFixed(4),
    stereoShift: +stereoShift.toFixed(4),
    opticalPulse: +opticalPulse.toFixed(4)
  };
}

const LYRIC_BASS_SHAPE = [1.0, 0.88, 0.72, 0.45, 0, 0, 0, 0, 0, 0, 0, 0];
const LYRIC_MID_SHAPE = [0, 0, 0, 0.28, 0.72, 0.96, 0.88, 0.62, 0, 0, 0, 0];
const LYRIC_TREB_SHAPE = [0, 0, 0, 0, 0, 0, 0, 0.25, 0.62, 0.86, 0.78, 0.58];

export function spectrumToButterchurnLevels(arr128, phase = 0, out = null, lyricMod = null) {
  const bufs = out || createButterchurnAudioBuffers();
  const { timeByteArray, timeByteArrayL, timeByteArrayR } = bufs;
  const hasArr = arr128 && arr128.length >= 64;

  // Extract 12 band amplitudes for L and R (clamped 0..1.4)
  const ampL = new Float32Array(12);
  const ampR = new Float32Array(12);
  let totalEnergy = 0;

  if (hasArr) {
    const isStereo = arr128.length >= 128;
    for (let b = 0; b < 12; b++) {
      const idx = BAND_BINS[b];
      const nextIdx = b < 11 ? BAND_BINS[b + 1] : 64;
      let sumL = 0;
      let sumR = 0;
      let cnt = 0;
      for (let k = idx; k < nextIdx; k++) {
        const vl = arr128[k] || 0;
        const vr = isStereo ? (arr128[64 + k] || 0) : vl;
        sumL += Number.isFinite(vl) ? Math.max(0, Math.min(1.5, vl)) : 0;
        sumR += Number.isFinite(vr) ? Math.max(0, Math.min(1.5, vr)) : 0;
        cnt++;
      }
      const w = BAND_WEIGHTS[b];
      ampL[b] = cnt ? (sumL / cnt) * w : 0;
      ampR[b] = cnt ? (sumR / cnt) * w : 0;
      totalEnergy += ampL[b] + ampR[b];
    }
  }

  // Inject lyric-driven harmonic envelope across bass/mid/treble MilkDrop bands
  if (lyricMod && typeof lyricMod === 'object') {
    const bB = Math.max(0, Math.min(1.35, Number(lyricMod.bassBoost) || 0)) * 0.72;
    const mB = Math.max(0, Math.min(1.35, Number(lyricMod.midBoost) || 0)) * 0.68;
    const tB = Math.max(0, Math.min(1.35, Number(lyricMod.trebleBoost) || 0)) * 0.62;
    const pan = Math.max(-0.5, Math.min(0.5, Number(lyricMod.stereoShift) || 0));
    if (bB + mB + tB > 1e-4) {
      const gainL = 1 - pan * 0.45;
      const gainR = 1 + pan * 0.45;
      for (let b = 0; b < 12; b++) {
        const add = bB * LYRIC_BASS_SHAPE[b] + mB * LYRIC_MID_SHAPE[b] + tB * LYRIC_TREB_SHAPE[b];
        if (add > 0) {
          const w = BAND_WEIGHTS[b];
          ampL[b] = Math.min(1.45, ampL[b] + add * w * gainL);
          ampR[b] = Math.min(1.45, ampR[b] + add * w * gainR);
          totalEnergy += add * w * 2;
        }
      }
    }
  }

  // Silence fast-path: exact center (128)
  if (totalEnergy < 1e-4) {
    timeByteArray.fill(128);
    timeByteArrayL.fill(128);
    timeByteArrayR.fill(128);
    return bufs;
  }

  const twoPi = Math.PI * 2;
  const invN = 1 / BUTTERCHURN_FFT_SIZE;
  // Gain keeps typical music peak safely inside [12, 244] without hard-clipping
  const gain = 54;

  for (let i = 0; i < BUTTERCHURN_FFT_SIZE; i++) {
    const u = i * invN;
    let sL = 0;
    let sR = 0;
    for (let b = 0; b < 12; b++) {
      const aL = ampL[b];
      const aR = ampR[b];
      if (aL + aR < 0.002) continue;
      const ang = twoPi * (BAND_CYCLES[b] * u) + phase * (1 + b * 0.37);
      const wave = Math.sin(ang);
      const waveR = Math.sin(ang + 0.25 * b);
      sL += aL * wave;
      sR += aR * waveR;
    }
    const bL = clampByte(128 + sL * gain);
    const bR = clampByte(128 + sR * gain);
    timeByteArrayL[i] = bL;
    timeByteArrayR[i] = bR;
    timeByteArray[i] = (bL + bR) >> 1;
  }

  return bufs;
}

export function pickButterchurnPreset({
  presets = [],
  currentId = '',
  mode = 'auto',
  sectionType = 'verse',
  step = 0
} = {}) {
  if (!Array.isArray(presets) || !presets.length) return null;

  if (mode && mode !== 'auto') {
    const exact = presets.find((p) => p.id === mode);
    if (exact) return exact;
  }

  const targetGroup = (sectionType === 'chorus' || sectionType === 'drop') ? 'chorus' : 'verse';
  const groupPool = presets.filter((p) => p.group === targetGroup);
  const pool = groupPool.length ? groupPool : presets;

  const candidates = pool.length > 1 ? pool.filter((p) => p.id !== currentId) : pool;
  const idx = ((Math.floor(step) % candidates.length) + candidates.length) % candidates.length;
  return candidates[idx];
}

export function computeButterchurnRenderSize(vpW, vpH, dpr = 1, lowPower = false, softGl = false) {
  const safeW = Math.max(1, Number(vpW) || 1280);
  const safeH = Math.max(1, Number(vpH) || 720);
  const safeDpr = Math.max(1, Math.min(1.25, Number(dpr) || 1));
  const portrait = safeH > safeW;

  const longCap = softGl ? 480 : (lowPower ? 960 : 1280);
  const shortCap = softGl ? 270 : (lowPower ? 540 : 720);
  const maxW = portrait ? shortCap : longCap;
  const maxH = portrait ? longCap : shortCap;

  let targetW = safeW * safeDpr;
  let targetH = safeH * safeDpr;

  const scale = Math.min(1, maxW / targetW, maxH / targetH);
  targetW *= scale;
  targetH *= scale;

  const minLong = softGl ? 240 : 320;
  const curLong = Math.max(targetW, targetH);
  if (curLong < minLong && curLong > 0) {
    const up = minLong / curLong;
    targetW *= up;
    targetH *= up;
  }

  const width = Math.max(96, Math.round(targetW / 2) * 2);
  const height = Math.max(96, Math.round(targetH / 2) * 2);

  return { width, height };
}

