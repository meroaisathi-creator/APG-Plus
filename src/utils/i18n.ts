import type { BgType, GuaranteeStatus, Language, VerificationStatus } from '../types/guarantee';
import { toNepaliDigits } from './bsDate';

const EN = {
  appTitle: 'Bank Guarantee Management System',
  municipality: 'Birendranagar Municipality',
  officeSubtitle: 'Office of the Municipal Executive, Surkhet',
  province: 'Karnali Province, Nepal',
  offlineBadge: '100% Offline • Local SQLite',
  navDashboard: 'Dashboard',
  navGuarantees: 'BG Register',
  navLetters: 'Official Letters',
  navReports: 'Reports & Print',
  navHistory: 'Audit History',
  navSettings: 'Backup & Settings',
  addGuarantee: 'Register Guarantee',
  quickBackup: 'One-Click Backup',
  lockApp: 'Lock App',
  alertsTitle: 'Urgent Guarantee Alerts',
  alertsSubtitle: 'Immediate attention required for expiring, expired, and unverified bank guarantees',
  viewAlerts: 'Alerts',
  dismiss: 'Continue to Dashboard',
  kpiActive: 'Active Guarantees',
  kpiTotalAmount: 'Active Portfolio (NPR)',
  kpiExpiring30: 'Expiring ≤ 30 Days',
  kpiPendingVerify: 'Pending Verification',
  kpiApgBalance: 'Active APG Balance',
  expired: 'Expired',
  expiring7: '≤ 7 Days',
  expiring15: '8–15 Days',
  expiring30: '16–30 Days',
  pendingVerification: 'Pending Verification',
  byBgType: 'Exposure by Guarantee Type',
  byWardBranch: 'Summary by Ward (1–16) & Branch',
  byBank: 'Exposure by Issuing Bank',
  urgentWatchlist: 'Priority Expiry Watchlist',
  physicalFileRef: 'Physical File Ref (Hard Copy)',
  physicalNotice: 'Hard copies are filed physically in office cabinets. No file upload is used — record the exact Cabinet, File, and Darta reference.',
  searchPlaceholder: 'Search contract ID, project, contractor, BG no., bank, or Cabinet/File ref...',
  allFiscalYears: 'All Fiscal Years',
  allTypes: 'All BG Types',
  allStatuses: 'All Statuses',
  allVerifications: 'All Verifications',
  allBanks: 'All Banks',
  allWards: 'All Wards / Branches',
  showArchived: 'Show Archived',
  resetFilters: 'Reset',
  exportExcel: 'Export Excel (.xlsx)',
  exportCsv: 'Export CSV (UTF-8)',
  exportPdf: 'Save PDF Report',
  printReport: 'Print Report',
  renew: 'Renew / Extend',
  adjustApg: 'APG Adjustment',
  verify: 'Verification',
  release: 'Mark Released',
  claim: 'Claim / Forfeit',
  edit: 'Edit',
  archive: 'Archive',
  restore: 'Restore',
  save: 'Save Guarantee',
  cancel: 'Cancel',
  close: 'Close',
  sampleBanner: 'Sample municipal test data is currently loaded. You can remove sample records anytime from Settings without affecting real entries.',
  removeSamples: 'Remove Sample Data',
  loadSamples: 'Load Sample Data',
  noRecords: 'No bank guarantees match the current filters.',
  daysLeft: 'days left',
  daysOverdue: 'days overdue',
  dueToday: 'Expires today',
} as const;

type DictionaryKey = keyof typeof EN;

