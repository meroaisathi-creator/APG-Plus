import { describe, expect, it } from 'vitest';
import {
  buildContractorReminderSms,
  buildDailyAlertSms,
  dispatchBulkSms,
  getNepalDateTime,
  normalizeNepalPhones,
} from '../electron/smsService';
import type { BankGuarantee, DashboardSummary, SmsConfig } from '../src/types/guarantee';

const BASE_SMS_CONFIG: SmsConfig = {
  enabled: true,
  provider: 'sparrow',
  apiUrl: 'https://api.sparrowsms.com/v2/sms/',
  apiToken: 'test-token-123',
  senderId: 'Birendranagar',
  recipientPhones: '9858012345, ९८४८०५४३२१',
  sendTime: '10:00',
  alertDays: 30,
  includeContractors: false,
  customTokenParam: 'token',
  customFromParam: 'from',
  customToParam: 'to',
  customTextParam: 'text',
  lastAutoSentDate: null,
  lastStatus: null,
};

const SAMPLE_BG: BankGuarantee = {
  id: 1,
  fiscal_year: '2083/84',
  contract_id: 'BM/SUR/W-01/083-84',
  project_name: 'Ward 1 Road Upgrade',
  ward_or_branch: 'Ward 1',
  contractor_name: 'Surkhet Nirman Sewa',
  proprietor_name: 'Hari Shahi',
  contact_phone: '9858099999',
  pan_vat: '601234567',
  bg_type: 'PB',
  bank_name: 'Rastriya Banijya Bank Ltd.',
  bank_branch: 'Birendranagar',
  bg_number: 'RBB/PB/2083/01',
  amount_npr: 2500000,
  issue_date_ad: '2026-07-01',
  expiry_date_ad: '2027-01-05',
  expiry_date_bs: '2083-09-21',
  expiry_bs_manual_override: 0,
  claim_period_days: 30,
  claim_deadline_ad: '2027-02-04',
  verification_status: 'Verified',
  physical_file_ref: 'Cabinet 1, File 4',
  status: 'Expiring Soon',
  apg_adjusted_npr: 0,
  remaining_balance_npr: 2500000,
  remarks: '',
  is_archived: 0,
  archived_at: null,
  archived_reason: null,
  is_sample: 0,
  created_at: '2026-07-01T00:00:00.000Z',
  updated_at: '2026-07-01T00:00:00.000Z',
};

describe('Nepal Bulk SMS Service (Sparrow, Aakash & Custom)', () => {
  it('normalizes English, Nepali Devanagari, and +977 Nepal mobile numbers', () => {
    const phones = normalizeNepalPhones('9858012345, +977-9848054321\n९७१५४६५२६५; 09858012345; invalid');
    expect(phones).toEqual(['9858012345', '9848054321', '9715465265']);
  });

  it('builds concise daily alert SMS and contractor reminder SMS', () => {
    const summary: DashboardSummary = {
      totalActiveCount: 5,
      totalActiveAmountNpr: 10000000,
      expiring30Count: 1,
      expiring30AmountNpr: 2500000,
      expiring15Count: 1,
      expiring7Count: 1,
      expiredCount: 0,
      expiredAmountNpr: 0,
      pendingVerificationCount: 1,
      activeApgBalanceNpr: 0,
      byBgType: [],
      byWardOrBranch: [],
      byBank: [],
      alerts: {
        expired: [],
        expiring7: [SAMPLE_BG],
        expiring15: [],
        expiring30: [],
        pendingVerification: [SAMPLE_BG],
      },
      sampleCount: 0,
      totalCount: 5,
      referenceDateAd: '2026-12-30',
    };

    const daily = buildDailyAlertSms(summary, 30);
    expect(daily.alertCount).toBe(2);
    expect(daily.text).toContain('Birendranagar Mun BGMS Alert');
    expect(daily.text).toContain('BM/SUR/W-01/083-84');
    expect(daily.text).toContain('Nexora Digitech');

    const contractorMsg = buildContractorReminderSms(SAMPLE_BG, '2026-12-30');
    expect(contractorMsg).toContain('RBB/PB/2083/01');
    expect(contractorMsg).toContain('expiring in 6 days');
  });

  it('dispatches Sparrow SMS and Aakash SMS payloads cleanly via mocked fetch', async () => {
    let capturedUrl = '';
    let capturedBody = '';

    const mockFetch = async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedBody = String(init?.body ?? '');
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ response_code: 200, response: '1 message has been queued' }),
      };
    };

    const sparrowRes = await dispatchBulkSms(
      BASE_SMS_CONFIG,
      '9858012345, ९८४८०५४३२१',
      'Hello Sparrow',
      mockFetch
    );
    expect(sparrowRes.ok).toBe(true);
    expect(capturedUrl).toBe('https://api.sparrowsms.com/v2/sms/');
    expect(capturedBody).toContain('token=test-token-123');
    expect(capturedBody).toContain('from=Birendranagar');
    expect(capturedBody).toContain('to=9858012345%2C9848054321');

    const aakashRes = await dispatchBulkSms(
      {
        ...BASE_SMS_CONFIG,
        provider: 'aakash',
        apiUrl: 'https://sms.aakashsms.com/sms/v3/send/',
      },
      '9858012345',
      'Hello Aakash',
      mockFetch
    );
    expect(aakashRes.ok).toBe(true);
    expect(capturedUrl).toBe('https://sms.aakashsms.com/sms/v3/send/');
    expect(capturedBody).toContain('auth_token=test-token-123');
    expect(capturedBody).not.toContain('from=');
  });

  it('computes Nepal Standard Time (UTC+05:45) accurately for daily scheduling', () => {
    // 2026-12-30 04:15 UTC === 2026-12-30 10:00 NPT
    const npt = getNepalDateTime(new Date('2026-12-30T04:15:00.000Z'));
    expect(npt.dateAd).toBe('2026-12-30');
    expect(npt.timeHm).toBe('10:00');
  });
});
