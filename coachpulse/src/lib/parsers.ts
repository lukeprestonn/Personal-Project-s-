import Papa from 'papaparse';
import type { ISODate, ParsedCheckIn, RawCheckInText, StrengthStatus } from '../types/checkin';

type FieldKey =
  | 'clientName' | 'checkInDate' | 'weeksOut' | 'bodyweight' | 'weightUnit' | 'reportedWeightDelta'
  | 'adherencePct' | 'sleepHours' | 'stressLevel' | 'cardioMinutes' | 'steps'
  | 'pumpsRating' | 'strengthStatus' | 'ignore';

// First match wins, so specific patterns sit above general ones.
// Shared by text labels and CSV headers: add new wordings here.
const FIELD_PATTERNS: [FieldKey, RegExp][] = [
  ['ignore', /\b(e ?mail|phone|goal weight|target weight|starting weight|previous weight|last weeks? weight)\b/],
  ['clientName', /^(client|athlete|full )?\s*name$|^(client|athlete)$/],
  ['weeksOut', /\bweeks? out\b/],
  ['checkInDate', /^(check ?in |submission )?date$|^timestamp$|^submitted( at| on)?$|^week (of|ending)$/],
  ['weightUnit', /^(weight )?units?$/],
  ['reportedWeightDelta', /\bweight\b.*\b(loss|lost|gain|gained|change|delta|diff|difference)\b|\bweight (\+ )?(loss|gain)\b|^(weekly )?(change|delta)$/],
  ['bodyweight', /\b(current|body|average|avg|todays|morning|fasted)\s*weight\b|\bbodyweight\b|^weight( (lbs?|kgs?|pounds))?$|\bweigh ?in\b/],
  ['adherencePct', /\b(adherence|compliance)\b|\bon plan\b/],
  ['sleepHours', /\bsleep\b/],
  ['stressLevel', /\bstress\b/],
  ['cardioMinutes', /\bcardio\b/],
  ['steps', /\bsteps?\b/],
  ['pumpsRating', /\bpumps?\b/],
  ['strengthStatus', /\bstrength\b/],
];

const TAG_NAMES = ['digestion', 'hunger', 'energy', 'mood', 'libido', 'soreness', 'recovery', 'cravings', 'water', 'injury', 'pain'];

const normalizeLabel = (label: string) =>
  label.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9+]+/g, ' ').trim();

const matchField = (label: string): FieldKey | null => {
  const normalized = normalizeLabel(label);
  return FIELD_PATTERNS.find(([, pattern]) => pattern.test(normalized))?.[0] ?? null;
};

const tagName = (label: string) => {
  const normalized = normalizeLabel(label);
  return TAG_NAMES.find((t) => new RegExp(`\\b${t}\\b`).test(normalized)) ?? normalized.replace(/ /g, '_');
};

// ---------- value parsers ----------

/** First number in a string; a range like "6-7" or "8 to 10k" returns the midpoint. */
function readNumber(value: string): number | null {
  const match = value.replace(/(\d),(?=\d{3}\b)/g, '$1')
    .match(/(\d+(?:\.\d+)?)(\s*k\b)?(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)(\s*k\b)?)?/i);
  if (!match) return null;
  const [, low, lowK, high, highK] = match;
  const first = Number(low) * (lowK || highK ? 1000 : 1);
  return high ? (first + Number(high) * (highK ? 1000 : 1)) / 2 : first;
}

/** A number that opens the answer ("about 7", "6-7"). Numbers buried in prose are not trusted. */
function leadingNumber(value: string): number | null {
  const match = value.match(/^\s*(?:(?:about|around|approx\.?|roughly|avg\.?|average|~)\s*)?(\d[\d.,]*(?:\s*k\b)?(?:\s*(?:-|–|to)\s*\d[\d.,]*(?:\s*k\b)?)?)(?!\s*(?:x\s*\d|×|times\b|:\d|\d))/i);
  return match ? readNumber(match[1]!) : null;
}

const inRange = (n: number | null, min: number, max: number) =>
  n !== null && n >= min && n <= max ? n : null;

