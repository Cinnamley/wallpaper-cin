import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LYRIC_STYLE_IDS,
  normalizeLyricStyle,
  computeWordSpans,
  evalRibbonPointAtFrac,
  resolveRibbonHeadFrac,
  buildWordRibbonPath,
  buildWordRibbonBundle,
  computeRibbonWindow,
  resolveLyricCueState,
  shouldMergeAdjacentLrcLine,
  pickChorusThemeIndex,
  analyzeLineCadence,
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

test('buildWordRibbonPath generates smooth cubic bezier curve threading through 3D words', () => {
  assert.equal(buildWordRibbonPath([]), null);

  const pts = [
    { x: 260, y: 300, fs: 72, z: 20 },
    { x: 480, y: 300, fs: 72, z: 40 },
    { x: 380, y: 420, fs: 92, z: 90 },
  ];
  const rib = buildWordRibbonPath(pts, { mvX: 320, mvY: 40, seed: 3, zScale: 1 });
  assert.ok(rib.d.startsWith('M '));
  assert.ok(rib.d.includes(' C '), 'ribbon path must use smooth cubic bezier curves');
  assert.equal(rib.wordFracs.length, 3);
  assert.ok(rib.wordFracs[0] > 0 && rib.wordFracs[1] > rib.wordFracs[0] && rib.wordFracs[2] > rib.wordFracs[1] && rib.wordFracs[2] < 1);
  assert.ok(rib.planeZ > 50, 'planeZ should align slightly in front of average word Z plane');
});

test('buildWordRibbonBundle produces 3 braided 3D curved strands with distinct depths and trailing lags', () => {
  assert.equal(buildWordRibbonBundle([]), null);
  const pts = [
    { x: 240, y: 310, fs: 76, z: 18 },
    { x: 460, y: 310, fs: 76, z: 34 },
    { x: 680, y: 310, fs: 84, z: 52 },
  ];
  const bundle = buildWordRibbonBundle(pts, { mvX: 280, mvY: -30, seed: 5, zScale: 1 });
  assert.equal(bundle.strands.length, 3);
  assert.equal(bundle.strands[0].role, 'primary');
  assert.equal(bundle.strands[0].lag, 0);
  assert.ok(bundle.strands[1].lag > 0 && bundle.strands[2].lag > bundle.strands[1].lag);
  // Distinct Z planes for genuine 3D depth separation
  assert.notEqual(bundle.strands[1].planeZ, bundle.strands[0].planeZ);
  assert.notEqual(bundle.strands[2].planeZ, bundle.strands[0].planeZ);
  for (const s of bundle.strands) {
    assert.ok(s.d.includes(' C '), `strand ${s.role} must use cubic Bezier curves`);
  }
});

