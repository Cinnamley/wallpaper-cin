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
  const hasEnd = Number.isFinite(t1) && t1 > start;
  const lineDur = hasEnd
    ? Math.max(0.22, t1 - start)
    : Math.max(0.45, Math.min(5.2, n * 0.45 + 0.8));
  const maxEnd = start + Math.min(lineDur * 0.94, Math.max(lineDur * 0.72, lineDur - 0.06));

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
  const minVocal = Math.min(0.42, lineDur * 0.82);
  const vocalSpan = Math.min(lineDur * 0.84, Math.max(minVocal, n * 0.44 + 0.35));

  let acc = 0;
  return weights.map((w, i) => {
    const s = start + (vocalSpan * acc) / totalW;
    acc += w;
    const rawEnd = start + (vocalSpan * acc) / totalW;
    const minWord = Math.min(0.09, vocalSpan / Math.max(1, n * 2));
    const minLast = Math.min(0.16, Math.max(0.06, maxEnd - s));
    const e = i === n - 1
      ? Math.min(maxEnd, Math.max(rawEnd, s + minLast))
      : Math.max(s + minWord, rawEnd);
    return { t: s, tEnd: Math.max(s + 0.04, e) };
  });
}

/**
 * Evaluate point (x, y) along a pre-sampled ribbon arc-length LUT at fraction frac in [0, 1].
 * Eliminates runtime SVG DOM getPointAtLength() layout queries inside requestAnimationFrame.
 */
export function evalRibbonPointAtFrac(lut, frac = 0) {
  if (!Array.isArray(lut) || !lut.length) return { x: 0, y: 0 };
  if (lut.length === 1 || frac <= 0) return { x: lut[0].x, y: lut[0].y };
  const last = lut[lut.length - 1];
  if (frac >= 1) return { x: last.x, y: last.y };

  let lo = 0;
  let hi = lut.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lut[mid].frac <= frac) lo = mid;
    else hi = mid;
  }
  const a = lut[lo];
  const b = lut[hi];
  const span = Math.max(1e-6, b.frac - a.frac);
  const u = Math.max(0, Math.min(1, (frac - a.frac) / span));
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
  };
}

/**
 * Compute smooth normalized progress along a lyric line's ribbon curve from
 * timed word spans and arc-length word fractions.
 */
export function resolveRibbonHeadFrac(spans, wordFracs, p, opts = {}) {
  const n = Array.isArray(spans) ? spans.length : 0;
  if (!n || !Number.isFinite(p)) return 0;
  const fracs = Array.isArray(wordFracs) && wordFracs.length ? wordFracs : [0.5];
  const f0 = fracs[0] ?? 0.16;
  const fLast = fracs[Math.min(n - 1, fracs.length - 1)] ?? 0.86;
  const fLastTarget = Math.min(0.98, fLast + 0.10);
  const fEnd = fLastTarget * 0.78 + fLast * 0.22;
  const tStart = spans[0].t;
  const tEndLast = Math.max(tStart + 0.25, spans[n - 1].tEnd || (spans[n - 1].t + 0.45));
  const leadSec = Number.isFinite(opts.leadSec) ? Math.max(0.2, opts.leadSec) : 0.44;
  const tailSec = Number.isFinite(opts.tailSec) ? Math.max(0.25, opts.tailSec) : 0.62;

  if (p < tStart) {
    const u = Math.max(0, Math.min(1, (p - (tStart - leadSec)) / leadSec));
    return f0 * (0.14 + 0.86 * (1 - (1 - u) * (1 - u)));
  }
  if (p >= tEndLast) {
    const u = Math.max(0, Math.min(1, (p - tEndLast) / tailSec));
    const easedOut = 1 - Math.pow(1 - u, 1.35);
    return fEnd + (1.42 - fEnd) * easedOut;
  }

  let idx = 0;
  for (let k = 0; k < n; k++) {
    if (p >= spans[k].t) idx = k;
    else break;
  }
  const sCur = spans[idx];
  const sNext = spans[idx + 1];
  const fA = fracs[Math.min(idx, fracs.length - 1)] ?? f0;
  const fB = sNext ? (fracs[Math.min(idx + 1, fracs.length - 1)] ?? fLast) : fLastTarget;
  const segEndT = sNext ? sNext.t : tEndLast;
  const spanDur = Math.max(0.14, segEndT - sCur.t);
  const uWord = Math.max(0, Math.min(1, (p - sCur.t) / spanDur));
  // Subtle sinusoidal Hermite blend eliminates harsh acceleration steps across short vs long words
  const easedWord = uWord * uWord * (3 - 2 * uWord);
  const localFrac = fA + (fB - fA) * easedWord;
  const globalU = Math.max(0, Math.min(1, (p - tStart) / Math.max(0.25, tEndLast - tStart)));
  const globalFrac = f0 + (fLast - f0) * globalU;
  return localFrac * 0.78 + globalFrac * 0.22;
}

