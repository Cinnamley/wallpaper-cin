/**
 * Pure media & cinematic No-Lyrics layout helpers.
 * Shared specification mirrored inline inside index.html for standalone Wallpaper Engine CEF compatibility.
 */

export function extractYtIdFromUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  const m = s.match(/(?:i\.ytimg\.com|img\.youtube\.com)\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//i)
    || s.match(/(?:v=|\/shorts\/|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(s) ? s : '');
}

export function getYtThumbCandidates(videoIdOrUrl) {
  const id = extractYtIdFromUrl(videoIdOrUrl);
  if (!id) return [];
  return [
    `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hq720.jpg`,
    `https://i.ytimg.com/vi/${id}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  ];
}

export function upgradeArtworkUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const ytId = extractYtIdFromUrl(raw);
  if (ytId && /(?:i\.ytimg\.com|img\.youtube\.com)/i.test(raw)) {
    return `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
  }
  // Apple / iTunes artwork: upgrade 100x100bb -> 1200x1200bb
  if (/mzstatic\.com\/image\/thumb\//i.test(raw)) {
    return raw.replace(/\/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i, '/1200x1200bb.jpg');
  }
  // Deezer CDN: upgrade cover dimensions to 1000x1000
  if (/dzcdn\.net\/images\/cover\//i.test(raw)) {
    return raw.replace(/\/\d+x\d+-000000-\d+-0-0\.(jpg|png)$/i, '/1000x1000-000000-80-0-0.jpg');
  }
  // NetEase Cloud Music CDN: upgrade param=130y130 -> param=1200y1200
  if (/music\.126\.net\//i.test(raw)) {
    if (/[?&]param=\d+y\d+/i.test(raw)) {
      return raw.replace(/([?&]param=)\d+y\d+/i, '$11200y1200');
    }
    return raw + (raw.includes('?') ? '&' : '?') + 'param=1200y1200';
  }
  // Google / YouTube Music lh3 artwork: upgrade =w120-h120 or =s120 -> =w1200-h1200-l90-rj
  if (/lh\d\.googleusercontent\.com\//i.test(raw)) {
    return raw.replace(/=[whs]\d+[^/?#]*/i, '=w1200-h1200-l90-rj');
  }
  return raw;
}

export function isValidThumbDimensions(w, h, url = '') {
  const nw = Number(w) || 0;
  const nh = Number(h) || 0;
  if (nw < 64 || nh < 64) return false;
  // YouTube returns a 120x90 grey dummy image (HTTP 200) when maxresdefault/hq720 doesn't exist
  if (/(?:i\.ytimg\.com|img\.youtube\.com)/i.test(String(url || '')) && nw === 120 && nh === 90) {
    return false;
  }
  return true;
}

export function shouldUpgradeThumb(curW = 0, curH = 0, newW = 0, newH = 0, curUrl = '') {
  const cw = Number(curW) || 0;
  const ch = Number(curH) || 0;
  const nw = Number(newW) || 0;
  const nh = Number(newH) || 0;
  if (!isValidThumbDimensions(nw, nh)) return false;
  if (!cw || !ch) return true;
  const curLong = Math.max(cw, ch);
  const newLong = Math.max(nw, nh);
  const isLegacyYt43 = /\/(hqdefault|mqdefault|default|sddefault)\.jpg/i.test(String(curUrl || ''))
    && cw <= 640 && ch <= 480;
  if (isLegacyYt43 && newLong >= 720) return true;
  if (curLong < 600 && newLong > curLong * 1.15) return true;
  return false;
}

/**
 * Computes aspect-preserving layout for No-Lyrics Cinema Mode.
 * - fullbleed: image aspect ratio closely matches viewport (<= 1.48x mismatch) -> crisp cover fill with minimal safe bleed.
 * - showcase: aspect ratios differ meaningfully (e.g. 1:1 album cover on 16:9 desktop, or 16:9 video thumb on 9:16 phone)
 *   -> atmospheric blurred backdrop + exact-aspect-ratio 3D framed showcase card (zero stretching, zero brutal cropping).
 * - typo: no artwork available -> pure editorial cinema typography mode.
 */
export function computeNoLyricsMediaLayout({ imgW = 0, imgH = 0, vpW = 1920, vpH = 1080, hasThumb = false, style = 'auto' } = {}) {
  const vw = Math.max(240, Number(vpW) || 1920);
  const vh = Math.max(240, Number(vpH) || 1080);
  const vpAR = vw / vh;
  const normStyle = ['auto', 'vinyl', 'poster', 'cinema', 'minimal'].includes(style) ? style : 'auto';
  if (!hasThumb || !(imgW > 0) || !(imgH > 0)) {
    return {
      mode: 'typo',
      stageStyle: normStyle,
      imgAR: 1,
      vpAR: +vpAR.toFixed(4),
      arMismatch: 1,
      cardW: 0,
      cardH: 0,
      bgSharpOpacity: 0,
      showVinyl: false,
      vizStyle: 'radial',
    };
  }
  const imgAR = imgW / imgH;
  const arMismatch = Math.max(imgAR / vpAR, vpAR / imgAR);
  const portrait = vpAR < 0.92;
  const isSquareArt = imgAR >= 0.84 && imgAR <= 1.22;

  // Decide fullbleed vs showcase based on explicit style or smart auto rule
  const wantFullbleed = normStyle === 'cinema'
    || (normStyle === 'auto' && !isSquareArt && arMismatch <= 1.48);

  if (wantFullbleed) {
    return {
      mode: 'fullbleed',
      stageStyle: normStyle === 'auto' ? 'cinema' : normStyle,
      imgAR: +imgAR.toFixed(4),
      vpAR: +vpAR.toFixed(4),
      arMismatch: +arMismatch.toFixed(3),
      cardW: 0,
      cardH: 0,
      bgSharpOpacity: 1,
      showVinyl: false,
      vizStyle: 'horizon',
    };
  }

  const resolvedStyle = normStyle === 'auto' ? (isSquareArt ? 'vinyl' : 'poster') : normStyle;
  const showVinyl = resolvedStyle === 'vinyl';
  const compactLandscape = !portrait && vw <= 640;
  const maxW = portrait
    ? (showVinyl ? vw * 0.56 : vw * 0.78)
    : compactLandscape
      ? Math.min(vw * (showVinyl ? 0.27 : 0.34), vh * 0.52 * Math.max(1, imgAR))
      : Math.min(vw * (showVinyl ? 0.32 : resolvedStyle === 'minimal' ? 0.30 : 0.38), vh * 0.56 * Math.max(1, imgAR));
  const maxH = portrait
    ? (showVinyl ? vh * 0.28 : vh * 0.34)
    : compactLandscape
      ? vh * (showVinyl ? 0.48 : 0.52)
      : (resolvedStyle === 'minimal' ? vh * 0.46 : vh * 0.54);
  let cardW = maxW;
  let cardH = cardW / imgAR;
  if (cardH > maxH) {
    cardH = maxH;
    cardW = cardH * imgAR;
  }
  const minW = compactLandscape ? 88 : 120;
  const capW = portrait && showVinyl ? vw * 0.58 : vw * 0.84;
  cardW = Math.round(Math.max(minW, Math.min(capW, cardW)));
  cardH = Math.round(cardW / imgAR);
  return {
    mode: 'showcase',
    stageStyle: resolvedStyle,
    imgAR: +imgAR.toFixed(4),
    vpAR: +vpAR.toFixed(4),
    arMismatch: +arMismatch.toFixed(3),
    cardW,
    cardH,
    bgSharpOpacity: 0,
    showVinyl,
    vizStyle: resolvedStyle === 'minimal' ? 'none' : 'radial',
  };
}

/**
 * Decides whether a YouTube thumbnail contains baked-in framing bars that should be trimmed:
 * - Case A: 4:3 hqdefault/sddefault with top & bottom black letterbox bars -> clean 16:9 crop.
 * - Case B: 16:9 maxresdefault/hq720 YouTube Music "Topic" track with uniform solid pillarbox side bars
 *   around a centered 1:1 album cover -> clean 1:1 square crop (zero ugly side seams).
 */
export function detectYtFramingCrop({
  w = 0,
  h = 0,
  rawUrl = '',
  topLuma = 255,
  botLuma = 255,
  midLuma = 0,
  leftVar = 99,
  rightVar = 99,
  midVar = 0,
  wingDiff = 99,
  centerWingDiff = 0,
  seamDiff = 0,
} = {}) {
  const nw = Number(w) || 0;
  const nh = Number(h) || 0;
  const url = String(rawUrl || '');
  if (nw < 120 || nh < 90 || !/(?:i\.ytimg\.com|img\.youtube\.com)/i.test(url)) return null;
  const ar = nw / nh;

  // Case A: 4:3 YouTube letterbox bars (hqdefault / sddefault)
  if (/\/(hqdefault|sddefault)\.jpg/i.test(url) && Math.abs(ar - 4 / 3) <= 0.08) {
    const barH = Math.round(nh * 0.125);
    if (barH >= 16 && topLuma < 18 && botLuma < 18 && midLuma > 22) {
      return { kind: 'letterbox', sx: 0, sy: barH, sw: nw, sh: nh - barH * 2 };
    }
  }

  // Case B: 16:9 YouTube Music "Topic" pillarboxed square cover (e.g. 720x720 centered inside 1280x720)
  if (ar >= 1.6 && ar <= 1.9 && nw >= 640 && nh >= 360) {
    const sideW = Math.floor((nw - nh) / 2);
    if (
      sideW >= 60 &&
      leftVar < 8 &&
      rightVar < 8 &&
      wingDiff < 15 &&
      midVar > 12 &&
      (seamDiff > 10 || centerWingDiff > 14)
    ) {
      const pad = Math.min(4, Math.max(2, Math.round(nh * 0.003)));
      const side = nh - pad * 2;
      return { kind: 'pillarbox', sx: sideW + pad, sy: pad, sw: side, sh: side };
    }
  }

  return null;
}

const NL_DIRECTOR_SHOTS = [
  { shot: 'heroOrbit', rx: 6.2, ry: 12.8, rz: -3.2, z: 34, yawVel: -1.6, pitchVel: -0.45, rollVel: 0.55, dollyVel: 0.006, scale: 1.015 },
  { shot: 'lowMonolith', rx: 9.2, ry: -10.4, rz: 2.6, z: 46, yawVel: 1.4, pitchVel: -0.7, rollVel: -0.45, dollyVel: 0.005, scale: 1.02 },
  { shot: 'craneSweep', rx: -8.0, ry: 13.6, rz: 3.4, z: -18, yawVel: -1.8, pitchVel: 0.65, rollVel: -0.5, dollyVel: -0.004, scale: 0.985 },
  { shot: 'threeQuarterL', rx: 4.8, ry: -14.2, rz: -4.2, z: 26, yawVel: 1.5, pitchVel: 0.35, rollVel: 0.6, dollyVel: 0.005, scale: 1.01 },
  { shot: 'dutchPush', rx: -5.4, ry: 9.6, rz: -5.4, z: 54, yawVel: -1.3, pitchVel: 0.5, rollVel: 0.75, dollyVel: 0.008, scale: 1.025 },
  { shot: 'widePull', rx: 3.2, ry: -8.2, rz: 1.8, z: -34, yawVel: 1.1, pitchVel: -0.3, rollVel: -0.35, dollyVel: -0.005, scale: 0.975 },
];

/**
 * Computes director-grade 3D camera choreography for No-Lyrics Cinema Mode.
 * Angles scale safely for fullbleed (preventing backdrop edge leaks) and mobile portrait (preventing horizontal drift).
 */
export function computeNoLyricsDirectorShot({
  shotIdx = 0,
  mode = 'showcase',
  portrait = false,
  isDrop = false,
  cinemaK = 1,
  camAngle = 1,
} = {}) {
  const idx = ((Math.floor(Number(shotIdx) || 0) % NL_DIRECTOR_SHOTS.length) + NL_DIRECTOR_SHOTS.length) % NL_DIRECTOR_SHOTS.length;
  const tpl = NL_DIRECTOR_SHOTS[idx];
  const full = mode === 'fullbleed';
  const k = Math.max(0, Math.min(1.3, Number(cinemaK) || 0));
  const ang = Math.max(0.25, Math.min(1.4, Number(camAngle) || 1));
  const mul = (full ? 0.52 : portrait ? 0.72 : 0.94) * k * Math.min(1.15, ang) * (isDrop ? 1.18 : 1);

  const maxRx = full ? 5.8 : portrait ? 6.5 : 11.5;
  const maxRy = full ? 8.2 : portrait ? 8.2 : 16.5;
  const maxRz = full ? 3.2 : portrait ? 3.2 : 6.4;
  const clamp = (v, lim) => +Math.max(-lim, Math.min(lim, v)).toFixed(2);

  return {
    shot: tpl.shot,
    rx: clamp(tpl.rx * mul, maxRx),
    ry: clamp(tpl.ry * mul, maxRy),
    rz: clamp(tpl.rz * mul, maxRz),
    z: Math.round(tpl.z * (full ? 0.35 : portrait ? 0.65 : 0.9) * k),
    yawVel: +(tpl.yawVel * (full ? 0.55 : portrait ? 0.68 : 0.95) * k).toFixed(3),
    pitchVel: +(tpl.pitchVel * (full ? 0.55 : portrait ? 0.68 : 0.95) * k).toFixed(3),
    rollVel: +(tpl.rollVel * (full ? 0.5 : portrait ? 0.62 : 0.9) * k).toFixed(3),
    dollyVel: +(tpl.dollyVel * (full ? 0.4 : 0.85) * k).toFixed(4),
    scale: +(full ? 1.0 : Math.max(0.95, Math.min(1.04, tpl.scale))).toFixed(3),
    holdMs: isDrop ? 3800 : 5200,
  };
}

export function formatCinemaTimecode(curSec = 0, durSec = 0) {
  const fmt = (sec) => {
    const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };
  const c = Number(curSec);
  const d = Number(durSec);
  if (Number.isFinite(d) && d > 1) {
    const clamped = Math.max(0, Math.min(d, Number.isFinite(c) ? c : 0));
    return `${fmt(clamped)} / ${fmt(d)}`;
  }
  return fmt(Number.isFinite(c) ? c : 0);
}

/**
 * Pure state machine deciding whether No-Lyrics Cinema Stage is active and whether
 * pre-first-line kinetic title fallback (showLine(-1)) is allowed.
 * Prevents songs without lyrics from ever flashing kinetic title text transitions
 * during initial fetch or background retry loops.
 */
export function resolveNoLyricsStageState({
  title = '',
  hidden = false,
  clockMode = false,
  hasLyrics = false,
  fetching = false,
} = {}) {
  const hasTitle = Boolean(String(title || '').trim());
  if (!hasTitle || clockMode) {
    return { noLyricsMode: false, allowKineticTitleFallback: false };
  }
  if (hidden || !hasLyrics) {
    return { noLyricsMode: true, allowKineticTitleFallback: false };
  }
  return { noLyricsMode: false, allowKineticTitleFallback: !fetching };
}

/**
 * Detects whether a track with synced lyrics is currently in an empty/instrumental moment
 * (pre-intro before first line, explicit blank line, long instrumental interlude >= 3.8s, or outro).
 */
export function isLyricPositionInGap({ lines = [], idx = -1, pos = 0 } = {}) {
  if (!Array.isArray(lines) || !lines.length) return true;
  if (!Number.isFinite(idx) || idx < 0) return true;
  const cur = lines[idx];
  const txt = cur && cur.text ? String(cur.text).trim() : '';
  if (!txt) return true;
  const safePos = Number.isFinite(pos) ? pos : 0;
  const curT = Number.isFinite(cur.t) ? cur.t : 0;
  let endT;
  if (Array.isArray(cur.wt) && cur.wt.length) {
    const lastWt = Number(cur.wt[cur.wt.length - 1]);
    endT = Math.max(curT + 1.8, (Number.isFinite(lastWt) ? lastWt : curT) + 2.4);
  } else {
    const words = txt.split(/\s+/).filter(Boolean).length;
    const estDur = Math.max(2.6, Math.min(6.8, Math.max(words * 0.48, txt.length * 0.085) + 1.5));
    endT = curT + estDur;
  }
  const next = lines[idx + 1];
  if (next && Number.isFinite(next.t)) {
    const gap = next.t - endT;
    if (gap >= 3.8 && safePos >= endT && safePos < next.t - 0.55) {
      return true;
    }
    return false;
  }
  // Outro after final lyric line finishes
  return safePos >= endT + 1.2;
}

/**
 * 3-state Cinema Stage layer resolver:
 * - 'off': idle clock or no track title
 * - 'foreground': no lyrics, lyrics hidden, OR currently in an empty/instrumental gap -> crisp foreground No-Lyrics 3D stage
 * - 'backdrop': active lyrics currently singing -> No-Lyrics 3D stage stays softly blurred behind kinetic typography
 */
export function resolveNoLyricsLayerMode({
  title = '',
  hidden = false,
  clockMode = false,
  hasLyrics = false,
  fetching = false,
  lyricEmpty = false,
} = {}) {
  const hasTitle = Boolean(String(title || '').trim());
  if (!hasTitle || clockMode) {
    return { mode: 'off', noLyricsMode: false, backdropMode: false, allowKineticTitleFallback: false };
  }
  if (hidden || !hasLyrics || lyricEmpty) {
    return { mode: 'foreground', noLyricsMode: true, backdropMode: false, allowKineticTitleFallback: false };
  }
  return { mode: 'backdrop', noLyricsMode: false, backdropMode: true, allowKineticTitleFallback: !fetching };
}

/**
 * Computes physically coupled 3D specular highlight & volumetric rim parameters
 * driven by camera pitch/yaw and beat impulse so lighting tracks 3D camera motion.
 */
export function computeSpecularSheen({
  rx = 0,
  ry = 0,
  bass = 0,
  energy = 0,
  rig = 'auto',
} = {}) {
  const mode = ['auto', 'studio', 'anamorphic', 'subtle', 'off'].includes(rig) ? rig : 'auto';
  if (mode === 'off') {
    return { angleDeg: 118, shiftPct: 0, opacity: 0, rimOpacity: 0, flareScale: 0 };
  }
  const pitch = Math.max(-30, Math.min(30, Number(rx) || 0));
  const yaw = Math.max(-30, Math.min(30, Number(ry) || 0));
  const b = Math.max(0, Math.min(1.5, Number(bass) || 0));
  const e = Math.max(0, Math.min(1.5, Number(energy) || 0));

  const angleDeg = +(116 + yaw * 1.45 - pitch * 0.8).toFixed(1);
  const shiftPct = +Math.max(-44, Math.min(44, yaw * 2.1 + pitch * 1.1)).toFixed(1);
  const gain = mode === 'studio' ? 1.12 : mode === 'anamorphic' ? 1.2 : mode === 'subtle' ? 0.52 : 0.92;
  const opacity = +Math.max(0, Math.min(0.68, (0.16 + b * 0.22 + e * 0.1) * gain)).toFixed(3);
  const rimOpacity = +Math.max(0, Math.min(0.62, (0.14 + Math.abs(yaw) * 0.012 + b * 0.2) * gain)).toFixed(3);
  const flareScale = +Math.max(0, Math.min(1.35, (mode === 'anamorphic' ? 0.85 : 0.45) + b * 0.42)).toFixed(3);
  return { angleDeg, shiftPct, opacity, rimOpacity, flareScale };
}

/**
 * Adaptive 60 FPS particle budget controller: caps pooled depth particles <= 32
 * and gracefully scales down when frame delta exceeds 22ms or low-power is enabled.
 */
export function computeAdaptiveParticleBudget({
  baseCount = 28,
  avgFrameMs = 16.6,
  lowPower = false,
  rig = 'auto',
} = {}) {
  if (lowPower || rig === 'off') return 0;
  const maxCap = Math.min(32, Math.max(0, Math.floor(Number(baseCount) || 28)));
  const dt = Number(avgFrameMs) || 16.6;
  const rigMul = rig === 'subtle' ? 0.6 : 1;
  let perfMul = 1;
  if (dt > 30) perfMul = 0.35;
  else if (dt > 24) perfMul = 0.55;
  else if (dt > 20) perfMul = 0.78;
  return Math.max(6, Math.min(32, Math.round(maxCap * rigMul * perfMul)));
}




