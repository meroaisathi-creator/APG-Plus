import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer, RotateCcw } from 'lucide-react';
import {
  BG_TYPES,
  GUARANTEE_STATUSES,
  NEPAL_BANKS,
  WARDS_AND_BRANCHES,
  type AppSettingsInfo,
  type BankGuarantee,
  type DashboardSummary,
  type GuaranteeFilters,
  type Language,
} from '../types/guarantee';
import { adToBsString, formatBsReadable, getFiscalYearOptions, toNepaliDigits } from '../utils/bsDate';
import { formatNpr, formatNumber } from '../utils/format';
import {
  t,
  translateBgType,
  translateStatus,
  translateWardOrBranch,
} from '../utils/i18n';
import { MunicipalCrest } from './MunicipalCrest';

interface Props {
  allGuarantees: BankGuarantee[];
  summary: DashboardSummary;
  settings: AppSettingsInfo;
  lang: Language;
  onExportExcel: (filters: GuaranteeFilters) => void;
  onExportCsv: (filters: GuaranteeFilters) => void;
  onExportPdf: (title: string, landscape: boolean) => void;
}

type ReportMode =
  | 'master'
  | 'expiring'
  | 'apg'
  | 'byWard'
  | 'byBank'
  | 'byContractor';

interface GroupedRow {
  key: string;
  label: string;
  count: number;
  activeCount: number;
  expiredCount: number;
  faceTotal: number;
  adjustedTotal: number;
  remainingTotal: number;
}