const NE: Record<DictionaryKey, string> = {
  appTitle: 'बैंक जमानत व्यवस्थापन प्रणाली',
  municipality: 'वीरेन्द्रनगर नगरपालिका',
  officeSubtitle: 'नगर कार्यपालिकाको कार्यालय, सुर्खेत',
  province: 'कर्णाली प्रदेश, नेपाल',
  offlineBadge: '१००% अफलाइन • स्थानीय SQLite',
  navDashboard: 'ड्यासबोर्ड',
  navGuarantees: 'बैंक जमानत दर्ता',
  navLetters: 'आधिकारिक पत्राचार',
  navReports: 'प्रतिवेदन तथा प्रिन्ट',
  navHistory: 'कारोबार इतिहास',
  navSettings: 'ब्याकअप तथा सेटिङ',
  addGuarantee: 'नयाँ जमानत दर्ता',
  quickBackup: 'एक-क्लिक ब्याकअप',
  lockApp: 'एप लक गर्नुहोस्',
  alertsTitle: 'अत्यावश्यक बैंक जमानत सूचना',
  alertsSubtitle: 'म्याद सकिएका, म्याद सकिन लागेका र प्रमाणीकरण बाँकी जमानतहरूको विवरण',
  viewAlerts: 'सूचनाहरू',
  dismiss: 'ड्यासबोर्डमा जानुहोस्',
  kpiActive: 'सक्रिय बैंक जमानत',
  kpiTotalAmount: 'सक्रिय कुल रकम (रु.)',
  kpiExpiring30: '३० दिनभित्र म्याद सकिने',
  kpiPendingVerify: 'प्रमाणीकरण बाँकी',
  kpiApgBalance: 'सक्रिय APG बाँकी रकम',
  expired: 'म्याद सकिएको',
  expiring7: '≤ ७ दिन',
  expiring15: '८–१५ दिन',
  expiring30: '१६–३० दिन',
  pendingVerification: 'प्रमाणीकरण बाँकी',
  byBgType: 'जमानत प्रकार अनुसार विवरण',
  byWardBranch: 'वडा (१–१६) तथा शाखा अनुसार विवरण',
  byBank: 'जारी गर्ने बैंक अनुसार विवरण',
  urgentWatchlist: 'प्राथमिकतामा रहेका जमानतहरू',
  physicalFileRef: 'भौतिक फाइल सन्दर्भ (क्याबिनेट / दर्ता)',
  physicalNotice: 'सक्कल बैंक जमानत कार्यालयको क्याबिनेटमा भौतिक रूपमा फाइल गरिन्छ। फाइल अपलोड सुविधा छैन — क्याबिनेट, फाइल र दर्ता नं. अनिवार्य उल्लेख गर्नुहोस्।',
  searchPlaceholder: 'ठेक्का नं., आयोजना, निर्माण व्यवसायी, BG नं., बैंक वा फाइल सन्दर्भ खोज्नुहोस्...',
  allFiscalYears: 'सबै आर्थिक वर्ष',
  allTypes: 'सबै जमानत प्रकार',
  allStatuses: 'सबै अवस्था',
  allVerifications: 'सबै प्रमाणीकरण',
  allBanks: 'सबै बैंक',
  allWards: 'सबै वडा / शाखा',
  showArchived: 'अभिलेख (Archived) देखाउनुहोस्',
  resetFilters: 'रिसेट',
  exportExcel: 'एक्सेल (.xlsx) निर्यात',
  exportCsv: 'CSV (UTF-8) निर्यात',
  exportPdf: 'PDF प्रतिवेदन सुरक्षित',
  printReport: 'प्रतिवेदन प्रिन्ट',
  renew: 'नवीकरण / म्याद थप',
  adjustApg: 'APG कट्टी / समायोजन',
  verify: 'प्रमाणीकरण',
  release: 'फुकुवा (Release)',
  claim: 'दाबी / जफत (Claim)',
  edit: 'सम्पादन',
  archive: 'अभिलेख राख्नुहोस्',
  restore: 'पुनर्स्थापना',
  save: 'जमानत सुरक्षित गर्नुहोस्',
  cancel: 'रद्द गर्नुहोस्',
  close: 'बन्द गर्नुहोस्',
  sampleBanner: 'परीक्षणका लागि नमुना डेटा लोड गरिएको छ। वास्तविक दर्तामा असर नपारी सेटिङबाट नमुना डेटा हटाउन सकिन्छ।',
  removeSamples: 'नमुना डेटा हटाउनुहोस्',
  loadSamples: 'नमुना डेटा लोड गर्नुहोस्',
  noRecords: 'हालको फिल्टर अनुसार कुनै बैंक जमानत भेटिएन।',
  daysLeft: 'दिन बाँकी',
  daysOverdue: 'दिन नाघिसकेको',
  dueToday: 'आज म्याद सकिँदै',
};

export function t(lang: Language, key: DictionaryKey): string {
  return lang === 'ne' ? NE[key] : EN[key];
}

export function translateBgType(type: BgType, lang: Language): string {
  if (lang === 'en') return type;
  switch (type) {
    case 'Bid Bond':
      return 'बोलपत्र जमानत (Bid Bond)';
    case 'PB':
      return 'कार्यसम्पादन जमानत (PB)';
    case 'APG':
      return 'अग्रिम भुक्तानी जमानत (APG)';
    case 'Retention Guarantee':
      return 'धरौटी जमानत (Retention)';
  }
}

export function translateStatus(status: GuaranteeStatus, lang: Language): string {
  if (lang === 'en') return status;
  switch (status) {
    case 'Active':
      return 'सक्रिय';
    case 'Expiring Soon':
      return 'म्याद सकिन लागेको';
    case 'Expired':
      return 'म्याद सकिएको';
    case 'Renewed':
      return 'नवीकरण गरिएको';
    case 'Partial Released':
      return 'आंशिक फुकुवा';
    case 'Released':
      return 'फुकुवा भएको';
    case 'Claimed':
      return 'दाबी / जफत भएको';
  }
}

export function translateVerification(v: VerificationStatus, lang: Language): string {
  if (lang === 'en') return v;
  switch (v) {
    case 'Pending Verification':
      return 'प्रमाणीकरण बाँकी';
    case 'Verified':
      return 'प्रमाणित';
    case 'Rejected':
      return 'अस्वीकृत';
  }
}

export function translateWardOrBranch(value: string, lang: Language): string {
  if (lang === 'en') return value;
  const wardMatch = /^Ward\s+(\d+)$/i.exec(value);
  if (wardMatch) {
    return `वडा नं. ${toNepaliDigits(wardMatch[1])}`;
  }
  const map: Record<string, string> = {
    Infrastructure: 'पूर्वाधार विकास शाखा',
    Health: 'स्वास्थ्य शाखा',
    Education: 'शिक्षा शाखा',
    Admin: 'प्रशासन शाखा',
    'Urban Development': 'सहरी विकास शाखा',
    'Water & Sanitation': 'खानेपानी तथा सरसफाइ',
    'Procurement Unit': 'खरिद एकाइ',
  };
  return map[value] ?? value;
}
