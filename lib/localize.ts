import { Language, translations } from './translations';

/**
 * Canonical lookup from any saved English/Hinglish/Hindi service, crop,
 * payment method, status, or label variant back to our translation key.
 */
const TERM_ALIAS_TO_KEY: Record<string, keyof typeof translations.english> = {
  // Services
  water: 'water',
  'water / irrigation': 'water',
  irrigation: 'water',
  sinchai: 'water',
  paani: 'water',
  'paani / sinchai': 'water',
  'पानी / सिंचाई': 'water',
  पानी: 'water',
  सिंचाई: 'water',

  tractor: 'tractor',
  'tractor / ploughing': 'tractor',
  'tractor / jotai': 'tractor',
  jotai: 'tractor',
  ploughing: 'tractor',
  'ट्रैक्टर / जुताई': 'tractor',
  ट्रैक्टर: 'tractor',
  जुताई: 'tractor',

  spray: 'spray',
  'spray / pesticide': 'spray',
  'dawai spray': 'spray',
  pesticide: 'spray',
  'दवाई छिड़काव': 'spray',
  दवाई: 'spray',

  seeds: 'seeds',
  'seeds / khad': 'seeds',
  'beej / khad': 'seeds',
  beej: 'seeds',
  khad: 'seeds',
  fertilizer: 'seeds',
  'बीज / खाद': 'seeds',

  labor: 'labor',
  'labor / mazdoori': 'labor',
  'mazdoor / labor': 'labor',
  mazdoori: 'labor',
  mazdoor: 'labor',
  मज़दूरी: 'labor',
  मजदूरी: 'labor',

  remark: 'remarkModeLabel',
  'other / remark': 'remarkModeLabel',
  'seedha hisab / remark': 'remarkModeLabel',
  'सीधा हिसाब': 'remarkModeLabel',

  // Crops
  wheat: 'wheat',
  gehun: 'wheat',
  'gehun (wheat)': 'wheat',
  'wheat (gehun)': 'wheat',
  गेहूं: 'wheat',

  paddy: 'paddy',
  dhan: 'paddy',
  'dhan (paddy)': 'paddy',
  'paddy (dhan)': 'paddy',
  धान: 'paddy',

  potato: 'potato',
  aloo: 'potato',
  aaloo: 'potato',
  'aaloo (potato)': 'potato',
  'potato (aaloo)': 'potato',
  आलू: 'potato',

  sugarcane: 'sugarcane',
  ganna: 'sugarcane',
  'ganna (sugarcane)': 'sugarcane',
  'sugarcane (ganna)': 'sugarcane',
  गन्ना: 'sugarcane',

  mustard: 'mustard',
  sarson: 'mustard',
  sarso: 'mustard',
  'sarso (mustard)': 'mustard',
  'mustard (sarso)': 'mustard',
  सरसों: 'mustard',

  maize: 'maize',
  makka: 'maize',
  'makka (maize)': 'maize',
  'maize (makka)': 'maize',
  मक्का: 'maize',

  mentha: 'mentha',
  'mentha (pudina)': 'mentha',
  'mentha (peppermint)': 'mentha',
  pudina: 'mentha',
  मेंथा: 'mentha',

  vegetables: 'vegetables',
  sabzi: 'vegetables',
  'sabzi (vegetables)': 'vegetables',
  'vegetables (sabzi)': 'vegetables',
  सब्ज़ी: 'vegetables',
  सब्जी: 'vegetables',

  other: 'other',
  anya: 'other',
  अन्य: 'other',

  // Payment methods
  cash: 'cash',
  nagad: 'cash',
  nakad: 'cash',
  'nakad (cash)': 'cash',
  'नकद (कैश)': 'cash',
  नकद: 'cash',
  कैश: 'cash',

  upi: 'upi',
  'phonepe / upi': 'upi',
  'फोनपे / upi': 'upi',
  फोनपे: 'upi',

  bank: 'bank',
  बैंक: 'bank',

  // Common labels
  unknown: 'unknownVillage',
  'unknown village': 'unknownVillage',
  अज्ञात: 'unknownVillage',
  'गांव नहीं लिखा': 'unknownVillage',
  'gaon nahi likha': 'unknownVillage',
  'my shop / khata': 'myKhataTitle',
  'agri services ledger': 'myKhataTitle',
  'मेरा खेती खाता': 'myKhataTitle',
};

