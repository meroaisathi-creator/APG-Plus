/**
 * Official Nepal Bikram Sambat (BS) <-> Gregorian (AD) Date Converter.
 *
 * Covers BS 1970-01-01 (AD 1913-04-13) through BS 2090-12-30 (AD 2034-04-13),
 * including the verified Nepal Panchanga corrections for BS 2081, 2082, and 2083.
 *
 * All calendar arithmetic uses UTC midnight timestamps so conversions are
 * 100% deterministic regardless of host timezone (including Asia/Kathmandu UTC+05:45).
 */

export interface BsDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..32
}

export const BS_MIN_YEAR = 1970;
export const BS_MAX_YEAR = 2090;

export const AD_MIN_DATE = '1913-04-13';
export const AD_MAX_DATE = '2034-04-13';

const MS_PER_DAY = 86_400_000;
const BS_EPOCH_UTC_MS = Date.UTC(1913, 3, 13); // 1970-01-01 BS === 1913-04-13 AD

export const BS_MONTH_NAMES_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const BS_MONTH_NAMES_NE = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पौष',
  'माघ',
  'फाल्गुन',
  'चैत',
] as const;

/**
 * Packed 2-bit-per-month offset from 29 days for each BS year 1970..2090.
 * Month m (1..12) has `29 + ((encoded >>> ((m - 1) * 2)) & 3)` days.
 * Includes official Panchanga month-length updates through BS 2083.
 */
const ENCODED_BS_MONTH_LENGTHS: readonly number[] = [
  5315258, 5314490, 9459438, 8673005, 5315258, 5315066, 9459438, 8673005,
  5315258, 5314298, 9459438, 5327594, 5315258, 5314298, 9459438, 5327594,
  5315258, 5314286, 9459438, 5315306, 5315258, 5314286, 8673006, 5315306,
  5315258, 5265134, 8673006, 5315258, 5315258, 9459438, 8673005, 5315258,
  5314298, 9459438, 8673005, 5315258, 5314298, 9459438, 8473322, 5315258,
  5314298, 9459438, 5327594, 5315258, 5314298, 9459438, 5327594, 5315258,
  5314286, 8673006, 5315306, 5315258, 5265134, 8673006, 5315306, 5315258,
  9459438, 8673005, 5315258, 5314490, 9459438, 8673005, 5315258, 5314298,
  9459438, 8473325, 5315258, 5314298, 9459438, 5327594, 5315258, 5314298,
  9459438, 5327594, 5315258, 5314286, 9459438, 5315306, 5315258, 5265134,
  8673006, 5315306, 5315258, 5265134, 8673006, 5315258, 5314490, 9459438,
  8673005, 5315258, 5314298, 9459438, 8669933, 5315258, 5314298, 9459438,
  8473322, 5315258, 5314298, 9459438, 5327594, 5315258, 5314286, 9459438,
  5315306, 5315258, 5265134, 8673006, 5315306, 5315258, 5265134, 8673006,
  5315258, 5315258, 5527226, 5528046, 5527277, 5528250, 5528057, 5527277,
  5527277,
];

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'] as const;

// Precomputed cumulative day offsets at the start of each BS year for O(1) lookup.
const YEAR_START_OFFSETS: number[] = (() => {
  const offsets: number[] = [0];
  let running = 0;
  for (let i = 0; i < ENCODED_BS_MONTH_LENGTHS.length; i++) {
    const enc = ENCODED_BS_MONTH_LENGTHS[i];
    for (let m = 0; m < 12; m++) {
      running += 29 + ((enc >>> (m * 2)) & 3);
    }
    offsets.push(running);
  }
  return offsets;
})();

const TOTAL_SUPPORTED_DAYS = YEAR_START_OFFSETS[YEAR_START_OFFSETS.length - 1];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toNepaliDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => NEPALI_DIGITS[Number(d)]);
}

export function fromNepaliDigits(input: string): string {
  return input.replace(/[०-९]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

export function getDaysInBsMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || year < BS_MIN_YEAR || year > BS_MAX_YEAR) {
    throw new RangeError(`BS year ${year} is outside supported range (${BS_MIN_YEAR}-${BS_MAX_YEAR}).`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`BS month ${month} must be an integer between 1 and 12.`);
  }
  const encoded = ENCODED_BS_MONTH_LENGTHS[year - BS_MIN_YEAR];
  return 29 + ((encoded >>> ((month - 1) * 2)) & 3);
}

export function getDaysInBsYear(year: number): number {
  if (!Number.isInteger(year) || year < BS_MIN_YEAR || year > BS_MAX_YEAR) {
    throw new RangeError(`BS year ${year} is outside supported range (${BS_MIN_YEAR}-${BS_MAX_YEAR}).`);
  }
  const idx = year - BS_MIN_YEAR;
  return YEAR_START_OFFSETS[idx + 1] - YEAR_START_OFFSETS[idx];
}

