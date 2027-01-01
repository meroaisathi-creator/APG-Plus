import type {
  BankGuarantee,
  DashboardSummary,
  SmsConfig,
  SmsProvider,
} from '../src/types/guarantee';
import { adToBsString, daysBetweenAd, fromNepaliDigits } from '../src/utils/bsDate';

export const SMS_PROVIDER_DEFAULTS: Record<
  SmsProvider,
  {
    label: string;
    apiUrl: string;
    tokenParam: string;
    fromParam: string;
    toParam: string;
    textParam: string;
  }
> = {
  sparrow: {
    label: 'Sparrow SMS (Nepal)',
    apiUrl: 'https://api.sparrowsms.com/v2/sms/',
    tokenParam: 'token',
    fromParam: 'from',
    toParam: 'to',
    textParam: 'text',
  },
  aakash: {
    label: 'Aakash SMS (Nepal)',
    apiUrl: 'https://sms.aakashsms.com/sms/v3/send/',
    tokenParam: 'auth_token',
    fromParam: '',
    toParam: 'to',
    textParam: 'text',
  },
  custom: {
    label: 'Custom Bulk SMS HTTP API',
    apiUrl: '',
    tokenParam: 'token',
    fromParam: 'from',
    toParam: 'to',
    textParam: 'text',
  },
};

/**
 * Normalizes comma/newline/semicolon-separated Nepal mobile numbers (English or Devanagari digits)
 * into unique 10-digit numbers (e.g. `9858012345`).
 */
export function normalizeNepalPhones(raw: string): string[] {
  if (!raw?.trim()) return [];
  const ascii = fromNepaliDigits(raw);
  const parts = ascii.split(/[,;\n\r\t|]+/);
  const unique = new Set<string>();

  for (const part of parts) {
    let digits = part.replace(/\D/g, '');
    if (digits.startsWith('977') && digits.length === 13) {
      digits = digits.slice(3);
    } else if (digits.startsWith('0') && digits.length === 11) {
      digits = digits.slice(1);
    }
    if (/^(96|97|98)\d{8}$/.test(digits)) {
      unique.add(digits);
    }
  }

  return Array.from(unique);
}

/**
 * Returns current Nepal Standard Time (UTC+05:45) date (`YYYY-MM-DD`) and time (`HH:MM`).
 */
export function getNepalDateTime(now: Date = new Date()): { dateAd: string; timeHm: string } {
  const nptMs = now.getTime() + (5 * 60 + 45) * 60_000;
  const npt = new Date(nptMs);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return {
    dateAd: `${npt.getUTCFullYear()}-${pad(npt.getUTCMonth() + 1)}-${pad(npt.getUTCDate())}`,
    timeHm: `${pad(npt.getUTCHours())}:${pad(npt.getUTCMinutes())}`,
  };
}

/**
 * Builds a concise, credit-efficient daily summary alert SMS for municipal officials.
 */
export function buildDailyAlertSms(
  summary: DashboardSummary,
  alertDays: number = 30
): { text: string; alertCount: number; urgentItems: BankGuarantee[] } {
  const todayBs = adToBsString(summary.referenceDateAd);
  const expired = summary.alerts.expired;
  const exp7 = summary.alerts.expiring7;
  const exp15 = alertDays >= 15 ? summary.alerts.expiring15 : [];
  const exp30 = alertDays >= 30 ? summary.alerts.expiring30 : [];
  const pending = summary.alerts.pendingVerification;

  const urgentItems = [...expired, ...exp7, ...exp15, ...exp30];
  const alertCount = urgentItems.length + pending.length;

  const top3 = urgentItems.slice(0, 3).map((g) => {
    const days = daysBetweenAd(summary.referenceDateAd, g.expiry_date_ad);
    const tag = days < 0 ? `Exp ${Math.abs(days)}d ago` : `${days}d left`;
    return `${g.contract_id}(${g.bg_type},${tag})`;
  });

  const parts: string[] = [
    `Birendranagar Mun BGMS Alert (${todayBs} BS):`,
    `Expired:${expired.length}, <=7d:${exp7.length}, <=15d:${exp15.length}, <=30d:${exp30.length}, Pending:${pending.length}.`,
  ];

  if (top3.length > 0) {
    parts.push(`Urgent: ${top3.join('; ')}${urgentItems.length > 3 ? ` +${urgentItems.length - 3} more` : ''}.`);
  }

  parts.push('- BGMS (Nexora Digitech)');

  return {
    text: parts.join(' '),
    alertCount,
    urgentItems,
  };
}

