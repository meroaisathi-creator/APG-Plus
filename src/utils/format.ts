import { toNepaliDigits } from './bsDate';
import type { Language } from '../types/guarantee';

/**
 * Formats an NPR amount using the Nepali / South Asian comma grouping (1,23,45,678.00).
 */
export function formatNpr(amount: number, lang: Language = 'en', compact = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);

  if (compact) {
    if (abs >= 1e7) {
      const val = (abs / 1e7).toFixed(2);
      const formatted = lang === 'ne' ? `रु. ${toNepaliDigits(val)} करोड` : `NPR ${val} Cr`;
      return negative ? `-${formatted}` : formatted;
    }
    if (abs >= 1e5) {
      const val = (abs / 1e5).toFixed(2);
      const formatted = lang === 'ne' ? `रु. ${toNepaliDigits(val)} लाख` : `NPR ${val} L`;
      return negative ? `-${formatted}` : formatted;
    }
  }

  const fixed = abs.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const grouped = formatNepaliIntegerGrouping(intPart);
  const combined = `${grouped}.${decPart}`;
  if (lang === 'ne') {
    return `${negative ? '-' : ''}रु. ${toNepaliDigits(combined)}`;
  }
  return `${negative ? '-' : ''}NPR ${combined}`;
}

export function formatNepaliIntegerGrouping(intStr: string): string {
  if (intStr.length <= 3) return intStr;
  const lastThree = intStr.slice(-3);
  const rest = intStr.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

export function formatNumber(n: number, lang: Language = 'en'): string {
  const str = String(n);
  return lang === 'ne' ? toNepaliDigits(str) : str;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
