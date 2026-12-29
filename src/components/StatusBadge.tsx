import React from 'react';
import type { GuaranteeStatus, Language, VerificationStatus } from '../types/guarantee';
import { daysBetweenAd, toNepaliDigits } from '../utils/bsDate';
import { t, translateStatus, translateVerification } from '../utils/i18n';

export const StatusBadge: React.FC<{ status: GuaranteeStatus; lang: Language }> = ({
  status,
  lang,
}) => {
  const clsMap: Record<GuaranteeStatus, string> = {
    Active: 'badge-active',
    Renewed: 'badge-renewed',
    'Partial Released': 'badge-partial',
    'Expiring Soon': 'badge-expiring',
    Expired: 'badge-expired',
    Released: 'badge-released',
    Claimed: 'badge-claimed',
  };
  return <span className={`badge ${clsMap[status]}`}>{translateStatus(status, lang)}</span>;
};

export const VerificationBadge: React.FC<{ status: VerificationStatus; lang: Language }> = ({
  status,
  lang,
}) => {
  const clsMap: Record<VerificationStatus, string> = {
    Verified: 'badge-verified',
    'Pending Verification': 'badge-pending',
    Rejected: 'badge-rejected',
  };
  return <span className={`badge ${clsMap[status]}`}>{translateVerification(status, lang)}</span>;
};

export const ExpiryCountdown: React.FC<{
  expiryAd: string;
  referenceDateAd: string;
  status: GuaranteeStatus;
  lang: Language;
}> = ({ expiryAd, referenceDateAd, status, lang }) => {
  if (status === 'Released' || status === 'Claimed') {
    return <span style={{ color: '#64748b', fontSize: 11.5 }}>—</span>;
  }
  const diff = daysBetweenAd(referenceDateAd, expiryAd);
  const num = (n: number) => (lang === 'ne' ? toNepaliDigits(n) : String(n));

  if (diff < 0) {
    return (
      <span style={{ color: '#b91c1c', fontWeight: 700, fontSize: 11.5 }} className="tabular">
        {num(Math.abs(diff))} {t(lang, 'daysOverdue')}
      </span>
    );
  }
  if (diff === 0) {
    return (
      <span style={{ color: '#b91c1c', fontWeight: 700, fontSize: 11.5 }}>
        {t(lang, 'dueToday')}
      </span>
    );
  }
  const color = diff <= 7 ? '#b91c1c' : diff <= 15 ? '#c2410c' : diff <= 30 ? '#b45309' : '#15803d';
  return (
    <span style={{ color, fontWeight: 700, fontSize: 11.5 }} className="tabular">
      {num(diff)} {t(lang, 'daysLeft')}
    </span>
  );
};
