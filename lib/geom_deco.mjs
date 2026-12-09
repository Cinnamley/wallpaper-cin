// Pure multilingual semantic geometric asset matcher, Editorial Y2K SVG catalog, and line deco planner.
// Zero DOM dependencies so it is unit-tested directly with node:test and mirrored inline in index.html.

export const GEOM_ANCHORS = ['tr', 'tl', 'br', 'bl', 'tc', 'bc'];

export const GEOM_KINDS = [
  'star', 'moon', 'sun', 'heart',
  'lightning', 'fire', 'rain', 'wing',
  'flower', 'diamond', 'crown', 'time',
  'eye', 'wave', 'orbit', 'infinity'
];

export const AMBIENT_KINDS = ['ribbonArc', 'twinSweep', 'cometOrbit', 'brackets', 'orbit', 'cluster', 'rule'];
export const STREAK_AMBIENT_KINDS = ['ribbonArc', 'twinSweep', 'cometOrbit'];

function hashStr(s) {
  let h = 2166136261 >>> 0;
  const str = String(s || '');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seeded(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeWordToken(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

export function foldVietnamese(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

// 2-word Vietnamese & English compound phrases (checked against diacritic-folded text)
const COMPOUND_RULES = [
  ['star', /^(anh sao|ngoi sao|troi sao|ngan sao|muon sao|vi sao|sao bang|sao troi|lap lanh|shooting star|north star|falling star)$/],
  ['moon', /^(mat trang|anh trang|vang trang|nua dem|dem trang|full moon|half moon|new moon|blood moon)$/],
  ['sun', /^(mat troi|anh nang|binh minh|hoang hon|tia nang|rising sun|golden hour)$/],
  ['heart', /^(trai tim|con tim|nhip tim|tinh yeu|yeu thuong|broken heart|my heart)$/],
  ['lightning', /^(tia set|sam set|tia chop|dien giat|thunder bolt)$/],
  ['fire', /^(ngon lua|bong chay|ruc chay|dom lua|on fire)$/],
  ['rain', /^(con mua|giot mua|nuoc mat|giot le|mua roi|acid rain|pouring rain)$/],
  ['wing', /^(doi canh|canh chim|thien than|bay cao|spread wings)$/],
  ['flower', /^(bong hoa|canh hoa|hoa hong|hoa anh dao|cherry blossom)$/],
  ['diamond', /^(kim cuong|pha le|bong tuyet|tuyet roi|ice cold)$/],
  ['crown', /^(vuong mien|nu hoang|ngai vang)$/],
  ['time', /^(thoi gian|mai mai|dong ho|thanh xuan|no time|out of time)$/],
  ['eye', /^(doi mat|anh mat|giac mo|chiêm bao|chiem bao|open eyes|your eyes)$/],
  ['wave', /^(con song|song bien|am thanh|tieng vang|sound wave|tidal wave)$/],
  ['orbit', /^(bau troi|vu tru|the gioi|ngan ha|hanh tinh|milky way|outer space)$/],
  ['infinity', /^(vo cuc|vo tan|lap lai|bat tan|khong nguoi|never ending)$/]
];

// Vietnamese interrogative/idiomatic words preceding "sao" ("tại sao", "làm sao", "thế sao"...)
const VI_SAO_INTERROGATIVE = /^(tai|lam|the|ra|co|chang|khong|biet|nhu|tuong|ma|thi|chu)$/;

// Single-word matchers across English, Vietnamese (exact diacritic), Japanese (Kanji/Kana/Romaji), Korean (Hangul/Romaji)
const SINGLE_RULES = [
  {
    kind: 'star',
    en: /^(star|stars|starry|starlight|stardust|spark|sparks|sparkle|sparkles|sparkling|twinkle|shine|shines|shining|glitter|constellation|nova|supernova|comet|meteor|astral|hoshi|hoshizora|kirakira|kirameku|byeol|byeolbit)$/,
    vi: /^(sao|tinh)$/,
    cjk: /星|煌|閃|ほし|ホシ|きら|キラ|별|반짝/
  },
  {
    kind: 'moon',
    en: /^(moon|moons|moonlight|moonlit|lunar|crescent|midnight|eclipse|tsuki|yoru|mayonaka|dal|dalbit|bam)$/,
    vi: /^(trăng|nguyệt|đêm)$/,
    cjk: /月|夜|つき|ツキ|よる|달|달빛|밤/
  },
  {
    kind: 'sun',
    en: /^(sun|sunny|sunlight|sunrise|sunset|sunshine|solar|dawn|daylight|radiant|taiyou|taiyo|hikari|asahi|taeyang|haetbit)$/,
    vi: /^(nắng|dương)$/,
    cjk: /太陽|朝日|光|ひかり|ヒカリ|たいよう|태양|햇빛|아침/
  },
  {
    kind: 'heart',
    en: /^(heart|hearts|heartbeat|heartbreak|love|loved|lover|loving|kiss|kisses|darling|kokoro|koi|koishii|sarang|maeum|simjang)$/,
    vi: /^(tim|yêu|thương)$/,
    cjk: /心|愛|恋|こころ|ココロ|あい|こい|사랑|마음|심장/
  },
  {
    kind: 'lightning',
    en: /^(lightning|thunder|thunderbolt|electric|electricity|bolt|bolts|voltage|static|shock|inazuma|kaminari|beongae|cheondung)$/,
    vi: /^(sét|chớp|điện)$/,
    cjk: /雷|稲妻|電|いなずま|かみなり|번개|천둥|전기/
  },
  {
    kind: 'fire',
    en: /^(fire|fires|flame|flames|burn|burns|burning|burned|blaze|blazing|ember|embers|inferno|ignite|honoo|hi|moeru|bulkkoch|bul)$/,
    vi: /^(lửa|cháy|rực)$/,
    cjk: /炎|火|燃|ほのお|불꽃|화염|타올/
  },
  {
    kind: 'rain',
    en: /^(rain|rains|raining|rainy|raindrop|raindrops|tear|tears|teardrop|storm|drizzle|shower|ame|namida|shizuku|nunmul)$/,
    vi: /^(mưa|lệ)$/,
    cjk: /雨|涙|雫|あめ|なみだ|비|빗물|눈물/
  },
  {
    kind: 'wing',
    en: /^(wing|wings|winged|fly|flies|flying|flight|angel|angels|feather|feathers|soar|soaring|tsubasa|hane|tenshi|nalgae|cheonsa)$/,
    vi: /^(cánh|bay)$/,
    cjk: /翼|羽|天使|つばさ|はね|날개|천사|깃털/
  },
  {
    kind: 'flower',
    en: /^(flower|flowers|bloom|blooms|blooming|blossom|blossoms|rose|roses|petal|petals|sakura|lotus|lily|hana|hanabira|kkot|beotkkot)$/,
    vi: /^(hoa|nở|hồng)$/,
    cjk: /花|桜|咲|はな|さくら|サクラ|꽃|벚꽃|꽃잎/
  },
  {
    kind: 'diamond',
    en: /^(diamond|diamonds|crystal|crystals|gem|gems|jewel|jewels|prism|ice|icy|frost|snow|snowflakes|yuki|koori|houseki|daia|nunkkot)$/,
    vi: /^(tuyết|băng|ngọc)$/,
    cjk: /雪|氷|結晶|宝石|ゆき|ユキ|다이아|눈꽃|보석|얼음/
  },
  {
    kind: 'crown',
    en: /^(crown|crowns|king|kings|queen|queens|royal|throne|empire|reign|prince|princess|oukan|joou|wang|wanggwan)$/,
    vi: /^(vua|hoàng)$/,
    cjk: /王冠|女王|王|おうかん|왕관|여왕|왕/
  },
  {
    kind: 'time',
    en: /^(time|times|clock|clocks|hour|hours|minute|minutes|second|seconds|forever|eternal|eternity|moment|toki|jikan|tokei|eien|shigan|sigye|yeongwon)$/,
    vi: /^(giờ|phút|giây)$/,
    cjk: /時間|時計|永遠|時|とき|じかん|とけい|시간|시계|영원/
  },
  {
    kind: 'eye',
    en: /^(eye|eyes|gaze|vision|dream|dreams|dreaming|dreamer|mirror|hitomi|yume|mabuta|nunbit|kkum)$/,
    vi: /^(mắt|mơ)$/,
    cjk: /瞳|夢|視線|ひとみ|ゆめ|ユメ|눈빛|눈동자|꿈/
  },
  {
    kind: 'wave',
    en: /^(wave|waves|ocean|sea|tide|tides|echo|echoes|sound|melody|rhythm|pulse|frequency|nami|umi|oto|hibiku|pado|bada|sori)$/,
    vi: /^(sóng|biển|nhạc|vang)$/,
    cjk: /波|海|響|音|なみ|うみ|おと|파도|바다|울림|소리/
  },
  {
    kind: 'orbit',
    en: /^(galaxy|galaxies|orbit|orbits|planet|planets|cosmos|cosmic|universe|sky|skies|heaven|heavens|world|worlds|space|sora|uchuu|ginga|sekai|uju|eunha|haneul)$/,
    vi: /^(trời|thiên)$/,
    cjk: /宇宙|銀河|世界|空|そら|ソラ|せかい|うちゅう|우주|은하|하늘|세계/
  },
  {
    kind: 'infinity',
    en: /^(infinity|infinite|endless|loop|loops|never|again|beyond|limitless|mugen|muhan)$/,
    vi: /^(vĩnh)$/,
    cjk: /無限|むげん|무한/
  }
];

/**
 * Match a single word (optionally checking previous word for Vietnamese "sao" disambiguation).
 * Returns a semantic kind string (e.g. 'star', 'moon') or null.
 */
export function matchSingleWordKind(rawWord, prevRawWord = '') {
  const norm = normalizeWordToken(rawWord);
  if (!norm) return null;
  const folded = foldVietnamese(norm);
  const prevFold = foldVietnamese(normalizeWordToken(prevRawWord));

  for (const rule of SINGLE_RULES) {
    if (rule.cjk && rule.cjk.test(norm)) return rule.kind;
    if (rule.en && rule.en.test(folded)) return rule.kind;
    if (rule.vi && rule.vi.test(norm)) {
      if (rule.kind === 'star' && folded === 'sao' && VI_SAO_INTERROGATIVE.test(prevFold)) {
        continue;
      }
      return rule.kind;
    }
  }
  return null;
}

/**
 * Scan an array of words for semantic geometric triggers (supports 2-word compounds & single tokens).
 * Returns [{ wordIdx, kind, token, compound }].
 */
export function matchLineSemantics(words) {
  if (!Array.isArray(words) || !words.length) return [];
  const matches = [];
  const usedIdx = new Set();

  // Pass 1: 2-word Vietnamese / English compounds (highest semantic precision)
  for (let i = 0; i < words.length - 1; i++) {
    const a = foldVietnamese(normalizeWordToken(words[i]));
    const b = foldVietnamese(normalizeWordToken(words[i + 1]));
    if (!a || !b) continue;
    const pair = a + ' ' + b;
    for (const [kind, re] of COMPOUND_RULES) {
      if (re.test(pair)) {
        // Attach on the second word (the noun/head in VN compounds like "ánh sao", "mặt trời")
        const anchorIdx = i + 1;
        if (!usedIdx.has(anchorIdx)) {
          usedIdx.add(i);
          usedIdx.add(anchorIdx);
          matches.push({ wordIdx: anchorIdx, kind, token: words[i] + ' ' + words[i + 1], compound: true });
        }
        break;
      }
    }
  }

  // Pass 2: Single-word matches (skip tokens already covered by a 2-word compound)
  for (let i = 0; i < words.length; i++) {
    if (usedIdx.has(i)) continue;
    const kind = matchSingleWordKind(words[i], i > 0 ? words[i - 1] : '');
    if (kind) {
      usedIdx.add(i);
      matches.push({ wordIdx: i, kind, token: words[i], compound: false });
    }
  }

  matches.sort((a, b) => a.wordIdx - b.wordIdx);
  return matches;
}

/**
 * Compute proportional geometric asset size in CSS px, maintaining 1:1 ratio from 1080p PC to 390x844 mobile.
 */
export function computeGeomSizePx({ fontSize = 64, sceneW = 1920, sceneH = 1080, sizeMul = 1 } = {}) {
  const sw = Math.max(160, Number(sceneW) || 1280);
  const sh = Math.max(160, Number(sceneH) || 720);
  const M0 = Math.min(sw, sh);
  const fs = Math.max(14, Number(fontSize) || 56);
  const mul = Math.max(0.45, Math.min(2.0, Number(sizeMul) || 1));
  const base = Math.max(M0 * 0.036, Math.min(M0 * 0.07, fs * 0.42));
  const wordCap = Math.max(16, fs * (0.5 + 0.28 * Math.min(mul, 1.6)));
  return Math.round(Math.max(14, Math.min(M0 * 0.115, wordCap, base * mul)));
}

/**
 * Plan semantic per-word geometric glyphs AND ambient Editorial Y2K line deco ornaments.
 * Also returns `takenSlots` ("wordIdx:anchor") and `takenWords` so Stickers never overlap semantic glyphs.
 */
export function planLineGeometry({
  words = [],
  seedStr = '',
  density = 'balanced',
  ambient = true,
  isChorus = false,
  hasHero = false,
  zScale = 1
} = {}) {
  const normDens = density === 'subtle' || density === 'rich' ? density : 'balanced';
  const maxGlyphs = normDens === 'subtle' ? 1 : normDens === 'rich' ? 3 : 2;
  const rng = seeded(hashStr('geom|' + seedStr));
  const zs = Math.max(0.25, Math.min(1.5, Number(zScale) || 1));

  // 1. Semantic word glyphs (deduplicate duplicate kinds on the same line unless rich)
  const rawMatches = matchLineSemantics(words);
  const picked = [];
  const seenKinds = new Set();
  for (const m of rawMatches) {
    if (picked.length >= maxGlyphs) break;
    if (seenKinds.has(m.kind) && normDens !== 'rich') continue;
    seenKinds.add(m.kind);
    picked.push(m);
  }

  const anchorPool = [...GEOM_ANCHORS];
  for (let i = anchorPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [anchorPool[i], anchorPool[j]] = [anchorPool[j], anchorPool[i]];
  }

  const wordGlyphs = [];
  const takenSlots = new Set();
  const takenWords = new Set();
  const nWords = words.length;

  picked.forEach((m, idx) => {
    let anchor = anchorPool[idx % anchorPool.length];
    if (nWords >= 3) {
      if (m.wordIdx === 0 && anchor.endsWith('r')) anchor = anchor[0] + 'l';
      else if (m.wordIdx === nWords - 1 && anchor.endsWith('l')) anchor = anchor[0] + 'r';
      else if (m.wordIdx > 0 && m.wordIdx < nWords - 1 && anchor !== 'tc' && anchor !== 'bc') {
        anchor = anchor.startsWith('t') ? 'tc' : 'bc';
      }
    }
    const rot = Math.round((rng() * 20 - 10) * 10) / 10;
    const scale = +(0.9 + rng() * 0.24).toFixed(2);
    const z = Math.round((20 + rng() * 26) * zs);
    const delayMs = Math.round(rng() * 75);
    const spinSlow = m.kind === 'star' || m.kind === 'sun' || m.kind === 'orbit' || m.kind === 'flower';
    wordGlyphs.push({
      wordIdx: m.wordIdx,
      kind: m.kind,
      token: m.token,
      anchor,
      rot,
      scale,
      z,
      delayMs,
      spinSlow
    });
    takenSlots.add(`${m.wordIdx}:${anchor}`);
    takenWords.add(m.wordIdx);
  });

  // 2. Ambient Editorial Y2K & Luminous Light-Streak line ornaments
  const ambientDecos = [];
  if (ambient && nWords > 0) {
    const roll = rng();
    let count = 0;
    if (normDens === 'subtle') {
      count = isChorus && roll < 0.6 ? 1 : 0;
    } else if (normDens === 'balanced') {
      count = isChorus || hasHero ? (roll < 0.92 ? 1 : 0) : (roll < 0.74 ? 1 : 0);
    } else {
      count = isChorus ? (roll < 0.8 ? 2 : 1) : (roll < 0.88 ? 2 : 1);
    }

    const pool = [...AMBIENT_KINDS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    // Bias slot 0 toward the luminous curved light-streak decos (~65%) so the streak aesthetic feels cohesive
    if (count > 0 && rng() < 0.65) {
      const streakPick = STREAK_AMBIENT_KINDS[Math.floor(rng() * STREAK_AMBIENT_KINDS.length)];
      const idx = pool.indexOf(streakPick);
      if (idx > 0) {
        pool.splice(idx, 1);
        pool.unshift(streakPick);
      }
    }
    for (let k = 0; k < count; k++) {
      const kind = pool[k % pool.length];
      const isBack = kind === 'orbit' || kind === 'brackets' || kind === 'cometOrbit';
      const z = isBack
        ? Math.round((-22 - rng() * 18) * zs)
        : Math.round((16 + rng() * 22) * zs);
      const tilt = Math.round((rng() * 14 - 7) * 10) / 10;
      const side = rng() < 0.5 ? -1 : 1;
      ambientDecos.push({ kind, z, tilt, side });
    }
  }

  return { wordGlyphs, takenSlots, takenWords, ambientDecos };
}

/**
 * Generate pure-vector layered luminous curved light-streak SVG markup for
 * ambient streak deco kinds ('ribbonArc', 'twinSweep', 'cometOrbit').
 * Zero CSS blur filters so 3D plane rendering stays 60 FPS GPU-light.
 */
export function buildStreakDecoSvg(kind, side = 1) {
  const flip = side < 0;
  if (kind === 'ribbonArc') {
    // Sweeping bold crescent light-ribbon + companion filament + leading star-glint
    const mainD = flip
      ? 'M 332 98 C 258 14, 108 12, 26 94'
      : 'M 28 98 C 102 14, 252 12, 334 94';
    const subD = flip
      ? 'M 308 112 C 236 42, 126 38, 56 106'
      : 'M 52 112 C 124 42, 234 38, 304 106';
    const hx = flip ? 26 : 334;
    const hy = 94;
    return {
      viewBox: '0 0 360 128',
      markup:
        `<path class="streak-deco-aura" d="${mainD}" fill="none" stroke="var(--geom-acc)" stroke-width="18" stroke-linecap="round" opacity=".16"/>` +
        `<path class="streak-deco-glow" d="${mainD}" fill="none" stroke="var(--geom-acc)" stroke-width="9" stroke-linecap="round" opacity=".32"/>` +
        `<path class="streak-deco-core" d="${mainD}" fill="none" stroke="var(--geom-hi, #fffaf5)" stroke-width="4.2" stroke-linecap="round" opacity=".92"/>` +
        `<path class="streak-deco-sub" d="${subD}" fill="none" stroke="var(--geom-acc)" stroke-width="2.4" stroke-linecap="round" opacity=".58"/>` +
        `<circle cx="${hx}" cy="${hy}" r="11" fill="var(--geom-acc)" opacity=".24"/>` +
        `<circle cx="${hx}" cy="${hy}" r="4.2" fill="var(--geom-hi, #fffdf8)" opacity=".95"/>` +
        `<path d="M ${hx - 12} ${hy} L ${hx + 12} ${hy} M ${hx} ${hy - 12} L ${hx} ${hy + 12}" stroke="var(--geom-hi, #fffdf8)" stroke-width="1.3" stroke-linecap="round" opacity=".82"/>`,
    };
  }
  if (kind === 'twinSweep') {
    // Twin counter-curving luminous S-ribbons framing opposite diagonal corners
    const topD = flip
      ? 'M 336 32 C 266 6, 178 16, 118 50'
      : 'M 24 32 C 94 6, 182 16, 242 50';
    const botD = flip
      ? 'M 24 114 C 96 142, 188 134, 248 98'
      : 'M 336 114 C 264 142, 172 134, 112 98';
    const hx1 = flip ? 118 : 242;
    const hx2 = flip ? 248 : 112;
    return {
      viewBox: '0 0 360 148',
      markup:
        `<path class="streak-deco-aura" d="${topD}" fill="none" stroke="var(--geom-acc)" stroke-width="15" stroke-linecap="round" opacity=".15"/>` +
        `<path class="streak-deco-core" d="${topD}" fill="none" stroke="var(--geom-hi, #fffaf5)" stroke-width="3.8" stroke-linecap="round" opacity=".9"/>` +
        `<path class="streak-deco-aura" d="${botD}" fill="none" stroke="var(--geom-acc)" stroke-width="14" stroke-linecap="round" opacity=".15"/>` +
        `<path class="streak-deco-core" d="${botD}" fill="none" stroke="var(--geom-acc)" stroke-width="3.6" stroke-linecap="round" opacity=".84"/>` +
        `<circle cx="${hx1}" cy="50" r="8.5" fill="var(--geom-acc)" opacity=".24"/><circle cx="${hx1}" cy="50" r="3.4" fill="var(--geom-hi, #fffdf8)" opacity=".95"/>` +
        `<circle cx="${hx2}" cy="98" r="7.5" fill="var(--geom-acc)" opacity=".24"/><circle cx="${hx2}" cy="98" r="3.0" fill="var(--geom-hi, #fffdf8)" opacity=".92"/>`,
    };
  }
  // 'cometOrbit': Tilted luminous orbital light-trail with bold sweeping crest & tail wake
  const arcD = flip
    ? 'M 326 66 C 296 14, 134 8, 42 54 C 14 68, 22 92, 66 106'
    : 'M 34 66 C 64 14, 226 8, 318 54 C 346 68, 338 92, 294 106';
  const wakeD = flip
    ? 'M 66 106 C 144 128, 286 122, 326 66'
    : 'M 294 106 C 216 128, 74 122, 34 66';
  const hx = flip ? 66 : 294;
  const hy = 106;
  return {
    viewBox: '0 0 360 132',
    markup:
      `<path d="${wakeD}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 8" opacity=".42"/>` +
      `<path class="streak-deco-aura" d="${arcD}" fill="none" stroke="var(--geom-acc)" stroke-width="17" stroke-linecap="round" opacity=".16"/>` +
      `<path class="streak-deco-glow" d="${arcD}" fill="none" stroke="var(--geom-acc)" stroke-width="8.5" stroke-linecap="round" opacity=".32"/>` +
      `<path class="streak-deco-core" d="${arcD}" fill="none" stroke="var(--geom-hi, #fffaf5)" stroke-width="4.0" stroke-linecap="round" opacity=".92"/>` +
      `<circle cx="${hx}" cy="${hy}" r="10.5" fill="var(--geom-acc)" opacity=".26"/>` +
      `<circle cx="${hx}" cy="${hy}" r="3.8" fill="var(--geom-hi, #fffdf8)" opacity=".95"/>`,
  };
}

/**
 * Resolve sticker placement so stickers never collide with semantic geometric glyphs on the same word/corner.
 */
export function resolveStickerSlot({ wordIdx, anchor, wordCount, takenSlots, takenWords }) {
  if (!takenSlots || !takenSlots.size) return { wordIdx, anchor };
  if (!takenSlots.has(`${wordIdx}:${anchor}`) && (!takenWords || !takenWords.has(wordIdx))) {
    return { wordIdx, anchor };
  }
  // Try an unused word first so each word stays visually calm
  if (takenWords && wordCount > takenWords.size) {
    for (let off = 1; off < wordCount; off++) {
      const cand = (wordIdx + off) % wordCount;
      if (!takenWords.has(cand) && !takenSlots.has(`${cand}:${anchor}`)) {
        return { wordIdx: cand, anchor };
      }
    }
  }
  // Otherwise pick the opposite corner on the same word
  const opposite = { tr: 'bl', tl: 'br', br: 'tl', bl: 'tr', tc: 'bc', bc: 'tc' };
  const alt = opposite[anchor] || 'bl';
  if (!takenSlots.has(`${wordIdx}:${alt}`)) return { wordIdx, anchor: alt };
  for (const a of GEOM_ANCHORS) {
    if (!takenSlots.has(`${wordIdx}:${a}`)) return { wordIdx, anchor: a };
  }
  return { wordIdx, anchor: alt };
}

// Editorial Y2K hairline vector SVG markup (64x64 viewBox, non-scaling-stroke, uses currentColor + --accent)
export const GEOM_SVG_CATALOG = {
  star:
    '<path d="M32 4C33.4 20.8 43.2 30.6 60 32C43.2 33.4 33.4 43.2 32 60C30.6 43.2 20.8 33.4 4 32C20.8 30.6 30.6 20.8 32 4Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 14V50M14 32H50" stroke="var(--geom-hi)" stroke-width="1" opacity=".68" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="51" cy="13" r="2.2" fill="currentColor"/><circle cx="14" cy="49" r="1.5" fill="var(--geom-hi)" opacity=".8"/>',

  moon:
    '<path d="M40.5 11.5A21.5 21.5 0 1 0 53 45.2A17.2 17.2 0 1 1 40.5 11.5Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="32" cy="32" r="26" fill="none" stroke="var(--geom-hi)" stroke-width="1" stroke-dasharray="2.5 5.5" opacity=".56" vector-effect="non-scaling-stroke"/>' +
    '<path d="M48 14L49.2 17.8L53 19L49.2 20.2L48 24L46.8 20.2L43 19L46.8 17.8Z" fill="currentColor"/>',

  sun:
    '<circle cx="32" cy="32" r="12" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="32" cy="32" r="5" fill="none" stroke="var(--geom-hi)" stroke-width="1.1" opacity=".75" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 5V14M32 50V59M5 32H14M50 32H59M13 13L19.5 19.5M44.5 44.5L51 51M51 13L44.5 19.5M19.5 44.5L13 51" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>',

  heart:
    '<path d="M32 54C32 54 10 39.8 10 23.8C10 15.8 16.2 10.5 23.2 10.5C27.5 10.5 30.6 12.8 32 16.2C33.4 12.8 36.5 10.5 40.8 10.5C47.8 10.5 54 15.8 54 23.8C54 39.8 32 54 32 54Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '<path d="M22 25H27L29.5 20.5L33 29.5L35.8 25H42" fill="none" stroke="var(--geom-hi)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity=".82" vector-effect="non-scaling-stroke"/>',

  lightning:
    '<path d="M37 5L14 35H30L26 59L50 28H34L37 5Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/>' +
    '<path d="M12 16H18M15 13V19M46 47H52M49 44V50" stroke="var(--geom-hi)" stroke-width="1.15" stroke-linecap="round" opacity=".72" vector-effect="non-scaling-stroke"/>',

  fire:
    '<path d="M32 6C39 17 49 26 49 38C49 48.2 41.4 56 32 56C22.6 56 15 48.2 15 38C15 28 23 20 26 14C26.5 19.5 29.5 21.5 32 6Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 25C35.5 31 40 35.5 40 41.5C40 46.2 36.4 49.5 32 49.5C27.6 49.5 24 46.2 24 41.5C24 36.2 28.5 31 32 25Z" fill="none" stroke="var(--geom-hi)" stroke-width="1.2" opacity=".8" vector-effect="non-scaling-stroke"/>',

  rain:
    '<path d="M22 10L15 26C13.6 29.2 15.8 32.5 19.2 32.5C22.6 32.5 24.8 29.2 23.4 26Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.4" vector-effect="non-scaling-stroke"/>' +
    '<path d="M44 16L37 32C35.6 35.2 37.8 38.5 41.2 38.5C44.6 38.5 46.8 35.2 45.4 32Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.4" vector-effect="non-scaling-stroke"/>' +
    '<ellipse cx="32" cy="51" rx="20" ry="5.5" fill="none" stroke="var(--geom-hi)" stroke-width="1.15" opacity=".72" vector-effect="non-scaling-stroke"/>' +
    '<ellipse cx="32" cy="51" rx="10" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.1" opacity=".6" vector-effect="non-scaling-stroke"/>',

  wing:
    '<path d="M32 42C24 30 14 22 6 18C9 27 14 34 21 38C15 38 11 36 8 34C12 42 19 46 28 46L32 50L36 46C45 46 52 42 56 34C53 36 49 38 43 38C50 34 55 27 58 18C50 22 40 30 32 42Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="32" cy="24" r="2.2" fill="var(--geom-hi)"/>',

  flower:
    '<g fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.4" vector-effect="non-scaling-stroke">' +
    '<ellipse cx="32" cy="17" rx="5.5" ry="11"/><ellipse cx="32" cy="47" rx="5.5" ry="11"/>' +
    '<ellipse cx="17" cy="32" rx="11" ry="5.5"/><ellipse cx="47" cy="32" rx="11" ry="5.5"/>' +
    '</g>' +
    '<circle cx="32" cy="32" r="5" fill="var(--geom-hi)" opacity=".92"/>',

  diamond:
    '<polygon points="32,5 56,32 32,59 8,32" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
    '<polygon points="32,16 45,32 32,48 19,32" fill="none" stroke="var(--geom-hi)" stroke-width="1.1" opacity=".75" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 5V59M8 32H56" stroke="currentColor" stroke-width=".95" opacity=".46" vector-effect="non-scaling-stroke"/>',

  crown:
    '<path d="M10 47L14 20L25 31L32 14L39 31L50 20L54 47Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/>' +
    '<line x1="10" y1="53" x2="54" y2="53" stroke="var(--geom-hi)" stroke-width="1.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="32" cy="10" r="2" fill="currentColor"/><circle cx="14" cy="16" r="1.6" fill="var(--geom-hi)"/><circle cx="50" cy="16" r="1.6" fill="var(--geom-hi)"/>',

  time:
    '<circle cx="32" cy="32" r="23" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 12V16M32 48V52M12 32H16M48 32H52" stroke="var(--geom-hi)" stroke-width="1.2" stroke-linecap="round" opacity=".72" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 19V32L42 38" fill="none" stroke="var(--geom-hi)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="32" cy="32" r="2.2" fill="currentColor"/>',

  eye:
    '<path d="M6 32C14 19 23 14 32 14C41 14 50 19 58 32C50 45 41 50 32 50C23 50 14 45 6 32Z" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="32" cy="32" r="10.5" fill="none" stroke="var(--geom-hi)" stroke-width="1.3" vector-effect="non-scaling-stroke"/>' +
    '<path d="M32 25L34 30L39 32L34 34L32 39L30 34L25 32L30 30Z" fill="currentColor"/>',

  wave:
    '<path d="M4 28C11 18 18 18 25 28C32 38 39 38 46 28C51 21 56 21 60 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
    '<path d="M4 39C11 29 18 29 25 39C32 49 39 49 46 39C51 32 56 32 60 39" fill="none" stroke="var(--geom-hi)" stroke-width="1.25" stroke-linecap="round" opacity=".76" vector-effect="non-scaling-stroke"/>',

  orbit:
    '<circle cx="32" cy="32" r="11" fill="var(--geom-fill)" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
    '<ellipse cx="32" cy="32" rx="27" ry="10.5" transform="rotate(-24 32 32)" fill="none" stroke="var(--geom-hi)" stroke-width="1.35" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="52" cy="21" r="2.4" fill="currentColor"/>',

  infinity:
    '<path d="M21 21C14 21 9 26 9 32C9 38 14 43 21 43C29 43 35 21 43 21C50 21 55 26 55 32C55 38 50 43 43 43C35 43 29 21 21 21Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="15" cy="32" r="1.8" fill="var(--geom-hi)"/><circle cx="49" cy="32" r="1.8" fill="var(--geom-hi)"/>'
};