/**
 * Build a smooth chord-clamped Catmull-Rom -> Cubic Bézier curved ribbon path
 * threading orthogonal to the real 3D word line axis, with an exact arc-length LUT.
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
  const waveScale = Number.isFinite(opts.waveScale) ? Math.max(0, Math.min(2, opts.waveScale)) : 0.85;
  const phase = Number.isFinite(opts.strandPhase) ? opts.strandPhase : (sign > 0 ? 0.35 : 2.05);

  // Unit direction along the word line and its orthogonal normal for consistent curves in horizontal/diagonal/vertical layouts
  const chordDx = last.x - first.x;
  const chordDy = last.y - first.y;
  const chordDist = Math.hypot(chordDx, chordDy);
  let ax = 1;
  let ay = 0;
  if (chordDist >= 10) {
    ax = chordDx / chordDist;
    ay = chordDy / chordDist;
  } else if (mvDist >= 12) {
    ax = mvX / mvDist;
    ay = mvY / mvDist;
  }
  const nx = -ay;
  const ny = ax;

  // Lead-in knot blended along the text line axis and actual 3D entrance velocity
  const leadInLen = Math.max(58, Math.min(155, fs0 * 1.42));
  let inDirX = ax;
  let inDirY = ay;
  if (mvDist >= 12) {
    const mx = mvX / mvDist;
    const my = mvY / mvDist;
    const bx = ax * 0.68 + mx * 0.32;
    const by = ay * 0.68 + my * 0.32;
    const bl = Math.hypot(bx, by) || 1;
    inDirX = bx / bl;
    inDirY = by / bl;
  }
  const bowIn = Math.min(20, fs0 * 0.24) * sign * waveScale;
  const inX = first.x - inDirX * leadInLen + nx * bowIn;
  const inY = first.y - inDirY * leadInLen + ny * bowIn;

  // Smooth orthogonal wave offsets with tapered bell envelope across words
  const wordKnots = pts.map((p, idx) => {
    const fs = Math.max(18, Number.isFinite(p.fs) ? p.fs : fs0);
    const t = pts.length > 1 ? idx / (pts.length - 1) : 0.5;
    const env = pts.length > 2 ? (0.58 + 0.42 * Math.sin(t * Math.PI)) : 1;
    const amp = Math.min(22, fs * 0.22) * waveScale * env;
    const wave = pts.length > 1
      ? Math.sin(t * Math.PI * 1.15 + phase) * amp
      : -Math.min(14, fs * 0.14) * waveScale * sign;
    return { x: p.x + nx * wave, y: p.y + ny * wave };
  });

  // Lead-out knot extending cleanly along the outgoing word tangent
  const leadOutLen = Math.max(52, Math.min(140, fsLast * 1.28));
  let outX;
  let outY;
  const bowOut = Math.min(16, fsLast * 0.18) * waveScale * sign;
  if (wordKnots.length >= 2) {
    const prev = wordKnots[wordKnots.length - 2];
    const cur = wordKnots[wordKnots.length - 1];
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    outX = cur.x + (dx / d) * leadOutLen - nx * bowOut;
    outY = cur.y + (dy / d) * leadOutLen - ny * bowOut;
  } else {
    const dx = first.x - inX;
    const dy = first.y - inY;
    const d = Math.hypot(dx, dy) || 1;
    outX = first.x + (dx / d) * leadOutLen - nx * bowOut;
    outY = first.y + (dy / d) * leadOutLen - ny * bowOut;
  }

  const knots = [{ x: inX, y: inY }, ...wordKnots, { x: outX, y: outY }];

  // Chord-bounded Catmull-Rom -> Cubic Bézier segments (eliminates overshoots/kinks on uneven word gaps)
  let dStr = `M ${knots[0].x.toFixed(1)} ${knots[0].y.toFixed(1)}`;
  const lut = [{ x: knots[0].x, y: knots[0].y, s: 0, frac: 0 }];
  const knotArc = [0];
  let totalArc = 0;
  const N_SUB = 8;

  for (let i = 0; i < knots.length - 1; i++) {
    const p0 = knots[Math.max(0, i - 1)];
    const p1 = knots[i];
    const p2 = knots[i + 1];
    const p3 = knots[Math.min(knots.length - 1, i + 2)];

    const segChord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const t1x = p2.x - p0.x;
    const t1y = p2.y - p0.y;
    const t2x = p3.x - p1.x;
    const t2y = p3.y - p1.y;
    const m1 = Math.hypot(t1x, t1y) || 1;
    const m2 = Math.hypot(t2x, t2y) || 1;
    const h1 = Math.min(segChord * 0.38, m1 * 0.25) / m1;
    const h2 = Math.min(segChord * 0.38, m2 * 0.25) / m2;

    const c1x = p1.x + t1x * h1;
    const c1y = p1.y + t1y * h1;
    const c2x = p2.x - t2x * h2;
    const c2y = p2.y - t2y * h2;

    dStr += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

    let prevX = p1.x;
    let prevY = p1.y;
    for (let step = 1; step <= N_SUB; step++) {
      const t = step / N_SUB;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const bx = mt2 * mt * p1.x + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * p2.x;
      const by = mt2 * mt * p1.y + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * p2.y;
      totalArc += Math.hypot(bx - prevX, by - prevY);
      lut.push({ x: bx, y: by, s: totalArc, frac: 0 });
      prevX = bx;
      prevY = by;
    }
    knotArc.push(totalArc);
  }

  const invArc = 1 / Math.max(1, totalArc);
  for (let i = 0; i < lut.length; i++) {
    lut[i].frac = lut[i].s * invArc;
  }

  // Exact true arc-length fractions at each word knot (indices 1 .. pts.length)
  const wordFracs = pts.map((_, idx) => +(knotArc[idx + 1] * invArc).toFixed(4));
  const avgZ = pts.reduce((acc, p) => acc + (Number.isFinite(p.z) ? p.z : 0), 0) / pts.length;
  const zScale = Number.isFinite(opts.zScale) ? opts.zScale : 1;
  const originX = pts.reduce((acc, p) => acc + p.x, 0) / pts.length;
  const originY = pts.reduce((acc, p) => acc + p.y, 0) / pts.length;

  return {
    d: dStr,
    knots,
    lut,
    wordFracs,
    approxLength: Math.max(1, Math.round(totalArc)),
    planeZ: Math.round(avgZ + 12 * zScale),
    originX: +originX.toFixed(1),
    originY: +originY.toFixed(1),
  };
}

/**
 * Build a multi-strand 3D curved light-ribbon bundle (primary bold crest +
 * orthogonal braided companion ribbons at distinct Z depths and subtle lag).
 */