const EXTRA_HINDI_DICT: Record<string, string> = {
  ramveer: 'रामवीर',
  rampur: 'रामपुर',
  singh: 'सिंह',
  kumar: 'कुमार',
  sharma: 'शर्मा',
  verma: 'वर्मा',
  yadav: 'यादव',
  patel: 'पटेल',
  gangwar: 'गंगवार',
  kisan: 'किसान',
  farmer: 'किसान',
  mitra: 'मित्र',
  operator: 'संचालक',
  krishi: 'कृषि',
  seva: 'सेवा',
  kendra: 'केंद्र',
  khata: 'खाता',
  ledger: 'बही-खाता',
  default: 'सामान्य',
  tubewell: 'ट्यूबवेल',
  boring: 'बोरिंग',
  diesel: 'डीज़ल',
  pump: 'पंप',
  engine: 'इंजन',
  canal: 'नहर',
  nahar: 'नहर',
  motor: 'मोटर',
  paid: 'चुक्ता',
  pending: 'बकाया',
  partial: 'आंशिक',
  received: 'प्राप्त',
  advance: 'अग्रिम',
  balance: 'बकाया',
  total: 'कुल',
  bigha: 'बीघा',
  today: 'आज',
  yesterday: 'कल',
  morning: 'सुबह',
  evening: 'शाम',
  night: 'रात',
  near: 'पास',
  ke: 'के',
  ka: 'का',
  ki: 'की',
  ko: 'को',
  se: 'से',
  aur: 'और',
  me: 'में',
  mein: 'में',
  hai: 'है',
  paisa: 'पैसा',
  paise: 'पैसे',
  udhar: 'उधार',
  jama: 'जमा',
  baaki: 'बकाया',
  note: 'नोट',
};

const CONSONANTS: [string, string][] = [
  ['ksh', 'क्ष'],
  ['gya', 'ज्ञ'],
  ['shh', 'ष'],
  ['chh', 'छ'],
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['ch', 'च'],
  ['jh', 'झ'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['sh', 'श'],
  ['ng', 'ंग'],
  ['k', 'क'],
  ['q', 'क'],
  ['g', 'ग'],
  ['c', 'क'],
  ['j', 'ज'],
  ['z', 'ज़'],
  ['t', 'त'],
  ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'],
  ['f', 'फ'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'],
  ['r', 'र'],
  ['l', 'ल'],
  ['v', 'व'],
  ['w', 'व'],
  ['s', 'स'],
  ['h', 'ह'],
];

const VOWELS_INDEPENDENT: [string, string][] = [
  ['aa', 'आ'],
  ['ee', 'ई'],
  ['oo', 'ऊ'],
  ['ai', 'ऐ'],
  ['au', 'औ'],
  ['ou', 'औ'],
  ['ei', 'ऐ'],
  ['a', 'अ'],
  ['i', 'इ'],
  ['u', 'उ'],
  ['e', 'ए'],
  ['o', 'ओ'],
];

const VOWEL_MATRAS: [string, string][] = [
  ['aa', 'ा'],
  ['ee', 'ी'],
  ['oo', 'ू'],
  ['ai', 'ै'],
  ['au', 'ौ'],
  ['ou', 'ौ'],
  ['ei', 'ै'],
  ['a', 'ा'],
  ['i', 'ि'],
  ['u', 'ु'],
  ['e', 'े'],
  ['o', 'ो'],
];

function romanWordToDevanagari(rawWord: string): string {
  const clean = rawWord.trim();
  if (!clean || !/[a-zA-Z]/.test(clean)) return rawWord;

  const lower = clean.toLowerCase();
  if (EXTRA_HINDI_DICT[lower]) {
    return EXTRA_HINDI_DICT[lower];
  }

  let out = '';
  let i = 0;

  while (i < lower.length) {
    const slice = lower.slice(i);

    const cons = CONSONANTS.find(([rom]) => slice.startsWith(rom));
    if (cons) {
      const [romCons, devCons] = cons;
      i += romCons.length;
      const after = lower.slice(i);

      const matra = VOWEL_MATRAS.find(([rom]) => after.startsWith(rom));
      if (matra) {
        const [romVowel, devMatra] = matra;
        if (romVowel === 'a' && i + 1 < lower.length && !after.startsWith('aa')) {
          // Inherent 'a' between consonants does not take aa-matra unless word ends in 'a'
          const nextAfterA = lower.slice(i + 1);
          const nextIsCons = CONSONANTS.some(([r]) => nextAfterA.startsWith(r));
          if (nextIsCons) {
            out += devCons;
            i += 1;
            continue;
          }
        }
        out += devCons + devMatra;
        i += romVowel.length;
      } else {
        const nextIsCons = CONSONANTS.some(([r]) => after.startsWith(r));
        if (nextIsCons && i < lower.length && romCons !== 'n' && romCons !== 'ng') {
          out += devCons;
        } else {
          out += devCons;
        }
      }
      continue;
    }

    const vowel = VOWELS_INDEPENDENT.find(([rom]) => slice.startsWith(rom));
    if (vowel) {
      out += vowel[1];
      i += vowel[0].length;
      continue;
    }

    out += clean[i];
    i += 1;
  }

  return out;
}

/**
 * Converts Hinglish / Roman words cleanly into Devanagari script for Hindi display/saving.
 */
export function romanToDevanagari(text: string): string {
  if (!text) return '';
  return text
    .split(/(\s+|[.,/()-]+)/)
    .map((part) => (/^[a-zA-Z]+$/.test(part) ? romanWordToDevanagari(part) : part))
    .join('');
}

const DEV_VOWELS: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'ee',
  उ: 'u',
  ऊ: 'oo',
  ऋ: 'ri',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  अं: 'an',
  अः: 'ah',
};

const DEV_MATRAS: Record<string, string> = {
  'ा': 'a',
  'ि': 'i',
  'ी': 'ee',
  'ु': 'u',
  'ू': 'oo',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ं': 'n',
  'ँ': 'n',
  'ः': 'h',
  '्': '',
};

const DEV_CONSONANTS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  ज़: 'z',
  झ: 'jh',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ड़: 'r',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  फ़: 'f',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
  क्ष: 'ksh',
  त्र: 'tr',
  ज्ञ: 'gy',
};

