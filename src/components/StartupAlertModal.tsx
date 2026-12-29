import React, { useState } from 'react';
import { AlertTriangle, Clock, FolderOpen, ShieldAlert, X } from 'lucide-react';
import type { BankGuarantee, DashboardSummary, Language } from '../types/guarantee';
import { formatNpr } from '../utils/format';
import { t, translateBgType, translateWardOrBranch } from '../utils/i18n';
import { ExpiryCountdown } from './StatusBadge';

type AlertTab = 'expired' | 'expiring7' | 'expiring15' | 'expiring30' | 'pendingVerification';

interface Props {
  summary: DashboardSummary;
  lang: Language;
  onSelectGuarantee: (id: number) => void;
  onClose: () => void;
}

export const StartupAlertModal: React.FC<Props> = ({
  summary,
  lang,
  onSelectGuarantee,
  onClose,
}) => {
  const defaultTab: AlertTab =
    summary.alerts.expired.length > 0
      ? 'expired'
      : summary.alerts.expiring7.length > 0
      ? 'expiring7'
      : summary.alerts.expiring15.length > 0
      ? 'expiring15'
      : summary.alerts.expiring30.length > 0
      ? 'expiring30'
      : 'pendingVerification';

  const [tab, setTab] = useState<AlertTab>(defaultTab);

  const tabs: Array<{ key: AlertTab; label: string; count: number; color: string }> = [
    { key: 'expired', label: t(lang, 'expired'), count: summary.alerts.expired.length, color: '#b91c1c' },
    { key: 'expiring7', label: t(lang, 'expiring7'), count: summary.alerts.expiring7.length, color: '#dc2626' },
    { key: 'expiring15', label: t(lang, 'expiring15'), count: summary.alerts.expiring15.length, color: '#c2410c' },
    { key: 'expiring30', label: t(lang, 'expiring30'), count: summary.alerts.expiring30.length, color: '#b45309' },
    {
      key: 'pendingVerification',
      label: t(lang, 'pendingVerification'),
      count: summary.alerts.pendingVerification.length,
      color: '#1e3a5f',
    },
  ];

  const items: BankGuarantee[] = summary.alerts[tab];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t(lang, 'alertsTitle')}>
      <div className="modal modal-lg">
        <div
          className="modal-header"
          style={{
            background: 'linear-gradient(90deg, #991b1b 0%, #1e3a5f 100%)',
            color: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AlertTriangle size={22} />
            <div>
              <h3 style={{ color: '#ffffff', margin: 0 }}>{t(lang, 'alertsTitle')}</h3>
              <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 2 }}>
                {t(lang, 'alertsSubtitle')}
              </div>
            </div>
          </div>
          <button
            className="btn btn-sm"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}
            aria-label={t(lang, 'close')}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            {tabs.map((tb) => {
              const active = tb.key === tab;
              return (
                <button
                  key={tb.key}
                  className="btn btn-sm"
                  onClick={() => setTab(tb.key)}
                  style={{
                    background: active ? tb.color : '#f8fafc',
                    color: active ? '#ffffff' : '#334155',
                    borderColor: active ? tb.color : '#cbd5e1',
                  }}
                >
                  {tb.key === 'pendingVerification' ? <ShieldAlert size={14} /> : <Clock size={14} />}
                  {tb.label}
                  <span
                    className="tabular"
                    style={{
                      padding: '0 6px',
                      borderRadius: 999,
                      background: active ? 'rgba(255,255,255,0.22)' : '#e2e8f0',
                      color: active ? '#ffffff' : '#0f172a',
                      fontSize: 11,
                    }}
                  >
                    {tb.count}
                  </span>
                </button>
              );
            })}
          </div>

          {items.length === 0 ? (
            <div style={{ padding: 30, textAlign: 'center', color: '#64748b' }}>
              {lang === 'ne'
                ? 'यस श्रेणीमा कुनै सतर्कता छैन।'
                : 'No guarantees in this alert bucket.'}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{lang === 'ne' ? 'ठेक्का / आयोजना' : 'Contract & Project'}</th>
                    <th>{lang === 'ne' ? 'निर्माण व्यवसायी / बैंक' : 'Contractor & Bank'}</th>
                    <th>{lang === 'ne' ? 'प्रकार / बाँकी रकम' : 'Type & Balance'}</th>
                    <th>{lang === 'ne' ? 'म्याद (AD / BS)' : 'Expiry (AD / BS)'}</th>
                    <th>{t(lang, 'physicalFileRef')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((g) => (
                    <tr
                      key={g.id}
                      onClick={() => {
                        onClose();
                        onSelectGuarantee(g.id);
                      }}
                    >
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{g.contract_id}</div>
                        <div style={{ fontSize: 12, color: '#475569', maxWidth: 230 }}>
                          {g.project_name}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          {translateWardOrBranch(g.ward_or_branch, lang)} • FY {g.fiscal_year}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{g.contractor_name}</div>
                        <div style={{ fontSize: 12, color: '#475569' }}>{g.bank_name}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>BG: {g.bg_number}</div>
                      </td>
                      <td>
                        <span className="badge badge-type">{translateBgType(g.bg_type, lang)}</span>
                        <div style={{ fontWeight: 700, marginTop: 4 }} className="tabular">
                          {formatNpr(g.remaining_balance_npr, lang)}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }} className="tabular">
                          {g.expiry_date_ad}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#475569' }} className="tabular">
                          BS {g.expiry_date_bs}
                        </div>
                        <ExpiryCountdown
                          expiryAd={g.expiry_date_ad}
                          referenceDateAd={summary.referenceDateAd}
                          status={g.status}
                          lang={lang}
                        />
                      </td>
                      <td>
                        <span className="physical-ref-badge">
                          <FolderOpen size={13} style={{ flexShrink: 0 }} />
                          <span>{g.physical_file_ref}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            {t(lang, 'dismiss')}
          </button>
        </div>
      </div>
    </div>
  );
};
