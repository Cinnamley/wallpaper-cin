/**
 * Pure synchronization planner for Kinetic Studio.
 * Decouples Audio Spectrum Source (real system/tab capture vs local file vs synth fallback)
 * from Timeline Clock Source (Mini YouTube vs local audio file vs free/external clock),
 * so capturing real audio from the user's machine never pauses Mini YouTube, never falls back
 * to fake beat synth, and keeps lyrics tightly locked to Mini YouTube's actual playback clock.
 */

export function resolveStudioSyncPlan({
  captureActive = false,
  ytMetaOnly = false,
  ytReady = false,
  ytErrored = false,
  ytState = -1,
  ytTime = 0,
  ytDur = 0,
  ytVideoId = '',
  expectedYtId = '',
  fileActive = false,
  filePlaying = false,
  fileTime = 0,
  fileDur = 0,
  curPos = 0,
  curPlaying = false,
  seekHoldActive = false,
  seekTarget = 0,
  manualClock = false,
} = {}) {
  const safeCurPos = Number.isFinite(curPos) ? Math.max(0, curPos) : 0;
  const safeYtTime = Number.isFinite(ytTime) ? Math.max(0, ytTime) : 0;
  const safeYtDur = Number.isFinite(ytDur) && ytDur > 0 ? ytDur : 0;
  const safeFileTime = Number.isFinite(fileTime) ? Math.max(0, fileTime) : 0;
  const safeFileDur = Number.isFinite(fileDur) && fileDur > 0 ? fileDur : 0;

  // 1. Determine Timeline Clock Source (independent of captureActive!)
  let clockSource = 'free';
  if (fileActive) {
    clockSource = 'file';
  } else if (!manualClock && !ytMetaOnly && !ytErrored && ytReady) {
    clockSource = 'yt';
  }

  // 2. Determine Audio Spectrum Source
  // When captureActive is ON, NEVER simulate beats with synth fallback.
  let spectrumSource = 'silent';
  let allowSynthFallback = false;
  if (captureActive) {
    spectrumSource = 'capture';
    allowSynthFallback = false;
  } else if (clockSource === 'file') {
    spectrumSource = filePlaying ? 'file' : 'silent';
    allowSynthFallback = false;
  } else {
    spectrumSource = 'synth';
    allowSynthFallback = true;
  }

  // 3. Resolve timeline lock behavior for the selected clockSource
  if (clockSource === 'yt') {
    const cleanExpected = String(expectedYtId || '').trim();
    const cleanActual = String(ytVideoId || '').trim();
    const isAdPlaying = Boolean(cleanExpected && cleanActual && cleanActual !== cleanExpected);

    if (isAdPlaying) {
      return {
        clockSource,
        spectrumSource,
        allowSynthFallback: false,
        isAdPlaying: true,
        targetPlaying: false,
        syncTime: null,
        resetLineIndex: false,
        targetDur: null,
        statusKind: 'yt-ad',
      };
    }

    const ytPlaying = ytState === 1;
    const ytWaiting = ytState === -1 || ytState === 5;
    const ytPausedOrBuffering = ytState === 2 || ytState === 3 || ytState === 0;
    const waitingSeek = seekHoldActive && Math.abs(safeYtTime - seekTarget) > 0.75;

    let syncTime = null;
    let resetLineIndex = false;

    if (ytWaiting) {
      // Do NOT let lyrics drift ahead while Mini YouTube is unstarted/cued at 0:00
      if (!waitingSeek && Math.abs(safeCurPos - safeYtTime) > 0.12) {
        syncTime = safeYtTime;
        resetLineIndex = true;
      }
    } else if (ytPlaying || ytPausedOrBuffering) {
      const drift = safeYtTime - safeCurPos;
      const absDrift = Math.abs(drift);
      if (!waitingSeek && absDrift > 0.12) {
        syncTime = safeYtTime;
        // Large jump or backward scrub -> force immediate lyric re-index
        resetLineIndex = absDrift > 0.85 || drift < -0.15;
      }
    }

    return {
      clockSource,
      spectrumSource: (!captureActive && !ytPlaying) ? 'silent' : spectrumSource,
      allowSynthFallback: allowSynthFallback && ytPlaying,
      isAdPlaying: false,
      targetPlaying: ytPlaying,
      syncTime,
      resetLineIndex,
      targetDur: safeYtDur > 0 ? safeYtDur : null,
      statusKind: ytPlaying ? 'yt-playing' : (ytWaiting ? 'yt-ready' : 'yt-paused'),
    };
  }

  if (clockSource === 'file') {
    const drift = safeFileTime - safeCurPos;
    const absDrift = Math.abs(drift);
    const syncTime = absDrift > 0.12 ? safeFileTime : null;
    const resetLineIndex = syncTime !== null && (absDrift > 0.85 || drift < -0.15);
    return {
      clockSource,
      spectrumSource,
      allowSynthFallback: false,
      isAdPlaying: false,
      targetPlaying: Boolean(filePlaying),
      syncTime,
      resetLineIndex,
      targetDur: safeFileDur > 0 ? safeFileDur : null,
      statusKind: filePlaying ? 'file-playing' : 'file-paused',
    };
  }

  // Free / external clock (metadata-only, manual external tab, or YT API unavailable)
  return {
    clockSource: 'free',
    spectrumSource: captureActive ? 'capture' : (curPlaying ? 'synth' : 'silent'),
    allowSynthFallback: !captureActive && Boolean(curPlaying),
    isAdPlaying: false,
    targetPlaying: Boolean(curPlaying),
    syncTime: null,
    resetLineIndex: false,
    targetDur: null,
    statusKind: captureActive ? 'capture-free' : (curPlaying ? 'free-playing' : 'free-paused'),
  };
}

