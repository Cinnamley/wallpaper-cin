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
export function computeNoLyricsMediaLayout({ imgW = 0, imgH = 0, vpW = 1920, vpH = 1080, hasThumb = false } = {}) {
  const vw = Math.max(240, Number(vpW) || 1920);
  const vh = Math.max(240, Number(vpH) || 1080);
  const vpAR = vw / vh;
  if (!hasThumb || !(imgW > 0) || !(imgH > 0)) {
    return {
      mode: 'typo',
      imgAR: 1,
      vpAR: +vpAR.toFixed(4),
      arMismatch: 1,
      cardW: 0,
      cardH: 0,
      bgSharpOpacity: 0,
    };
  }
  const imgAR = imgW / imgH;
  const arMismatch = Math.max(imgAR / vpAR, vpAR / imgAR);
  if (arMismatch <= 1.48) {
    return {
      mode: 'fullbleed',
      imgAR: +imgAR.toFixed(4),
      vpAR: +vpAR.toFixed(4),
      arMismatch: +arMismatch.toFixed(3),
      cardW: 0,
      cardH: 0,
      bgSharpOpacity: 1,
    };
  }
  const portrait = vpAR < 1.05;
  const maxW = portrait ? vw * 0.78 : Math.min(vw * 0.37, vh * 0.6 * Math.max(1, imgAR));
  const maxH = portrait ? vh * 0.35 : vh * 0.56;
  let cardW = maxW;
  let cardH = cardW / imgAR;
  if (cardH > maxH) {
    cardH = maxH;
    cardW = cardH * imgAR;
  }
  cardW = Math.round(Math.max(120, Math.min(vw * 0.84, cardW)));
  cardH = Math.round(cardW / imgAR);
  return {
    mode: 'showcase',
    imgAR: +imgAR.toFixed(4),
    vpAR: +vpAR.toFixed(4),
    arMismatch: +arMismatch.toFixed(3),
    cardW,
    cardH,
    bgSharpOpacity: 0,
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

