import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { BankGuarantee, Language, VerificationStatus } from '../types/guarantee';
import { addDaysAd, tryAdToBsString, tryBsToAd } from '../utils/bsDate';
import { formatNpr } from '../utils/format';
import { t } from '../utils/i18n';
import type { LifecycleActionKind } from './GuaranteeDetailDrawer';

interface Props {
  action: LifecycleActionKind;
  guarantee: BankGuarantee;
  defaultOfficerName: string;
  lang: Language;
  onConfirm: (payload: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
}

export const LifecycleActionModal: React.FC<Props> = ({
  action,
  guarantee: g,
  defaultOfficerName,
  lang,
  onConfirm,
  onClose,
}) => {
  const defaultNewExpiry = addDaysAd(g.expiry_date_ad, 180);
  const [newExpiryAd, setNewExpiryAd] = useState(defaultNewExpiry);
  const [newExpiryBs, setNewExpiryBs] = useState(tryAdToBsString(defaultNewExpiry) || '');
  const [manualBs, setManualBs] = useState(false);
  const [newClaimDays, setNewClaimDays] = useState(String(g.claim_period_days));
  const [newAmount, setNewAmount] = useState(String(g.amount_npr));
  const [adjustAmount, setAdjustAmount] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>(
    g.verification_status === 'Pending Verification' ? 'Verified' : g.verification_status
  );
  const [referenceNo, setReferenceNo] = useState('');
  const [reason, setReason] = useState('');
  const [officer, setOfficer] = useState(defaultOfficerName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!manualBs && newExpiryAd) {
      const bs = tryAdToBsString(newExpiryAd);
      if (bs) setNewExpiryBs(bs);
    }
  }, [newExpiryAd, manualBs]);

  const titles: Record<LifecycleActionKind, string> = {
    renew: lang === 'ne' ? 'म्याद थप / नवीकरण (Renew BG)' : 'Renew / Extend Bank Guarantee',
    adjustApg: lang === 'ne' ? 'APG आंशिक कट्टी / समायोजन' : 'Record APG Partial Adjustment',
    verify: lang === 'ne' ? 'बैंक प्रमाणीकरण स्थिति अद्यावधिक' : 'Update Bank Verification Status',
    release: lang === 'ne' ? 'बैंक जमानत फुकुवा (Mark Released)' : 'Mark Guarantee Released',
    claim: lang === 'ne' ? 'दाबी / जफत दर्ता (Claim / Forfeit)' : 'Mark Guarantee Claimed / Forfeited',
    archive: lang === 'ne' ? 'अभिलेखमा सार्नुहोस् (Soft Archive)' : 'Archive Guarantee (Audit-Safe)',
    restore: lang === 'ne' ? 'अभिलेखबाट पुनर्स्थापना' : 'Restore Archived Guarantee',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (action === 'renew') {
        await onConfirm({
          id: g.id,
          new_expiry_date_ad: newExpiryAd,
          new_expiry_date_bs: newExpiryBs,
          expiry_bs_manual_override: manualBs,
          new_claim_period_days: Number(newClaimDays),
          new_amount_npr: Number(newAmount),
          reference_no: referenceNo,
          reason,
          performed_by: officer,
        });
      } else if (action === 'adjustApg') {
        await onConfirm({
          id: g.id,
          adjustment_amount_npr: Number(adjustAmount),
          reference_no: referenceNo,
          reason,
          performed_by: officer,
        });
      } else if (action === 'verify') {
        await onConfirm({
          id: g.id,
          verification_status: verificationStatus,
          reference_no: referenceNo,
          reason,
          performed_by: officer,
        });
      } else {
        await onConfirm({
          id: g.id,
          reference_no: referenceNo,
          reason,
          performed_by: officer,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal modal-sm">
        <div className="modal-header">
          <h3>{titles[action]}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, background: '#f8fafc', padding: '8px 10px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
              <strong>{g.contract_id}</strong> • {g.contractor_name}
              <div className="tabular" style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                BG: {g.bg_number} • Remaining: <strong>{formatNpr(g.remaining_balance_npr, lang)}</strong>
              </div>
            </div>

            {error && <div className="form-error" style={{ marginBottom: 0 }}>{error}</div>}

            {action === 'renew' && (
              <>
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">New Expiry Date (AD) *</label>
                    <input
                      type="date"
                      className="input tabular"
                      value={newExpiryAd}
                      onChange={(e) => setNewExpiryAd(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">New Expiry Date (BS) *</label>
                    <input
                      className="input tabular"
                      value={newExpiryBs}
                      onChange={(e) => {
                        setNewExpiryBs(e.target.value);
                        if (!manualBs) {
                          const ad = tryBsToAd(e.target.value);
                          if (ad) setNewExpiryAd(ad);
                        }
                      }}
                      required
                    />
                    <label style={{ fontSize: 11, color: '#475569' }}>
                      <input
                        type="checkbox"
                        checked={manualBs}
                        onChange={(e) => setManualBs(e.target.checked)}
                      />{' '}
                      Manual BS override
                    </label>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Claim Period (Days)</label>
                    <input
                      type="number"
                      min="0"
                      className="input tabular"
                      value={newClaimDays}
                      onChange={(e) => setNewClaimDays(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Updated Amount (NPR)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      className="input tabular"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}

            {action === 'adjustApg' && (
              <div className="form-field">
                <label className="form-label">
                  APG Deduction / Adjustment Amount (NPR) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={g.remaining_balance_npr}
                  step="0.01"
                  className="input tabular"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder={`Max: ${g.remaining_balance_npr}`}
                  required
                />
                <span className="form-hint tabular">
                  Current Remaining: {formatNpr(g.remaining_balance_npr, lang)}
                </span>
              </div>
            )}

            {action === 'verify' && (
              <div className="form-field">
                <label className="form-label">Verification Status *</label>
                <select
                  className="select"
                  value={verificationStatus}
                  onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
                >
                  <option value="Verified">Verified</option>
                  <option value="Pending Verification">Pending Verification</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
            )}

            <div className="form-field">
              <label className="form-label">
                {lang === 'ne'
                  ? 'चलानी / दर्ता / बैंक पत्र सन्दर्भ नं.'
                  : 'Chalani / Darta / Bank Amendment Ref No.'}
              </label>
              <input
                className="input"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g., Chalani 415 / IPC-02 / Bank Letter 88"
              />
            </div>

            <div className="form-field">
              <label className="form-label">
                {lang === 'ne' ? 'कारण / विवरण *' : 'Reason / Official Note *'}
              </label>
              <textarea
                className="textarea"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter official reason recorded in audit history..."
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">{lang === 'ne' ? 'अधिकारीको नाम' : 'Performed By'}</label>
              <input className="input" value={officer} onChange={(e) => setOfficer(e.target.value)} />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              className={action === 'claim' ? 'btn btn-crimson' : 'btn btn-primary'}
              disabled={busy}
            >
              {busy ? 'Processing...' : lang === 'ne' ? 'पुष्टि गर्नुहोस्' : 'Confirm & Log'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
