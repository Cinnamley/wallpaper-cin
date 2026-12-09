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
 * Build a smooth Catmull-Rom -> Cubic Bézier curved ribbon path threading across
 * word centers in the 3D text plane, entering along the line's real motion vector
 * (mvX, mvY) so the curved streak harmonizes naturally with 3D text movement.
 */
export function buildWordRibbonPath(wordPoints, opts = {}) {
  const pts = Array.isArray(wordPoints)
    ? wordPoints.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
    : [];
  if (!pts.length) return null;

  const first = pts[0];
  const last = pts[pts.length - 1];
  const fs0 = Math.max(18, Number.isFinite(first.fs) ? first.fs : 56);
  const fsLast = Math.max(18, Number.isFinite(last.fs) ? last.fs : fs0);
  const mvX = Number.isFinite(opts.mvX) ? opts.mvX : 0;
  const mvY = Number.isFinite(opts.mvY) ? opts.mvY : 0;
  const mvDist = Math.hypot(mvX, mvY);
  const sign = (Number(opts.seed) || 0) % 2 === 0 ? 1 : -1;

  // Lead-in knot aligned with the actual 3D text entrance trajectory
  const leadInLen = Math.max(56, Math.min(155, fs0 * 1.45));
  let inX;
  let inY;
  if (mvDist >= 12) {
    const ux = mvX / mvDist;
    const uy = mvY / mvDist;
    // Slight orthogonal editorial bow so even pure horizontal entries curve gracefully
    const bow = Math.min(26, fs0 * 0.34) * sign;
    inX = first.x - ux * leadInLen - uy * bow;
    inY = first.y - uy * leadInLen + ux * bow;
  } else {
    inX = first.x - leadInLen;
    inY = first.y + Math.min(24, fs0 * 0.28) * sign;
  }

  // Subtle organic wave offsets through each word so horizontal phrases get a clean S-arc
  const wordKnots = pts.map((p, idx) => {
    const fs = Math.max(18, Number.isFinite(p.fs) ? p.fs : fs0);
    const wave = pts.length > 1
      ? Math.sin((idx / Math.max(1, pts.length - 1)) * Math.PI * 1.35 + (sign > 0 ? 0.3 : 1.9)) * Math.min(18, fs * 0.16)
      : -Math.min(14, fs * 0.14) * sign;
    return { x: p.x, y: p.y + wave };
  });

  // Lead-out knot continuing smoothly along outgoing tangent
  const leadOutLen = Math.max(48, Math.min(130, fsLast * 1.25));
  let outX;
  let outY;
  if (wordKnots.length >= 2) {
    const prev = wordKnots[wordKnots.length - 2];
    const cur = wordKnots[wordKnots.length - 1];
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    outX = cur.x + (dx / d) * leadOutLen;
    outY = cur.y + (dy / d) * leadOutLen - Math.min(18, fsLast * 0.22) * sign;
  } else {
    const dx = first.x - inX;
    const dy = first.y - inY;
    const d = Math.hypot(dx, dy) || 1;
    outX = first.x + (dx / d) * leadOutLen;
    outY = first.y + (dy / d) * leadOutLen - Math.min(18, fsLast * 0.22) * sign;
  }

  const knots = [{ x: inX, y: inY }, ...wordKnots, { x: outX, y: outY }];

  // Catmull-Rom to smooth Cubic Bézier segments (tension = 0.28 for sleek, non-looping curves)
  const tau = 0.28;
  let dStr = `M ${knots[0].x.toFixed(1)} ${knots[0].y.toFixed(1)}`;
  const cumLen = [0];
  for (let i = 0; i < knots.length - 1; i++) {
    const p0 = knots[Math.max(0, i - 1)];
    const p1 = knots[i];
    const p2 = knots[i + 1];
    const p3 = knots[Math.min(knots.length - 1, i + 2)];

    const c1x = p1.x + (p2.x - p0.x) * tau;
    const c1y = p1.y + (p2.y - p0.y) * tau;
    const c2x = p2.x - (p3.x - p1.x) * tau;
    const c2y = p2.y - (p3.y - p1.y) * tau;

    dStr += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    cumLen.push(cumLen[cumLen.length - 1] + segLen);
  }

  const totalChord = Math.max(1, cumLen[cumLen.length - 1]);
  // Word indices sit at knots 1 .. pts.length
  const wordFracs = pts.map((_, idx) => +(cumLen[idx + 1] / totalChord).toFixed(4));
  const avgZ = pts.reduce((acc, p) => acc + (Number.isFinite(p.z) ? p.z : 0), 0) / pts.length;
  const zScale = Number.isFinite(opts.zScale) ? opts.zScale : 1;

  return {
    d: dStr,
    knots,
    wordFracs,
    approxLength: Math.round(totalChord),
    planeZ: Math.round(avgZ + 12 * zScale),
  };
}