/**
 * Builds a concise reminder SMS for a specific contractor regarding their Bank Guarantee.
 */
export function buildContractorReminderSms(
  g: BankGuarantee,
  referenceDateAd: string
): string {
  const days = daysBetweenAd(referenceDateAd, g.expiry_date_ad);
  const statusPhrase =
    days < 0
      ? `EXPIRED ${Math.abs(days)} days ago (${g.expiry_date_bs} BS)`
      : `expiring in ${days} days (${g.expiry_date_bs} BS)`;
  return `Birendranagar Municipality Notice: Your ${g.bg_type} (BG ${g.bg_number}, Contract ${g.contract_id}) is ${statusPhrase}. Please renew & submit original extension immediately. - Accounts Section`;
}

export interface SendSmsResult {
  ok: boolean;
  provider: SmsProvider;
  recipients: string[];
  statusCode?: number;
  responseText?: string;
  error?: string;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

/**
 * Dispatches an SMS through Sparrow SMS, Aakash SMS, or any Custom HTTP Bulk SMS API.
 * Gracefully handles offline/unreachable networks without throwing.
 */
export async function dispatchBulkSms(
  config: SmsConfig,
  rawRecipients: string | string[],
  messageText: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike
): Promise<SendSmsResult> {
  const recipients = Array.isArray(rawRecipients)
    ? normalizeNepalPhones(rawRecipients.join(','))
    : normalizeNepalPhones(rawRecipients);

  if (recipients.length === 0) {
    return {
      ok: false,
      provider: config.provider,
      recipients: [],
      error: 'कुनै मान्य १०-अंकीय नेपाली मोबाइल नम्बर फेला परेन। (No valid 10-digit Nepal mobile numbers.)',
    };
  }

  const token = config.apiToken.trim();
  if (!token) {
    return {
      ok: false,
      provider: config.provider,
      recipients,
      error: 'Bulk SMS API Token खाली छ। कृपया Settings मा API Token राख्नुहोस्।',
    };
  }

  const preset = SMS_PROVIDER_DEFAULTS[config.provider] ?? SMS_PROVIDER_DEFAULTS.sparrow;
  const endpoint = (config.apiUrl?.trim() || preset.apiUrl).trim();
  if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
    return {
      ok: false,
      provider: config.provider,
      recipients,
      error: 'मान्य Bulk SMS API URL आवश्यक छ (https://...)।',
    };
  }

  const params = new URLSearchParams();
  const tokenParam =
    config.provider === 'custom'
      ? config.customTokenParam?.trim() || 'token'
      : preset.tokenParam;
  const fromParam =
    config.provider === 'custom'
      ? config.customFromParam?.trim() || 'from'
      : preset.fromParam;
  const toParam =
    config.provider === 'custom'
      ? config.customToParam?.trim() || 'to'
      : preset.toParam;
  const textParam =
    config.provider === 'custom'
      ? config.customTextParam?.trim() || 'text'
      : preset.textParam;

  params.set(tokenParam, token);
  if (fromParam && config.senderId.trim()) {
    params.set(fromParam, config.senderId.trim());
  }
  params.set(toParam, recipients.join(','));
  params.set(textParam, messageText.trim());

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json, text/plain, */*',
      },
      body: params.toString(),
      signal: controller.signal,
    });

    const responseText = await response.text();
    let apiError: string | undefined;

    // Inspect common Nepal Bulk SMS JSON error responses even when HTTP 200 is returned
    try {
      const parsed = JSON.parse(responseText) as Record<string, unknown>;
      if (parsed.error === true) {
        apiError = String(parsed.message || parsed.response || 'SMS provider returned an error.');
      } else if (
        typeof parsed.response_code === 'number' &&
        parsed.response_code !== 200
      ) {
        apiError = String(parsed.response || `Provider code ${parsed.response_code}`);
      }
    } catch {
      // Plain text response is fine when HTTP is ok
    }

    if (!response.ok || apiError) {
      return {
        ok: false,
        provider: config.provider,
        recipients,
        statusCode: response.status,
        responseText: responseText.slice(0, 400),
        error: apiError || `SMS API HTTP ${response.status}: ${responseText.slice(0, 180)}`,
      };
    }

    return {
      ok: true,
      provider: config.provider,
      recipients,
      statusCode: response.status,
      responseText: responseText.slice(0, 400),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      provider: config.provider,
      recipients,
      error: msg.toLowerCase().includes('abort')
        ? 'SMS API timeout (15s). इन्टरनेट जडान जाँच गर्नुहोस्।'
        : `नेटवर्क / SMS API त्रुटि: ${msg}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}