export function isValidAdDate(adDateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(adDateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseAdDateUtcMs(adDateStr: string): number {
  const cleaned = adDateStr.trim();
  if (!isValidAdDate(cleaned)) {
    throw new Error(`Invalid AD date format or calendar date: "${adDateStr}" (expected YYYY-MM-DD).`);
  }
  const [y, m, d] = cleaned.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function parseBsDateString(bsStr: string): BsDate {
  const normalized = fromNepaliDigits(bsStr.trim()).replace(/\//g, '-');
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalized);
  if (!match) {
    throw new Error(`Invalid BS date format: "${bsStr}" (expected YYYY-MM-DD).`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidBsDate(year, month, day)) {
    throw new Error(`Invalid BS calendar date: "${bsStr}".`);
  }
  return { year, month, day };
}

export function isValidBsDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < BS_MIN_YEAR || year > BS_MAX_YEAR) return false;
  if (month < 1 || month > 12) return false;
  const maxDay = getDaysInBsMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function formatBsIso(bs: BsDate): string {
  return `${bs.year}-${pad2(bs.month)}-${pad2(bs.day)}`;
}

export function formatBsReadable(bsInput: string | BsDate, lang: 'en' | 'ne' = 'en'): string {
  let bs: BsDate;
  if (typeof bsInput === 'string') {
    try {
      bs = parseBsDateString(bsInput);
    } catch {
      return bsInput;
    }
  } else {
    bs = bsInput;
  }
  if (lang === 'ne') {
    const monthNe = BS_MONTH_NAMES_NE[bs.month - 1] ?? '';
    return `${toNepaliDigits(bs.year)} ${monthNe} ${toNepaliDigits(bs.day)}`;
  }
  const monthEn = BS_MONTH_NAMES_EN[bs.month - 1] ?? '';
  return `${bs.day} ${monthEn} ${bs.year}`;
}

/**
 * Formats a BS date in official Nepal municipal letterhead notation
 * with Nepali digits separated by Purna Biram (`।`), e.g. `२०८३।०९।१५`.
 */
export function formatBsDanda(bsInput: string | BsDate): string {
  let bs: BsDate;
  if (typeof bsInput === 'string') {
    try {
      bs = parseBsDateString(bsInput);
    } catch {
      return toNepaliDigits(bsInput);
    }
  } else {
    bs = bsInput;
  }
  return toNepaliDigits(`${bs.year}।${pad2(bs.month)}।${pad2(bs.day)}`);
}

/**
 * Formats a Nepal Fiscal Year Patra Sankhya in municipal letterhead style,
 * expanding 2-digit ending years (`2083/84` or `२०८३/८४`) to 3-digit `२०८३/०८४`.
 */
export function formatPatraSankhyaNe(patraSankhya: string): string {
  const trimmed = patraSankhya.trim();
  if (!trimmed) return '';
  const ascii = fromNepaliDigits(trimmed);
  const fyMatch = /^(\d{4})\/(\d{2})$/.exec(ascii);
  if (fyMatch) {
    return toNepaliDigits(`${fyMatch[1]}/0${fyMatch[2]}`);
  }
  return toNepaliDigits(trimmed);
}

/**
 * Converts a Gregorian AD date (`YYYY-MM-DD` or `Date`) to Bikram Sambat (`BsDate`).
 */
export function adToBs(adInput: string | Date): BsDate {
  let targetUtcMs: number;
  if (adInput instanceof Date) {
    if (Number.isNaN(adInput.getTime())) {
      throw new Error('Invalid Date instance passed to adToBs.');
    }
    targetUtcMs = Date.UTC(
      adInput.getUTCFullYear(),
      adInput.getUTCMonth(),
      adInput.getUTCDate()
    );
  } else {
    targetUtcMs = parseAdDateUtcMs(adInput);
  }

  const dayOffset = Math.round((targetUtcMs - BS_EPOCH_UTC_MS) / MS_PER_DAY);
  if (dayOffset < 0 || dayOffset >= TOTAL_SUPPORTED_DAYS) {
    throw new RangeError(
      `AD date is outside supported BS range (${AD_MIN_DATE} to ${AD_MAX_DATE}).`
    );
  }

  // Binary search for the BS year containing dayOffset
  let low = 0;
  let high = ENCODED_BS_MONTH_LENGTHS.length - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (YEAR_START_OFFSETS[mid] <= dayOffset && dayOffset < YEAR_START_OFFSETS[mid + 1]) {
      low = mid;
      break;
    }
    if (dayOffset < YEAR_START_OFFSETS[mid]) {
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }

  const year = BS_MIN_YEAR + low;
  let remaining = dayOffset - YEAR_START_OFFSETS[low];

  for (let month = 1; month <= 12; month++) {
    const dim = getDaysInBsMonth(year, month);
    if (remaining < dim) {
      return { year, month, day: remaining + 1 };
    }
    remaining -= dim;
  }

  throw new Error('Unexpected overflow during AD to BS conversion.');
}

export function adToBsString(adInput: string | Date): string {
  return formatBsIso(adToBs(adInput));
}

export function tryAdToBsString(adDateStr: string): string | null {
  try {
    return adToBsString(adDateStr);
  } catch {
    return null;
  }
}

/**
 * Converts a Bikram Sambat date (`YYYY-MM-DD`, `YYYY/MM/DD`, Devanagari digits, or `BsDate`)
 * to an ISO Gregorian AD date string (`YYYY-MM-DD`).
 */
export function bsToAd(bsInput: string | BsDate): string {
  const bs = typeof bsInput === 'string' ? parseBsDateString(bsInput) : bsInput;
  if (!isValidBsDate(bs.year, bs.month, bs.day)) {
    throw new Error(`Invalid BS date: ${bs.year}-${bs.month}-${bs.day}`);
  }

  let dayOffset = YEAR_START_OFFSETS[bs.year - BS_MIN_YEAR];
  for (let m = 1; m < bs.month; m++) {
    dayOffset += getDaysInBsMonth(bs.year, m);
  }
  dayOffset += bs.day - 1;

  const adDate = new Date(BS_EPOCH_UTC_MS + dayOffset * MS_PER_DAY);
  return `${adDate.getUTCFullYear()}-${pad2(adDate.getUTCMonth() + 1)}-${pad2(adDate.getUTCDate())}`;
}

export function tryBsToAd(bsInput: string | BsDate): string | null {
  try {
    return bsToAd(bsInput);
  } catch {
    return null;
  }
}

/**
 * Adds a whole number of calendar days to an ISO AD date string (`YYYY-MM-DD`).
 */
export function addDaysAd(adDateStr: string, days: number): string {
  if (!Number.isFinite(days)) {
    throw new Error(`Invalid days offset: ${days}`);
  }
  const baseMs = parseAdDateUtcMs(adDateStr);
  const next = new Date(baseMs + Math.trunc(days) * MS_PER_DAY);
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

/**
 * Computes signed whole-day difference (`toAd - fromAd`).
 * Positive means `toAd` is in the future relative to `fromAd`.
 */
export function daysBetweenAd(fromAd: string, toAd: string): number {
  const fromMs = parseAdDateUtcMs(fromAd);
  const toMs = parseAdDateUtcMs(toAd);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Returns today's AD date string (`YYYY-MM-DD`) in Nepal Standard Time (UTC+05:45)
 * unless a reference Date is explicitly provided.
 */
export function getTodayNepalAd(now: Date = new Date()): string {
  const nptMs = now.getTime() + (5 * 60 + 45) * 60_000;
  const npt = new Date(nptMs);
  return `${npt.getUTCFullYear()}-${pad2(npt.getUTCMonth() + 1)}-${pad2(npt.getUTCDate())}`;
}

/**
 * Computes the official Nepal Fiscal Year (`YYYY/YY`, e.g., `2083/84`).
 * In Nepal, a new Fiscal Year begins on Shrawan 1 (BS month 4, day 1) and runs through Ashadh end.
 */
export function getFiscalYearFromBs(bsInput: string | BsDate): string {
  const bs = typeof bsInput === 'string' ? parseBsDateString(bsInput) : bsInput;
  const startYear = bs.month >= 4 ? bs.year : bs.year - 1;
  const endTwoDigits = pad2((startYear + 1) % 100);
  return `${startYear}/${endTwoDigits}`;
}

export function getFiscalYearFromAd(adDateStr: string): string {
  return getFiscalYearFromBs(adToBs(adDateStr));
}

export function getCurrentFiscalYearNe(referenceDateAd: string = getTodayNepalAd()): string {
  return toNepaliDigits(getFiscalYearFromAd(referenceDateAd));
}

/**
 * Generates a dynamic list of Nepal Fiscal Years around the given date
 * (default: 4 past FYs through 2 upcoming FYs) plus any extra FYs already
 * stored in existing records, sorted chronologically.
 */
export function getFiscalYearOptions(
  referenceDateAd: string = getTodayNepalAd(),
  extraFiscalYears: string[] = [],
  yearsBack = 4,
  yearsForward = 2
): string[] {
  const currentFy = getFiscalYearFromAd(referenceDateAd);
  const startBsYear = Number(currentFy.split('/')[0]);
  const set = new Set<string>();

  for (let y = startBsYear - yearsBack; y <= startBsYear + yearsForward; y++) {
    set.add(`${y}/${pad2((y + 1) % 100)}`);
  }
  for (const fy of extraFiscalYears) {
    if (fy?.trim()) set.add(fy.trim());
  }

  return Array.from(set).sort((a, b) => a.localeCompare(b));
}
