// Pure bilingual subtitle, offline Kana/Hangul romanization, and secondary LRC merger.
// Mirrors cleanly into index.html (CEF standalone) and studio.html.

const HIRA_RE = /[\u3040-\u309f]/;
const KATA_RE = /[\u30a0-\u30ff]/;
const HANGUL_RE = /[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/;
const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
const LATIN_RE = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/;

export function detectScript(text) {
  const s = String(text || '');
  if (!s.trim()) return 'other';
  if (HIRA_RE.test(s) || KATA_RE.test(s)) return 'ja';
  if (HANGUL_RE.test(s)) return 'ko';
  if (CJK_RE.test(s)) return 'zh';
  if (LATIN_RE.test(s)) return 'latin';
  return 'other';
}

// Kata -> Hira normalization for unified Hepburn lookup
function kataToHira(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += s[i];
    }
  }
  return out;
}

const KANA_DIGRAPHS = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho', しぇ: 'she',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', ちぇ: 'che',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo', じぇ: 'je',
  ぢゃ: 'ja', ぢゅ: 'ju', ぢょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo'
};

const KANA_MONO = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo'
};

export function kanaToRomaji(text) {
  const src = kataToHira(String(text || ''));
  let out = '';
  let geminate = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === 'っ') {
      geminate = true;
      continue;
    }
    if (ch === 'ー') {
      const m = out.match(/[aeiou]$/i);
      if (m) out += m[0];
      continue;
    }
    const pair = src.slice(i, i + 2);
    let rom = '';
    if (KANA_DIGRAPHS[pair]) {
      rom = KANA_DIGRAPHS[pair];
      i++;
    } else if (KANA_MONO[ch]) {
      rom = KANA_MONO[ch];
    } else {
      geminate = false;
      out += ch === '　' ? ' ' : ch;
      continue;
    }
    if (ch === 'ん') {
      const nextCh = src[i + 1] || '';
      const nextRom = KANA_DIGRAPHS[src.slice(i + 1, i + 3)] || KANA_MONO[nextCh] || '';
      if (/^[aiueoy]/.test(nextRom)) rom = "n'";
    }
    if (geminate) {
      if (rom.startsWith('ch')) out += 't';
      else if (/^[bcdfghjklmnpqrstvwxyz]/.test(rom)) out += rom[0];
      geminate = false;
    }
    out += rom;
  }
  return out.replace(/\s+/g, ' ').trim();
}

// Revised Romanization of Korean (algorithmic Hangul decomposition 0xAC00..0xD7A3)
const KO_INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const KO_MEDIAL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const KO_FINAL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
const KO_FINAL_LIAISON = ['', 'g', 'kk', 'gs', 'n', 'nj', 'nh', 'd', 'r', 'lg', 'lm', 'lb', 'ls', 'lt', 'lp', 'lh', 'm', 'b', 'bs', 's', 'ss', 'ng', 'j', 'ch', 'k', 't', 'p', 'h'];

export function hangulToRomanized(text) {
  const s = String(text || '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = code - 0xac00;
      const ini = Math.floor(idx / 588);
      const med = Math.floor((idx % 588) / 28);
      const fin = idx % 28;
      // Liaison when next syllable starts with silent 'ㅇ' (initial index 11)
      let nextIsVowel = false;
      if (i + 1 < s.length) {
        const nc = s.charCodeAt(i + 1);
        if (nc >= 0xac00 && nc <= 0xd7a3) {
          nextIsVowel = Math.floor((nc - 0xac00) / 588) === 11;
        }
      }
      const tail = fin > 0 ? (nextIsVowel ? KO_FINAL_LIAISON[fin] : KO_FINAL[fin]) : '';
      out += KO_INITIAL[ini] + KO_MEDIAL[med] + tail;
    } else {
      out += s[i];
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

// Offline romanization that avoids ugly half-Kanji/half-Romaji output:
// - Korean Hangul: always 100% phonetic -> full Revised Romanization.
// - Japanese Kana without Kanji: 100% phonetic -> full Hepburn Romaji.
// - Kanji / Chinese / Latin: returns '' (relies on romalrc / user secondary LRC).
export function autoRomanizeLine(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  const script = detectScript(s);
  if (script === 'ko') {
    const res = hangulToRomanized(s);
    return HANGUL_RE.test(res) ? '' : res;
  }
  if (script === 'ja') {
    if (CJK_RE.test(s)) return '';
    const res = kanaToRomaji(s);
    return (HIRA_RE.test(res) || KATA_RE.test(res)) ? '' : res;
  }
  return '';
}

function normCompare(s) {
  return String(s || '').toLowerCase().replace(/[\s.,!?'"()\-–—~…·]+/g, '');
}

export function parseTimedLrcLines(raw) {
  const out = [];
  if (!raw || typeof raw !== 'string') return out;
  const tagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of raw.split(/\r?\n/)) {
    const times = [];
    let m;
    tagRe.lastIndex = 0;
    while ((m = tagRe.exec(rawLine))) {
      const frac = m[3] ? +m[3] / (m[3].length === 3 ? 1000 : m[3].length === 2 ? 100 : 10) : 0;
      times.push(+m[1] * 60 + +m[2] + frac);
    }
    if (!times.length) continue;
    const text = rawLine
      .replace(tagRe, '')
      .replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, '')
      .trim();
    if (!text) continue;
    for (const t of times) out.push({ t, text });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

export function mergeSecondaryLrc(lines, secRaw, field = 'trans', toleranceSec = 0.55) {
  const base = Array.isArray(lines) ? lines.map((l) => ({ ...l })) : [];
  if (!base.length || !secRaw) return base;
  const sec = parseTimedLrcLines(secRaw);
  if (!sec.length) return base;
  const key = field === 'roma' ? 'roma' : 'trans';

  for (const item of sec) {
    let bestIdx = -1;
    let bestDiff = toleranceSec + 1e-6;
    for (let i = 0; i < base.length; i++) {
      const diff = Math.abs((base[i].t || 0) - item.t);
      if (diff <= bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const mainNorm = normCompare(base[bestIdx].text);
      const secNorm = normCompare(item.text);
      if (secNorm && secNorm !== mainNorm) {
        base[bestIdx][key] = item.text;
      }
    }
  }
  return base;
}

export function resolveSubtitleDisplay({ text = '', roma = '', trans = '', subMode = 'auto', isChorus = false } = {}) {
  const mode = ['auto', 'roma', 'trans', 'both', 'off'].includes(subMode) ? subMode : 'auto';
  if (mode === 'off') return { roma: '', trans: '' };

  const mainNorm = normCompare(text);
  let r = String(roma || '').trim();
  if (!r) r = autoRomanizeLine(text);
  if (normCompare(r) === mainNorm) r = '';

  let tr = String(trans || '').trim();
  if (normCompare(tr) === mainNorm) tr = '';
  if (tr && r && normCompare(tr) === normCompare(r)) r = '';

  if (mode === 'roma') return { roma: r, trans: '' };
  if (mode === 'trans') return { roma: '', trans: tr };
  if (mode === 'both') return { roma: r, trans: tr };

  // 'auto' — clean cinematic subtitle policy:
  // Prioritize translation (1 crisp line); if none, show romanization for non-Latin scripts.
  // Never clutter the screen with two lines in auto mode.
  if (tr) return { roma: '', trans: tr };
  if (r) return { roma: r, trans: '' };
  return { roma: '', trans: '' };
}