test('computeRibbonWindow slides head cleanly and fades in/out without lingering', () => {
  const startW = computeRibbonWindow(0, 600);
  assert.equal(startW.opacity, 0);

  const midW = computeRibbonWindow(0.5, 600);
  assert.equal(midW.opacity, 1);
  assert.ok(midW.segLen >= 64 && midW.segLen <= 360);
  assert.ok(midW.dashOffset < startW.dashOffset);

  const endW = computeRibbonWindow(1.38, 600);
  assert.equal(endW.opacity, 0);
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

test('ribbon LUT, orthogonal vertical waves, waveScale, lenScale, and smooth progress behave stably', () => {
  const verticalPts = [
    { x: 400, y: 180, fs: 68, z: 0 },
    { x: 400, y: 340, fs: 68, z: 10 },
    { x: 400, y: 500, fs: 68, z: 20 },
  ];
  const flatRib = buildWordRibbonPath(verticalPts, { waveScale: 0, seed: 2 });
  const wavyRib = buildWordRibbonPath(verticalPts, { waveScale: 1.5, seed: 2 });
  assert.ok(Array.isArray(wavyRib.lut) && wavyRib.lut.length >= 20, 'ribbon exposes pre-sampled LUT');
  // Wave on vertical line must push along orthogonal X axis rather than shifting only Y
  assert.ok(Math.abs(wavyRib.knots[2].x - 400) > 1, 'vertical line wave shifts orthogonally along X');
  assert.ok(Math.abs(flatRib.knots[2].x - 400) < 0.01, 'zero waveScale aligns flat along line axis');

  const pt0 = evalRibbonPointAtFrac(wavyRib.lut, 0);
  const ptHalf = evalRibbonPointAtFrac(wavyRib.lut, 0.5);
  const ptEnd = evalRibbonPointAtFrac(wavyRib.lut, 1);
  assert.ok(ptHalf.y > pt0.y && ptEnd.y > ptHalf.y, 'LUT evaluation progresses monotonically along curve');

  const shortWin = computeRibbonWindow(0.5, 600, { lenScale: 0.5 });
  const longWin = computeRibbonWindow(0.5, 600, { lenScale: 1.5 });
  assert.ok(longWin.segLen > shortWin.segLen, 'lenScale proportionally scales sliding ribbon length');

  const spans = computeWordSpans(['One', 'two', 'three', 'four'], 10.0, 12.6);
  const fracs = [0.16, 0.38, 0.62, 0.85];
  let prevH = -1;
  for (let t = 9.7; t <= 13.0; t += 0.05) {
    const h = resolveRibbonHeadFrac(spans, fracs, t);
    assert.ok(h >= prevH - 1e-6, `ribbon head progresses monotonically (${h.toFixed(4)} >= ${prevH.toFixed(4)})`);
    prevH = h;
  }
  assert.ok(prevH > 1.0, 'ribbon glides cleanly past final word to exit fade');
});

test('computeWordSpans fits rapid sub-0.4s lines strictly inside [t0, t1]', () => {
  const spans = computeWordSpans(["It's", 'alright'], 184.49, 184.84);
  assert.equal(spans.length, 2);
  assert.ok(spans[0].t >= 184.49 && spans[0].tEnd > spans[0].t);
  assert.ok(spans[1].t >= spans[0].t && spans[1].t < 184.84);
  assert.ok(spans[1].tEnd <= 184.84, `expected last word end ${spans[1].tEnd} <= 184.84`);
});

test('shouldMergeAdjacentLrcLine preserves rapid vocal repeats while keeping bilingual merges', () => {
  // Rapid repeated chorus line 0.34s apart must NOT be dropped
  assert.equal(
    shouldMergeAdjacentLrcLine({ t: 184.49, text: "It's alright" }, { t: 184.84, text: "It's alright" }),
    false,
  );
  // Exact duplicate timestamp (< 0.08s) deduplicates
  assert.equal(
    shouldMergeAdjacentLrcLine({ t: 184.49, text: "It's alright" }, { t: 184.53, text: "It's alright" }),
    true,
  );
  // Explicit bilingual tag merges up to 0.42s
  assert.equal(
    shouldMergeAdjacentLrcLine({ t: 10.0, text: '君が好き' }, { t: 10.35, text: 'I like you', subKind: 'trans' }),
    true,
  );
  // Untagged bilingual line at identical timestamp merges, but rapid different lines 0.30s apart stay distinct
  assert.equal(
    shouldMergeAdjacentLrcLine({ t: 10.0, text: '君が好き' }, { t: 10.05, text: 'I like you' }),
    true,
  );
  assert.equal(
    shouldMergeAdjacentLrcLine({ t: 145.13, text: 'Shut it down' }, { t: 145.45, text: 'Start it up' }),
    false,
  );
});

test('pickChorusThemeIndex visits all pool themes on repeated lines instead of ping-ponging', () => {
  const visited = new Set();
  for (let rep = 0; rep < 10; rep++) {
    visited.add(pickChorusThemeIndex(3000600239, rep, 10));
  }
  assert.equal(visited.size, 10, 'coprime stepping must cover all 10 chorus themes');
});

test('analyzeLineCadence and resolveLyricCueState handle 5x consecutive rapid repeats cleanly', () => {
  const lines = [
    { t: 139.99, text: "It's alright" },
    { t: 140.68, text: "It's alright" },
    { t: 141.26, text: "It's alright" },
    { t: 141.99, text: "It's alright" },
    { t: 142.55, text: "It's alright" },
    { t: 143.33, text: "I'm okay with pretending" },
  ];
  for (let i = 0; i < 5; i++) {
    const c = analyzeLineCadence(lines, i);
    assert.equal(c.rapid, true);
    assert.equal(c.rapidRepeat, true);
    const cue = resolveLyricCueState(lines, i, lines[i].t + 0.1, true);
    assert.equal(cue.mode, 'next');
    assert.equal(cue.text, "I'm okay with pretending");
  }
  const after = analyzeLineCadence(lines, 5);
  assert.equal(after.rapidRepeat, false);
});