/**
 * Converts Devanagari script into readable Roman/Hinglish text.
 */
export function devanagariToRoman(text: string): string {
  if (!text) return '';
  let out = '';
  const chars = Array.from(text);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (DEV_VOWELS[ch]) {
      out += DEV_VOWELS[ch];
      continue;
    }
    if (DEV_CONSONANTS[ch]) {
      const base = DEV_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next && DEV_MATRAS[next] !== undefined) {
        out += base + DEV_MATRAS[next];
        i += 1;
        const afterMatra = chars[i + 1];
        if (afterMatra && (afterMatra === 'ं' || afterMatra === 'ँ')) {
          out += 'n';
          i += 1;
        }
      } else {
        const isWordEnd = !next || /\s|[.,/()-]/.test(next);
        out += isWordEnd ? base : `${base}a`;
      }
      continue;
    }
    if (DEV_MATRAS[ch] !== undefined) {
      out += DEV_MATRAS[ch];
      continue;
    }
    out += ch;
  }

  return out.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

/**
 * Translates any stored service, crop, payment method, status, or farm term
 * into the selected language dynamically (even if saved previously in another language).
 */
export function localizeStoredTerm(raw: string | undefined | null, language: Language): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const t = translations[language];
  const directKey = trimmed as keyof typeof t;
  if (t[directKey]) {
    return t[directKey];
  }

  const normalized = trimmed.toLowerCase();
  const aliasKey = TERM_ALIAS_TO_KEY[normalized];
  if (aliasKey && t[aliasKey]) {
    return t[aliasKey];
  }

  return localizeDisplayText(trimmed, language);
}

/**
 * Aligns user-entered text (names, villages, notes, custom crops) to the active language script.
 */
export function localizeDisplayText(raw: string | undefined | null, language: Language): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const aliasKey = TERM_ALIAS_TO_KEY[trimmed.toLowerCase()];
  if (aliasKey && translations[language][aliasKey]) {
    return translations[language][aliasKey];
  }

  const hasLatin = /[a-zA-Z]/.test(trimmed);
  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);

  if (language === 'hindi' && hasLatin && !hasDevanagari) {
    return romanToDevanagari(trimmed);
  }
  if (language !== 'hindi' && hasDevanagari && !hasLatin) {
    return devanagariToRoman(trimmed);
  }
  return trimmed;
}

/**
 * Normalizes user text at save time so when the app is in Hindi and user types on
 * an English keyboard, it saves cleanly in Devanagari (while Hinglish/English keeps Roman).
 */
export function alignInputForSave(raw: string, language: Language): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (language === 'hindi' && /[a-zA-Z]/.test(trimmed) && !/[\u0900-\u097F]/.test(trimmed)) {
    return romanToDevanagari(trimmed);
  }
  return trimmed;
}

/**
 * Formats ISO dates using the selected language locale.
 */
export function formatLocalizedDate(
  isoOrDate: string | Date,
  language: Language,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
  const locale = language === 'hindi' ? 'hi-IN' : 'en-IN';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(locale, options);
}