/**
 * Parses a human timecode string ("1:25", "01:25.4", "85.5") into seconds, or null if invalid.
 */
export function parseTimecodeInput(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const v = parseFloat(s);
    return Number.isFinite(v) && v >= 0 ? v : null;
  }
  const m = s.match(/^(\d{1,3}):([0-5]?\d(?:\.\d+)?)$/);
  if (!m) return null;
  const mins = parseInt(m[1], 10);
  const secs = parseFloat(m[2]);
  if (!Number.isFinite(mins) || !Number.isFinite(secs) || secs >= 60) return null;
  return mins * 60 + secs;
}

/**
 * Calibrates raw Web Audio AnalyserNode frequency & time-domain bytes so quiet ambient audio
 * never pins the meter or visualizer at 100%, while loud beats preserve full dynamic punch.
 * Designed for AnalyserNode configured with minDecibels = -74, maxDecibels = -6.
 */
export function calibrateAudioCaptureFrame({
  freqBytes = null,
  timeBytes = null,
  gain = 0.72,
  noiseFloor = 0.045,
  prevMeter = 0,
  kickFlash = 0,
  dropFlash = 0,
  outSpectrum = null,
} = {}) {
  const safeGain = Math.max(0.05, Math.min(2.0, Number.isFinite(gain) ? gain : 0.72));
  const safeFloor = Math.max(0, Math.min(0.4, Number.isFinite(noiseFloor) ? noiseFloor : 0.045));
  const spectrum128 = (outSpectrum instanceof Float32Array && outSpectrum.length >= 128)
    ? outSpectrum
    : new Float32Array(128);

  let rms = 0;
  let rmsNorm = 0;
  const hasTime = timeBytes && timeBytes.length > 0;
  if (hasTime) {
    let sumSq = 0;
    const len = timeBytes.length;
    for (let i = 0; i < len; i++) {
      const s = ((timeBytes[i] || 128) - 128) / 128;
      sumSq += s * s;
    }
    rms = Math.sqrt(sumSq / len);
    if (rms > 0.0022) {
      const db = 20 * Math.log10(rms);
      // Map -54 dBFS (quiet floor) .. -6 dBFS (loud full-scale music) into 0..1 with gentle curve
      rmsNorm = Math.max(0, Math.min(1, (db + 54) / 48));
    }
  }

  let sumSpecSq = 0;
  let top1 = 0;
  let top2 = 0;
  let top3 = 0;
  let top4 = 0;
  const hasFreq = freqBytes && freqBytes.length > 0;

  for (let k = 0; k < 64; k++) {
    const rawByte = hasFreq && k < freqBytes.length ? freqBytes[k] : 0;
    const raw = Math.max(0, Math.min(1, rawByte / 255));
    const gated = raw <= safeFloor ? 0 : (raw - safeFloor) / (1 - safeFloor);
    // Gentle perceptual curve keeps low-level noise restrained while preserving moderate-volume beat transients
    let shaped = Math.pow(gated, 1.32);
    // Attenuate bin 0 (DC / sub-rumble) so hum cannot peg the meter
    if (k === 0) shaped *= 0.72;

    if (k >= 1 && k <= 56) {
      sumSpecSq += shaped * shaped;
      if (shaped > top1) { top4 = top3; top3 = top2; top2 = top1; top1 = shaped; }
      else if (shaped > top2) { top4 = top3; top3 = top2; top2 = shaped; }
      else if (shaped > top3) { top4 = top3; top3 = shaped; }
      else if (shaped > top4) { top4 = shaped; }
    }

    const v = Math.min(1.18, shaped * safeGain + (k < 5 ? kickFlash * 0.7 : 0) + dropFlash * 0.5);
    spectrum128[k] = v;
    spectrum128[64 + k] = v;
  }

  const specRms = Math.sqrt(sumSpecSq / 56);
  const topAvg = (top1 + top2 + top3 + top4) * 0.25;
  const specLevel = Math.min(1, specRms * 0.58 + topAvg * 0.42);

  // Blend true time-domain RMS with calibrated spectral energy
  const blended = hasTime ? (rmsNorm * 0.62 + specLevel * 0.38) : specLevel;
  const scaled = Math.max(0, Math.min(1, Math.pow(Math.min(1, blended * Math.min(1.35, safeGain / 0.72)), 1.25)));

  const prev = Number.isFinite(prevMeter) ? Math.max(0, Math.min(1, prevMeter)) : 0;
  const coeff = scaled > prev ? 0.42 : 0.16;
  const meter = scaled < 0.004 && prev < 0.008 ? 0 : (prev + (scaled - prev) * coeff);

  return {
    spectrum128,
    meter: +meter.toFixed(4),
    meterPct: Math.max(0, Math.min(100, Math.round(meter * 100))),
    rms: +rms.toFixed(5),
  };
}

