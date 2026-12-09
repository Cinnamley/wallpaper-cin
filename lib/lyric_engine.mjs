/**
 * Pure lyric timing, 3D motion-trail / word-glide geometry, upcoming cue /
 * vocal countdown, and LRC cleanup helpers. Mirrored inline inside index.html
 * for standalone Wallpaper Engine compatibility and imported by Studio & tests.
 */

export const LYRIC_STYLE_IDS = Object.freeze(['trail', 'focus', 'glow', 'type']);

export function normalizeLyricStyle(raw) {
  const k = String(raw || 'trail').trim().toLowerCase();
  if (k === 'karaoke') return 'trail';
  return LYRIC_STYLE_IDS.includes(k) ? k : 'trail';
}

const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/;
const STRONG_PUNCT_RE = /[.!?。！？…]$/;
const SOFT_PUNCT_RE = /[,;:—–、，；：]$/;

/**
 * Estimate vocal weight for a word token so karaoke sweeps naturally across
 * multi-syllable words, CJK characters, and punctuation pauses.
 */
export function estimateWordWeight(word) {
  const raw = String(word || '').trim();
  if (!raw) return 1.5;
  const clean = raw.replace(/[^\p{L}\p{N}]/gu, '');
  let base = 0;
  for (const ch of clean) {
    base += CJK_CHAR_RE.test(ch) ? 2.1 : 0.92;
  }
  base = Math.max(1.8, base + 1.15);
  if (STRONG_PUNCT_RE.test(raw)) base += 1.6;
  else if (SOFT_PUNCT_RE.test(raw)) base += 0.9;
  return base;
}

/**
 * Compute per-word { t, tEnd } spans for a lyric line.
 * - Uses explicit enhanced-LRC word timestamps when provided and aligned.
 * - Otherwise distributes across the vocal portion of [t0, t1] using syllable/punctuation weights.
 */
export function computeWordSpans(words, t0, t1, explicitWt = null) {
  const list = Array.isArray(words) ? words : [];
  const n = list.length;
  if (!n) return [];
  const start = Number.isFinite(t0) ? t0 : 0;
  const lineDur = Math.max(0.45, (Number.isFinite(t1) && t1 > start ? t1 - start : Math.min(5.2, n * 0.45 + 0.8)));
  const maxEnd = start + Math.min(lineDur * 0.94, Math.max(0.55, lineDur - 0.08));

  if (Array.isArray(explicitWt) && explicitWt.length === n) {
    return list.map((_, i) => {
      const s = Number.isFinite(explicitWt[i]) ? explicitWt[i] : start;
      const nextT = i + 1 < n && Number.isFinite(explicitWt[i + 1]) ? explicitWt[i + 1] : null;
      const estDur = Math.min(1.15, Math.max(0.18, estimateWordWeight(list[i]) * 0.095));
      const e = nextT != null && nextT > s + 0.05
        ? Math.min(nextT, s + Math.max(estDur * 1.45, 0.45))
        : Math.min(Math.max(s + 0.16, maxEnd), s + estDur);
      return { t: s, tEnd: Math.max(s + 0.08, e) };
    });
  }

  const weights = list.map(estimateWordWeight);
  const totalW = weights.reduce((a, b) => a + b, 0) || n;
  const vocalSpan = Math.min(lineDur * 0.84, Math.max(0.42, n * 0.44 + 0.35));

  let acc = 0;
  return weights.map((w, i) => {
    const s = start + (vocalSpan * acc) / totalW;
    acc += w;
    const rawEnd = start + (vocalSpan * acc) / totalW;
    const e = i === n - 1 ? Math.min(maxEnd, Math.max(rawEnd, s + 0.16)) : Math.max(s + 0.09, rawEnd);
    return { t: s, tEnd: e };
  });
}

/**
 * Compute subtle, velocity-coupled 3D slipstream echoes that stay on the exact
 * 3D tilt plane (rotateX/rotateY) of a moving text unit while receding slightly
 * in Z depth. Returns at most 2 restrained echoes so text stays clean and readable.
 */
