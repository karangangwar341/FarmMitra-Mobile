import { Language } from './translations';
import { LocalFarmer } from './db';
import { ServiceRateConfig, SinchaiRateSettings, resolveSinchaiRate } from './store';
import { devanagariToRoman, romanToDevanagari } from './localize';

export interface ParsedVoiceCommand {
  rawText: string;
  isPayment: boolean;
  isRemark: boolean;
  farmerId?: string;
  farmerName?: string;
  spokenFarmerName?: string;
  amount?: number;
  method: 'CASH' | 'UPI' | 'BANK';
  service: string;
  crop: string;
  area: number;
  ratePerBigha: number;
  dateIso: string;
  dateLabelKey: 'today' | 'yesterday' | 'custom';
  notes?: string;
  source: 'local' | 'gemini';
}

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

const SPOKEN_NUMBER_WORDS: Record<string, number> = {
  aadha: 0.5,
  adha: 0.5,
  half: 0.5,
  आधा: 0.5,
  dedh: 1.5,
  डेढ़: 1.5,
  dhai: 2.5,
  ढाई: 2.5,
  ek: 1,
  one: 1,
  एक: 1,
  do: 2,
  two: 2,
  दो: 2,
  teen: 3,
  three: 3,
  तीन: 3,
  char: 4,
  chaar: 4,
  four: 4,
  चार: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  पांच: 5,
  पाँच: 5,
  chhah: 6,
  cheh: 6,
  six: 6,
  छह: 6,
  saat: 7,
  seven: 7,
  सात: 7,
  aath: 8,
  eight: 8,
  आठ: 8,
  nau: 9,
  nine: 9,
  नौ: 9,
  das: 10,
  ten: 10,
  दस: 10,
  bees: 20,
  बीस: 20,
  pachaas: 50,
  पचास: 50,
  sau: 100,
  सौ: 100,
  hazaar: 1000,
  hajar: 1000,
  हज़ार: 1000,
  हजार: 1000,
};

function normalizeDigitsAndNumbers(input: string): string {
  let out = '';
  for (const ch of input) {
    const idx = DEVANAGARI_DIGITS.indexOf(ch);
    out += idx >= 0 ? idx.toString() : ch;
  }
  return out;
}

function extractNumbers(normalized: string): number[] {
  const nums: number[] = [];
  const regexMatches = normalized.match(/\d+(?:\.\d+)?/g);
  if (regexMatches) {
    for (const m of regexMatches) {
      const val = parseFloat(m);
      if (!Number.isNaN(val) && val > 0) nums.push(val);
    }
  }

  if (nums.length > 0) return nums;

  // Fallback to spoken word multiplier (e.g. "paanch sau" -> 500, "ek hazaar" -> 1000)
  const words = normalized.split(/\s+/);
  let i = 0;
  while (i < words.length) {
    const w = words[i].replace(/[^\p{L}\p{N}]/gu, '');
    const val = SPOKEN_NUMBER_WORDS[w];
    if (val !== undefined) {
      const nextW = (words[i + 1] || '').replace(/[^\p{L}\p{N}]/gu, '');
      const nextVal = SPOKEN_NUMBER_WORDS[nextW];
      if ((nextVal === 100 || nextVal === 1000) && val < 100) {
        nums.push(val * nextVal);
        i += 2;
        continue;
      }
      nums.push(val);
    }
    i++;
  }
  return nums;
}

