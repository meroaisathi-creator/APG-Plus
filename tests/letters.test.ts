import { describe, expect, it } from 'vitest';
import type { AppSettingsInfo, BankGuarantee } from '../src/types/guarantee';
import {
  buildOfficialNepaliLetter,
  getDefaultCcLines,
  type OfficialLetterType,
} from '../src/utils/letterTemplates';

const SAMPLE_BG: BankGuarantee = {
  id: 7,
  fiscal_year: '2083/84',
  contract_id: 'BM/SUR/NCB/W-07/083-84',
  project_name: 'Itram Khola Gabion Retaining Wall',
  ward_or_branch: 'Ward 7',
  contractor_name: 'Rara Infrastructure Pvt. Ltd.',
  proprietor_name: 'Mahendra Bahadur Malla',
  contact_phone: '98580-90112',
  pan_vat: '605901234',
  bg_type: 'APG',
  bank_name: 'Agriculture Development Bank Ltd.',
  bank_branch: 'Birendranagar',
  bg_number: 'ADBL/SKT/APG/2083/0198',
  amount_npr: 6000000,
  issue_date_ad: '2026-07-22',
  expiry_date_ad: '2027-01-09',
  expiry_date_bs: '2083-09-25',
  expiry_bs_manual_override: 0,
  claim_period_days: 30,
  claim_deadline_ad: '2027-02-08',
  verification_status: 'Verified',
  physical_file_ref: 'Cabinet 2, File 18, Darta 441',
  status: 'Partial Released',
  apg_adjusted_npr: 2400000,
  remaining_balance_npr: 3600000,
  remarks: '',
  is_archived: 0,
  archived_at: null,
  archived_reason: null,
  is_sample: 1,
  created_at: '2026-12-29T00:00:00.000Z',
  updated_at: '2026-12-29T00:00:00.000Z',
};

const SAMPLE_SETTINGS: AppSettingsInfo = {
  pinEnabled: false,
  usingDefaultPin: false,
  dbEncrypted: true,
  dbEncryptionCipher: 'AES-256-GCM',
  municipalityNameEn: 'Birendranagar Municipality',
  municipalityNameNe: 'वीरेन्द्रनगर नगरपालिका',
  officeAddressEn: 'Office of the Municipal Executive, Surkhet, Karnali Province, Nepal',
  officeAddressNe: 'नगर कार्यपालिकाको कार्यालय, सुर्खेत, कर्णाली प्रदेश, नेपाल',
  defaultOfficerName: 'Accounts Officer',
  patraSankhyaPrefix: '२०८३/८४',
  defaultChalaniPrefix: 'आ.प्र.शा.',
  signatoryName: 'राम बहादुर शाही',
  signatoryTitleNe: 'प्रमुख प्रशासकीय अधिकृत',
  signatoryTitleEn: 'Chief Administrative Officer',
  officePhone: '०८३-५२०१११',
  officeEmail: 'info@birendranagarmun.gov.np',
  officeWebsite: 'www.birendranagarmun.gov.np',
  municipalityLogoDataUrl: null,
  dbPath: '/tmp/birendranagar_bg.db',
  dbSizeBytes: 4096,
  lastBackupAt: null,
  sampleCount: 1,
  smsConfig: {
    enabled: false,
    provider: 'sparrow',
    apiUrl: 'https://api.sparrowsms.com/v2/sms/',
    apiToken: '',
    senderId: 'TheAlert',
    recipientPhones: '',
    sendTime: '10:00',
    alertDays: 30,
    includeContractors: false,
    customTokenParam: 'token',
    customFromParam: 'from',
    customToParam: 'to',
    customTextParam: 'text',
    lastAutoSentDate: null,
    lastStatus: null,
  },
  license: {
    licenseType: 'TRIAL',
    startDateAd: '2026-12-29',
    expiryDateAd: '2027-01-28',
    expiryDateBs: '2083-10-14',
    daysRemaining: 30,
    isExpired: false,
    clockTampered: false,
    note: '30-Day Trial',
    updatedAt: null,
  },
};

describe('Official Nepali Municipal Letter Templates', () => {
  it('generates valid Nepali official letters for all 4 correspondence types', () => {
    const types: OfficialLetterType[] = ['verification', 'renewal', 'release', 'claim'];
    for (const letterType of types) {
      const rendered = buildOfficialNepaliLetter(SAMPLE_BG, SAMPLE_SETTINGS, {
        letterType,
        patraSankhya: '२०८३/८४',
        chalaniNo: 'आ.प्र.शा. ५१२',
        letterDateAd: '2026-12-29',
        renewalDays: 180,
        depositAccountDetails: 'RBB Birendranagar Account 123456',
        customNote: '',
        signatoryName: SAMPLE_SETTINGS.signatoryName,
        signatoryTitle: SAMPLE_SETTINGS.signatoryTitleNe,
        ccLines: getDefaultCcLines(letterType, SAMPLE_BG),
      });

      expect(rendered.letterDateBsDisplay).toBe('२०८३ पौष १४');
      expect(rendered.recipientLines[0]).toContain('शाखा प्रबन्धक');
      expect(rendered.recipientLines[1]).toContain('Agriculture Development Bank Ltd.');
      expect(rendered.subject.length).toBeGreaterThan(10);
      expect(rendered.paragraphs.length).toBeGreaterThanOrEqual(2);
      expect(rendered.summaryRows.some((r) => r.value.includes('ADBL/SKT/APG/2083/0198'))).toBe(true);
      expect(rendered.ccLines.some((c) => c.includes('Cabinet 2, File 18, Darta 441'))).toBe(true);
    }
  });

  it('includes formal claim notice language on renewal letter and deposit account on claim letter', () => {
    const renewal = buildOfficialNepaliLetter(SAMPLE_BG, SAMPLE_SETTINGS, {
      letterType: 'renewal',
      patraSankhya: '२०८३/८४',
      chalaniNo: 'आ.प्र.शा. ५१३',
      letterDateAd: '2026-12-29',
      renewalDays: 180,
      depositAccountDetails: '',
      customNote: '',
      signatoryName: '',
      signatoryTitle: 'प्रमुख प्रशासकीय अधिकृत',
      ccLines: getDefaultCcLines('renewal', SAMPLE_BG),
    });
    expect(renewal.paragraphs.join(' ')).toContain('Formal Claim Notice');
    expect(renewal.paragraphs.join(' ')).toContain('१८०');

    const claim = buildOfficialNepaliLetter(SAMPLE_BG, SAMPLE_SETTINGS, {
      letterType: 'claim',
      patraSankhya: '२०८३/८४',
      chalaniNo: 'आ.प्र.शा. ५१४',
      letterDateAd: '2026-12-29',
      renewalDays: 180,
      depositAccountDetails: 'सञ्चित कोष खाता नं. ४१२०१००३०१०१०००२',
      customNote: 'निर्णय मिति २०८३/०९/१४ अनुसार।',
      signatoryName: '',
      signatoryTitle: 'प्रमुख प्रशासकीय अधिकृत',
      ccLines: getDefaultCcLines('claim', SAMPLE_BG),
    });
    expect(claim.paragraphs.join(' ')).toContain('४१२०१००३०१०१०००२');
    expect(claim.paragraphs.join(' ')).toContain('निर्णय मिति २०८३/०९/१४ अनुसार।');
  });
});
