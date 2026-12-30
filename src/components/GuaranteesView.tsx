import React from 'react';
import { Download, FileSpreadsheet, FolderOpen, RotateCcw, Search } from 'lucide-react';
import {
  BG_TYPES,
  GUARANTEE_STATUSES,
  NEPAL_BANKS,
  VERIFICATION_STATUSES,
  WARDS_AND_BRANCHES,
  type BankGuarantee,
  type GuaranteeFilters,
  type Language,
} from '../types/guarantee';
import { getFiscalYearOptions } from '../utils/bsDate';
import { formatNpr, formatNumber } from '../utils/format';
import {
  t,
  translateBgType,
  translateStatus,
  translateVerification,
  translateWardOrBranch,
} from '../utils/i18n';
import { ExpiryCountdown, StatusBadge, VerificationBadge } from './StatusBadge';

interface Props {
  guarantees: BankGuarantee[];
  filters: GuaranteeFilters;
  referenceDateAd: string;
  lang: Language;
  onChangeFilters: (next: GuaranteeFilters) => void;
  onResetFilters: () => void;
  onSelectGuarantee: (id: number) => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
}

export const GuaranteesView: React.FC<Props> = ({
  guarantees,
  filters,
  referenceDateAd,
  lang,
  onChangeFilters,
  onResetFilters,
  onSelectGuarantee,
  onExportExcel,
  onExportCsv,
}) => {
  const totalAmount = guarantees.reduce((s, g) => s + g.amount_npr, 0);
  const totalRemaining = guarantees.reduce((s, g) => s + g.remaining_balance_npr, 0);
  const fiscalYearOptions = getFiscalYearOptions(
    referenceDateAd,
    guarantees.map((g) => g.fiscal_year)
  );

  const patch = (partial: Partial<GuaranteeFilters>) =>
    onChangeFilters({ ...filters, ...partial });

  return (
    <div>
      <div className="filter-bar">
        <div className="filter-row">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              className="input search-input"
              value={filters.search ?? ''}
              onChange={(e) => patch({ search: e.target.value })}
              placeholder={t(lang, 'searchPlaceholder')}
            />
          </div>

          <button className="btn btn-secondary btn-sm" onClick={onResetFilters}>
            <RotateCcw size={14} />
            {t(lang, 'resetFilters')}
          </button>

          <button className="btn btn-secondary btn-sm" onClick={onExportExcel}>
            <FileSpreadsheet size={14} />
            {t(lang, 'exportExcel')}
          </button>

          <button className="btn btn-secondary btn-sm" onClick={onExportCsv}>
            <Download size={14} />
            CSV
          </button>
        </div>

        <div className="filter-row">
          <select
            className="select"
            value={filters.fiscal_year ?? 'ALL'}
            onChange={(e) => patch({ fiscal_year: e.target.value })}
          >
            <option value="ALL">{t(lang, 'allFiscalYears')}</option>
            {fiscalYearOptions.map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={filters.bg_type ?? 'ALL'}
            onChange={(e) => patch({ bg_type: e.target.value })}
          >
            <option value="ALL">{t(lang, 'allTypes')}</option>
            {BG_TYPES.map((bt) => (
              <option key={bt} value={bt}>
                {translateBgType(bt, lang)}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={filters.status ?? 'ALL'}
            onChange={(e) => patch({ status: e.target.value })}
          >
            <option value="ALL">{t(lang, 'allStatuses')}</option>
            {GUARANTEE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {translateStatus(st, lang)}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={filters.verification_status ?? 'ALL'}
            onChange={(e) => patch({ verification_status: e.target.value })}
          >
            <option value="ALL">{t(lang, 'allVerifications')}</option>
            {VERIFICATION_STATUSES.map((vs) => (
              <option key={vs} value={vs}>
                {translateVerification(vs, lang)}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={filters.ward_or_branch ?? 'ALL'}
            onChange={(e) => patch({ ward_or_branch: e.target.value })}
          >
            <option value="ALL">{t(lang, 'allWards')}</option>
            {WARDS_AND_BRANCHES.map((w) => (
              <option key={w} value={w}>
                {translateWardOrBranch(w, lang)}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={filters.bank_name ?? 'ALL'}
            onChange={(e) => patch({ bank_name: e.target.value })}
            style={{ maxWidth: 210 }}
          >
            <option value="ALL">{t(lang, 'allBanks')}</option>
            {NEPAL_BANKS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="input"
            title="Expiry From (AD)"
            value={filters.expiry_from_ad ?? ''}
            onChange={(e) => patch({ expiry_from_ad: e.target.value })}
          />
          <span style={{ color: '#64748b', fontSize: 12 }}>→</span>
          <input
            type="date"
            className="input"
            title="Expiry To (AD)"
            value={filters.expiry_to_ad ?? ''}
            onChange={(e) => patch({ expiry_to_ad: e.target.value })}
          />
        </div>

        <div className="chip-row">
          <button
            className={`filter-chip danger ${filters.expiry_window_days === 'expired' ? 'active' : ''}`}
            onClick={() =>
              patch({
                expiry_window_days: filters.expiry_window_days === 'expired' ? null : 'expired',
              })
            }
          >
            {t(lang, 'expired')}
          </button>
          <button
            className={`filter-chip danger ${filters.expiry_window_days === 7 ? 'active' : ''}`}
            onClick={() =>
              patch({ expiry_window_days: filters.expiry_window_days === 7 ? null : 7 })
            }
          >
            {t(lang, 'expiring7')}
          </button>
          <button
            className={`filter-chip ${filters.expiry_window_days === 15 ? 'active' : ''}`}
            onClick={() =>
              patch({ expiry_window_days: filters.expiry_window_days === 15 ? null : 15 })
            }
          >
            ≤ 15 {lang === 'ne' ? 'दिन' : 'Days'}
          </button>
          <button
            className={`filter-chip ${filters.expiry_window_days === 30 ? 'active' : ''}`}
            onClick={() =>
              patch({ expiry_window_days: filters.expiry_window_days === 30 ? null : 30 })
            }
          >
            ≤ 30 {lang === 'ne' ? 'दिन' : 'Days'}
          </button>

          <label
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              color: '#475569',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(filters.include_archived)}
              onChange={(e) => patch({ include_archived: e.target.checked })}
            />
            {t(lang, 'showArchived')}
          </label>
        </div>
      </div>

      {/* Results Summary Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
          fontSize: 12.5,
          color: '#475569',
        }}
      >
        <div>
          {lang === 'ne'
            ? `देखाइएको जमानत संख्या: ${formatNumber(guarantees.length, lang)}`
            : `Showing ${guarantees.length} bank guarantee record${guarantees.length === 1 ? '' : 's'}`}
        </div>
        <div className="tabular" style={{ display: 'flex', gap: 18 }}>
          <span>
            {lang === 'ne' ? 'कुल रकम:' : 'Face Value:'}{' '}
            <strong style={{ color: '#0f172a' }}>{formatNpr(totalAmount, lang)}</strong>
          </span>
          <span>
            {lang === 'ne' ? 'बाँकी मौज्दात:' : 'Remaining Balance:'}{' '}
            <strong style={{ color: '#1e3a5f' }}>{formatNpr(totalRemaining, lang)}</strong>
          </span>
        </div>
      </div>

      {/* Main Register Table */}
      <div className="card">
        <div className="table-wrap">
          <table className="data-table fixed-table">
            <colgroup>
              <col style={{ width: '20%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>{lang === 'ne' ? 'ठेक्का नं. / आयोजना' : 'Contract & Project'}</th>
                <th>{lang === 'ne' ? 'निर्माण व्यवसायी' : 'Contractor'}</th>
                <th>{lang === 'ne' ? 'प्रकार / बैंक / BG' : 'Type / Bank / BG'}</th>
                <th>{lang === 'ne' ? 'रकम / बाँकी' : 'Balance (NPR)'}</th>
                <th>{lang === 'ne' ? 'म्याद / दाबी' : 'Expiry & Claim'}</th>
                <th>{t(lang, 'physicalFileRef')}</th>
                <th>{lang === 'ne' ? 'अवस्था' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {guarantees.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>
                    {t(lang, 'noRecords')}
                  </td>
                </tr>
              ) : (
                guarantees.map((g) => (
                  <tr
                    key={g.id}
                    className={g.is_archived ? 'archived-row' : undefined}
                    onClick={() => onSelectGuarantee(g.id)}
                  >
                    <td>
                      <div style={{ fontWeight: 700, color: '#0f172a', wordBreak: 'break-word' }}>
                        {g.contract_id}
                        {g.is_archived === 1 && (
                          <span className="badge badge-released" style={{ marginLeft: 5 }}>
                            Archived
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#334155', marginTop: 1 }}>
                        {g.project_name}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                        {translateWardOrBranch(g.ward_or_branch, lang)} • FY {g.fiscal_year}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 12 }}>{g.contractor_name}</div>
                      {g.proprietor_name && (
                        <div style={{ fontSize: 11, color: '#475569' }}>{g.proprietor_name}</div>
                      )}
                      {g.contact_phone && (
                        <div style={{ fontSize: 10.5, color: '#64748b' }} className="tabular">
                          {g.contact_phone}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-type">{g.bg_type}</span>
                      <div style={{ fontWeight: 600, fontSize: 12, marginTop: 3 }}>
                        {g.bank_name.replace(' Ltd.', '')}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', wordBreak: 'break-all' }} className="tabular">
                        {g.bg_number}
                      </div>
                    </td>
                    <td className="tabular">
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 12 }}>
                        {formatNpr(g.remaining_balance_npr, lang)}
                      </div>
                      {g.apg_adjusted_npr > 0 && (
                        <div style={{ fontSize: 10.5, color: '#4338ca', marginTop: 2 }}>
                          Face: {formatNpr(g.amount_npr, lang, true)}
                          <br />
                          Adj: {formatNpr(g.apg_adjusted_npr, lang, true)}
                        </div>
                      )}
                    </td>
                    <td className="tabular">
                      <div className="nowrap" style={{ fontWeight: 700, fontSize: 12 }}>
                        {g.expiry_date_ad}
                      </div>
                      <div className="nowrap" style={{ fontSize: 11, color: '#475569' }}>
                        BS {g.expiry_date_bs}
                      </div>
                      <div className="nowrap" style={{ fontSize: 10.5, color: '#64748b' }}>
                        Claim: {g.claim_deadline_ad}
                      </div>
                      <ExpiryCountdown
                        expiryAd={g.expiry_date_ad}
                        referenceDateAd={referenceDateAd}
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
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <StatusBadge status={g.status} lang={lang} />
                        <VerificationBadge status={g.verification_status} lang={lang} />
                      </div>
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