/** "7/10", "4 out of 5", "6-7" or "3" -> 0-10 */
function readRating(value: string): number | null {
  const scaled = value.match(/(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(5|10)\b/i);
  if (scaled) return inRange((Number(scaled[1]) * 10) / Number(scaled[2]), 0, 10);
  return inRange(leadingNumber(value), 0, 10);
}

function readPercent(value: string): number | null {
  if (/\d\s*(\/|out of)\s*(5|10)\b/i.test(value)) {
    const rating = readRating(value);
    return rating === null ? null : rating * 10;
  }
  // Spreadsheets often export 95% as 0.95
  if (/^\s*(0\.\d+|1\.0+)\s*$/.test(value)) return Number(value) * 100;
  const percent = value.match(/(\d+(?:\.\d+)?)\s*%/);
  return inRange(percent ? Number(percent[1]) : leadingNumber(value), 0, 100);
}

function readDelta(value: string): number | null {
  if (/^\s*(none|no change|same|maintained)\b/i.test(value)) return 0;
  const n = readNumber(value);
  if (n === null) return null;
  return /(^|\s)[-−–]\s*\.?\d|\b(down|loss|lost|dropped)\b/i.test(value) ? -n : n;
}

function readSleep(value: string): number | null {
  // "7h30", or an answer that is just "7:30". A later "3:00" is a clock time.
  const hm = value.match(/(\d{1,2})\s*(?:h|hrs?|hours?)\s*([0-5]\d)\b/i) ?? value.match(/^\s*(\d{1,2}):([0-5]\d)\s*$/);
  if (hm) return inRange(Number(hm[1]) + Number(hm[2]) / 60, 0, 24);
  const hours = value.match(/(\d+(?:\.\d+)?(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?)\s*(?:h|hrs?|hours?)\b/i);
  return inRange(hours ? readNumber(hours[1]!) : leadingNumber(value), 0, 24);
}

function readSteps(value: string): number | null {
  const n = readNumber(value);
  return n === null ? null : Math.round(n);
}

/** Handles "40 min, 7k steps" by returning both parts. */
function readCardio(value: string) {
  const stepsText = value.match(/([\d.,]+\s*k?(?:\s*(?:-|–|to)\s*[\d.,]+\s*k?)?)\s*(?:daily\s*)?steps?\b/i);
  const rest = stepsText ? value.replace(stepsText[0], ' ') : value;
  const multiplied = /\d\s*(x|×|times)\s*\d/i.test(rest);
  const time = rest.match(/(\d+(?:\.\d+)?(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?)\s*(min|mins|minutes|hrs?|hours?)\b/i);
  let minutes: number | null = null;
  if (!multiplied) {
    if (time) minutes = readNumber(time[1]!)! * (/^h/i.test(time[2]!) ? 60 : 1);
    else if (/^\s*\d+\s*$/.test(rest)) minutes = Number(rest);
    else if (/^\s*(none|no cardio)\b/i.test(rest)) minutes = 0;
  }
  return { minutes, steps: stepsText ? readSteps(stepsText[1]!) : null };
}

export function readStrength(value: string): StrengthStatus {
  let text = value.toLowerCase().replace(/['’]/g, '');
  let stable = false;
  // Consume negations first so "not decreasing" is not read as "decreasing".
  text = text.replace(
    /\b(not|no|hasnt|havent|isnt|without)\s+(\w+\s+)?(decreas\w*|declin\w*|drop\w*|down|los[st]\w*|weaker|increas\w*|up|improv\w*|chang\w*)/g,
    () => { stable = true; return ' '; },
  );
  const down = /\b(down|decreas\w*|declin\w*|drop\w*|weaker|los[st]\w*|worse|struggl\w*|regress\w*)\b/.test(text);
  const up = /\b(up|increas\w*|improv\w*|stronger|prs?|better|climbing|progress\w*)\b/.test(text);
  if (up && down) return 'mixed';
  if (down) return 'down';
  if (up) return 'up';
  if (stable || /\b(same|stable|steady|holding|maintain\w*|consistent|unchanged|good|solid)\b/.test(text)) return 'stable';
  return 'unknown';
}

// ---------- dates ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function toISO(year: number, month: number, day: number): ISODate | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** ISO, US M/D/Y, or "May 20[, 2026]". Bare "4/10" ratings are not treated as dates. */
export function parseDate(value: string, reference = new Date()): ISODate | null {
  const iso = value.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return toISO(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const named = value.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(\d{4}))?/i);
  if (named) {
    const month = MONTHS.indexOf(named[1]!.toLowerCase()) + 1;
    const day = Number(named[2]);
    const year = named[3];
    if (year) return toISO(year.length === 2 ? 2000 + Number(year) : Number(year), month, day);
    const current = reference.getFullYear();
    const grace = reference.getTime() + 7 * 86_400_000;
    const useLastYear = Date.UTC(current, month - 1, day) > grace;
    return toISO(useLastYear ? current - 1 : current, month, day);
  }

  // Require an explicit 2- or 4-digit year for numeric slash dates so "4/10" scales never become dates.
  const numericWithYear = value.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/);
  if (numericWithYear) {
    const month = Number(numericWithYear[1]);
    const day = Number(numericWithYear[2]);
    const yearRaw = numericWithYear[3]!;
    const year = yearRaw.length === 2 ? 2000 + Number(yearRaw) : Number(yearRaw);
    return toISO(year, month, day);
  }

  return null;
}

// ---------- freeform prose fallback ----------

function extractFromProse(result: ParsedCheckIn, prose: string): void {
  const cleaned = prose.replace(/\s+/g, ' ').trim();
  if (!cleaned) return;

  if (result.weeksOut === null) {
    const wks = cleaned.match(/\b(\d+(?:\.\d+)?)\s*(?:weeks?|wks?)\s*out\b/i);
    if (wks) result.weeksOut = Number(wks[1]);
  }

  if (result.bodyweight === null) {
    const bw = cleaned.match(
      /\b(?:morning|fasted|current|body|scale)?\s*(?:weight|bw|weigh(?:ed|ing)?\s*(?:in)?)\b[^0-9]{0,20}(\d{2,3}(?:\.\d+)?)\s*(lbs?|kgs?)?\b/i
    );
    if (bw) {
      if (bw[2] && /kg/i.test(bw[2])) result.weightUnit = 'kg';
      result.bodyweight = inRange(Number(bw[1]), 50, 600);
    }
  }

  if (result.reportedWeightDelta === null) {
    const delta = cleaned.match(
      /\b(?:down|lost|dropped|up|gained)\s+(?:about|around|roughly|~)?\s*(\d+(?:\.\d+)?)\s*(?:lbs?|kgs?)?(?:\s+(?:from\s+(?:last|past)\s+week|this\s+week))?\b/i
    );
    if (delta) {
      const val = Number(delta[1]);
      const isDown = /\b(down|lost|dropped)\b/i.test(delta[0]);
      result.reportedWeightDelta = isDown ? -val : val;
    }
  }

  if (result.sleepHours === null) {
    result.sleepHours = readSleep(cleaned);
  }

  if (result.steps === null) {
    const stepsMatch = cleaned.match(/~?\s*(\d[\d.,]*\s*k?)\s*(?:daily\s*)?steps?\b/i);
    if (stepsMatch) {
      result.steps = readSteps(stepsMatch[1]!);
    }
  }

  if (result.cardioMinutes === null) {
    const cardioMatch = cleaned.match(
      /\b(\d+(?:\.\d+)?)\s*(?:min|mins|minutes?)\s*(?:of\s+)?(?:cardio|incline\s+walk|walk|stairmaster|liss|hiit|treadmill|bike)?\b/i
    );
    if (cardioMatch) {
      result.cardioMinutes = Number(cardioMatch[1]);
    }
  }

  if (result.adherencePct === null) {
    const adh = cleaned.match(/\b(?:adherence|compliance|diet|nutrition)\b[^0-9%]{0,20}(\d{1,3})\s*%/i);
    if (adh) {
      result.adherencePct = inRange(Number(adh[1]), 0, 100);
    }
  }

  if (result.stressLevel === null) {
    const stress = cleaned.match(
      /\bstress(?:\s+levels?)?\b[^0-9]{0,20}(\d{1,2})\s*(?:\/\s*10)?\b/i
    );
    if (stress) {
      result.stressLevel = inRange(Number(stress[1]), 0, 10);
    }
  }

  if (result.pumpsRating === null) {
    const pumps = cleaned.match(/\bpumps?\b[^0-9]{0,20}(\d{1,2})\s*(?:\/\s*10)?\b/i);
    if (pumps) {
      const rating = inRange(Number(pumps[1]), 0, 10);
      result.pumpsRating = rating;
      result.tags.pumps = { raw: pumps[0], rating };
    }
  }

  if (result.strengthStatus === 'unknown') {
    const strengthSentence = cleaned
      .split(/[.!?]+/)
      .find((s) => /\b(strength|lifts?|pressing|squat|bench|row|pull|deadlift)\b/i.test(s));
    if (strengthSentence) {
      const status = readStrength(strengthSentence);
      if (status !== 'unknown') {
        result.strengthStatus = status;
        result.tags.strength = { raw: strengthSentence.trim(), rating: null };
      }
    }
  }
}

// ---------- assembly ----------

function emptyCheckIn(source: ParsedCheckIn['source'], rawText: string): ParsedCheckIn {
  return {
    source, rawText,
    clientName: null, checkInDate: null, weeksOut: null,
    bodyweight: null, weightUnit: 'lb', reportedWeightDelta: null,
    adherencePct: null, sleepHours: null, stressLevel: null,
    cardioMinutes: null, steps: null, pumpsRating: null,
    strengthStatus: 'unknown', tags: {}, warnings: [],
  };
}

function applyField(result: ParsedCheckIn, label: string, value: string, reference: Date): void {
  const field = matchField(label);
  if (field === 'ignore' || !value) return;

  const keepAsTag = () => {
    result.tags[tagName(label)] = { raw: value, rating: readRating(value) };
  };
  const set = <K extends keyof ParsedCheckIn>(key: K, parsed: ParsedCheckIn[K] | null) => {
    if (parsed === null) {
      result.warnings.push(`Could not read ${String(key)} from "${value}"`);
      keepAsTag();
    } else if (result[key] === null || result[key] === 'unknown') {
      result[key] = parsed;
    } else {
      keepAsTag(); // e.g. both diet and training adherence
    }
  };

  switch (field) {
    case 'clientName': result.clientName = value; break;
    case 'checkInDate': set('checkInDate', parseDate(value, reference)); break;
    case 'weeksOut': set('weeksOut', readNumber(value)); break;
    case 'weightUnit': result.weightUnit = /kg|kilo/i.test(value) ? 'kg' : 'lb'; break;
    case 'bodyweight':
      if (/\bkgs?\b|kilo/i.test(`${label} ${value}`)) result.weightUnit = 'kg';
      set('bodyweight', inRange(readNumber(value), 50, 600));
      break;
    case 'reportedWeightDelta': set('reportedWeightDelta', readDelta(value)); break;
    case 'adherencePct': set('adherencePct', readPercent(value)); break;
    case 'sleepHours': set('sleepHours', readSleep(value)); break;
    case 'stressLevel': set('stressLevel', readRating(value)); break;
    case 'steps': set('steps', readSteps(value)); break;
    case 'cardioMinutes': {
      const cardio = readCardio(value);
      if (cardio.steps !== null) result.steps ??= cardio.steps;
      if (cardio.minutes !== null || cardio.steps === null) set('cardioMinutes', cardio.minutes);
      break;
    }
    case 'pumpsRating':
      result.tags.pumps = { raw: value, rating: readRating(value) };
      result.pumpsRating = readRating(value);
      break;
    case 'strengthStatus':
      result.strengthStatus = readStrength(value);
      result.tags.strength = { raw: value, rating: null };
      break;
    default:
      keepAsTag();
  }
}

// ---------- raw text ----------

const CHAT_PREFIX = /^\[?\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]?\s*(?:-\s*)?[^:]{1,40}:\s*/i;

/** Splits on new lines and on " / " (used when a template is collapsed onto one line). */
const toSegments = (text: string) =>
  text.split(/\r?\n|\s+\/\s+/)
    .map((line) => line.replace(CHAT_PREFIX, '').replace(/[*_]/g, '').replace(/^\s*(?:[-•>]|\d{1,2}[.)])\s+/, '').trim())
    .filter(Boolean);

export function parseCheckInText({ text, clientName, referenceDate = new Date() }: RawCheckInText): ParsedCheckIn {
  const result = emptyCheckIn('text', text);
  const fields: { label: string; value: string }[] = [];
  const preamble: string[] = [];
  const unlabelledSegments: string[] = [];

  for (const segment of toSegments(text)) {
    const match = segment.match(/^([^:?]{2,90}?)\s*(\?\s*:?|:)\s*(.*)$/);
    const label = match?.[1] ?? '';
    // An unknown label only counts if it looks like a heading: a question, ALL CAPS, or a short "Title:".
    const isLabel = match && (matchField(label) !== null || match[2]!.startsWith('?')
      || label === label.toUpperCase() || /^[A-Z][A-Za-z]*(?: [A-Za-z]+){0,2}$/.test(label.trim()));
    if (isLabel) {
      fields.push({ label, value: match[3]!.trim() });
    } else if (fields.length) {
      const last = fields[fields.length - 1]!;
      last.value = `${last.value} ${segment}`.trim();
      unlabelledSegments.push(segment);
    } else {
      preamble.push(segment);
      unlabelledSegments.push(segment);
    }
  }

  const header = preamble.filter((s) => !/[.!?]/.test(s)).join(' ');
  const weeksOut = header.match(/(\d+(?:\.\d+)?)\s*weeks?\s*out/i);
  if (weeksOut) result.weeksOut = Number(weeksOut[1]);
  // Only infer a date from a short header/date line without ratings like "4/10".
  if (header && header.length <= 60 && !/\b\d+\s*\/\s*10\b/.test(header)) {
    result.checkInDate = parseDate(header, referenceDate);
  }

  for (const { label, value } of fields) applyField(result, label, value, referenceDate);

  // Extract from unlabelled prose sentences/paragraphs for any fields still missing.
  if (unlabelledSegments.length) {
    extractFromProse(result, unlabelledSegments.join(' '));
  }

  result.clientName = clientName?.trim() || result.clientName;

  if (!fields.length && !unlabelledSegments.length) {
    result.warnings.push('No check-in details found. Enter the values manually.');
  }
  if (!result.checkInDate) result.warnings.push('No check-in date found.');
  if (result.bodyweight === null) result.warnings.push('No bodyweight found.');
  return result;
}

// ---------- CSV ----------

export type CsvParseResult = { checkIns: ParsedCheckIn[]; errors: string[] };

/** Accepts CSV text (read files with `await file.text()`). One row per check-in. */
export function parseCheckInCsv(csv: string, referenceDate = new Date()): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });
  const errors = parsed.errors.map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);

  const checkIns = parsed.data.map((row, index) => {
    const cells = Object.entries(row)
      .filter((cell): cell is [string, string] => typeof cell[1] === 'string')
      .map(([header, value]) => [header, value.trim()] as const);
    const result = emptyCheckIn('csv', cells.map(([h, v]) => `${h}: ${v}`).join('\n'));
    // Apply the unit column first so it is set regardless of column order.
    cells.sort(([a], [b]) => Number(matchField(b) === 'weightUnit') - Number(matchField(a) === 'weightUnit'));
    for (const [header, value] of cells) applyField(result, header, value, referenceDate);
    if (!result.checkInDate) result.warnings.push(`Row ${index + 2}: no usable date.`);
    return result;
  });

  return { checkIns, errors };
}