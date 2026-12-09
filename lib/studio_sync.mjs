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