/**
 * Build a multi-strand 3D curved light-ribbon bundle (primary bold crest + 2
 * harmonizing companion ribbons weaving at distinct Z depths and subtle lag)
 * so the luminous motion feels lush, dimensional, and synchronized with 3D text.
 */
export function buildWordRibbonBundle(wordPoints, opts = {}) {
  const primary = buildWordRibbonPath(wordPoints, opts);
  if (!primary) return null;

  const pts = wordPoints.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  const fs0 = Math.max(18, Number.isFinite(pts[0]?.fs) ? pts[0].fs : 56);
  const seed = Number(opts.seed) || 0;
  const sign = seed % 2 === 0 ? 1 : -1;
  const zScale = Number.isFinite(opts.zScale) ? opts.zScale : 1;
  const strandCount = Math.max(1, Math.min(3, Number(opts.strandCount) || 3));

  const strands = [{
    role: 'primary',
    d: primary.d,
    knots: primary.knots,
    wordFracs: primary.wordFracs,
    approxLength: primary.approxLength,
    planeZ: primary.planeZ,
    lag: 0,
    widthScale: 1,
    opacityScale: 1,
  }];

  const companionSpecs = [
    {
      role: 'companion-a',
      ampMul: 0.38 * sign,
      phase: 0.85,
      zDelta: -22 * zScale,
      lag: 0.085,
      widthScale: 0.68,
      opacityScale: 0.78,
      seedOffset: 1,
    },
    {
      role: 'companion-b',
      ampMul: -0.44 * sign,
      phase: 2.15,
      zDelta: 18 * zScale,
      lag: 0.165,
      widthScale: 0.48,
      opacityScale: 0.66,
      seedOffset: 2,
    },
  ];

  for (let s = 0; s < strandCount - 1; s++) {
    const spec = companionSpecs[s];
    const shiftedPts = pts.map((p, idx) => {
      const fs = Math.max(18, Number.isFinite(p.fs) ? p.fs : fs0);
      const t = pts.length > 1 ? idx / (pts.length - 1) : 0.5;
      const spread = Math.max(16, Math.min(46, fs * 0.44));
      const dy = Math.sin(t * Math.PI * 1.6 + spec.phase) * spread * spec.ampMul + (spec.ampMul > 0 ? -spread * 0.34 : spread * 0.34);
      const dx = (s === 0 ? -10 : 12) * sign;
      return {
        x: p.x + dx,
        y: p.y + dy,
        fs,
        z: (Number.isFinite(p.z) ? p.z : 0) + spec.zDelta,
      };
    });
    const rib = buildWordRibbonPath(shiftedPts, {
      ...opts,
      seed: seed + spec.seedOffset,
      mvX: (Number.isFinite(opts.mvX) ? opts.mvX : 0) * (s === 0 ? 1.08 : 0.92),
      mvY: (Number.isFinite(opts.mvY) ? opts.mvY : 0) + (s === 0 ? -18 : 22) * sign,
    });
    if (rib) {
      strands.push({
        role: spec.role,
        d: rib.d,
        knots: rib.knots,
        wordFracs: rib.wordFracs,
        approxLength: rib.approxLength,
        planeZ: Math.round(primary.planeZ + spec.zDelta),
        lag: spec.lag,
        widthScale: spec.widthScale,
        opacityScale: spec.opacityScale,
      });
    }
  }

  return {
    primary,
    strands,
    wordFracs: primary.wordFracs,
    planeZ: primary.planeZ,
  };
}

/**
 * Compute sliding stroke-dasharray, stroke-dashoffset, and luminous opacity
 * for a gliding curved light-ribbon so a bold sweeping arc glides across words
 * and dissolves cleanly past the final syllable.
 */
export function computeRibbonWindow(headFrac, totalLen, opts = {}) {
  const len = Math.max(1, Number.isFinite(totalLen) ? totalLen : 1);
  const h = Math.max(0, Math.min(1.42, Number.isFinite(headFrac) ? headFrac : 0));
  const maxSeg = Number.isFinite(opts.maxSegLen) ? opts.maxSegLen : 360;
  const segRatio = Number.isFinite(opts.segRatio) ? opts.segRatio : 0.44;
  const segLen = Math.max(64, Math.min(len * segRatio, maxSeg));
  const headDist = h * len;
  // In SVG stroke-dashoffset: offset = segLen - headDist places the leading edge right at headDist
  const dashOffset = +(segLen - headDist).toFixed(2);
  const dashArray = `${segLen.toFixed(1)} ${(len * 2 + segLen).toFixed(1)}`;

  // Smooth fade-in on arrival and graceful dissolve as head exits past 1.0
  const fadeIn = Math.min(1, h / 0.08);
  const fadeOut = h <= 0.98 ? 1 : Math.max(0, 1 - (h - 0.98) / 0.36);
  const opacity = +(fadeIn * fadeOut).toFixed(3);

  return {
    segLen: +segLen.toFixed(1),
    dashArray,
    dashOffset,
    opacity,
  };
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
