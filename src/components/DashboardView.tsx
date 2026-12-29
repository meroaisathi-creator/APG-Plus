import React from 'react';
import {
  AlertTriangle,
  Building2,
  Clock,
  FolderOpen,
  Landmark,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { DashboardSummary, GuaranteeFilters, Language } from '../types/guarantee';
import { formatNpr, formatNumber } from '../utils/format';
import { t, translateBgType, translateWardOrBranch } from '../utils/i18n';
import { ExpiryCountdown, StatusBadge } from './StatusBadge';

interface Props {
  summary: DashboardSummary;
  lang: Language;
  onNavigateFiltered: (filters: GuaranteeFilters) => void;
  onSelectGuarantee: (id: number) => void;
  onOpenAlerts: () => void;
  onRemoveSamples: () => void;
}

const TYPE_COLORS: Record<string, string> = {
  APG: '#1e3a5f',
  PB: '#0f766e',
  'Bid Bond': '#b45309',
  'Retention Guarantee': '#6d28d9',
};

export const DashboardView: React.FC<Props> = ({
  summary,
  lang,
  onNavigateFiltered,
  onSelectGuarantee,
  onOpenAlerts,
  onRemoveSamples,
}) => {
  const totalAlerts =
    summary.expiredCount + summary.expiring30Count + summary.pendingVerificationCount;

  const maxTypeAmount = Math.max(1, ...summary.byBgType.map((x) => x.remaining_balance_npr));
  const maxBankAmount = Math.max(1, ...summary.byBank.map((x) => x.total_amount_npr));

  const watchlist = [
    ...summary.alerts.expired,
    ...summary.alerts.expiring7,
    ...summary.alerts.expiring15,
    ...summary.alerts.expiring30,
  ].slice(0, 8);

  return (
    <div>
      {summary.sampleCount > 0 && (
        <div className="sample-banner">
          <span>{t(lang, 'sampleBanner')}</span>
          <button className="btn btn-secondary btn-sm" onClick={onRemoveSamples}>
            {t(lang, 'removeSamples')}
          </button>
        </div>
      )}

      {totalAlerts > 0 && (
        <div className="alert-banner">
          <div className="alert-banner-left">
            <div className="alert-banner-icon">
              <AlertTriangle size={19} />
            </div>
            <div>
              <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 14 }}>
                {lang === 'ne'
                  ? `तत्काल ध्यान दिनुपर्ने: ${formatNumber(summary.expiredCount, lang)} म्याद सकिएका, ${formatNumber(summary.expiring7Count, lang)} (≤७ दिन), ${formatNumber(summary.expiring30Count, lang)} (≤३० दिन), ${formatNumber(summary.pendingVerificationCount, lang)} प्रमाणीकरण बाँकी`
                  : `Action Required: ${summary.expiredCount} Expired • ${summary.expiring7Count} Expiring ≤7d • ${summary.expiring30Count} Expiring ≤30d • ${summary.pendingVerificationCount} Pending Verification`}
              </div>
              <div style={{ fontSize: 12, color: '#7c2d12', marginTop: 2 }}>
                {lang === 'ne'
                  ? 'भौतिक फाइल सन्दर्भ सहित विस्तृत सतर्कता सूची हेर्न क्लिक गर्नुहोस्।'
                  : 'Review physical cabinet references and initiate bank renewal or claim correspondence immediately.'}
              </div>
            </div>
          </div>
          <button className="btn btn-crimson btn-sm" onClick={onOpenAlerts}>
            {t(lang, 'viewAlerts')} ({formatNumber(totalAlerts, lang)})
          </button>
        </div>
      )}

      {/* 5 Required KPI Cards */}
      <div className="kpi-grid">
        <div
          className="kpi-card"
          onClick={() => onNavigateFiltered({ status: 'ALL' })}
          title="View active guarantees"
        >
          <div className="kpi-top">
            <span className="kpi-label">{t(lang, 'kpiActive')}</span>
            <span className="kpi-icon" style={{ background: '#e6eef7', color: '#1e3a5f' }}>
              <ShieldCheck size={16} />
            </span>
          </div>
          <div className="kpi-value tabular">{formatNumber(summary.totalActiveCount, lang)}</div>
          <div className="kpi-sub">
            {lang === 'ne'
              ? `कुल दर्ता: ${formatNumber(summary.totalCount, lang)}`
              : `${summary.totalCount} total registered (${summary.expiredCount} expired)`}
          </div>
        </div>

        <div
          className="kpi-card"
          onClick={() => onNavigateFiltered({ status: 'ALL' })}
        >
          <div className="kpi-top">
            <span className="kpi-label">{t(lang, 'kpiTotalAmount')}</span>
            <span className="kpi-icon" style={{ background: '#dcfce7', color: '#15803d' }}>
              <Wallet size={16} />
            </span>
          </div>
          <div className="kpi-value tabular" style={{ fontSize: 19 }}>
            {formatNpr(summary.totalActiveAmountNpr, lang, true)}
          </div>
          <div className="kpi-sub tabular">{formatNpr(summary.totalActiveAmountNpr, lang)}</div>
        </div>

        <div
          className="kpi-card"
          onClick={() => onNavigateFiltered({ expiry_window_days: 30 })}
        >
          <div className="kpi-top">
            <span className="kpi-label">{t(lang, 'kpiExpiring30')}</span>
            <span className="kpi-icon" style={{ background: '#ffedd5', color: '#c2410c' }}>
              <Clock size={16} />
            </span>
          </div>
          <div className="kpi-value tabular" style={{ color: '#c2410c' }}>
            {formatNumber(summary.expiring30Count, lang)}
          </div>
          <div className="kpi-sub tabular">
            {formatNpr(summary.expiring30AmountNpr, lang, true)} •{' '}
            {lang === 'ne' ? '≤७ दिन' : '≤7d'}: {formatNumber(summary.expiring7Count, lang)}
          </div>
        </div>

        <div
          className="kpi-card"
          onClick={() => onNavigateFiltered({ verification_status: 'Pending Verification' })}
        >
          <div className="kpi-top">
            <span className="kpi-label">{t(lang, 'kpiPendingVerify')}</span>
            <span className="kpi-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
              <ShieldAlert size={16} />
            </span>
          </div>
          <div className="kpi-value tabular" style={{ color: '#b45309' }}>
            {formatNumber(summary.pendingVerificationCount, lang)}
          </div>
          <div className="kpi-sub">
            {lang === 'ne' ? 'बैंक पुष्टि पत्र प्रतीक्षामा' : 'Awaiting bank confirmation'}
          </div>
        </div>

        <div
          className="kpi-card"
          onClick={() => onNavigateFiltered({ bg_type: 'APG' })}
        >
          <div className="kpi-top">
            <span className="kpi-label">{t(lang, 'kpiApgBalance')}</span>
            <span className="kpi-icon" style={{ background: '#e0e7ff', color: '#4338ca' }}>
              <Layers size={16} />
            </span>
          </div>
          <div className="kpi-value tabular" style={{ fontSize: 19, color: '#1e3a5f' }}>
            {formatNpr(summary.activeApgBalanceNpr, lang, true)}
          </div>
          <div className="kpi-sub tabular">{formatNpr(summary.activeApgBalanceNpr, lang)}</div>
        </div>
      </div>

      {/* Charts Row 1: By BG Type + By Bank */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Layers size={16} color="#1e3a5f" />
              {t(lang, 'byBgType')}
            </h3>
          </div>
          <div className="card-body">
            {summary.byBgType.map((item) => {
              const pct = Math.round((item.remaining_balance_npr / maxTypeAmount) * 100);
              return (
                <div
                  key={item.bg_type}
                  className="bar-row"
                  onClick={() => onNavigateFiltered({ bg_type: item.bg_type })}
                >
                  <div className="bar-label" title={item.bg_type}>
                    {translateBgType(item.bg_type, lang)}{' '}
                    <span style={{ color: '#64748b', fontWeight: 500 }}>({item.count})</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(item.count > 0 ? 4 : 0, pct)}%`,
                        background: TYPE_COLORS[item.bg_type] || '#1e3a5f',
                      }}
                    />
                  </div>
                  <div className="bar-metric tabular">
                    {formatNpr(item.remaining_balance_npr, lang, true)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Landmark size={16} color="#1e3a5f" />
              {t(lang, 'byBank')}
            </h3>
          </div>
          <div className="card-body">
            {summary.byBank.slice(0, 7).map((bank) => {
              const pct = Math.round((bank.total_amount_npr / maxBankAmount) * 100);
              return (
                <div
                  key={bank.bank_name}
                  className="bar-row"
                  onClick={() => onNavigateFiltered({ bank_name: bank.bank_name })}
                >
                  <div className="bar-label" title={bank.bank_name}>
                    {bank.bank_name.replace(' Ltd.', '')}{' '}
                    <span style={{ color: '#64748b', fontWeight: 500 }}>({bank.count})</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.max(5, pct)}%`, background: '#294e7d' }}
                    />
                  </div>
                  <div className="bar-metric tabular">
                    {formatNpr(bank.total_amount_npr, lang, true)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ward 1-16 & Branches Summary */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-header">
          <h3 className="card-title">
            <Building2 size={16} color="#1e3a5f" />
            {t(lang, 'byWardBranch')}
          </h3>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {lang === 'ne' ? 'फिल्टर गर्न वडा वा शाखामा क्लिक गर्नुहोस्' : 'Click any Ward or Branch to filter register'}
          </span>
        </div>
        <div className="card-body">
          <div className="ward-matrix">
            {summary.byWardOrBranch.map((w) => (
              <div
                key={w.ward_or_branch}
                className="ward-tile"
                onClick={() => onNavigateFiltered({ ward_or_branch: w.ward_or_branch })}
              >
                <div className="ward-tile-head">
                  <span className="ward-name">{translateWardOrBranch(w.ward_or_branch, lang)}</span>
                  <span className="ward-count tabular">{formatNumber(w.count, lang)}</span>
                </div>
                <div className="ward-amt tabular">{formatNpr(w.total_amount_npr, lang, true)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Priority Expiry Watchlist */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <AlertTriangle size={16} color="#b91c1c" />
            {t(lang, 'urgentWatchlist')}
          </h3>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigateFiltered({ status: 'ALL' })}
          >
            {lang === 'ne' ? 'सबै दर्ता हेर्नुहोस्' : 'Open Full Register'}
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table fixed-table">
            <colgroup>
              <col style={{ width: '22%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '12%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>{lang === 'ne' ? 'ठेक्का नं. / आयोजना' : 'Contract & Project'}</th>
                <th>{lang === 'ne' ? 'वडा / शाखा' : 'Ward / Branch'}</th>
                <th>{lang === 'ne' ? 'प्रकार / बैंक' : 'Type & Bank'}</th>
                <th>{lang === 'ne' ? 'बाँकी रकम' : 'Remaining'}</th>
                <th>{lang === 'ne' ? 'म्याद (AD / BS)' : 'Expiry'}</th>
                <th>{t(lang, 'physicalFileRef')}</th>
                <th>{lang === 'ne' ? 'अवस्था' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {watchlist.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 26, color: '#64748b' }}>
                    {lang === 'ne'
                      ? 'म्याद सकिएको वा ३० दिनभित्र म्याद सकिने कुनै जमानत छैन।'
                      : 'All guarantees are healthy — none expired or expiring within 30 days.'}
                  </td>
                </tr>
              ) : (
                watchlist.map((g) => (
                  <tr key={g.id} onClick={() => onSelectGuarantee(g.id)}>
                    <td>
                      <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{g.contract_id}</div>
                      <div style={{ fontSize: 11.5, color: '#475569' }}>{g.project_name}</div>
                    </td>
                    <td style={{ fontSize: 12 }}>{translateWardOrBranch(g.ward_or_branch, lang)}</td>
                    <td>
                      <span className="badge badge-type">{g.bg_type}</span>
                      <div style={{ fontSize: 11.5, color: '#475569', marginTop: 3 }}>
                        {g.bank_name.replace(' Ltd.', '')}
                      </div>
                    </td>
                    <td className="tabular nowrap" style={{ fontWeight: 700, fontSize: 12 }}>
                      {formatNpr(g.remaining_balance_npr, lang)}
                    </td>
                    <td>
                      <div className="tabular nowrap" style={{ fontWeight: 600, fontSize: 12 }}>
                        {g.expiry_date_ad}
                      </div>
                      <div className="tabular nowrap" style={{ fontSize: 11, color: '#64748b' }}>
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
                        <FolderOpen size={12} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>{g.physical_file_ref}</span>
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={g.status} lang={lang} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
