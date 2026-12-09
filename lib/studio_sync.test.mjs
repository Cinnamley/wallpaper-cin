import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStudioSyncPlan, parseTimecodeInput, calibrateAudioCaptureFrame } from './studio_sync.mjs';

test('live system/tab capture keeps timeline locked to Mini YouTube and disables fake synth', () => {
  const plan = resolveStudioSyncPlan({
    captureActive: true,
    ytMetaOnly: false,
    ytReady: true,
    ytState: 1,
    ytTime: 42.6,
    ytDur: 186,
    ytVideoId: 'P3bul7MAXtY',
    expectedYtId: 'P3bul7MAXtY',
    curPos: 42.1,
    curPlaying: true,
  });

  assert.equal(plan.clockSource, 'yt');
  assert.equal(plan.spectrumSource, 'capture');
  assert.equal(plan.allowSynthFallback, false);
  assert.equal(plan.targetPlaying, true);
  assert.equal(plan.syncTime, 42.6);
  assert.equal(plan.resetLineIndex, false);
  assert.equal(plan.targetDur, 186);
});

test('Mini YouTube unstarted/cued state holds lyric timeline instead of drifting ahead', () => {
  const plan = resolveStudioSyncPlan({
    captureActive: true,
    ytReady: true,
    ytState: -1,
    ytTime: 0,
    ytDur: 186,
    curPos: 12.4,
    curPlaying: true,
  });

  assert.equal(plan.clockSource, 'yt');
  assert.equal(plan.targetPlaying, false);
  assert.equal(plan.syncTime, 0);
  assert.equal(plan.resetLineIndex, true);
  assert.equal(plan.allowSynthFallback, false);
});

test('Mini YouTube paused scrub syncs lyric timeline immediately and forces line re-index on backward jump', () => {
  const plan = resolveStudioSyncPlan({
    captureActive: true,
    ytReady: true,
    ytState: 2,
    ytTime: 15.2,
    curPos: 64.0,
    curPlaying: false,
  });

  assert.equal(plan.clockSource, 'yt');
  assert.equal(plan.targetPlaying, false);
  assert.equal(plan.syncTime, 15.2);
  assert.equal(plan.resetLineIndex, true);
});

test('Mini YouTube ad detection freezes lyric timeline when video_id mismatches track ID', () => {
  const plan = resolveStudioSyncPlan({
    captureActive: true,
    ytReady: true,
    ytState: 1,
    ytTime: 8.5,
    ytDur: 120,
    ytVideoId: 'adVideo1234',
    expectedYtId: 'P3bul7MAXtY',
    curPos: 0,
    curPlaying: true,
  });

  assert.equal(plan.isAdPlaying, true);
  assert.equal(plan.targetPlaying, false);
  assert.equal(plan.syncTime, null);
  assert.equal(plan.statusKind, 'yt-ad');
});

test('external tab capture (ytMetaOnly or manualClock) runs free clock with real capture and zero synth', () => {
  const plan = resolveStudioSyncPlan({
    captureActive: true,
    ytMetaOnly: true,
    ytReady: true,
    ytState: 2,
    curPos: 30,
    curPlaying: true,
  });

  assert.equal(plan.clockSource, 'free');
  assert.equal(plan.spectrumSource, 'capture');
  assert.equal(plan.allowSynthFallback, false);
  assert.equal(plan.targetPlaying, true);
});

test('local audio file stays locked to file timeline even while live capture is active', () => {
  const plan = resolveStudioSyncPlan({
    captureActive: true,
    fileActive: true,
    filePlaying: true,
    fileTime: 91.5,
    fileDur: 210,
    curPos: 88.0,
    curPlaying: true,
  });

  assert.equal(plan.clockSource, 'file');
  assert.equal(plan.spectrumSource, 'capture');
  assert.equal(plan.allowSynthFallback, false);
  assert.equal(plan.syncTime, 91.5);
  assert.equal(plan.resetLineIndex, true);
});

test('parseTimecodeInput parses mm:ss, mm:ss.ms, and raw seconds safely', () => {
  assert.equal(parseTimecodeInput('1:23'), 83);
  assert.equal(parseTimecodeInput('02:05.5'), 125.5);
  assert.equal(parseTimecodeInput('45.25'), 45.25);
  assert.equal(parseTimecodeInput('1:75'), null);
  assert.equal(parseTimecodeInput('abc'), null);
});

test('calibrateAudioCaptureFrame keeps quiet sound restrained instead of pegging at 100%, while loud peaks punch cleanly', () => {
  const mkTime = (amp) => {
    const t = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      t[i] = Math.round(128 + Math.sin(i * 0.25) * 127 * amp);
    }
    return t;
  };

  // 1. Silence stays exact 0%
  const silent = calibrateAudioCaptureFrame({
    freqBytes: new Uint8Array(128),
    timeBytes: mkTime(0),
    gain: 0.72,
    prevMeter: 0,
  });
  assert.equal(silent.meterPct, 0);

  // 2. Small / quiet sound (around -32 dBFS RMS + low-mid spectral bleed + strong DC bin 0) must stay gentle (< 30%), never 100%
  const quietFreq = new Uint8Array(128);
  quietFreq[0] = 190; // DC / sub hum spike on bin 0
  for (let k = 1; k < 20; k++) quietFreq[k] = 52;
  let m = 0;
  let quietRes;
  for (let f = 0; f < 12; f++) {
    quietRes = calibrateAudioCaptureFrame({ freqBytes: quietFreq, timeBytes: mkTime(0.025), gain: 0.72, prevMeter: m });
    m = quietRes.meter;
  }
  assert.ok(quietRes.meterPct >= 6 && quietRes.meterPct <= 28, `quiet audio meter should be gentle, got ${quietRes.meterPct}%`);

  // 3. Loud beat / full music reaches high dynamic meter (75%..100%)
  const loudFreq = new Uint8Array(128);
  for (let k = 0; k < 48; k++) loudFreq[k] = 235;
  m = 0;
  let loudRes;
  for (let f = 0; f < 16; f++) {
    loudRes = calibrateAudioCaptureFrame({ freqBytes: loudFreq, timeBytes: mkTime(0.65), gain: 0.72, prevMeter: m });
    m = loudRes.meter;
  }
  assert.ok(loudRes.meterPct >= 75 && loudRes.meterPct <= 100, `loud audio meter should reach high range, got ${loudRes.meterPct}%`);
});
