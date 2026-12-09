import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEOM_KINDS,
  AMBIENT_KINDS,
  STREAK_AMBIENT_KINDS,
  GEOM_SVG_CATALOG,
  buildStreakDecoSvg,
  matchSingleWordKind,
  matchLineSemantics,
  planLineGeometry,
  resolveStickerSlot,
  computeGeomSizePx
} from './geom_deco.mjs';

test('GEOM_SVG_CATALOG defines crisp SVG paths for all 16 semantic kinds', () => {
  assert.equal(GEOM_KINDS.length, 16);
  for (const kind of GEOM_KINDS) {
    assert.equal(typeof GEOM_SVG_CATALOG[kind], 'string', `missing SVG for ${kind}`);
    assert.ok(GEOM_SVG_CATALOG[kind].length > 40, `SVG markup too short for ${kind}`);
  }
});

test('matchSingleWordKind recognizes English, Vietnamese, Japanese, and Korean triggers accurately', () => {
  // English
  assert.equal(matchSingleWordKind('star'), 'star');
  assert.equal(matchSingleWordKind('Starlight!'), 'star');
  assert.equal(matchSingleWordKind('moonlight,'), 'moon');
  assert.equal(matchSingleWordKind('heartbeat'), 'heart');
  assert.equal(matchSingleWordKind('lightning'), 'lightning');
  assert.equal(matchSingleWordKind('wings'), 'wing');
  assert.equal(matchSingleWordKind('crown'), 'crown');
  assert.equal(matchSingleWordKind('infinity'), 'infinity');

  // False-positive guard on English substrings
  assert.equal(matchSingleWordKind('start'), null);
  assert.equal(matchSingleWordKind('started'), null);
  assert.equal(matchSingleWordKind('stare'), null);
  assert.equal(matchSingleWordKind('mustard'), null);
  assert.equal(matchSingleWordKind('earth'), null);

  // Vietnamese single words + "sao" interrogative guard
  assert.equal(matchSingleWordKind('trăng'), 'moon');
  assert.equal(matchSingleWordKind('lửa'), 'fire');
  assert.equal(matchSingleWordKind('mưa'), 'rain');
  assert.equal(matchSingleWordKind('sao', 'ngàn'), 'star');
  assert.equal(matchSingleWordKind('sao', 'tại'), null);
  assert.equal(matchSingleWordKind('sao', 'làm'), null);

  // Japanese (Kanji, Kana, Romaji)
  assert.equal(matchSingleWordKind('星'), 'star');
  assert.equal(matchSingleWordKind('星空'), 'star');
  assert.equal(matchSingleWordKind('hoshi'), 'star');
  assert.equal(matchSingleWordKind('月明かり'), 'moon');
  assert.equal(matchSingleWordKind('心'), 'heart');
  assert.equal(matchSingleWordKind('桜'), 'flower');
  assert.equal(matchSingleWordKind('夢'), 'eye');

  // Korean (Hangul & Romaji)
  assert.equal(matchSingleWordKind('별빛'), 'star');
  assert.equal(matchSingleWordKind('byeol'), 'star');
  assert.equal(matchSingleWordKind('사랑해'), 'heart');
  assert.equal(matchSingleWordKind('날개'), 'wing');
  assert.equal(matchSingleWordKind('시간'), 'time');
});

test('matchLineSemantics detects 2-word Vietnamese compounds with or without diacritics', () => {
  const m1 = matchLineSemantics(['Dưới', 'ánh', 'sao', 'và', 'mặt', 'trời']);
  assert.deepEqual(
    m1.map(x => [x.wordIdx, x.kind, x.compound]),
    [[2, 'star', true], [5, 'sun', true]]
  );

  // Diacritic-folded Vietnamese input
  const m2 = matchLineSemantics(['nhin', 'len', 'anh', 'sao', 'giua', 'bau', 'troi']);
  assert.deepEqual(
    m2.map(x => [x.wordIdx, x.kind]),
    [[3, 'star'], [6, 'orbit']]
  );

  // Interrogative "tại sao" must NOT trigger a star
  const m3 = matchLineSemantics(['Tại', 'sao', 'em', 'đi']);
  assert.equal(m3.length, 0);
});

