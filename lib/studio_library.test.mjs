import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeTrackKey,
  addQueueItem,
  removeQueueItem,
  moveQueueItem,
  nextQueueIndex,
  upsertLibraryEntry,
  filterLibraryEntries,
  parseLibraryImport,
  computeAspectGuideRect,
} from './studio_library.mjs';

test('queue add, remove, and reorder maintain active index integrity', () => {
  let q = [];
  ({ queue: q } = addQueueItem(q, { ytId: 'P3bul7MAXtY', title: 'Spellcaster!', artist: 'SPARKLEWOLF RADIO' }));
  ({ queue: q } = addQueueItem(q, { ytId: '9UrT1iIihnI', title: 'CALL THE DOCTOR', artist: 'Dazegxd' }));
  ({ queue: q } = addQueueItem(q, { sourceType: 'local', title: 'Midnight Tape', artist: 'Local' }));
  assert.equal(q.length, 3);
  assert.equal(q[0].key, 'yt:P3bul7MAXtY');

  // Move active item (index 1) up to index 0
  const moved = moveQueueItem(q, 1, 1, -1);
  assert.equal(moved.activeIndex, 0);
  assert.equal(moved.queue[0].title, 'CALL THE DOCTOR');

  // Remove item before active index shifts active index down cleanly
  const removed = removeQueueItem(moved.queue, 2, 0);
  assert.equal(removed.queue.length, 2);
  assert.equal(removed.activeIndex, 1);
});

test('nextQueueIndex handles off, repeat-all, repeat-one, and shuffle cleanly', () => {
  assert.equal(nextQueueIndex({ length: 3, activeIndex: 0, repeatMode: 'off' }), 1);
  assert.equal(nextQueueIndex({ length: 3, activeIndex: 2, repeatMode: 'off' }), -1);
  assert.equal(nextQueueIndex({ length: 3, activeIndex: 2, repeatMode: 'all' }), 0);
  assert.equal(nextQueueIndex({ length: 3, activeIndex: 0, repeatMode: 'all', direction: -1 }), 2);
  assert.equal(nextQueueIndex({ length: 3, activeIndex: 1, repeatMode: 'one' }), 1);

  // Shuffle never picks the same index twice when length > 1
  const shuf = nextQueueIndex({ length: 4, activeIndex: 2, shuffle: true, rng: () => 0.55 });
  assert.notEqual(shuf, 2);
  assert.ok(shuf >= 0 && shuf < 4);
});

test('track library upserts by track key, filters by search, and imports JSON backups safely', () => {
  let lib = [];
  const first = upsertLibraryEntry(lib, {
    ytId: 'P3bul7MAXtY',
    title: 'Spellcaster!',
    artist: 'SPARKLEWOLF RADIO',
    dur: 186,
    lrc: '[00:01.00] First line\n[00:04.00] Second line',
    noLyricsStyle: 'vinyl',
    lightingRig: 'studio',
    savedAt: 1000,
  });
  assert.equal(first.updated, false);
  assert.equal(first.entry.lrcLines, 2);
  lib = first.library;

  // Upsert same YouTube ID updates in place instead of duplicating
  const second = upsertLibraryEntry(lib, {
    ytId: 'P3bul7MAXtY',
    title: 'Spellcaster! (Remaster)',
    artist: 'SPARKLEWOLF RADIO',
    dur: 186,
    lrc: '',
    noLyricsStyle: 'poster',
    savedAt: 2000,
  });
  assert.equal(second.updated, true);
  assert.equal(second.library.length, 1);
  assert.equal(second.library[0].noLyricsStyle, 'poster');

  const third = upsertLibraryEntry(second.library, {
    title: 'Night Drive',
    artist: 'Kavinsky',
    sourceType: 'local',
    savedAt: 3000,
  });
  assert.equal(third.library.length, 2);
  assert.equal(filterLibraryEntries(third.library, 'sparklewolf').length, 1);
  assert.equal(filterLibraryEntries(third.library, 'kavinsky')[0].title, 'Night Drive');

  const imported = parseLibraryImport(JSON.stringify({
    version: 1,
    tracks: [{ ytId: 'abc12345678', title: 'Imported Track', artist: 'Artist X', lrc: '[00:02.00] Hello' }],
  }), third.library);
  assert.equal(imported.ok, true);
  assert.equal(imported.importedCount, 1);
  assert.equal(imported.library.length, 3);
  assert.equal(makeTrackKey('A', 'B', ''), 'meta:a|b');
});

test('computeAspectGuideRect centers 16:9, 9:16, and 1:1 framing guides inside any stage', () => {
  const vertical = computeAspectGuideRect({ stageW: 1072, stageH: 900, aspect: '9:16' });
  assert.equal(vertical.active, true);
  assert.ok(Math.abs(vertical.w / vertical.h - 9 / 16) < 0.02);
  assert.ok(vertical.x > 0 && vertical.y > 0);
  assert.ok(vertical.x + vertical.w <= 1072 && vertical.y + vertical.h <= 900);

  const square = computeAspectGuideRect({ stageW: 1072, stageH: 900, aspect: '1:1' });
  assert.equal(square.w, square.h);

  const off = computeAspectGuideRect({ stageW: 1072, stageH: 900, aspect: 'off' });
  assert.equal(off.active, false);
});