export function computeMotionTrailEchoes(mvX, mvY, baseZ = 0, rx = 0, ry = 0, opts = {}) {
  if (opts && opts.lowPower) return [];
  const dx = Number.isFinite(mvX) ? mvX : 0;
  const dy = Number.isFinite(mvY) ? mvY : 0;
  const dist = Math.hypot(dx, dy);
  const zScale = Number.isFinite(opts?.zScale) ? opts.zScale : 1;
  const fast = Number.isFinite(opts?.fast) ? Math.max(0.45, Math.min(1.4, opts.fast)) : 1;
  const carried = !!(opts && opts.carried);
  const count = Math.max(0, Math.min(2, opts?.count ?? 2));
  if (!count) return [];

  // Even subtle Z-plane entries get a gentle slipstream; large slams are capped so trails never clutter
  const minDist = carried ? 10 : 14;
  const hasXY = dist >= minDist;
  const clampedDist = hasXY ? Math.min(dist, 92) : 0;
  const ux = hasXY ? dx / dist : 0;
  const uy = hasXY ? dy / dist : 0;
  const baseDur = Math.round((carried ? 440 : 380) * fast);
  const bZ = Number.isFinite(baseZ) ? baseZ : 0;
  const bRx = Number.isFinite(rx) ? rx : 0;
  const bRy = Number.isFinite(ry) ? ry : 0;

  const echoes = [];
  for (let k = 0; k < count; k++) {
    const frac = k === 0 ? 0.34 : 0.68;
    const zBack = Math.round(((k + 1) * (hasXY ? 14 : 20)) * zScale);
    echoes.push({
      fromDx: +(-ux * clampedDist * frac).toFixed(1),
      fromDy: +(-uy * clampedDist * frac).toFixed(1),
      zFrom: Math.round(bZ - zBack - (hasXY ? 0 : 12 * zScale)),
      zTo: Math.round(bZ - zBack * 0.35),
      rx: +bRx.toFixed(2),
      ry: +bRy.toFixed(2),
      opacity: k === 0 ? 0.24 : 0.11,
      blurPx: k === 0 ? 1.3 : 2.6,
      delayMs: k === 0 ? 22 : 56,
      durMs: Math.round(baseDur * (k === 0 ? 0.92 : 1.08)),
    });
  }
  return echoes;
}

/**
 * Compute a restrained, bounded 3D glide vector for a word's slipstream wake
 * as the singing beat moves from the previous word to the current word.
 */
export function computeWordGlideVector(prevRect, curRect, rtl = false) {
  const dz = -10;
  if (
    prevRect && curRect &&
    Number.isFinite(prevRect.left) && Number.isFinite(curRect.left) &&
    Number.isFinite(prevRect.top) && Number.isFinite(curRect.top)
  ) {
    const px = prevRect.left + (prevRect.width || 0) * 0.5;
    const py = prevRect.top + (prevRect.height || 0) * 0.5;
    const cx = curRect.left + (curRect.width || 0) * 0.5;
    const cy = curRect.top + (curRect.height || 0) * 0.5;
    const rawDx = px - cx;
    const rawDy = py - cy;
    const mag = Math.hypot(rawDx, rawDy);
    if (mag >= 4) {
      // Scale gently so nearby words glide softly and distant wraps never streak across the stage
      const capped = Math.min(20, Math.max(7, mag * 0.18));
      const dx = (rawDx / mag) * capped;
      const dy = Math.max(-9, Math.min(9, (rawDy / mag) * capped * 0.65));
      return { dx: +dx.toFixed(1), dy: +dy.toFixed(1), dz };
    }
  }
  return { dx: rtl ? 12 : -12, dy: 0, dz };
}

/**
 * Determine what the bottom editorial lyric cue should display:
 * - 'countdown': during an instrumental gap / intro, within 3.6s before next sung line (shows 3 editorial lead-in bars + upcoming line)
 * - 'next': while singing a line, previews the upcoming non-empty line cleanly
 * - 'hidden': when disabled, no upcoming line, or far inside a long instrumental section
 */
