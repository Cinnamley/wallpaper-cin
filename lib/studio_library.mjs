/**
 * Pure Studio Queue, Track Library, and MV Aspect Guide logic.
 * Unit-tested via node:test and mirrored cleanly inside studio.html.
 */

export function makeTrackKey(title = '', artist = '', ytId = '') {
  const id = String(ytId || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(id)) return `yt:${id}`;
  const t = String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const a = String(artist || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `meta:${t}|${a}`;
}

export function createQueueItem(input = {}) {
  const ytId = String(input.ytId || '').trim();
  const sourceType = input.sourceType === 'local' ? 'local' : (ytId ? 'yt' : 'custom');
  const title = String(input.title || (ytId ? `YouTube (${ytId})` : 'Untitled Track')).trim();
  const artist = String(input.artist || '').trim();
  const dur = Math.max(0, Number(input.dur) || 0);
  return {
    uid: String(input.uid || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`),
    key: makeTrackKey(title, artist, ytId),
    sourceType,
    ytId,
    ytUrl: String(input.ytUrl || (ytId ? `https://music.youtube.com/watch?v=${ytId}` : '')).trim(),
    title,
    artist,
    dur,
    thumbUrl: String(input.thumbUrl || '').trim(),
    lrc: String(input.lrc || ''),
    nudge: Number.isFinite(Number(input.nudge)) ? Number(input.nudge) : 0,
    noLyricsStyle: String(input.noLyricsStyle || 'auto'),
    lightingRig: String(input.lightingRig || 'auto'),
    filmLook: String(input.filmLook || ''),
    camStyle: String(input.camStyle || ''),
  };
}

export function addQueueItem(queue = [], itemInput = {}) {
  const list = Array.isArray(queue) ? queue.slice() : [];
  const item = createQueueItem(itemInput);
  list.push(item);
  return { queue: list, added: item };
}

export function removeQueueItem(queue = [], activeIndex = -1, removeIndex = -1) {
  const list = Array.isArray(queue) ? queue.slice() : [];
  if (removeIndex < 0 || removeIndex >= list.length) {
    return { queue: list, activeIndex };
  }
  list.splice(removeIndex, 1);
  let nextActive = activeIndex;
  if (list.length === 0) {
    nextActive = -1;
  } else if (removeIndex < activeIndex) {
    nextActive = activeIndex - 1;
  } else if (removeIndex === activeIndex) {
    nextActive = Math.min(removeIndex, list.length - 1);
  }
  return { queue: list, activeIndex: nextActive };
}

export function moveQueueItem(queue = [], activeIndex = -1, fromIndex = -1, delta = 0) {
  const list = Array.isArray(queue) ? queue.slice() : [];
  const toIndex = fromIndex + delta;
  if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length || delta === 0) {
    return { queue: list, activeIndex };
  }
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  let nextActive = activeIndex;
  if (activeIndex === fromIndex) nextActive = toIndex;
  else if (fromIndex < activeIndex && toIndex >= activeIndex) nextActive = activeIndex - 1;
  else if (fromIndex > activeIndex && toIndex <= activeIndex) nextActive = activeIndex + 1;
  return { queue: list, activeIndex: nextActive };
}

export function nextQueueIndex({
  length = 0,
  activeIndex = -1,
  repeatMode = 'off',
  shuffle = false,
  direction = 1,
  rng = Math.random,
} = {}) {
  const n = Math.max(0, Math.floor(Number(length) || 0));
  if (n === 0) return -1;
  if (repeatMode === 'one' && activeIndex >= 0 && activeIndex < n && direction > 0) {
    return activeIndex;
  }
  if (shuffle && n > 1) {
    let pick = Math.floor(Math.max(0, Math.min(0.999999, Number(rng()) || 0)) * n);
    if (pick === activeIndex) pick = (pick + 1) % n;
    return pick;
  }
  const dir = direction < 0 ? -1 : 1;
  const cur = activeIndex < 0 ? (dir > 0 ? -1 : 0) : activeIndex;
  const next = cur + dir;
  if (next >= 0 && next < n) return next;
  if (repeatMode === 'all') return ((next % n) + n) % n;
  return -1;
}

export function upsertLibraryEntry(library = [], entryInput = {}) {
  const list = Array.isArray(library) ? library.slice() : [];
  const base = createQueueItem(entryInput);
  const now = Number(entryInput.savedAt) || Date.now();
  const lrcLines = base.lrc
    ? base.lrc.split(/\r?\n/).filter((l) => /^\s*\[\d{1,3}:\d{2}/.test(l)).length
    : 0;
  const record = {
    id: base.key,
    title: base.title,
    artist: base.artist,
    sourceType: base.sourceType,
    ytId: base.ytId,
    ytUrl: base.ytUrl,
    thumbUrl: base.thumbUrl,
    dur: base.dur,
    lrc: base.lrc,
    lrcLines,
    nudge: base.nudge,
    noLyricsStyle: base.noLyricsStyle,
    lightingRig: base.lightingRig,
    filmLook: base.filmLook,
    camStyle: base.camStyle,
    savedAt: now,
  };
  const existingIdx = list.findIndex((item) => item && item.id === record.id);
  if (existingIdx >= 0) {
    list.splice(existingIdx, 1);
  }
  list.unshift(record);
  return { library: list.slice(0, 120), entry: record, updated: existingIdx >= 0 };
}

export function filterLibraryEntries(library = [], query = '') {
  const arr = Array.isArray(library) ? library : [];
  const q = String(query || '').trim().toLowerCase();
  if (!q) return arr;
  return arr.filter((item) => {
    const hay = `${item.title || ''} ${item.artist || ''} ${item.ytId || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function parseLibraryImport(rawJson, existingLibrary = []) {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  const items = Array.isArray(parsed)
    ? parsed
    : (parsed && Array.isArray(parsed.tracks) ? parsed.tracks : null);
  if (!items) return { ok: false, importedCount: 0, library: existingLibrary };
  let lib = Array.isArray(existingLibrary) ? existingLibrary.slice() : [];
  let count = 0;
  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || (!raw.title && !raw.ytId)) continue;
    const res = upsertLibraryEntry(lib, raw);
    lib = res.library;
    count++;
  }
  return { ok: count > 0, importedCount: count, library: lib };
}

export function computeAspectGuideRect({ stageW = 1280, stageH = 720, aspect = 'off' } = {}) {
  const sw = Math.max(100, Number(stageW) || 1280);
  const sh = Math.max(100, Number(stageH) || 720);
  const ratios = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1 };
  const targetAR = ratios[aspect];
  if (!targetAR) return { active: false, x: 0, y: 0, w: sw, h: sh, aspect: 'off' };
  const stageAR = sw / sh;
  let w = sw;
  let h = sh;
  if (stageAR > targetAR) {
    h = Math.round(sh * 0.92);
    w = Math.round(h * targetAR);
  } else {
    w = Math.round(sw * 0.92);
    h = Math.round(w / targetAR);
  }
  const x = Math.round((sw - w) / 2);
  const y = Math.round((sh - h) / 2);
  return { active: true, x, y, w, h, aspect };
}
