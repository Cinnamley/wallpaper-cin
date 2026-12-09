import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectScript,
  kanaToRomaji,
  hangulToRomanized,
  autoRomanizeLine,
  parseTimedLrcLines,
  mergeSecondaryLrc,
  resolveSubtitleDisplay
} from './lyric_bilingual.mjs';

test('detectScript identifies ja, ko, zh, and latin accurately', () => {
  assert.equal(detectScript('ゆめのなかで'), 'ja');
  assert.equal(detectScript('キラキラ輝く'), 'ja');
  assert.equal(detectScript('밤하늘의 별처럼'), 'ko');
  assert.equal(detectScript('夜空中最亮的星'), 'zh');
  assert.equal(detectScript('Chạy theo ánh sao đêm'), 'latin');
});

test('kanaToRomaji handles digraphs, gemination, long vowels, and n-apostrophe', () => {
  assert.equal(kanaToRomaji('ゆめのなかで'), 'yumenonakade');
  assert.equal(kanaToRomaji('きゃ しゅ ちょ じゃ'), 'kya shu cho ja');
  assert.equal(kanaToRomaji('きって まっちゃ'), 'kitte matcha');
  assert.equal(kanaToRomaji('スターライト'), 'sutaaraito');
  assert.equal(kanaToRomaji('こんや'), "kon'ya");
});

test('hangulToRomanized decomposes Korean syllables with clean liaison', () => {
  assert.equal(hangulToRomanized('사랑해'), 'saranghae');
  assert.equal(hangulToRomanized('안녕'), 'annyeong');
  assert.equal(hangulToRomanized('밤하늘'), 'bamhaneul');
});

test('autoRomanizeLine converts pure Kana and Hangul, skips mixed Kanji and Latin', () => {
  assert.equal(autoRomanizeLine('よるにかける'), 'yorunikakeru');
  assert.equal(autoRomanizeLine('사랑해'), 'saranghae');
  assert.equal(autoRomanizeLine('夜に駆ける'), '');
  assert.equal(autoRomanizeLine('Hello world'), '');
});

test('mergeSecondaryLrc aligns translation and romalrc lines within tolerance', () => {
  const base = [
    { t: 10.0, text: '夜に駆ける' },
    { t: 14.5, text: '騒がしい日々に笑えない君に' }
  ];
  const transLrc = '[00:10.12] Chạy vào màn đêm\n[00:14.40] Gửi em người chẳng thể cười giữa ngày ồn ã';
  const romaLrc = '[00:10.05] Yoru ni kakeru\n[00:14.55] Sawagashii hibi ni waraenai kimi ni';

  const withTrans = mergeSecondaryLrc(base, transLrc, 'trans');
  const merged = mergeSecondaryLrc(withTrans, romaLrc, 'roma');

  assert.equal(merged[0].trans, 'Chạy vào màn đêm');
  assert.equal(merged[0].roma, 'Yoru ni kakeru');
  assert.equal(merged[1].trans, 'Gửi em người chẳng thể cười giữa ngày ồn ã');
  assert.equal(merged[1].roma, 'Sawagashii hibi ni waraenai kimi ni');
  // Original array untouched
  assert.equal(base[0].trans, undefined);
});

test('resolveSubtitleDisplay respects auto, roma, trans, both, off and avoids duplication', () => {
  const sample = { text: '사랑해', roma: '', trans: 'Anh yêu em' };
  assert.deepEqual(resolveSubtitleDisplay({ ...sample, subMode: 'auto' }), { roma: '', trans: 'Anh yêu em' });
  assert.deepEqual(resolveSubtitleDisplay({ ...sample, subMode: 'both' }), { roma: 'saranghae', trans: 'Anh yêu em' });
  assert.deepEqual(resolveSubtitleDisplay({ ...sample, subMode: 'roma' }), { roma: 'saranghae', trans: '' });
  assert.deepEqual(resolveSubtitleDisplay({ ...sample, subMode: 'trans' }), { roma: '', trans: 'Anh yêu em' });
  assert.deepEqual(resolveSubtitleDisplay({ ...sample, subMode: 'off' }), { roma: '', trans: '' });

  // When no translation exists, auto falls back to offline romanization
  assert.deepEqual(resolveSubtitleDisplay({ text: '사랑해', subMode: 'auto' }), { roma: 'saranghae', trans: '' });

  // Never duplicates identical main text
  assert.deepEqual(resolveSubtitleDisplay({ text: 'Hello!', trans: 'hello', subMode: 'both' }), { roma: '', trans: '' });
});

test('parseTimedLrcLines parses multi-timestamp lines and strips word tags', () => {
  const parsed = parseTimedLrcLines('[00:05.50][00:25.50] <00:05.50>Hello <00:06.00>world');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].t, 5.5);
  assert.equal(parsed[1].t, 25.5);
  assert.equal(parsed[0].text, 'Hello world');
});
