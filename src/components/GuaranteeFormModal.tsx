import React, { useEffect, useState } from 'react';
import { FolderOpen, Save, X } from 'lucide-react';
import {
  BG_TYPES,
  NEPAL_BANKS,
  VERIFICATION_STATUSES,
  WARDS_AND_BRANCHES,
  type BankGuarantee,
  type BgType,
  type GuaranteeInput,
  type Language,
  type VerificationStatus,
} from '../types/guarantee';
import {
  addDaysAd,
  formatBsReadable,
  getFiscalYearFromAd,
  getFiscalYearOptions,
  getTodayNepalAd,
  tryAdToBsString,
  tryBsToAd,
} from '../utils/bsDate';
import { formatNpr } from '../utils/format';
import { t, translateBgType, translateWardOrBranch } from '../utils/i18n';

interface Props {
  editing?: BankGuarantee | null;
  lang: Language;
  defaultOfficerName: string;
  onSave: (input: GuaranteeInput, editingId?: number) => Promise<void>;
  onClose: () => void;
}

export const GuaranteeFormModal: React.FC<Props> = ({
  editing,
  lang,
  defaultOfficerName,
  onSave,
  onClose,
}) => {
  const todayAd = getTodayNepalAd();
  const defaultExpiryAd = addDaysAd(todayAd, 180);
  const fiscalYearOptions = getFiscalYearOptions(
    todayAd,
    editing?.fiscal_year ? [editing.fiscal_year] : []
  );

  const [fiscalYear, setFiscalYear] = useState(
    editing?.fiscal_year ?? getFiscalYearFromAd(todayAd)
  );
  const [fiscalYearTouched, setFiscalYearTouched] = useState(Boolean(editing));
  const [contractId, setContractId] = useState(editing?.contract_id ?? '');
  const [projectName, setProjectName] = useState(editing?.project_name ?? '');
  const [wardOrBranch, setWardOrBranch] = useState(editing?.ward_or_branch ?? 'Ward 1');
  const [contractorName, setContractorName] = useState(editing?.contractor_name ?? '');
  const [proprietorName, setProprietorName] = useState(editing?.proprietor_name ?? '');
  const [contactPhone, setContactPhone] = useState(editing?.contact_phone ?? '');
  const [panVat, setPanVat] = useState(editing?.pan_vat ?? '');
  const [bgType, setBgType] = useState<BgType>(editing?.bg_type ?? 'PB');
  const [bankName, setBankName] = useState(editing?.bank_name ?? NEPAL_BANKS[0]);
  const [bankBranch, setBankBranch] = useState(editing?.bank_branch ?? 'Birendranagar, Surkhet');
  const [bgNumber, setBgNumber] = useState(editing?.bg_number ?? '');
  const [amountNpr, setAmountNpr] = useState(editing ? String(editing.amount_npr) : '');
  const [apgAdjustedNpr, setApgAdjustedNpr] = useState(
    editing ? String(editing.apg_adjusted_npr) : '0'
  );
  const [issueDateAd, setIssueDateAd] = useState(editing?.issue_date_ad ?? todayAd);
  const [expiryDateAd, setExpiryDateAd] = useState(editing?.expiry_date_ad ?? defaultExpiryAd);
  const [expiryDateBs, setExpiryDateBs] = useState(
    editing?.expiry_date_bs ?? (tryAdToBsString(defaultExpiryAd) || '')
  );
  const [manualBsOverride, setManualBsOverride] = useState(
    Boolean(editing?.expiry_bs_manual_override)
  );
  const [claimPeriodDays, setClaimPeriodDays] = useState(
    editing ? String(editing.claim_period_days) : '30'
  );
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>(
    editing?.verification_status ?? 'Pending Verification'
  );
  const [physicalFileRef, setPhysicalFileRef] = useState(editing?.physical_file_ref ?? '');
  const [remarks, setRemarks] = useState(editing?.remarks ?? '');
  const [editReason, setEditReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Sync AD -> BS unless manual override is enabled
  useEffect(() => {
    if (!manualBsOverride && expiryDateAd) {
      const converted = tryAdToBsString(expiryDateAd);
      if (converted) setExpiryDateBs(converted);
    }
  }, [expiryDateAd, manualBsOverride]);

  const handleBsInputChange = (val: string) => {
    setExpiryDateBs(val);
    if (!manualBsOverride) {
      const convertedAd = tryBsToAd(val);
      if (convertedAd) {
        setExpiryDateAd(convertedAd);
      }
    }
  };

  const parsedAmount = Number(amountNpr) || 0;
  const parsedAdjusted = Number(apgAdjustedNpr) || 0;
  const computedRemaining = Math.max(0, parsedAmount - parsedAdjusted);
  const parsedClaimDays = Number.isInteger(Number(claimPeriodDays)) ? Number(claimPeriodDays) : 30;
  const computedClaimDeadline = (() => {
    try {
      return addDaysAd(expiryDateAd, parsedClaimDays);
    } catch {
      return '—';
    }
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!physicalFileRef.trim()) {
      setError(
        lang === 'ne'
          ? 'भौतिक फाइल सन्दर्भ (Cabinet / File / Darta नं.) अनिवार्य छ।'
          : 'Physical File Reference (Cabinet / File / Darta) is mandatory.'
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          fiscal_year: fiscalYear,
          contract_id: contractId,
          project_name: projectName,
          ward_or_branch: wardOrBranch,
          contractor_name: contractorName,
          proprietor_name: proprietorName,
          contact_phone: contactPhone,
          pan_vat: panVat,
          bg_type: bgType,
          bank_name: bankName,
          bank_branch: bankBranch,
          bg_number: bgNumber,
          amount_npr: Number(amountNpr),
          apg_adjusted_npr: Number(apgAdjustedNpr) || 0,
          issue_date_ad: issueDateAd,
          expiry_date_ad: expiryDateAd,
          expiry_date_bs: expiryDateBs,
          expiry_bs_manual_override: manualBsOverride,
          claim_period_days: Number(claimPeriodDays),
          verification_status: verificationStatus,
          physical_file_ref: physicalFileRef,
          remarks,
          performed_by: defaultOfficerName,
          edit_reason: editReason || undefined,
        },
        editing?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal modal-lg">
        <div className="modal-header">
          <h3>
            {editing
              ? lang === 'ne'
                ? `बैंक जमानत सम्पादन (#${editing.id})`
                : `Edit Bank Guarantee (#${editing.id})`
              : lang === 'ne'
              ? 'नयाँ बैंक जमानत दर्ता'
              : 'Register New Bank Guarantee'}
          </h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t(lang, 'close')}>
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div className="modal-body">
            {error && <div className="form-error">{error}</div>}

            <div className="physical-callout" style={{ marginBottom: 14 }}>
              <FolderOpen size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>{t(lang, 'physicalFileRef')}:</strong> {t(lang, 'physicalNotice')}
              </div>
            </div>

            <div className="form-grid-3" style={{ marginBottom: 12 }}>
              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'आर्थिक वर्ष (स्वतः गणना)' : 'Fiscal Year (Auto)'}{' '}
                  <span className="req">*</span>
                </label>
                <select
                  className="select"
                  value={fiscalYear}
                  onChange={(e) => {
                    setFiscalYear(e.target.value);
                    setFiscalYearTouched(true);
                  }}
                  required
                >
                  {fiscalYearOptions.map((fy) => (
                    <option key={fy} value={fy}>
                      {fy}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'ठेक्का / IFB नं.' : 'Contract / IFB No.'} <span className="req">*</span>
                </label>
                <input
                  className="input"
                  value={contractId}
                  onChange={(e) => setContractId(e.target.value)}
                  placeholder="BM/SUR/NCB/W-04/083-84"
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'वडा / शाखा' : 'Ward or Branch'} <span className="req">*</span>
                </label>
                <select className="select" value={wardOrBranch} onChange={(e) => setWardOrBranch(e.target.value)} required>
                  {WARDS_AND_BRANCHES.map((w) => (
                    <option key={w} value={w}>
                      {translateWardOrBranch(w, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid" style={{ marginBottom: 12 }}>
              <div className="form-field full">
                <label className="form-label">
                  {lang === 'ne' ? 'आयोजनाको नाम' : 'Project Name'} <span className="req">*</span>
                </label>
                <input
                  className="input"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g., Birendranagar Ring Road Blacktopping (Chisapani Section)"
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'निर्माण व्यवसायी / फर्म' : 'Contractor / Firm Name'}{' '}
                  <span className="req">*</span>
                </label>
                <input
                  className="input"
                  value={contractorName}
                  onChange={(e) => setContractorName(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'प्रोप्राइटरको नाम' : 'Proprietor Name'}
                </label>
                <input
                  className="input"
                  value={proprietorName}
                  onChange={(e) => setProprietorName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'सम्पर्क फोन' : 'Contact Phone'}
                </label>
                <input
                  className="input"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="98580-XXXXX"
                />
              </div>

              <div className="form-field">
                <label className="form-label">PAN / VAT No.</label>
                <input
                  className="input"
                  value={panVat}
                  onChange={(e) => setPanVat(e.target.value)}
                  placeholder="60XXXXXXX"
                />
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '14px 0' }} />

            <div className="form-grid-3" style={{ marginBottom: 12 }}>
              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'जमानत प्रकार' : 'BG Type'} <span className="req">*</span>
                </label>
                <select className="select" value={bgType} onChange={(e) => setBgType(e.target.value as BgType)}>
                  {BG_TYPES.map((bt) => (
                    <option key={bt} value={bt}>
                      {translateBgType(bt, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'जारी गर्ने बैंक' : 'Issuing Bank'} <span className="req">*</span>
                </label>
                <input
                  className="input"
                  list="nepal-banks-list"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                />
                <datalist id="nepal-banks-list">
                  {NEPAL_BANKS.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'बैंक शाखा' : 'Bank Branch'}
                </label>
                <input
                  className="input"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="Birendranagar, Surkhet"
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'बैंक जमानत नं. (BG No.)' : 'BG Number'} <span className="req">*</span>
                </label>
                <input
                  className="input"
                  value={bgNumber}
                  onChange={(e) => setBgNumber(e.target.value)}
                  placeholder="RBB/SKT/PB/2083/0145"
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'जमानत रकम (NPR)' : 'Amount (NPR)'} <span className="req">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  className="input tabular"
                  value={amountNpr}
                  onChange={(e) => setAmountNpr(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'APG कट्टी रकम (NPR)' : 'APG Adjusted (NPR)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input tabular"
                  value={apgAdjustedNpr}
                  onChange={(e) => setApgAdjustedNpr(e.target.value)}
                />
                <span className="form-hint tabular">
                  Remaining: <strong>{formatNpr(computedRemaining, lang)}</strong>
                </span>
              </div>
            </div>

            <div className="form-grid-3" style={{ marginBottom: 12 }}>
              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'जारी मिति (AD)' : 'Issue Date (AD)'} <span className="req">*</span>
                </label>
                <input
                  type="date"
                  className="input tabular"
                  value={issueDateAd}
                  onChange={(e) => {
                    const nextIssue = e.target.value;
                    setIssueDateAd(nextIssue);
                    if (!fiscalYearTouched && nextIssue) {
                      try {
                        setFiscalYear(getFiscalYearFromAd(nextIssue));
                      } catch {
                        // ignore out-of-range partial input
                      }
                    }
                  }}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'म्याद सकिने मिति (AD)' : 'Expiry Date (AD)'} <span className="req">*</span>
                </label>
                <input
                  type="date"
                  className="input tabular"
                  value={expiryDateAd}
                  onChange={(e) => setExpiryDateAd(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'म्याद सकिने मिति (BS)' : 'Expiry Date (BS)'} <span className="req">*</span>
                </label>
                <input
                  className="input tabular"
                  value={expiryDateBs}
                  onChange={(e) => handleBsInputChange(e.target.value)}
                  placeholder="2084-03-16"
                  required
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                  <span className="form-hint">{formatBsReadable(expiryDateBs, lang)}</span>
                  <label style={{ fontSize: 11, color: '#475569', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={manualBsOverride}
                      onChange={(e) => setManualBsOverride(e.target.checked)}
                    />
                    {lang === 'ne' ? 'म्यानुअल BS' : 'Manual BS'}
                  </label>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'दाबी अवधि (दिन)' : 'Claim Period (Days)'}
                </label>
                <input
                  type="number"
                  min="0"
                  max="365"
                  className="input tabular"
                  value={claimPeriodDays}
                  onChange={(e) => setClaimPeriodDays(e.target.value)}
                  required
                />
                <span className="form-hint tabular">
                  {lang === 'ne' ? 'दाबी अन्तिम मिति:' : 'Claim Deadline:'}{' '}
                  <strong>{computedClaimDeadline}</strong>
                </span>
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'प्रमाणीकरण अवस्था' : 'Verification Status'}
                </label>
                <select
                  className="select"
                  value={verificationStatus}
                  onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
                >
                  {VERIFICATION_STATUSES.map((vs) => (
                    <option key={vs} value={vs}>
                      {vs}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">
                  {t(lang, 'physicalFileRef')} <span className="req">*</span>
                </label>
                <input
                  className="input"
                  value={physicalFileRef}
                  onChange={(e) => setPhysicalFileRef(e.target.value)}
                  placeholder="Cabinet 2, File 14, Darta 223"
                  style={{ background: '#fefce8', borderColor: '#eab308' }}
                  required
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label">{lang === 'ne' ? 'कैफियत / टिप्पणी' : 'Remarks / Chalani Notes'}</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Darta/Chalani reference, special conditions, bank officer contact..."
                />
              </div>

              {editing && (
                <div className="form-field full">
                  <label className="form-label">
                    {lang === 'ne' ? 'सम्पादनको कारण (अडिट लगका लागि)' : 'Reason for Edit (Logged to Audit History)'}
                  </label>
                  <input
                    className="input"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g., Corrected bank branch name and cabinet reference"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} />
              {saving ? 'Saving...' : t(lang, 'save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