export function resolveLyricCueState(lines, idx, pos, enabled = true) {
  if (!enabled || !Array.isArray(lines) || !lines.length || !Number.isFinite(pos)) {
    return { mode: 'hidden', text: '', untilSec: 0, barsLit: 0, progress: 0 };
  }

  const cur = idx >= 0 && idx < lines.length ? lines[idx] : null;
  const inGap = !cur || !String(cur.text || '').trim();

  // Find next non-empty lyric line strictly after current index (or at/after pos when idx < 0)
  let nextLine = null;
  const startScan = idx >= 0 ? idx + 1 : 0;
  for (let i = startScan; i < lines.length; i++) {
    const cand = lines[i];
    if (!cand || !String(cand.text || '').trim()) continue;
    if (idx < 0 && cand.t < pos - 0.05) continue;
    nextLine = cand;
    break;
  }

  if (!nextLine) {
    return { mode: 'hidden', text: '', untilSec: 0, barsLit: 0, progress: 0 };
  }

  const untilSec = Math.max(0, nextLine.t - pos);

  if (inGap) {
    // Show vocal lead-in countdown in the final 3.6 seconds before vocals begin
    const windowSec = 3.6;
    if (untilSec > windowSec || untilSec < 0.04) {
      return { mode: 'hidden', text: '', untilSec, barsLit: 0, progress: 0 };
    }
    const progress = Math.max(0, Math.min(1, 1 - untilSec / windowSec));
    const barsLit = untilSec <= 0.95 ? 3 : untilSec <= 1.95 ? 2 : 1;
    return {
      mode: 'countdown',
      text: String(nextLine.text).trim(),
      untilSec: +untilSec.toFixed(2),
      barsLit,
      progress: +progress.toFixed(3),
    };
  }

  // While singing: don't clutter very distant future lines (> 7.5s away) — those are instrumental gaps
  if (untilSec > 7.5) {
    return { mode: 'hidden', text: '', untilSec, barsLit: 0, progress: 0 };
  }

  // Avoid echoing identical adjacent lines unless imminent (< 1.4s)
  const curNorm = String(cur.text || '').trim().toLowerCase();
  const nextNorm = String(nextLine.text || '').trim().toLowerCase();
  if (curNorm === nextNorm && untilSec > 1.4) {
    return { mode: 'hidden', text: '', untilSec, barsLit: 0, progress: 0 };
  }

  return {
    mode: 'next',
    text: String(nextLine.text).trim(),
    untilSec: +untilSec.toFixed(2),
    barsLit: 0,
    progress: 0,
  };
}

const CREDIT_LINE_RE = /^(作词|作曲|编曲|制作|监制|混音|母带|和声|吉他|贝斯|鼓|录音|弦乐|出品|发行|producer|produced by|composer|composed by|lyricist|lyrics by|lyrics|written by|arrange|arranged by|mix|mixed by|master)[^:：]{0,14}[:：]/i;
const META_TAG_RE = /^\[(ti|ar|al|by|offset|length|re|ve):/i;
const TS_MATCH_RE = /\[(\d+):(\d+)(?:[.:,](\d+))?\]/g;

export function formatLrcStamp(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const whole = Math.floor(rem);
  const cs = Math.min(99, Math.round((rem - whole) * 100));
  return `[${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(cs).padStart(2, '0')}]`;
}

/**
 * Clean, sort, deduplicate, and normalize LRC text for Studio editing:
 * - Preserves metadata tags ([ti:], [ar:], [al:]) at top
 * - Strips stray credit/watermark lines
 * - Expands multi-timestamp lines and sorts chronologically
 * - Normalizes timestamps to [mm:ss.xx] while keeping enhanced <mm:ss.xx> word tags intact
 */
export function cleanAndNormalizeLrc(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const meta = [];
  const entries = [];
  let removedCredits = 0;

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (META_TAG_RE.test(trimmed)) {
      meta.push(trimmed);
      continue;
    }
    const tags = [...trimmed.matchAll(TS_MATCH_RE)];
    if (!tags.length) continue;

    const body = trimmed.replace(/\[[^\]]*\]/g, '').trim();
    const plainBody = body.replace(/<\d+:\d+(?:[.:,]\d+)?>/g, '').trim();
    if (plainBody && CREDIT_LINE_RE.test(plainBody)) {
      removedCredits++;
      continue;
    }

    for (const m of tags) {
      const frac = m[3] ? Number('0.' + m[3]) : 0;
      const t = Number(m[1]) * 60 + Number(m[2]) + frac;
      entries.push({ t, body });
    }
  }

  entries.sort((a, b) => a.t - b.t);

  // Deduplicate exact identical timestamp+text rows and consecutive empty markers
  const deduped = [];
  for (const e of entries) {
    const prev = deduped[deduped.length - 1];
    if (prev) {
      if (!e.body && !prev.body) continue;
      if (Math.abs(e.t - prev.t) < 0.015 && e.body === prev.body) continue;
    }
    deduped.push(e);
  }

  const outLines = [
    ...meta,
    ...deduped.map((e) => `${formatLrcStamp(e.t)}${e.body ? ' ' + e.body : ''}`),
  ];

  return {
    text: outLines.join('\n'),
    lineCount: deduped.filter((e) => !!e.body).length,
    removedCredits,
  };
}