export const ReportsView: React.FC<Props> = ({
  allGuarantees,
  summary,
  settings,
  lang,
  onExportExcel,
  onExportCsv,
  onExportPdf,
}) => {
  const [mode, setMode] = useState<ReportMode>('master');
  const [fiscalYear, setFiscalYear] = useState('ALL');
  const [wardOrBranch, setWardOrBranch] = useState('ALL');
  const [bgType, setBgType] = useState('ALL');
  const [bankName, setBankName] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [contractorQuery, setContractorQuery] = useState('');
  const [expiryFrom, setExpiryFrom] = useState('');
  const [expiryTo, setExpiryTo] = useState('');
  const [reportChalani, setReportChalani] = useState('');

  const resetReportFilters = () => {
    setFiscalYear('ALL');
    setWardOrBranch('ALL');
    setBgType('ALL');
    setBankName('ALL');
    setStatus('ALL');
    setContractorQuery('');
    setExpiryFrom('');
    setExpiryTo('');
  };

  const baseRows = useMemo(() => {
    const source =
      mode === 'expiring'
        ? [
            ...summary.alerts.expired,
            ...summary.alerts.expiring7,
            ...summary.alerts.expiring15,
            ...summary.alerts.expiring30,
          ]
        : mode === 'apg'
        ? allGuarantees.filter((g) => g.bg_type === 'APG')
        : allGuarantees;

    return source.filter((g) => {
      if (fiscalYear !== 'ALL' && g.fiscal_year !== fiscalYear) return false;
      if (wardOrBranch !== 'ALL' && g.ward_or_branch !== wardOrBranch) return false;
      if (bgType !== 'ALL' && g.bg_type !== bgType) return false;
      if (bankName !== 'ALL' && g.bank_name !== bankName) return false;
      if (status !== 'ALL' && g.status !== status) return false;
      if (expiryFrom && g.expiry_date_ad < expiryFrom) return false;
      if (expiryTo && g.expiry_date_ad > expiryTo) return false;
      if (contractorQuery.trim()) {
        const q = contractorQuery.toLowerCase();
        const hit =
          g.contractor_name.toLowerCase().includes(q) ||
          g.contract_id.toLowerCase().includes(q) ||
          g.project_name.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    allGuarantees,
    summary,
    mode,
    fiscalYear,
    wardOrBranch,
    bgType,
    bankName,
    status,
    contractorQuery,
    expiryFrom,
    expiryTo,
  ]);

  const groupedRows = useMemo((): GroupedRow[] => {
    if (mode !== 'byWard' && mode !== 'byBank' && mode !== 'byContractor') return [];
    const map = new Map<string, GroupedRow>();

    for (const g of baseRows) {
      const key =
        mode === 'byWard'
          ? g.ward_or_branch
          : mode === 'byBank'
          ? g.bank_name
          : g.contractor_name;
      const label = mode === 'byWard' ? translateWardOrBranch(key, lang) : key;
      const cur = map.get(key) ?? {
        key,
        label,
        count: 0,
        activeCount: 0,
        expiredCount: 0,
        faceTotal: 0,
        adjustedTotal: 0,
        remainingTotal: 0,
      };
      cur.count += 1;
      if (g.status === 'Expired') cur.expiredCount += 1;
      else if (g.status !== 'Released' && g.status !== 'Claimed') cur.activeCount += 1;
      cur.faceTotal += g.amount_npr;
      cur.adjustedTotal += g.apg_adjusted_npr;
      cur.remainingTotal += g.remaining_balance_npr;
      map.set(key, cur);
    }

    const list = Array.from(map.values());
    if (mode === 'byWard') {
      const wardOrder = (name: string) => {
        const m = /^Ward\s+(\d+)$/i.exec(name);
        return m ? Number(m[1]) : 100 + name.charCodeAt(0);
      };
      return list.sort((a, b) => wardOrder(a.key) - wardOrder(b.key));
    }
    return list.sort((a, b) => b.remainingTotal - a.remainingTotal);
  }, [baseRows, mode, lang]);

  const activeFiltersPayload: GuaranteeFilters = {
    fiscal_year: fiscalYear,
    ward_or_branch: wardOrBranch,
    bg_type: mode === 'apg' ? 'APG' : bgType,
    bank_name: bankName,
    status,
    search: contractorQuery,
    expiry_from_ad: expiryFrom,
    expiry_to_ad: expiryTo,
  };

  const totalFace = baseRows.reduce((s, r) => s + r.amount_npr, 0);
  const totalAdjusted = baseRows.reduce((s, r) => s + r.apg_adjusted_npr, 0);
  const totalRemaining = baseRows.reduce((s, r) => s + r.remaining_balance_npr, 0);
  const todayBs = adToBsString(summary.referenceDateAd);

  const titles: Record<ReportMode, { en: string; ne: string }> = {
    master: {
      en: 'Bank Guarantee Master Register Report',
      ne: 'बैंक जमानत दर्ता तथा अद्यावधिक प्रतिवेदन',
    },
    expiring: {
      en: 'Urgent Expiry & Overdue Bank Guarantees Report',
      ne: 'म्याद सकिएका तथा ३० दिनभित्र म्याद सकिने बैंक जमानत प्रतिवेदन',
    },
    apg: {
      en: 'Advance Payment Guarantee (APG) Ledger & Balance Report',
      ne: 'अग्रिम भुक्तानी जमानत (APG) मौज्दात तथा कट्टी विवरण',
    },
    byWard: {
      en: 'Ward (1–16) & Branch-wise Consolidated Summary Report',
      ne: 'वडा (१–१६) तथा शाखा अनुसार समेकित बैंक जमानत प्रतिवेदन',
    },
    byBank: {
      en: 'Issuing Bank-wise Guarantee Exposure Summary',
      ne: 'बैंक अनुसार जारी जमानत तथा जोखिम समेकित विवरण',
    },
    byContractor: {
      en: 'Contractor-wise Bank Guarantee Portfolio Summary',
      ne: 'निर्माण व्यवसायी अनुसार बैंक जमानत समेकित विवरण',
    },
  };

  const isGrouped = mode === 'byWard' || mode === 'byBank' || mode === 'byContractor';

  const activeFilterTags: string[] = [];
  if (fiscalYear !== 'ALL') activeFilterTags.push(`आ.व./FY: ${fiscalYear}`);
  if (wardOrBranch !== 'ALL') activeFilterTags.push(translateWardOrBranch(wardOrBranch, lang));
  if (bgType !== 'ALL') activeFilterTags.push(translateBgType(bgType as any, lang));
  if (bankName !== 'ALL') activeFilterTags.push(bankName);
  if (status !== 'ALL') activeFilterTags.push(translateStatus(status as any, lang));
  if (contractorQuery.trim()) activeFilterTags.push(`"${contractorQuery.trim()}"`);
  if (expiryFrom || expiryTo) activeFilterTags.push(`${expiryFrom || '...'} → ${expiryTo || '...'}`);

  return (
    <div>
      {/* Report Mode & Export Bar */}
      <div className="filter-bar no-print">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${mode === 'master' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMode('master')}
            >
              {lang === 'ne' ? 'सम्पूर्ण दर्ता' : 'Master Register'}
            </button>
            <button
              className={`btn btn-sm ${mode === 'expiring' ? 'btn-crimson' : 'btn-secondary'}`}
              onClick={() => setMode('expiring')}
            >
              {lang === 'ne' ? 'म्याद सकिने सतर्कता' : 'Expiry Alerts'}
            </button>
            <button
              className={`btn btn-sm ${mode === 'apg' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMode('apg')}
            >
              {lang === 'ne' ? 'APG मौज्दात' : 'APG Ledger'}
            </button>
            <button
              className={`btn btn-sm ${mode === 'byWard' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMode('byWard')}
            >
              {lang === 'ne' ? 'वडा / शाखा अनुसार' : 'By Ward / Branch'}
            </button>
            <button
              className={`btn btn-sm ${mode === 'byBank' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMode('byBank')}
            >
              {lang === 'ne' ? 'बैंक अनुसार' : 'By Bank'}
            </button>
            <button
              className={`btn btn-sm ${mode === 'byContractor' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMode('byContractor')}
            >
              {lang === 'ne' ? 'व्यवसायी अनुसार' : 'By Contractor'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onExportExcel(activeFiltersPayload)}
            >
              <FileSpreadsheet size={14} />
              {t(lang, 'exportExcel')}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onExportCsv(activeFiltersPayload)}
            >
              <Download size={14} />
              CSV
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onExportPdf(titles[mode].en, true)}
            >
              <FileText size={14} />
              PDF
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
              <Printer size={14} />
              {t(lang, 'printReport')}
            </button>
          </div>
        </div>

        {/* Dedicated Report Filters */}
        <div className="filter-row">
          <select className="select" value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)}>
            <option value="ALL">{t(lang, 'allFiscalYears')}</option>
            {getFiscalYearOptions(
              summary.referenceDateAd,
              allGuarantees.map((g) => g.fiscal_year)
            ).map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
              </option>
            ))}
          </select>

          <select className="select" value={wardOrBranch} onChange={(e) => setWardOrBranch(e.target.value)}>
            <option value="ALL">{t(lang, 'allWards')}</option>
            {WARDS_AND_BRANCHES.map((w) => (
              <option key={w} value={w}>
                {translateWardOrBranch(w, lang)}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={bgType}
            onChange={(e) => setBgType(e.target.value)}
            disabled={mode === 'apg'}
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
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            style={{ maxWidth: 195 }}
          >
            <option value="ALL">{t(lang, 'allBanks')}</option>
            {NEPAL_BANKS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">{t(lang, 'allStatuses')}</option>
            {GUARANTEE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {translateStatus(s, lang)}
              </option>
            ))}
          </select>

          <input
            className="input"
            value={contractorQuery}
            onChange={(e) => setContractorQuery(e.target.value)}
            placeholder={lang === 'ne' ? 'व्यवसायी / ठेक्का खोज...' : 'Contractor / Contract...'}
            style={{ minWidth: 165, flex: 1 }}
          />
        </div>

        <div className="filter-row">
          <span style={{ fontSize: 12, color: '#475569', fontWeight: 600 }}>
            {lang === 'ne' ? 'म्याद अवधि (AD):' : 'Expiry Range:'}
          </span>
          <input
            type="date"
            className="input"
            value={expiryFrom}
            onChange={(e) => setExpiryFrom(e.target.value)}
          />
          <span style={{ color: '#64748b' }}>→</span>
          <input
            type="date"
            className="input"
            value={expiryTo}
            onChange={(e) => setExpiryTo(e.target.value)}
          />

          <input
            className="input"
            value={reportChalani}
            onChange={(e) => setReportChalani(e.target.value)}
            placeholder={lang === 'ne' ? 'प्रतिवेदन चलानी नं. (ऐच्छिक)' : 'Report Chalani / Ref No. (Optional)'}
            style={{ width: 220 }}
          />

          <button className="btn btn-secondary btn-sm" onClick={resetReportFilters}>
            <RotateCcw size={13} />
            {t(lang, 'resetFilters')}
          </button>
        </div>
      </div>

      {/* Official Print-Ready Letterhead Report */}
      <div className="report-sheet">
        <div className="report-letterhead-with-crest">
          <MunicipalCrest logoDataUrl={settings.municipalityLogoDataUrl} size={68} />
          <div style={{ textAlign: 'center', flex: 1 }}>
            <h2 style={{ margin: 0, color: '#991b1b', fontSize: 18 }}>
              {settings.municipalityNameNe} | {settings.municipalityNameEn}
            </h2>
            <h3 style={{ margin: '2px 0', color: '#122844', fontSize: 14 }}>
              {settings.officeAddressNe}
            </h3>
            <p style={{ margin: '1px 0', fontSize: 11.5, color: '#475569' }}>
              {settings.officeAddressEn} — Accounts &amp; Procurement Section
            </p>
            <div style={{ marginTop: 8, fontWeight: 700, fontSize: 14.5, color: '#0f172a' }}>
              {lang === 'ne' ? titles[mode].ne : titles[mode].en}
            </div>
          </div>
          <div style={{ width: 68 }} />
        </div>

        {/* Patra / Chalani / Date Metadata Strip */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 11.5,
            color: '#334155',
            marginBottom: 12,
            paddingBottom: 8,
            borderBottom: '1px solid #cbd5e1',
          }}
        >
          <div>
            <strong>पत्र संख्या:</strong> {settings.patraSankhyaPrefix || '२०८३/८४'}
            {reportChalani && (
              <span style={{ marginLeft: 14 }}>
                <strong>चलानी नं.:</strong> {reportChalani}
              </span>
            )}
            {activeFilterTags.length > 0 && (
              <span style={{ marginLeft: 14, color: '#1e3a5f', fontWeight: 600 }}>
                Filter: {activeFilterTags.join(' • ')}
              </span>
            )}
          </div>
          <div className="tabular">
            <strong>मिति / Date:</strong> {formatBsReadable(todayBs, 'ne')} ({todayBs} BS /{' '}
            {summary.referenceDateAd} AD) • <strong>कुल:</strong> {formatNumber(baseRows.length, lang)}
          </div>
        </div>

        {/* Report Body: Either Grouped Summary Table OR Detailed Register Table */}
        {isGrouped ? (
          <div className="table-wrap">
            <table className="data-table fixed-table" style={{ fontSize: 12 }}>
              <colgroup>
                <col style={{ width: '6%' }} />
                <col style={{ width: '28%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '13%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>क्र.सं.</th>
                  <th>
                    {mode === 'byWard'
                      ? lang === 'ne'
                        ? 'वडा / शाखा'
                        : 'Ward / Branch'
                      : mode === 'byBank'
                      ? lang === 'ne'
                        ? 'जारी गर्ने बैंक'
                        : 'Issuing Bank'
                      : lang === 'ne'
                      ? 'निर्माण व्यवसायी / फर्म'
                      : 'Contractor / Firm'}
                  </th>
                  <th>{lang === 'ne' ? 'जम्मा संख्या' : 'Total'}</th>
                  <th>{lang === 'ne' ? 'सक्रिय' : 'Active'}</th>
                  <th>{lang === 'ne' ? 'म्याद सकिएको' : 'Expired'}</th>
                  <th>{lang === 'ne' ? 'कुल रकम (NPR)' : 'Face Value'}</th>
                  <th>{lang === 'ne' ? 'APG कट्टी' : 'APG Adjusted'}</th>
                  <th>{lang === 'ne' ? 'बाँकी मौज्दात' : 'Remaining'}</th>
                </tr>
              </thead>
              <tbody>
                {groupedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                      {t(lang, 'noRecords')}
                    </td>
                  </tr>
                ) : (
                  <>
                    {groupedRows.map((r, i) => (
                      <tr key={r.key}>
                        <td className="tabular">{lang === 'ne' ? toNepaliDigits(i + 1) : i + 1}</td>
                        <td style={{ fontWeight: 700 }}>{r.label}</td>
                        <td className="tabular">{formatNumber(r.count, lang)}</td>
                        <td className="tabular" style={{ color: '#15803d', fontWeight: 600 }}>
                          {formatNumber(r.activeCount, lang)}
                        </td>
                        <td
                          className="tabular"
                          style={{ color: r.expiredCount > 0 ? '#b91c1c' : '#64748b', fontWeight: 700 }}
                        >
                          {formatNumber(r.expiredCount, lang)}
                        </td>
                        <td className="tabular">{formatNpr(r.faceTotal, lang)}</td>
                        <td className="tabular">{formatNpr(r.adjustedTotal, lang)}</td>
                        <td className="tabular" style={{ fontWeight: 700, color: '#1e3a5f' }}>
                          {formatNpr(r.remainingTotal, lang)}
                        </td>
                      </tr>
                    ))}
                    <tr style={{ background: '#f1f5f9', fontWeight: 800 }}>
                      <td colSpan={2} style={{ textAlign: 'right' }}>
                        जम्मा / GRAND TOTAL:
                      </td>
                      <td className="tabular">{formatNumber(baseRows.length, lang)}</td>
                      <td className="tabular">
                        {formatNumber(
                          groupedRows.reduce((s, r) => s + r.activeCount, 0),
                          lang
                        )}
                      </td>
                      <td className="tabular">
                        {formatNumber(
                          groupedRows.reduce((s, r) => s + r.expiredCount, 0),
                          lang
                        )}
                      </td>
                      <td className="tabular">{formatNpr(totalFace, lang)}</td>
                      <td className="tabular">{formatNpr(totalAdjusted, lang)}</td>
                      <td className="tabular">{formatNpr(totalRemaining, lang)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table fixed-table" style={{ fontSize: 12 }}>
              <colgroup>
                <col style={{ width: '4%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '8%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>क्र.सं.</th>
                  <th>ठेक्का नं.</th>
                  <th>आयोजना / वडा</th>
                  <th>व्यवसायी</th>
                  <th>प्रकार / बैंक / BG</th>
                  <th>बाँकी (NPR)</th>
                  <th>म्याद (BS / AD)</th>
                  <th>भौतिक फाइल</th>
                  <th>अवस्था</th>
                </tr>
              </thead>
              <tbody>
                {baseRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                      {t(lang, 'noRecords')}
                    </td>
                  </tr>
                ) : (
                  <>
                    {baseRows.map((g, i) => (
                      <tr key={g.id}>
                        <td className="tabular">{i + 1}</td>
                        <td style={{ wordBreak: 'break-word' }}>
                          <div style={{ fontWeight: 700, fontSize: 11.5 }}>{g.contract_id}</div>
                          <div style={{ fontSize: 10.5, color: '#475569' }}>FY {g.fiscal_year}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: 11.5 }}>{g.project_name}</div>
                          <div style={{ fontSize: 10.5, color: '#475569' }}>
                            {translateWardOrBranch(g.ward_or_branch, lang)}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: 11.5 }}>{g.contractor_name}</div>
                          {g.contact_phone && <div style={{ fontSize: 10.5 }}>{g.contact_phone}</div>}
                        </td>
                        <td style={{ wordBreak: 'break-word' }}>
                          <div style={{ fontSize: 11 }}>{translateBgType(g.bg_type, lang)}</div>
                          <div style={{ fontSize: 11, color: '#334155' }}>
                            {g.bank_name.replace(' Ltd.', '')}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#475569' }} className="tabular">
                            {g.bg_number}
                          </div>
                        </td>
                        <td className="tabular">
                          <div style={{ fontWeight: 700, fontSize: 11.5 }}>
                            {formatNpr(g.remaining_balance_npr, lang)}
                          </div>
                          {g.apg_adjusted_npr > 0 && (
                            <div style={{ fontSize: 10, color: '#475569' }}>
                              Face: {formatNpr(g.amount_npr, lang, true)}
                            </div>
                          )}
                        </td>
                        <td className="tabular">
                          <div className="nowrap" style={{ fontWeight: 700, fontSize: 11 }}>
                            {g.expiry_date_bs} BS
                          </div>
                          <div className="nowrap" style={{ fontSize: 10.5 }}>
                            {g.expiry_date_ad}
                          </div>
                          <div className="nowrap" style={{ fontSize: 10, color: '#475569' }}>
                            Cl: {g.claim_deadline_ad}
                          </div>
                        </td>
                        <td style={{ fontWeight: 700, fontSize: 11 }}>{g.physical_file_ref}</td>
                        <td style={{ fontSize: 11 }}>{translateStatus(g.status, lang)}</td>
                      </tr>
                    ))}
                    <tr style={{ background: '#f1f5f9', fontWeight: 800 }}>
                      <td colSpan={5} style={{ textAlign: 'right' }}>
                        जम्मा / TOTAL ({baseRows.length} Guarantees):
                      </td>
                      <td className="tabular" colSpan={2}>
                        <div>{formatNpr(totalRemaining, lang)}</div>
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: '#475569' }}>
                          Face: {formatNpr(totalFace, lang)} | Adj: {formatNpr(totalAdjusted, lang)}
                        </div>
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="signature-grid">
          <div className="signature-box">
            <strong>तयार पार्ने / Prepared By</strong>
            <div>{settings.defaultOfficerName}</div>
          </div>
          <div className="signature-box">
            <strong>रुजु गर्ने / Verified By</strong>
            <div>लेखा प्रमुख (Chief Accounts Officer)</div>
          </div>
          <div className="signature-box">
            <strong>स्वीकृत गर्ने / Approved By</strong>
            <div>
              {settings.signatoryName ? `${settings.signatoryName} — ` : ''}
              {settings.signatoryTitleNe}
            </div>
          </div>
        </div>

        <div className="letter-footer-strip" style={{ marginTop: 18 }}>
          <span>फोन: {settings.officePhone}</span>
          <span>इमेल: {settings.officeEmail}</span>
          <span>वेबसाइट: {settings.officeWebsite}</span>
        </div>
      </div>
    </div>
  );
};
