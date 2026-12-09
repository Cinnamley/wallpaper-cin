/**
 * Pure Aesthetic Theme Pack engine for Kinetic Lyrics Studio & Wallpaper Engine.
 * Coordinates cohesive 1-click visual identities (Y2K Chrome, Kemono Pastel,
 * Midnight Noir, Hyperpop Overdrive) with non-destructive Custom snapshot restore.
 */

export const THEME_PACK_IDS = ['custom', 'y2k', 'pastel', 'noir', 'hyperpop'];

export const MANAGED_THEME_KEYS = [
  'autoaccent',
  'accent',
  'filmlook',
  'fontpack',
  'geomdeco',
  'geomdensity',
  'geomsize',
  'geomambient',
  'stickers',
  'stickercut',
  'stickerbeat',
  'lightingrig',
  'atmosphere',
  'letterbox',
  'camstyle',
  'fxfilter',
  'chaos',
  'dim',
  'reactivity',
  'nolyricsstyle',
];

export const DEFAULT_TEXT_COLOR = '#f4f1ea';

export const THEME_PACKS = {
  custom: {
    id: 'custom',
    name: 'Tự do',
    subtitle: 'Giữ nguyên toàn bộ thông số tùy chỉnh riêng',
    swatches: ['#0c0d11', '#1b1d24', '#ff4d6d'],
    cssClass: '',
    cssVars: {
      '--text': DEFAULT_TEXT_COLOR,
    },
    props: null,
  },
  y2k: {
    id: 'y2k',
    name: 'Y2K Chrome',
    subtitle: 'Bạc mảnh · Lam băng · Hình học Y2K đậm',
    swatches: ['#090d16', '#1b2638', '#7ec8ff'],
    cssClass: 'at-y2k',
    cssVars: {
      '--text': '#eef3fa',
    },
    props: {
      autoaccent: false,
      accent: '0.494 0.784 1',
      accentHex: '#7ec8ff',
      filmlook: 'tokyo',
      fontpack: 'editorial',
      geomdeco: true,
      geomdensity: 'rich',
      geomsize: 108,
      geomambient: true,
      stickers: true,
      stickercut: false,
      stickerbeat: true,
      lightingrig: 'studio',
      atmosphere: 'dust',
      letterbox: 'auto',
      camstyle: 'editor',
      fxfilter: 'cinematic',
      chaos: 72,
      dim: 66,
      reactivity: 88,
      nolyricsstyle: 'poster',
    },
  },
  pastel: {
    id: 'pastel',
    name: 'Kemono Pastel',
    subtitle: 'Sương ấm · Hồng đào · Dịu mắt ít kích thích',
    swatches: ['#141016', '#2a202c', '#f4a4c0'],
    cssClass: 'at-pastel',
    cssVars: {
      '--text': '#fbf4ec',
    },
    props: {
      autoaccent: false,
      accent: '0.957 0.643 0.753',
      accentHex: '#f4a4c0',
      filmlook: 'velvet',
      fontpack: 'editorial',
      geomdeco: true,
      geomdensity: 'balanced',
      geomsize: 96,
      geomambient: true,
      stickers: true,
      stickercut: true,
      stickerbeat: true,
      lightingrig: 'subtle',
      atmosphere: 'mist',
      letterbox: 'auto',
      camstyle: 'cinema',
      fxfilter: 'cinematic',
      chaos: 38,
      dim: 62,
      reactivity: 68,
      nolyricsstyle: 'vinyl',
    },
  },
  noir: {
    id: 'noir',
    name: 'Midnight Noir',
    subtitle: 'Phim bạc 35mm · Đơn sắc · Mưa đêm 2.39:1',
    swatches: ['#08090b', '#1b1d22', '#d9dde6'],
    cssClass: 'at-noir',
    cssVars: {
      '--text': '#f5f5f3',
    },
    props: {
      autoaccent: false,
      accent: '0.851 0.867 0.902',
      accentHex: '#d9dde6',
      filmlook: 'noir',
      fontpack: 'cinema',
      geomdeco: true,
      geomdensity: 'subtle',
      geomsize: 94,
      geomambient: true,
      stickers: false,
      stickercut: false,
      stickerbeat: false,
      lightingrig: 'anamorphic',
      atmosphere: 'rain',
      letterbox: 'wide',
      camstyle: 'cinema',
      fxfilter: 'cinematic',
      chaos: 32,
      dim: 74,
      reactivity: 76,
      nolyricsstyle: 'cinema',
    },
  },
  hyperpop: {
    id: 'hyperpop',
    name: 'Hyperpop Overdrive',
    subtitle: 'Acid Rose · Khối Brutalist · Cắt góc theo beat',
    swatches: ['#0b0610', '#251029', '#ff3b9a'],
    cssClass: 'at-hyperpop',
    cssVars: {
      '--text': '#ffffff',
    },
    props: {
      autoaccent: false,
      accent: '1 0.231 0.604',
      accentHex: '#ff3b9a',
      filmlook: 'tokyo',
      fontpack: 'brutalist',
      geomdeco: true,
      geomdensity: 'rich',
      geomsize: 115,
      geomambient: true,
      stickers: true,
      stickercut: true,
      stickerbeat: true,
      lightingrig: 'anamorphic',
      atmosphere: 'embers',
      letterbox: 'auto',
      camstyle: 'dynamic',
      fxfilter: 'auto',
      chaos: 100,
      dim: 64,
      reactivity: 100,
      nolyricsstyle: 'poster',
    },
  },
};

export function normalizeThemePackId(id) {
  const key = String(id || 'custom').trim().toLowerCase();
  return THEME_PACKS[key] ? key : 'custom';
}

export function getThemePack(id) {
  return THEME_PACKS[normalizeThemePackId(id)];
}

export function captureThemeSnapshot(currentState, keys = MANAGED_THEME_KEYS) {
  if (!currentState || typeof currentState !== 'object') return {};
  const snap = {};
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(currentState, k) && currentState[k] !== undefined) {
      snap[k] = currentState[k];
    }
  }
  return snap;
}

/**
 * Pure transition solver for switching aesthetic theme packs.
 * Preserves a pre-theme snapshot while switching across themed packs so
 * returning to 'custom' restores the user's original configuration cleanly.
 */
export function resolveThemeTransition({ prevId = 'custom', nextId = 'custom', currentState = null, snapshot = null } = {}) {
  const from = normalizeThemePackId(prevId);
  const to = normalizeThemePackId(nextId);
  const pack = THEME_PACKS[to];

  if (to === 'custom') {
    const restore = snapshot && typeof snapshot === 'object' ? { ...snapshot } : {};
    return {
      changed: from !== 'custom',
      activeId: 'custom',
      nextSnapshot: null,
      patch: restore,
      cssClass: '',
      cssVars: { ...THEME_PACKS.custom.cssVars },
    };
  }

  const nextSnapshot =
    from === 'custom' && !snapshot && currentState
      ? captureThemeSnapshot(currentState)
      : snapshot
        ? { ...snapshot }
        : null;

  return {
    changed: from !== to,
    activeId: to,
    nextSnapshot,
    patch: { ...pack.props },
    cssClass: pack.cssClass,
    cssVars: { ...pack.cssVars },
  };
}

/**
 * Merge manual single-control edits on top of active state without stripping
 * the active theme identity or reverting unrelated parameters.
 */
export function applyManualOverride(state, overrides) {
  const base = state && typeof state === 'object' ? { ...state } : {};
  if (!overrides || typeof overrides !== 'object') return base;
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) base[k] = v;
  }
  return base;
}
