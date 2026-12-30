import { describe, expect, it } from 'vitest';
import {
  AD_MAX_DATE,
  AD_MIN_DATE,
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  addDaysAd,
  adToBs,
  adToBsString,
  bsToAd,
  daysBetweenAd,
  formatBsDanda,
  formatBsReadable,
  formatPatraSankhyaNe,
  fromNepaliDigits,
  getCurrentFiscalYearNe,
  getDaysInBsMonth,
  getDaysInBsYear,
  getFiscalYearFromAd,
  getFiscalYearFromBs,
  getFiscalYearOptions,
  isValidAdDate,
  isValidBsDate,
  toNepaliDigits,
  tryAdToBsString,
  tryBsToAd,
} from '../src/utils/bsDate';

describe('Nepali BS <-> AD Date Converter', () => {
  it('accurately converts verified Nepal historical and official Panchanga anchor dates', () => {
    const anchors: Array<[string, string, string]> = [
      ['1970-01-01', '1913-04-13', 'BS epoch'],
      ['2000-01-01', '1943-04-14', 'BS 2000 New Year'],
      ['2065-02-15', '2008-05-28', 'Nepal Republic Day (Jestha 15, 2065)'],
      ['2072-01-12', '2015-04-25', 'Gorkha Earthquake (Baisakh 12, 2072)'],
      ['2072-06-03', '2015-09-20', 'Constitution of Nepal (Ashwin 3, 2072)'],
      ['2079-01-01', '2022-04-14', 'BS 2079 New Year'],
      ['2080-01-01', '2023-04-14', 'BS 2080 New Year'],
      ['2081-01-01', '2024-04-13', 'BS 2081 New Year (AD leap year 2024)'],
      ['2082-01-01', '2025-04-14', 'BS 2082 New Year'],
      ['2083-01-01', '2026-04-14', 'BS 2083 New Year'],
      ['2083-04-01', '2026-07-17', 'FY 2083/84 Start (Shrawan 1, 2083)'],
      ['2083-09-14', '2026-12-29', 'Poush 14, 2083'],
      ['2084-01-01', '2027-04-14', 'BS 2084 New Year'],
      ['2085-01-01', '2028-04-13', 'BS 2085 New Year (AD leap year 2028)'],
      ['2090-12-30', '2034-04-13', 'End of supported range'],
    ];

    for (const [bs, ad] of anchors) {
      expect(bsToAd(bs)).toBe(ad);
      expect(adToBsString(ad)).toBe(bs);
    }
  });

  it('matches official BS 2081, 2082, and 2083 Panchanga month lengths', () => {
    // Verified BS 2082 Panchanga corrections
    expect(getDaysInBsMonth(2082, 1)).toBe(31); // Baisakh
    expect(getDaysInBsMonth(2082, 2)).toBe(31); // Jestha
    expect(getDaysInBsMonth(2082, 3)).toBe(32); // Ashadh
    expect(getDaysInBsMonth(2082, 4)).toBe(31); // Shrawan
    expect(getDaysInBsMonth(2082, 6)).toBe(31); // Ashwin
    expect(getDaysInBsMonth(2082, 8)).toBe(29); // Mangsir
    expect(getDaysInBsMonth(2082, 9)).toBe(30); // Poush
    expect(getDaysInBsYear(2082)).toBe(365);

    // Verified BS 2083 Panchanga corrections
    expect(getDaysInBsMonth(2083, 6)).toBe(31); // Ashwin
    expect(getDaysInBsMonth(2083, 8)).toBe(29); // Mangsir
    expect(getDaysInBsMonth(2083, 9)).toBe(30); // Poush
    expect(getDaysInBsMonth(2083, 10)).toBe(29); // Magh
    expect(getDaysInBsYear(2083)).toBe(365);
  });

  it('round-trips every Baisakh 1, mid-year, and Chaitra last day across BS 1970..2090', () => {
    for (let year = BS_MIN_YEAR; year <= BS_MAX_YEAR; year++) {
      const yearDays = getDaysInBsYear(year);
      expect(yearDays === 365 || yearDays === 366).toBe(true);

      const startBs = `${year}-01-01`;
      expect(adToBsString(bsToAd(startBs))).toBe(startBs);

      const shrawanBs = `${year}-04-01`;
      expect(adToBsString(bsToAd(shrawanBs))).toBe(shrawanBs);

      const chaitraDays = getDaysInBsMonth(year, 12);
      const endBs = `${year}-12-${String(chaitraDays).padStart(2, '0')}`;
      expect(adToBsString(bsToAd(endBs))).toBe(endBs);

      // Consecutive day continuity across year boundary
      if (year < BS_MAX_YEAR) {
        const endAd = bsToAd(endBs);
        const nextStartAd = bsToAd(`${year + 1}-01-01`);
        expect(daysBetweenAd(endAd, nextStartAd)).toBe(1);
      }
    }
  });

  it('handles Gregorian leap days (Feb 29) accurately', () => {
    const leapDays = ['2000-02-29', '2020-02-29', '2024-02-29', '2028-02-29', '2032-02-29'];
    for (const ad of leapDays) {
      const bs = adToBs(ad);
      expect(bsToAd(bs)).toBe(ad);
      const prevAd = addDaysAd(ad, -1);
      const nextAd = addDaysAd(ad, 1);
      expect(daysBetweenAd(prevAd, nextAd)).toBe(2);
    }
  });

  it('supports slash separators and Devanagari numerals in BS date parsing', () => {
    expect(bsToAd('2083/09/14')).toBe('2026-12-29');
    expect(bsToAd('२०८३-०९-१४')).toBe('2026-12-29');
    expect(bsToAd('२०८३/९/१४')).toBe('2026-12-29');
  });

  it('formats BS dates cleanly in both English and Devanagari', () => {
    expect(formatBsReadable('2083-09-14', 'en')).toBe('14 Poush 2083');
    expect(formatBsReadable('2083-09-14', 'ne')).toBe('२०८३ पौष १४');
    expect(toNepaliDigits('2083/84')).toBe('२०८३/८४');
    expect(fromNepaliDigits('२०८३/८४')).toBe('2083/84');
  });

  it('computes official Nepal Fiscal Year (Shrawan 1 boundary) and auto-generates dynamic FY options', () => {
    expect(getFiscalYearFromBs('2083-03-32')).toBe('2082/83'); // Last day of Ashadh 2083
    expect(getFiscalYearFromBs('2083-04-01')).toBe('2083/84'); // Shrawan 1, 2083
    expect(getFiscalYearFromBs('2083-09-14')).toBe('2083/84');
    expect(getFiscalYearFromAd('2026-12-29')).toBe('2083/84');
    expect(getFiscalYearFromAd('2026-07-16')).toBe('2082/83');
    expect(getFiscalYearFromAd('2026-07-17')).toBe('2083/84');
    expect(getCurrentFiscalYearNe('2026-12-29')).toBe('२०८३/८४');

    // Automatically rolls over on Shrawan 1, 2084 (2027-07-17) and includes future years
    expect(getCurrentFiscalYearNe('2027-07-17')).toBe('२०८४/८५');
    const fyList2084 = getFiscalYearOptions('2027-07-17', ['2078/79']);
    expect(fyList2084).toContain('2078/79');
    expect(fyList2084).toContain('2084/85');
    expect(fyList2084).toContain('2086/87');
  });

  it('computes AD day addition and differences accurately (for claim_deadline_ad)', () => {
    expect(addDaysAd('2026-12-29', 30)).toBe('2027-01-28');
    expect(addDaysAd('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysAd('2025-02-28', 1)).toBe('2025-03-01');
    expect(daysBetweenAd('2026-12-29', '2027-01-28')).toBe(30);
    expect(daysBetweenAd('2026-12-29', '2026-12-20')).toBe(-9);
  });

  it('validates and rejects invalid or out-of-range dates cleanly', () => {
    expect(isValidAdDate('2026-02-29')).toBe(false);
    expect(isValidAdDate('2024-02-29')).toBe(true);
    expect(isValidAdDate('not-a-date')).toBe(false);

    expect(isValidBsDate(2083, 13, 1)).toBe(false);
    expect(isValidBsDate(2083, 8, 30)).toBe(false); // Mangsir 2083 has 29 days
    expect(isValidBsDate(2083, 8, 29)).toBe(true);
    expect(isValidBsDate(2095, 1, 1)).toBe(false);

    expect(() => adToBs('1910-01-01')).toThrow();
    expect(() => adToBs('2040-01-01')).toThrow();
    expect(() => bsToAd('2083-08-30')).toThrow();

    expect(tryAdToBsString(AD_MIN_DATE)).toBe('1970-01-01');
    expect(tryAdToBsString(AD_MAX_DATE)).toBe('2090-12-30');
    expect(tryAdToBsString('1900-01-01')).toBeNull();
    expect(tryBsToAd('2083-99-01')).toBeNull();
  });

  it('formats BS dates with Nepali Purna Biram and 3-digit Patra Sankhya for official letterheads', () => {
    expect(formatBsDanda('2083-09-14')).toBe('२०८३।०९।१४');
    expect(formatBsDanda(adToBs('2026-12-29'))).toBe('२०८३।०९।१४');
    expect(formatPatraSankhyaNe('2083/84')).toBe('२०८३/०८४');
    expect(formatPatraSankhyaNe('२०८३/८४')).toBe('२०८३/०८४');
    expect(formatPatraSankhyaNe('२०८३/०८४')).toBe('२०८३/०८४');
  });
});
