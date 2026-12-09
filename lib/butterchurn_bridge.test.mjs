import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUTTERCHURN_FFT_SIZE,
  createButterchurnAudioBuffers,
  createButterchurnLyricState,
  triggerButterchurnLyricCue,
  stepButterchurnLyricState,
  spectrumToButterchurnLevels,
  pickButterchurnPreset,
  computeButterchurnRenderSize
} from './butterchurn_bridge.mjs';

test('spectrumToButterchurnLevels outputs centered silence for zero input', () => {
  const zero = new Float32Array(128);
  const res = spectrumToButterchurnLevels(zero, 0);
  assert.equal(res.timeByteArray.length, BUTTERCHURN_FFT_SIZE);
  assert.equal(res.timeByteArrayL.length, BUTTERCHURN_FFT_SIZE);
  assert.equal(res.timeByteArrayR.length, BUTTERCHURN_FFT_SIZE);
  assert.ok(res.timeByteArray.every((v) => v === 128));
});

test('spectrumToButterchurnLevels converts stereo energy into bounded waveforms without allocating when reused', () => {
  const arr = new Float32Array(128);
  // Strong left bass, strong right treble
  arr[0] = 0.9; arr[1] = 0.85; arr[2] = 0.7;
  arr[64 + 42] = 0.8; arr[64 + 45] = 0.75;

  const reusable = createButterchurnAudioBuffers();
  const res = spectrumToButterchurnLevels(arr, 1.2, reusable);
  assert.equal(res, reusable);

  let minV = 255;
  let maxV = 0;
  let diffLR = 0;
  for (let i = 0; i < BUTTERCHURN_FFT_SIZE; i++) {
    const v = res.timeByteArray[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    diffLR += Math.abs(res.timeByteArrayL[i] - res.timeByteArrayR[i]);
  }
  assert.ok(minV >= 0 && maxV <= 255, 'values stay in byte bounds');
  assert.ok(maxV - minV > 40, 'waveform exhibits meaningful dynamic swing');
  assert.ok(diffLR > 1000, 'left and right channels stay stereo distinct');
});

test('Butterchurn lyric reactivity drives bounded MilkDrop waveforms even on quiet audio and decays cleanly', () => {
  const st = createButterchurnLyricState();
  triggerButterchurnLyricCue(st, { kind: 'line', chorus: true, wordCount: 6 });
  triggerButterchurnLyricCue(st, { kind: 'emphasis', level: 2 });

  const mod1 = stepButterchurnLyricState(st, 0.016);
  assert.ok(mod1.bassBoost > 0.5 && mod1.midBoost > 0.5 && mod1.trebleBoost > 0.4, 'emphasis injects bass/mid/treble energy');
  assert.ok(mod1.timeScale > 1.25 && mod1.timeScale <= 2.15, 'lyric surge accelerates shader motion safely');
  assert.ok(mod1.opticalPulse > 0.5, 'optical pulse rises on emphasis');

  // Even with completely silent audio buffer, lyric modulation produces a dynamic waveform
  const zero = new Float32Array(128);
  const res = spectrumToButterchurnLevels(zero, 0.7, null, mod1);
  let minV = 255;
  let maxV = 0;
  for (let i = 0; i < BUTTERCHURN_FFT_SIZE; i++) {
    const v = res.timeByteArray[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  assert.ok(maxV - minV > 60, 'lyric impulse creates visible MilkDrop swing');

  // After 2.5 seconds without new lyric triggers, boosts decay cleanly back to zero
  let mod = mod1;
  for (let f = 0; f < 160; f++) {
    mod = stepButterchurnLyricState(st, 0.016);
  }
  assert.ok(mod.bassBoost < 0.01 && mod.midBoost < 0.01 && mod.trebleBoost < 0.01, 'lyric boost decays cleanly');
});

test('pickButterchurnPreset selects group by section and respects explicit mode', () => {
  const presets = [
    { id: 'v1', group: 'verse' },
    { id: 'v2', group: 'verse' },
    { id: 'c1', group: 'chorus' },
    { id: 'c2', group: 'chorus' }
  ];
  assert.equal(pickButterchurnPreset({ presets, mode: 'c2', sectionType: 'verse' }).id, 'c2');
  assert.equal(pickButterchurnPreset({ presets, mode: 'auto', sectionType: 'chorus', currentId: 'c1', step: 0 }).id, 'c2');
  assert.equal(pickButterchurnPreset({ presets, mode: 'auto', sectionType: 'verse', currentId: 'v1', step: 0 }).id, 'v2');
});

test('computeButterchurnRenderSize caps framebuffer for 60 FPS, respects lowPower, and preserves portrait mobile aspect ratio', () => {
  const hi = computeButterchurnRenderSize(2560, 1440, 2, false);
  assert.ok(hi.width <= 1280 && hi.height <= 720);
  assert.equal(hi.width % 2, 0);
  assert.equal(hi.height % 2, 0);

  const lp = computeButterchurnRenderSize(1920, 1080, 1.5, true);
  assert.ok(lp.width <= 960 && lp.height <= 540);

  const phone = computeButterchurnRenderSize(390, 844, 1, false, false);
  assert.ok(phone.width <= 720 && phone.height <= 1280);
  assert.ok(phone.width * phone.height <= 1280 * 720);
  assert.ok(Math.abs(phone.width / phone.height - 390 / 844) < 0.02, 'portrait phone preserves 1:1 aspect ratio');

  const phoneSoft = computeButterchurnRenderSize(390, 844, 2, false, true);
  assert.ok(phoneSoft.height <= 480 && phoneSoft.width <= 270);
  assert.ok(Math.abs(phoneSoft.width / phoneSoft.height - 390 / 844) < 0.02, 'softGl portrait never stretches horizontally');

  const studioPane = computeButterchurnRenderSize(390, 371, 2, false, true);
  assert.ok(Math.abs(studioPane.width / studioPane.height - 390 / 371) < 0.02, 'compact studio pane preserves aspect ratio');
});

