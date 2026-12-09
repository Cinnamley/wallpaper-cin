import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioDspState, processAudioFrame } from './audio_dsp.mjs';

function makeBins({ low = 0, mid = 0, high = 0 } = {}) {
  const arr = new Float32Array(128);
  for (let k = 0; k < 64; k++) {
    const v = k < 6 ? low : (k >= 8 && k < 30 ? mid : (k >= 34 ? high : (low + mid) * 0.5));
    arr[k] = v;
    arr[64 + k] = v;
  }
  return arr;
}

test('processAudioFrame triggers kicks cleanly even with steady secondary background audio present', () => {
  const st = createAudioDspState();
  const bgBed = makeBins({ low: 0.24, mid: 0.28, high: 0.20 });
  let bgKicks = 0;
  for (let i = 0; i < 45; i++) {
    const r = processAudioFrame(bgBed, st, i * 16, { playing: true });
    if (i > 15 && r.kick > 0) bgKicks++;
  }
  assert.equal(bgKicks, 0, 'steady secondary audio bed must not spam false kicks');

  const kickFrame = makeBins({ low: 0.44, mid: 0.30, high: 0.22 });
  const hit = processAudioFrame(kickFrame, st, 46 * 16, { playing: true });
  assert.ok(hit.kick > 0.25, `expected kick trigger above secondary audio floor, got ${hit.kick}`);
  assert.ok(hit.beat > 0.35, `expected responsive beat envelope, got ${hit.beat}`);
});

test('processAudioFrame triggers drops even when secondary audio keeps slow average elevated', () => {
  const st = createAudioDspState();
  const verseWithBg = makeBins({ low: 0.22, mid: 0.25, high: 0.18 });
  for (let i = 0; i < 80; i++) {
    processAudioFrame(verseWithBg, st, i * 16, { playing: true });
  }
  const dropBins = makeBins({ low: 0.62, mid: 0.56, high: 0.48 });
  const res = processAudioFrame(dropBins, st, 82 * 16, { playing: true });
  assert.equal(res.drop, 1, 'drop must trigger even when baseline slow average was raised by secondary audio');
});

test('processAudioFrame triggers on low-volume music and stays silent on dead silence', () => {
  const st = createAudioDspState();
  const silent = makeBins({ low: 0.001, mid: 0.001, high: 0.001 });
  for (let i = 0; i < 20; i++) {
    const r = processAudioFrame(silent, st, i * 16, { playing: true });
    assert.equal(r.beat, 0);
    assert.equal(r.kick, 0);
  }

  const quietVerse = makeBins({ low: 0.03, mid: 0.035, high: 0.025 });
  for (let i = 20; i < 55; i++) {
    processAudioFrame(quietVerse, st, i * 16, { playing: true });
  }
  const quietKick = makeBins({ low: 0.095, mid: 0.045, high: 0.03 });
  const hit = processAudioFrame(quietKick, st, 56 * 16, { playing: true });
  assert.ok(hit.kick > 0.25, `low-volume kick should still trigger, got ${hit.kick}`);
  assert.ok(hit.beat > 0.3, `low-volume beat should still respond, got ${hit.beat}`);
});

test('processAudioFrame recovers quickly after an isolated loud notification/SFX spike', () => {
  const st = createAudioDspState();
  const norm = makeBins({ low: 0.16, mid: 0.16, high: 0.12 });
  for (let i = 0; i < 30; i++) processAudioFrame(norm, st, i * 16, { playing: true });

  processAudioFrame(makeBins({ low: 1.4, mid: 1.2, high: 1.0 }), st, 31 * 16, { playing: true });

  for (let i = 32; i < 72; i++) processAudioFrame(norm, st, i * 16, { playing: true });
  const kickAfter = processAudioFrame(makeBins({ low: 0.36, mid: 0.20, high: 0.14 }), st, 73 * 16, { playing: true });
  assert.ok(kickAfter.kick > 0.25, `AGC should recover from isolated SFX spike, got kick=${kickAfter.kick}`);
});