function matchFarmerFuzzy(
  text: string,
  farmers: LocalFarmer[]
): { farmer?: LocalFarmer; spokenCandidate?: string } {
  const lower = text.toLowerCase();
  const romanFromHindi = devanagariToRoman(text).toLowerCase();
  const devFromRoman = romanToDevanagari(text);

  let best: { farmer: LocalFarmer; score: number } | null = null;

  for (const f of farmers) {
    const fOrig = f.name.trim().toLowerCase();
    const fRoman = devanagariToRoman(f.name).trim().toLowerCase();
    const fDev = romanToDevanagari(f.name).trim();

    const fullVariants = Array.from(new Set([fOrig, fRoman, fDev.toLowerCase()].filter(Boolean)));
    let score = 0;

    for (const v of fullVariants) {
      if (v.length < 2) continue;
      if (lower.includes(v) || romanFromHindi.includes(v) || devFromRoman.includes(v)) {
        score = Math.max(score, v.length * 10);
      }
    }

    if (score === 0) {
      const tokens = fRoman.split(/\s+/).filter((t) => t.length >= 3);
      for (const tok of tokens) {
        if (lower.includes(tok) || romanFromHindi.includes(tok)) {
          score = Math.max(score, tok.length * 5);
        }
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { farmer: f, score };
    }
  }

  if (best) {
    return { farmer: best.farmer };
  }

  // Extract name token before postpositions like ka / kaa / ki / ke / ko / ne / se
  const postPosMatch = text.match(
    /(?:aaj|kal|parso|today|yesterday)?\s*([^\d\s,]+)\s+(?:ka|kaa|ki|ke|ko|ne|se|का|की|के|को|ने|से)\b/i
  );
  return {
    spokenCandidate: postPosMatch?.[1]?.trim(),
  };
}

/**
 * Offline-first rule parser for Hindi, Hinglish, and English voice commands
 * such as "aaj ramu kaa 100 bhugtan aaya" or "ramveer 3 bigha dhan sinchai".
 */
export function parseVoiceCommandLocal(params: {
  text: string;
  farmers: LocalFarmer[];
  activeRates: ServiceRateConfig[];
  sinchaiRates: SinchaiRateSettings;
}): ParsedVoiceCommand {
  const { text, farmers, activeRates, sinchaiRates } = params;
  const digitNormalized = normalizeDigitsAndNumbers(text.trim());
  const lower = digitNormalized.toLowerCase();
  const roman = devanagariToRoman(digitNormalized).toLowerCase();
  const combined = `${lower} ${roman}`;

  // Date resolution
  const d = new Date();
  let dateLabelKey: 'today' | 'yesterday' | 'custom' = 'today';
  if (
    combined.includes('yesterday') ||
    /\bkal\b/.test(combined) ||
    digitNormalized.includes('कल')
  ) {
    d.setDate(d.getDate() - 1);
    dateLabelKey = 'yesterday';
  } else if (/\bparso\b/.test(combined) || digitNormalized.includes('परसों')) {
    d.setDate(d.getDate() - 2);
    dateLabelKey = 'custom';
  }

  // Payment vs Work classification
  const hasWorkUnit =
    combined.includes('bigha') ||
    digitNormalized.includes('बीघा') ||
    combined.includes('biswa');

  const paymentScore = [
    'bhugtan',
    'भुगतान',
    'jama',
    'जमा',
    'mila',
    'mile',
    'मिला',
    'मिले',
    'aaya',
    'aaye',
    'आया',
    'आये',
    'diye',
    'diya',
    'दिए',
    'दिया',
    'payment',
    'paid',
    'collect',
    'received',
    'wapsi',
    'वापसी',
    'cash',
    'नकद',
    'nagad',
    'nakad',
    'upi',
    'phonepe',
    'gpay',
    'bank',
  ].filter((kw) => combined.includes(kw) || digitNormalized.includes(kw)).length;

  let service = 'water';
  let isRemark = false;
  if (
    combined.includes('tractor') ||
    combined.includes('jotai') ||
    combined.includes('plough') ||
    digitNormalized.includes('ट्रैक्टर') ||
    digitNormalized.includes('जुताई')
  ) {
    service = 'tractor';
  } else if (
    combined.includes('spray') ||
    combined.includes('dawai') ||
    combined.includes('pesticide') ||
    digitNormalized.includes('दवाई') ||
    digitNormalized.includes('छिड़काव')
  ) {
    service = 'spray';
  } else if (
    combined.includes('beej') ||
    combined.includes('khad') ||
    combined.includes('seed') ||
    digitNormalized.includes('बीज') ||
    digitNormalized.includes('खाद')
  ) {
    service = 'seeds';
  } else if (
    combined.includes('labor') ||
    combined.includes('mazdoor') ||
    combined.includes('mazdoori') ||
    digitNormalized.includes('मज़दूरी') ||
    digitNormalized.includes('मजदूरी')
  ) {
    service = 'labor';
  } else if (
    combined.includes('paani') ||
    combined.includes('pani') ||
    combined.includes('water') ||
    combined.includes('sinchai') ||
    digitNormalized.includes('पानी') ||
    digitNormalized.includes('सिंचाई')
  ) {
    service = 'water';
  }

  const hasExplicitWorkKeyword =
    hasWorkUnit ||
    [
      'tractor',
      'jotai',
      'spray',
      'dawai',
      'beej',
      'khad',
      'mazdoor',
      'paani',
      'pani',
      'sinchai',
      'water',
      'ट्रैक्टर',
      'जुताई',
      'दवाई',
      'बीज',
      'खाद',
      'पानी',
      'सिंचाई',
    ].some((kw) => combined.includes(kw) || digitNormalized.includes(kw));

  const isPayment = !hasWorkUnit && paymentScore > 0 && (!hasExplicitWorkKeyword || combined.includes('bhugtan') || digitNormalized.includes('भुगतान') || combined.includes('jama') || digitNormalized.includes('जमा') || combined.includes('aaya') || digitNormalized.includes('आया'));

  // Payment method
  let method: 'CASH' | 'UPI' | 'BANK' = 'CASH';
  if (
    combined.includes('upi') ||
    combined.includes('phonepe') ||
    combined.includes('gpay') ||
    combined.includes('online') ||
    digitNormalized.includes('फोनपे')
  ) {
    method = 'UPI';
  } else if (combined.includes('bank') || combined.includes('transfer') || digitNormalized.includes('बैंक')) {
    method = 'BANK';
  }

  // Crop detection
  let crop = 'wheat';
  if (combined.includes('dhan') || combined.includes('paddy') || digitNormalized.includes('धान')) {
    crop = 'paddy';
  } else if (
    combined.includes('aloo') ||
    combined.includes('aaloo') ||
    combined.includes('potato') ||
    digitNormalized.includes('आलू')
  ) {
    crop = 'potato';
  } else if (combined.includes('ganna') || combined.includes('sugarcane') || digitNormalized.includes('गन्ना')) {
    crop = 'sugarcane';
  } else if (combined.includes('sarso') || combined.includes('mustard') || digitNormalized.includes('सरसों')) {
    crop = 'mustard';
  } else if (combined.includes('makka') || combined.includes('maize') || digitNormalized.includes('मक्का')) {
    crop = 'maize';
  } else if (combined.includes('mentha') || combined.includes('pudina') || digitNormalized.includes('मेंथा')) {
    crop = 'mentha';
  } else if (combined.includes('sabzi') || combined.includes('vegetable') || digitNormalized.includes('सब्ज़')) {
    crop = 'vegetables';
  }

  const numbers = extractNumbers(lower);
  const firstNumber = numbers[0];

  const { farmer, spokenCandidate } = matchFarmerFuzzy(digitNormalized, farmers);
  const { rate } = resolveSinchaiRate(service, crop, activeRates, sinchaiRates);

  if (isPayment) {
    return {
      rawText: text,
      isPayment: true,
      isRemark: false,
      farmerId: farmer?.id,
      farmerName: farmer?.name,
      spokenFarmerName: spokenCandidate,
      amount: firstNumber || 0,
      method,
      service,
      crop,
      area: 1,
      ratePerBigha: rate,
      dateIso: d.toISOString(),
      dateLabelKey,
      source: 'local',
    };
  }

  const area = hasWorkUnit && firstNumber ? firstNumber : !hasWorkUnit && firstNumber && firstNumber <= 25 ? firstNumber : 1;
  const directAmt =
    !hasWorkUnit && firstNumber && firstNumber > 25 ? firstNumber : undefined;

  if (directAmt && !hasExplicitWorkKeyword) {
    isRemark = true;
    service = 'remark';
    crop = 'other';
  }

  return {
    rawText: text,
    isPayment: false,
    isRemark,
    farmerId: farmer?.id,
    farmerName: farmer?.name,
    spokenFarmerName: spokenCandidate,
    amount: directAmt ?? Number((area * rate).toFixed(2)),
    method,
    service,
    crop,
    area,
    ratePerBigha: directAmt ? directAmt : rate,
    dateIso: d.toISOString(),
    dateLabelKey,
    notes: isRemark ? text.trim() : undefined,
    source: 'local',
  };
}

/**
 * Optional Gemini Flash parser when user configures their Gemini API key in Settings.
 * Always falls back cleanly to parseVoiceCommandLocal when offline or on any error.
 */
export async function parseVoiceCommandSmart(params: {
  text: string;
  farmers: LocalFarmer[];
  activeRates: ServiceRateConfig[];
  sinchaiRates: SinchaiRateSettings;
  geminiApiKey?: string | null;
  language: Language;
}): Promise<ParsedVoiceCommand> {
  const localParsed = parseVoiceCommandLocal(params);
  const apiKey = params.geminiApiKey?.trim();
  if (!apiKey || !params.text.trim()) {
    return localParsed;
  }

  try {
    const farmerRoster = params.farmers.slice(0, 60).map((f) => `${f.id}:${f.name}`).join(', ');
    const prompt = `Extract an agricultural service/payment ledger entry from this Hindi/Hinglish/English sentence: "${params.text}".
Known farmers (id:name): [${farmerRoster}].
Services allowed: water, tractor, spray, seeds, labor, remark.
Crops allowed: wheat, paddy, potato, sugarcane, mustard, maize, mentha, vegetables, other.
Methods allowed: CASH, UPI, BANK.
Respond ONLY in JSON with keys: {"isPayment": boolean, "farmerId": string|null, "spokenFarmerName": string|null, "amount": number|null, "method": "CASH"|"UPI"|"BANK", "service": string, "crop": string, "area": number, "dayOffset": number}.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!res.ok) return localParsed;
    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJson) return localParsed;

    const ai = JSON.parse(rawJson);
    const matchedFarmer =
      params.farmers.find((f) => f.id === ai.farmerId) ||
      (ai.spokenFarmerName
        ? matchFarmerFuzzy(ai.spokenFarmerName, params.farmers).farmer
        : undefined);

    const d = new Date();
    const offset = typeof ai.dayOffset === 'number' ? ai.dayOffset : 0;
    d.setDate(d.getDate() + offset);
    const service = ai.service || localParsed.service;
    const crop = ai.crop || localParsed.crop;
    const { rate } = resolveSinchaiRate(
      service,
      crop,
      params.activeRates,
      params.sinchaiRates
    );
    const area = typeof ai.area === 'number' && ai.area > 0 ? ai.area : 1;

    return {
      rawText: params.text,
      isPayment: Boolean(ai.isPayment),
      isRemark: service === 'remark',
      farmerId: matchedFarmer?.id || localParsed.farmerId,
      farmerName: matchedFarmer?.name || localParsed.farmerName,
      spokenFarmerName: ai.spokenFarmerName || localParsed.spokenFarmerName,
      amount:
        typeof ai.amount === 'number' && ai.amount > 0
          ? ai.amount
          : Number((area * rate).toFixed(2)),
      method: ai.method === 'UPI' || ai.method === 'BANK' ? ai.method : 'CASH',
      service,
      crop,
      area,
      ratePerBigha: rate,
      dateIso: d.toISOString(),
      dateLabelKey: offset === -1 ? 'yesterday' : offset === 0 ? 'today' : 'custom',
      source: 'gemini',
    };
  } catch {
    return localParsed;
  }
}
