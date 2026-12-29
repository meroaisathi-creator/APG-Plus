import type { AppSettingsInfo, BankGuarantee } from '../types/guarantee';
import { addDaysAd, adToBsString, formatBsReadable, toNepaliDigits } from './bsDate';
import { formatNpr } from './format';
import { translateBgType, translateWardOrBranch } from './i18n';

export type OfficialLetterType = 'verification' | 'renewal' | 'release' | 'claim';

export interface LetterDraftOptions {
  letterType: OfficialLetterType;
  patraSankhya: string;
  chalaniNo: string;
  letterDateAd: string;
  renewalDays: number;
  depositAccountDetails: string;
  customNote: string;
  signatoryName: string;
  signatoryTitle: string;
  ccLines: string[];
}

export interface RenderedLetter {
  subject: string;
  salutation: string;
  recipientLines: string[];
  paragraphs: string[];
  summaryRows: Array<{ label: string; value: string }>;
  ccLines: string[];
  letterDateBsDisplay: string;
  letterDateAd: string;
}

export const LETTER_TYPE_LABELS: Record<OfficialLetterType, { ne: string; en: string }> = {
  verification: {
    ne: 'बैंक प्रमाणीकरण पत्र',
    en: 'Bank Verification Request',
  },
  renewal: {
    ne: 'म्याद थप / नवीकरण ताकेता पत्र',
    en: 'Renewal / Extension Notice',
  },
  release: {
    ne: 'बैंक जमानत फुकुवा पत्र',
    en: 'BG Release Letter',
  },
  claim: {
    ne: 'बैंक जमानत दाबी / जफत पत्र',
    en: 'BG Claim / Encashment Demand',
  },
};

export function getDefaultCcLines(letterType: OfficialLetterType, g: BankGuarantee): string[] {
  const wardNe = translateWardOrBranch(g.ward_or_branch, 'ne');
  const common = [
    `आर्थिक प्रशासन शाखा, वीरेन्द्रनगर नगरपालिका, सुर्खेत (भौतिक फाइल: ${g.physical_file_ref})।`,
    `सम्बन्धित शाखा / ${wardNe}, वीरेन्द्रनगर नगरपालिका।`,
  ];
  if (letterType === 'verification') {
    return common;
  }
  return [
    `श्री ${g.contractor_name}${g.proprietor_name ? ` (प्रो. ${g.proprietor_name})` : ''} — जानकारी तथा आवश्यक कार्यार्थ।`,
    ...common,
  ];
}

