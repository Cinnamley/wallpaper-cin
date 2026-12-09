import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUTTERCHURN_FFT_SIZE,
  createButterchurnAudioBuffers,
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

test('computeButterchurnRenderSize caps framebuffer for 60 FPS and respects lowPower', () => {
  const hi = computeButterchurnRenderSize(2560, 1440, 2, false);
  assert.ok(hi.width <= 1280 && hi.height <= 720);
  assert.equal(hi.width % 2, 0);
  assert.equal(hi.height % 2, 0);

  const lp = computeButterchurnRenderSize(1920, 1080, 1.5, true);
  assert.ok(lp.width <= 960 && lp.height <= 540);

  const small = computeButterchurnRenderSize(390, 844, 1, false);
  assert.ok(small.width >= 320 && small.height <= 720);
});
