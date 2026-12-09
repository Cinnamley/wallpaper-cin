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

export function spectrumToButterchurnLevels(arr128, phase = 0, out = null) {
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

export function computeButterchurnRenderSize(vpW, vpH, dpr = 1, lowPower = false) {
  const safeW = Math.max(1, Number(vpW) || 1280);
  const safeH = Math.max(1, Number(vpH) || 720);
  const safeDpr = Math.max(1, Math.min(2, Number(dpr) || 1));

  const maxW = lowPower ? 960 : 1280;
  const maxH = lowPower ? 540 : 720;

  let targetW = safeW * Math.min(safeDpr, 1.25);
  let targetH = safeH * Math.min(safeDpr, 1.25);

  const scale = Math.min(1, maxW / targetW, maxH / targetH);
  targetW = Math.max(320, Math.round((targetW * scale) / 2) * 2);
  targetH = Math.max(180, Math.round((targetH * scale) / 2) * 2);

  return { width: targetW, height: targetH };
}