export function buildOfficialNepaliLetter(
  g: BankGuarantee,
  settings: AppSettingsInfo,
  opts: LetterDraftOptions
): RenderedLetter {
  const letterDateBs = adToBsString(opts.letterDateAd);
  const letterDateBsDisplay = formatBsReadable(letterDateBs, 'ne');
  const bgTypeNe = translateBgType(g.bg_type, 'ne');
  const wardNe = translateWardOrBranch(g.ward_or_branch, 'ne');
  const amountNe = formatNpr(g.amount_npr, 'ne');
  const remainingNe = formatNpr(g.remaining_balance_npr, 'ne');
  const expiryBsNe = `${formatBsReadable(g.expiry_date_bs, 'ne')} (${toNepaliDigits(g.expiry_date_bs)} वि.सं. / ${g.expiry_date_ad} ई.सं.)`;
  const claimDeadlineBs = adToBsString(g.claim_deadline_ad);
  const claimDeadlineNe = `${formatBsReadable(claimDeadlineBs, 'ne')} (${g.claim_deadline_ad} ई.सं.)`;

  const proposedNewExpiryAd = addDaysAd(g.expiry_date_ad, Math.max(30, opts.renewalDays || 180));
  const proposedNewExpiryBs = adToBsString(proposedNewExpiryAd);

  const recipientLines = [
    'श्री शाखा प्रबन्धक ज्यू,',
    `${g.bank_name},`,
    `${g.bank_branch || 'वीरेन्द्रनगर शाखा, सुर्खेत'}।`,
  ];

  const summaryRows: Array<{ label: string; value: string }> = [
    { label: 'ठेक्का / सम्झौता नं.', value: g.contract_id },
    { label: 'आयोजनाको नाम', value: `${g.project_name} (${wardNe})` },
    {
      label: 'निर्माण व्यवसायी / फर्म',
      value: `${g.contractor_name}${g.pan_vat ? ` (PAN/VAT: ${toNepaliDigits(g.pan_vat)})` : ''}`,
    },
    { label: 'बैंक जमानतको प्रकार', value: bgTypeNe },
    { label: 'बैंक जमानत नं. (BG No.)', value: g.bg_number },
    {
      label: 'जमानत रकम / बाँकी मौज्दात',
      value:
        g.apg_adjusted_npr > 0
          ? `${amountNe} (कट्टी: ${formatNpr(g.apg_adjusted_npr, 'ne')} | बाँकी: ${remainingNe})`
          : amountNe,
    },
    { label: 'जारी मिति / म्याद सकिने मिति', value: `${g.issue_date_ad} ई.सं. देखि ${expiryBsNe} सम्म` },
    { label: 'दाबी अवधि अन्तिम मिति', value: claimDeadlineNe },
  ];

  let subject = '';
  let paragraphs: string[] = [];

  if (opts.letterType === 'verification') {
    subject = 'बैंक जमानत (Bank Guarantee) प्रमाणीकरण गरिदिनु हुन।';
    paragraphs = [
      `प्रस्तुत विषयमा यस ${settings.municipalityNameNe}, ${settings.officeAddressNe} र तपसिलमा उल्लेखित निर्माण व्यवसायी बीच सम्पन्न हुन गइरहेको/भएको ठेक्का सम्झौता प्रयोजनका लागि त्यस बैंकबाट जारी गरिएको देहाय बमोजिमको ${bgTypeNe} यस कार्यालयमा पेश हुन आएको छ।`,
      `अतः सार्वजनिक खरिद ऐन, २०६३ तथा नियमावली, २०६४ बमोजिम उक्त बैंक जमानत त्यस बैंकबाट विधिवत् रूपमा जारी भएको हो/होइन र उल्लेखित रकम, म्याद तथा दाबी अवधि सही छ/छैन सो यकिन गरी यथाशीघ्र आधिकारिक लिखित प्रमाणीकरण पत्र पठाइदिनु हुन अनुरोध गरिन्छ।`,
    ];
  } else if (opts.letterType === 'renewal') {
    subject = 'बैंक जमानतको म्याद थप (Renewal / Extension) गर्ने सम्बन्धमा।';
    paragraphs = [
      `प्रस्तुत विषयमा तपसिल बमोजिमको आयोजनाको कार्य अझै सम्पन्न हुन बाँकी रहेको / दायित्व कायम रहेकोमा निर्माण व्यवसायीको तर्फबाट त्यस बैंकले जारी गरेको ${bgTypeNe} (BG No. ${g.bg_number}) को म्याद मिति ${expiryBsNe} मा समाप्त हुन गइरहेको / भइसकेको व्यहोरा जानकारी गराइन्छ।`,
      `अतः उक्त बैंक जमानतको म्याद कम्तीमा थप ${toNepaliDigits(opts.renewalDays)} दिन (मिति ${formatBsReadable(proposedNewExpiryBs, 'ne')} / ${proposedNewExpiryAd} ई.सं. सम्म) नवीकरण गरी सक्कल म्याद थप पत्र यस कार्यालयमा उपलब्ध गराउन अनुरोध गरिन्छ।`,
      `तोकिएको म्याद तथा दाबी अवधि (${claimDeadlineNe}) भित्र म्याद थप पत्र प्राप्त नभएमा यसै पत्रलाई जमानत शर्त बमोजिमको आधिकारिक दाबी सूचना (Formal Claim Notice) मानी बाँकी रकम ${remainingNe} यस नगरपालिकाको खातामा जम्मा गरिदिनु हुन समेत सूचित गरिन्छ।`,
    ];
  } else if (opts.letterType === 'release') {
    subject = 'बैंक जमानत फुकुवा (Release) गर्ने सम्बन्धमा।';
    paragraphs = [
      `प्रस्तुत विषयमा तपसिलमा उल्लेखित ठेक्का/आयोजनाको सम्झौता बमोजिमको कार्य सन्तोषजनक रूपमा सम्पन्न भई त्रुटि सच्याउने अवधि (Defect Liability Period) / अग्रिम भुक्तानी समायोजन समेत पूरा भइसकेको प्राविधिक तथा आर्थिक प्रतिवेदन प्राप्त भएको छ।`,
      `अतः त्यस बैंकबाट जारी गरिएको देहाय बमोजिमको ${bgTypeNe} (BG No. ${g.bg_number}, रकम ${amountNe}) को दायित्व समाप्त भएकोले उक्त बैंक जमानत फुकुवा (Release) गरिएको व्यहोरा जानकारी गराउँदै सक्कल बैंक जमानत पत्र यसै साथ संलग्न गरी पठाइएको छ।`,
    ];
  } else {
    subject = 'बैंक जमानत रकम दाबी / जफत (Claim / Encashment) गरिदिनु हुन।';
    paragraphs = [
      `प्रस्तुत विषयमा तपसिलमा उल्लेखित ठेक्का सम्झौताको शर्त तथा सार्वजनिक खरिद ऐन, २०६३ बमोजिम निर्माण व्यवसायीले सम्झौता दायित्व पूरा नगरेकोले यस कार्यालयको निर्णय अनुसार त्यस बैंकबाट जारी गरिएको ${bgTypeNe} (BG No. ${g.bg_number}) जफत / दाबी (Forfeit / Claim) गर्नुपर्ने भएको छ।`,
      `अतः उक्त जमानतको शर्त बमोजिम दाबी अवधि (${claimDeadlineNe}) भित्रै यस पत्र प्राप्त भएको मितिले अविलम्ब बाँकी जमानत रकम ${remainingNe} देहायको यस नगरपालिकाको बैंक खातामा जम्मा गरी सोको भौचर यस कार्यालयमा पठाइदिनु हुन अनुरोध गरिन्छ।`,
      `खाता विवरण: ${opts.depositAccountDetails || 'वीरेन्द्रनगर नगरपालिका, आन्तरिक राजस्व / धरौटी खाता (नेपाल बैंक लि. / राष्ट्रिय वाणिज्य बैंक लि., सुर्खेत)'}।`,
    ];
  }

  if (opts.customNote.trim()) {
    paragraphs.push(opts.customNote.trim());
  }

  return {
    subject,
    salutation: 'महोदय,',
    recipientLines,
    paragraphs,
    summaryRows,
    ccLines: opts.ccLines.filter((c) => c.trim().length > 0),
    letterDateBsDisplay,
    letterDateAd: opts.letterDateAd,
  };
}
