// Pure HD thumbnail resolution, upgrade, and aspect-preserving cinema framing logic.
// Mirrored in /index.html and /studio.html so Wallpaper Engine stays 100% standalone.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function extractYtIdFromUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  const m =
    s.match(/i\.ytimg\.com\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//i) ||
    s.match(/(?:v=|\/shorts\/|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(s) ? s : '');
}

export function getYtThumbCandidates(input) {
  const id = extractYtIdFromUrl(input);
  if (!id) return [];
  return [
    `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hq720.jpg`,
    `https://i.ytimg.com/vi/${id}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  ];
}

export function upgradeArtworkUrl(url, size = 1200) {
  const s = String(url || '').trim();
  if (!s) return '';
  const ytId = extractYtIdFromUrl(s);
  if (ytId && /i\.ytimg\.com\/vi/i.test(s)) {
    return `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
  }
  if (/mzstatic\.com\/image\/thumb\//i.test(s)) {
    return s.replace(/\/\d+x\d+(?:bb|bf|sr)?\.(jpg|jpeg|png|webp)/i, `/${size}x${size}bb.$1`);
  }
  if (/dzcdn\.net\/images\/cover\//i.test(s)) {
    return s.replace(/\/\d+x\d+-\d+-\d+-\d+-\d+\./i, '/1000x1000-000000-80-0-0.');
  }
  if (/music\.126\.net\//i.test(s) && !/[?&]param=/i.test(s)) {
    return `${s}${s.includes('?') ? '&' : '?'}param=${size}y${size}`;
  }
  return s;
}

export function isValidThumbDimensions(w, h, url = '') {
  const nw = Number(w) || 0;
  const nh = Number(h) || 0;
  if (nw < 64 || nh < 64) return false;
  // YouTube returns a 120x90 grey placeholder when maxresdefault/hq720 is missing
  if (/i\.ytimg\.com/i.test(String(url || '')) && nw === 120 && nh === 90) return false;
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
  const isLegacyYt43 = /\/(hqdefault|mqdefault|default|sddefault)\.jpg/i.test(String(curUrl || '')) && cw <= 640 && ch <= 480;
  if (isLegacyYt43 && newLong >= 720) return true;
  if (curLong < 600 && newLong > curLong * 1.15) return true;
  return false;
}

export function computeNoLyricsMediaLayout({
  imgW = 0,
  imgH = 0,
  vpW = 1920,
  vpH = 1080,
  hasThumb = false,
} = {}) {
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
  const isWideMatch = arMismatch <= 1.48;

  if (isWideMatch) {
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
  const maxW = portrait ? vw * 0.78 : Math.min(vw * 0.37, vh * 0.62 * Math.max(1, imgAR));
  const maxH = portrait ? vh * 0.36 : vh * 0.56;

  let cardW = maxW;
  let cardH = cardW / imgAR;
  if (cardH > maxH) {
    cardH = maxH;
    cardW = cardH * imgAR;
  }

  cardW = Math.round(clamp(cardW, 120, vw * 0.86));
  cardH = Math.round(cardW / imgAR);

  return {
    mode: 'showcase',
    imgAR: +imgAR.toFixed(4),
    vpAR: +vpAR.toFixed(4),
    arMismatch: +arMismatch.toFixed(3),
    cardW,
    cardH,
    bgSharpOpacity: 0.28,
  };
}