export function buildWordRibbonBundle(wordPoints, opts = {}) {
  const primary = buildWordRibbonPath(wordPoints, opts);
  if (!primary) return null;

  const pts = wordPoints.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  const first = pts[0];
  const last = pts[pts.length - 1];
  const fs0 = Math.max(18, Number.isFinite(first?.fs) ? first.fs : 56);
  const seed = Number(opts.seed) || 0;
  const sign = seed % 2 === 0 ? 1 : -1;
  const zScale = Number.isFinite(opts.zScale) ? opts.zScale : 1;
  const waveScale = Number.isFinite(opts.waveScale) ? Math.max(0, Math.min(2, opts.waveScale)) : 0.85;
  const strandCount = Math.max(1, Math.min(3, Number(opts.strandCount) || 3));

  const chordDx = last.x - first.x;
  const chordDy = last.y - first.y;
  const chordDist = Math.hypot(chordDx, chordDy);
  const mvDist = Math.hypot(Number(opts.mvX) || 0, Number(opts.mvY) || 0);
  let ax = 1;
  let ay = 0;
  if (chordDist >= 10) {
    ax = chordDx / chordDist;
    ay = chordDy / chordDist;
  } else if (mvDist >= 12) {
    ax = (Number(opts.mvX) || 0) / mvDist;
    ay = (Number(opts.mvY) || 0) / mvDist;
  }
  const nx = -ay;
  const ny = ax;

  const strands = [{
    role: 'primary',
    d: primary.d,
    knots: primary.knots,
    lut: primary.lut,
    wordFracs: primary.wordFracs,
    approxLength: primary.approxLength,
    planeZ: primary.planeZ,
    originX: primary.originX,
    originY: primary.originY,
    lag: 0,
    widthScale: 1,
    opacityScale: 1,
  }];

  const companionSpecs = [
    {
      role: 'companion-a',
      ampMul: 0.42 * sign,
      phase: 0.95,
      zDelta: -22 * zScale,
      lag: 0.085,
      widthScale: 0.68,
      opacityScale: 0.78,
      seedOffset: 1,
    },
    {
      role: 'companion-b',
      ampMul: -0.48 * sign,
      phase: 2.35,
      zDelta: 18 * zScale,
      lag: 0.165,
      widthScale: 0.48,
      opacityScale: 0.66,
      seedOffset: 2,
    },
  ];

  const braidMul = 0.45 + 0.55 * Math.min(1.5, waveScale);
  for (let s = 0; s < strandCount - 1; s++) {
    const spec = companionSpecs[s];
    const shiftedPts = pts.map((p, idx) => {
      const fs = Math.max(18, Number.isFinite(p.fs) ? p.fs : fs0);
      const t = pts.length > 1 ? idx / (pts.length - 1) : 0.5;
      const spread = Math.max(16, Math.min(44, fs * 0.44)) * braidMul;
      const normShift = Math.sin(t * Math.PI * 1.25 + spec.phase) * spread * spec.ampMul + (spec.ampMul > 0 ? -spread * 0.42 : spread * 0.42);
      const axialShift = (s === 0 ? -10 : 12) * sign;
      return {
        x: p.x + ax * axialShift + nx * normShift,
        y: p.y + ay * axialShift + ny * normShift,
        fs,
        z: (Number.isFinite(p.z) ? p.z : 0) + spec.zDelta,
      };
    });
    const rib = buildWordRibbonPath(shiftedPts, {
      ...opts,
      seed: seed + spec.seedOffset,
      waveScale: waveScale * 0.85,
      strandPhase: spec.phase,
    });
    if (rib) {
      strands.push({
        role: spec.role,
        d: rib.d,
        knots: rib.knots,
        lut: rib.lut,
        wordFracs: rib.wordFracs,
        approxLength: rib.approxLength,
        planeZ: Math.round(primary.planeZ + spec.zDelta),
        originX: rib.originX,
        originY: rib.originY,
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
  const lenScale = Number.isFinite(opts.lenScale) ? Math.max(0.35, Math.min(1.8, opts.lenScale)) : 1;
  const maxSeg = (Number.isFinite(opts.maxSegLen) ? opts.maxSegLen : 360) * lenScale;
  const segRatio = Math.max(0.16, Math.min(0.75, (Number.isFinite(opts.segRatio) ? opts.segRatio : 0.42) * lenScale));
  const segLen = Math.max(54, Math.min(len * segRatio, maxSeg));
  const headDist = h * len;
  // In SVG stroke-dashoffset: offset = segLen - headDist places the leading edge right at headDist
  const dashOffset = +(segLen - headDist).toFixed(2);
  const dashArray = `${segLen.toFixed(1)} ${(len * 2 + segLen).toFixed(1)}`;

  // Smooth fade-in on arrival and graceful dissolve as head exits past 1.0
  const tIn = Math.max(0, Math.min(1, h / 0.08));
  const fadeIn = tIn * tIn * (3 - 2 * tIn);
  const tOut = h <= 0.96 ? 0 : Math.max(0, Math.min(1, (h - 0.96) / 0.38));
  const fadeOut = 1 - tOut * tOut * (3 - 2 * tOut);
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

  // Avoid echoing identical adjacent lines; peek ahead to the next distinct line if close enough
  const curNorm = String(cur.text || '').trim().toLowerCase();
  const nextNorm = String(nextLine.text || '').trim().toLowerCase();
  if (curNorm === nextNorm) {
    let distinct = null;
    for (let i = startScan + 1; i < lines.length; i++) {
      const cand = lines[i];
      if (!cand || !String(cand.text || '').trim()) break;
      if (String(cand.text).trim().toLowerCase() !== curNorm) {
        distinct = cand;
        break;
      }
    }
    if (distinct) {
      const dUntil = Math.max(0, distinct.t - pos);
      if (dUntil <= 6.5) {
        return {
          mode: 'next',
          text: String(distinct.text).trim(),
          untilSec: +dUntil.toFixed(2),
          barsLit: 0,
          progress: 0,
        };
      }
    }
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

/**
 * Decide whether an adjacent LRC entry should be merged/deduplicated into the previous line
 * instead of kept as a distinct lyric beat:
 * - Explicit subtitle tags (@@ROMA@@ / @@TRANS@@) merge within 0.42s.
 * - Identical text deduplicates ONLY when timestamps are practically identical (< 0.08s),
 *   so rapid-fire vocal repeats (e.g. 0.34s apart) are never dropped.
 * - Different untagged text merges as an implicit bilingual pair ONLY within 0.14s.
 */
export function shouldMergeAdjacentLrcLine(prev, cur) {
  if (!prev || !cur || !prev.text || !cur.text || prev.inst) return false;
  const gap = cur.t - prev.t;
  if (!Number.isFinite(gap) || gap < 0) return false;
  if (cur.subKind) return gap < 0.42;
  const a = String(prev.text).trim().toLowerCase();
  const b = String(cur.text).trim().toLowerCase();
  if (a === b) return gap < 0.08;
  return gap < 0.14;
}

function gcdInt(a, b) {
  let x = Math.abs(Math.trunc(a)) || 0;
  let y = Math.abs(Math.trunc(b)) || 0;
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/**
 * Pick a deterministic theme index for repeated chorus lines using a step coprime
 * to the pool length so repeated lines cycle across all themes instead of ping-ponging
 * between two entries (e.g., step 5 on pool size 10).
 */
export function pickChorusThemeIndex(hash, rep, poolLen) {
  const n = Math.max(1, Math.trunc(Number(poolLen) || 1));
  if (n === 1) return 0;
  const h = (Number(hash) >>> 0);
  const r = Math.max(0, Math.trunc(Number(rep) || 0));
  let step = 1;
  for (const cand of [3, 7, 5, 2, 1]) {
    if (gcdInt(cand, n) === 1) {
      step = cand;
      break;
    }
  }
  return (h + r * step) % n;
}

/**
 * Classify line pacing & consecutive repeat cadence so rapid repeated hooks
 * (e.g. 5x "It's alright" at 0.34s-0.78s intervals) use crisp, non-overlapping transitions.
 */
export function analyzeLineCadence(lines, idx) {
  const list = Array.isArray(lines) ? lines : [];
  const L = idx >= 0 && idx < list.length ? list[idx] : null;
  if (!L || !String(L.text || '').trim()) {
    return { dur: 0, prevGap: 99, samePrev: false, sameNext: false, rapid: false, rapidRepeat: false };
  }
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx + 1 < list.length ? list[idx + 1] : null;
  const dur = next && Number.isFinite(next.t) && next.t > L.t ? +(next.t - L.t).toFixed(3) : 0;
  const prevGap = prev && prev.text && Number.isFinite(prev.t) ? Math.max(0, +(L.t - prev.t).toFixed(3)) : 99;
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const curK = norm(L.text);
  const samePrev = !!(prev && prev.text && curK && norm(prev.text) === curK);
  const sameNext = !!(next && next.text && curK && norm(next.text) === curK);
  const rapid = dur > 0 && dur < 1.15;
  const rapidRepeat = (samePrev && prevGap < 1.55) || (sameNext && dur > 0 && dur < 1.55);
  return { dur, prevGap, samePrev, sameNext, rapid, rapidRepeat };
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

export const EXOTIC_THEME_IDS = Object.freeze([
  'prismfold',
  'dnahelix',
  'timeslice',
  'tesseract',
  'kaleido',
  'gravitywell',
  'origami',
  'quantum',
  'pendulum3d',
  'vortex3d',
  'shatter3d',
  'glitchmatrix',
  'liquidwarp',
  'voidportal',
  'collide3d',
  'typeflip',
  'scatter3d',
  'orbit3d',
]);

export const EXOTIC_LETTER_THEMES = Object.freeze([
  'dnahelix',
  'origami',
  'quantum',
  'liquidwarp',
  'typeflip',
  'scatter3d',
]);

export const LEGACY_THEME_ALIASES = Object.freeze({
  fade: 'prismfold',
  wipe: 'timeslice',
  rise: 'origami',
  pop: 'kaleido',
  zoom: 'tesseract',
  slam: 'shatter3d',
  drop: 'gravitywell',
  spin: 'vortex3d',
  stretch: 'liquidwarp',
  squash: 'collide3d',
  rubber: 'pendulum3d',
  skew: 'timeslice',
  split: 'voidportal',
  iris: 'kaleido',
  curtain: 'voidportal',
  blurin: 'prismfold',
  glitch: 'glitchmatrix',
  strobe: 'quantum',
  cascade: 'dnahelix',
  wave: 'liquidwarp',
  flip: 'tesseract',
  swing: 'pendulum3d',
  fly: 'gravitywell',
  orbit: 'orbit3d',
  collide: 'collide3d',
  gravity: 'gravitywell',
  scatter: 'scatter3d',
  shatter: 'shatter3d',
  elastic: 'pendulum3d',
  vortex: 'vortex3d',
});

/**
 * Resolve any configured transition theme, remapping mundane/legacy simple names
 * to ultra-complex exotic 3D equivalents while preserving mix modes ('mixed', 'energetic', 'smooth', 'letters').
 */
export function normalizeTransitionTheme(raw) {
  const k = String(raw || 'mixed').trim().toLowerCase();
  if (k === 'mixed' || k === 'energetic' || k === 'smooth' || k === 'letters') return k;
  if (EXOTIC_THEME_IDS.includes(k)) return k;
  if (Object.prototype.hasOwnProperty.call(LEGACY_THEME_ALIASES, k)) {
    return LEGACY_THEME_ALIASES[k];
  }
  return 'mixed';
}
