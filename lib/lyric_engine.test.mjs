import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LYRIC_STYLE_IDS,
  normalizeLyricStyle,
  computeWordSpans,
  computeMotionTrailEchoes,
  computeWordGlideVector,
  resolveLyricCueState,
  cleanAndNormalizeLrc,
} from './lyric_engine.mjs';

test('normalizeLyricStyle supports trail, focus, glow, type and migrates legacy karaoke to trail', () => {
  assert.deepEqual(LYRIC_STYLE_IDS, ['trail', 'focus', 'glow', 'type']);
  assert.equal(normalizeLyricStyle('trail'), 'trail');
  assert.equal(normalizeLyricStyle('karaoke'), 'trail');
  assert.equal(normalizeLyricStyle('focus'), 'focus');
  assert.equal(normalizeLyricStyle('TYPE'), 'type');
  assert.equal(normalizeLyricStyle('unknown'), 'trail');
});

test('computeWordSpans produces monotonic spans and honors explicit enhanced LRC word timing', () => {
  const words = ['Shining', 'like', 'a', 'star,', 'tonight!'];
  const autoSpans = computeWordSpans(words, 10.0, 13.5);
  assert.equal(autoSpans.length, words.length);
  for (let i = 0; i < autoSpans.length; i++) {
    assert.ok(autoSpans[i].tEnd > autoSpans[i].t);
    if (i > 0) assert.ok(autoSpans[i].t >= autoSpans[i - 1].t);
  }
  assert.ok(autoSpans[autoSpans.length - 1].tEnd <= 13.5);

  const explicit = [10.0, 10.5, 10.8, 11.2, 12.1];
  const enhSpans = computeWordSpans(words, 10.0, 13.5, explicit);
  assert.equal(enhSpans[0].t, 10.0);
  assert.equal(enhSpans[3].t, 11.2);
  assert.ok(enhSpans[4].tEnd > 12.1);
});

test('computeMotionTrailEchoes returns bounded, subtle 3D-plane echoes and skips lowPower', () => {
  assert.deepEqual(computeMotionTrailEchoes(200, 40, 60, 4, -12, { lowPower: true }), []);

  const echoes = computeMotionTrailEchoes(480, 0, 80, 5.5, -14.2, { zScale: 1, fast: 1 });
  assert.equal(echoes.length, 2);
  // Echoes trail behind movement direction (-X), stay capped under 92px, and recede monotonically in Z and opacity
  assert.ok(echoes[0].fromDx < 0 && echoes[1].fromDx < echoes[0].fromDx);
  assert.ok(Math.abs(echoes[1].fromDx) <= 70);
  assert.ok(echoes[0].zFrom < 80 && echoes[1].zFrom < echoes[0].zFrom);
  assert.equal(echoes[0].rx, 5.5);
  assert.equal(echoes[0].ry, -14.2);
  assert.ok(echoes[0].opacity <= 0.26 && echoes[1].opacity < echoes[0].opacity);
  assert.ok(echoes[1].delayMs > echoes[0].delayMs);
});

test('computeWordGlideVector tracks previous-to-current word direction cleanly with bounded magnitude', () => {
  const ltr = computeWordGlideVector(
    { left: 100, top: 200, width: 60, height: 40 },
    { left: 220, top: 200, width: 80, height: 40 }
  );
  assert.ok(ltr.dx < 0 && Math.abs(ltr.dx) <= 20);
  assert.equal(ltr.dy, 0);
  assert.ok(ltr.dz < 0);

  // First word fallback (no prevRect) glides smoothly left-to-right (or right-to-left for RTL)
  const fallbackLtr = computeWordGlideVector(null, null, false);
  assert.equal(fallbackLtr.dx, -12);
  const fallbackRtl = computeWordGlideVector(null, null, true);
  assert.equal(fallbackRtl.dx, 12);
});

test('resolveLyricCueState shows upcoming line while singing and 3-bar vocal countdown during gaps', () => {
  const lines = [
    { t: 10.0, text: 'First lyric line' },
    { t: 13.5, text: 'Second lyric line' },
    { t: 18.0, text: '', inst: true },
    { t: 30.0, text: 'Chorus drop arrives' },
  ];

  // Active singing line -> next line cue
  const singing = resolveLyricCueState(lines, 0, 11.2, true);
  assert.equal(singing.mode, 'next');
  assert.equal(singing.text, 'Second lyric line');

  // Far inside instrumental gap -> stays hidden
  const farGap = resolveLyricCueState(lines, 2, 20.0, true);
  assert.equal(farGap.mode, 'hidden');

  // Approaching vocal entry (2.5s left -> 1 bar; 1.4s left -> 2 bars; 0.5s left -> 3 bars)
  const c1 = resolveLyricCueState(lines, 2, 27.5, true);
  assert.equal(c1.mode, 'countdown');
  assert.equal(c1.barsLit, 1);
  assert.equal(c1.text, 'Chorus drop arrives');

  const c2 = resolveLyricCueState(lines, 2, 28.6, true);
  assert.equal(c2.mode, 'countdown');
  assert.equal(c2.barsLit, 2);

  const c3 = resolveLyricCueState(lines, 2, 29.5, true);
  assert.equal(c3.mode, 'countdown');
  assert.equal(c3.barsLit, 3);

  // Disabled -> always hidden
  assert.equal(resolveLyricCueState(lines, 0, 11.2, false).mode, 'hidden');
});

test('cleanAndNormalizeLrc sorts timestamps, expands multi-tags, strips credits, and preserves enhanced tags', () => {
  const raw = [
    '[ti:Pupstar]',
    '[00:01.00]Lyrics by: Studio Bot',
    '[00:15.5][00:05.2] <00:05.20>Hello <00:05.80>world',
    '[00:10.00]Second line',
    '[00:10.00]Second line',
  ].join('\n');

  const res = cleanAndNormalizeLrc(raw);
  assert.equal(res.removedCredits, 1);
  assert.equal(res.lineCount, 3);
  const outLines = res.text.split('\n');
  assert.equal(outLines[0], '[ti:Pupstar]');
  assert.equal(outLines[1], '[00:05.20] <00:05.20>Hello <00:05.80>world');
  assert.equal(outLines[2], '[00:10.00] Second line');
  assert.equal(outLines[3], '[00:15.50] <00:05.20>Hello <00:05.80>world');
});