test('planLineGeometry enforces density caps and reserves non-overlapping slots for Sticker coexistence', () => {
  const words = ['Star', 'moon', 'heart', 'lightning', 'crown'];
  const subtle = planLineGeometry({ words, seedStr: 'line-1', density: 'subtle', ambient: true, isChorus: false });
  const balanced = planLineGeometry({ words, seedStr: 'line-1', density: 'balanced', ambient: true, isChorus: true });
  const rich = planLineGeometry({ words, seedStr: 'line-1', density: 'rich', ambient: true, isChorus: true });

  assert.equal(subtle.wordGlyphs.length, 1);
  assert.equal(subtle.ambientDecos.length, 0);
  assert.equal(balanced.wordGlyphs.length, 2);
  assert.ok(balanced.ambientDecos.length <= 1);
  assert.equal(rich.wordGlyphs.length, 3);
  assert.ok(rich.ambientDecos.length >= 1 && rich.ambientDecos.length <= 2);

  // Ambient toggle off yields zero ambient line decos while preserving semantic word glyphs
  const noAmbient = planLineGeometry({ words, seedStr: 'line-1', density: 'rich', ambient: false, isChorus: true });
  assert.equal(noAmbient.wordGlyphs.length, 3);
  assert.equal(noAmbient.ambientDecos.length, 0);

  // Sticker slot resolution avoids collisions with geometric glyph slots
  const first = balanced.wordGlyphs[0];
  const resolved = resolveStickerSlot({
    wordIdx: first.wordIdx,
    anchor: first.anchor,
    wordCount: words.length,
    takenSlots: balanced.takenSlots,
    takenWords: balanced.takenWords
  });
  assert.notEqual(`${resolved.wordIdx}:${resolved.anchor}`, `${first.wordIdx}:${first.anchor}`);
});

test('computeGeomSizePx scales proportionally from 1080p PC to 390x844 mobile and 390x371 Studio', () => {
  const pc = computeGeomSizePx({ fontSize: 112, sceneW: 1920, sceneH: 1080, sizeMul: 1 });
  const mob = computeGeomSizePx({ fontSize: 54, sceneW: 390, sceneH: 844, sizeMul: 1 });
  const studio = computeGeomSizePx({ fontSize: 42, sceneW: 390, sceneH: 371, sizeMul: 1 });

  assert.ok(pc >= 36 && pc <= 76, `PC size out of range: ${pc}`);
  assert.ok(mob >= 16 && mob <= 34, `Mobile size out of range: ${mob}`);
  assert.ok(studio >= 14 && studio <= 30, `Studio size out of range: ${studio}`);
  assert.ok(mob < pc, 'Mobile glyph should scale cleanly below desktop');
});

test('curved light-streak ambient decos are registered and render layered cubic Bezier SVGs', () => {
  assert.deepEqual(STREAK_AMBIENT_KINDS, ['ribbonArc', 'twinSweep', 'cometOrbit']);
  for (const kind of STREAK_AMBIENT_KINDS) {
    assert.ok(AMBIENT_KINDS.includes(kind), `${kind} should be in AMBIENT_KINDS`);
    const left = buildStreakDecoSvg(kind, -1);
    const right = buildStreakDecoSvg(kind, 1);
    assert.ok(left.viewBox.startsWith('0 0 '));
    assert.ok(left.markup.includes(' C '), `${kind} should use cubic Bezier curves`);
    assert.ok(left.markup.includes('streak-deco-core'), `${kind} should include luminous core stroke`);
    assert.notEqual(left.markup, right.markup, `${kind} should mirror direction cleanly by side`);
  }

  // Across a 20-line lyric sequence, luminous light-streak decos appear frequently
  let streakCount = 0;
  for (let i = 0; i < 20; i++) {
    const plan = planLineGeometry({
      words: ['Quiet', 'echoes', 'glide', 'across', 'light'],
      seedStr: `streak-line-${i}`,
      density: 'balanced',
      ambient: true,
      isChorus: i % 2 === 0,
    });
    if (plan.ambientDecos.some((d) => STREAK_AMBIENT_KINDS.includes(d.kind))) streakCount++;
  }
  assert.ok(streakCount >= 5, `Expected frequent light-streak decos across 20 lines, got ${streakCount}`);
});
