import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Infinity as InfinityIcon,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Language,
  LicenseStatusInfo,
  OperationResult,
  SuperAdminLicensePayload,
} from '../types/guarantee';
import { addDaysAd, formatBsReadable, getTodayNepalAd, tryAdToBsString } from '../utils/bsDate';

interface Props {
  lang: Language;
  license: LicenseStatusInfo | null;
  onVerifySuperAdmin: (code: string) => Promise<{ valid: boolean }>;
  onUpdateLicense: (
    payload: SuperAdminLicensePayload
  ) => Promise<OperationResult<LicenseStatusInfo>>;
  onClose: () => void;
}

export const SuperAdminLicenseModal: React.FC<Props> = ({
  lang,
  license,
  onVerifySuperAdmin,
  onUpdateLicense,
  onClose,
}) => {
  const [step, setStep] = useState<'auth' | 'manage'>('auth');
  const [adminCode, setAdminCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [note, setNote] = useState(license?.note || '');
  const [customDays, setCustomDays] = useState('30');
  const [customExpiryAd, setCustomExpiryAd] = useState(() =>
    addDaysAd(getTodayNepalAd(), 365)
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminCode.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await onVerifySuperAdmin(adminCode);
      if (res.valid) {
        setStep('manage');
      } else {
        setError(
          lang === 'ne'
            ? 'गलत सुपर एडमिन पासकोड। कृपया सही पासकोड प्रविष्ट गर्नुहोस्।'
            : 'Invalid Super Admin passcode. Please check and try again.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const applyUpdate = async (
    payload: Omit<SuperAdminLicensePayload, 'superAdminCode' | 'note'>,
    labelNe: string,
    labelEn: string
  ) => {
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await onUpdateLicense({
        ...payload,
        superAdminCode: adminCode,
        note: note.trim() || undefined,
      });
      if (res.ok && res.data) {
        setNote(res.data.note || '');
        setSuccessMsg(lang === 'ne' ? labelNe : labelEn);
      } else {
        setError(
          res.error ||
            (lang === 'ne'
              ? 'लाइसेन्स अद्यावधिक गर्न असफल भयो।'
              : 'Failed to update license.')
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const previewBs = tryAdToBsString(customExpiryAd);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ zIndex: 1200 }}>
      <div className="modal modal-sm" style={{ maxWidth: step === 'manage' ? 580 : 440 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: '#1e3a5f',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Crown size={17} />
            </div>
            <div>
              <h3 style={{ fontSize: 15.5, margin: 0 }}>
                {lang === 'ne'
                  ? 'सुपर एडमिन लाइसेन्स व्यवस्थापन'
                  : 'Super Admin License Manager'}
              </h3>
              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                {lang === 'ne'
                  ? 'Nexora Digitech — परीक्षण अवधि तथा लाइसेन्स नियन्त्रण'
                  : 'Nexora Digitech — Trial & License Control'}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            aria-label="Close"
            style={{ padding: '5px 8px' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {step === 'auth' ? (
            <form
              onSubmit={handleAuthSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  fontSize: 12.5,
                  color: '#334155',
                  lineHeight: 1.5,
                }}
              >
                {lang === 'ne'
                  ? 'सफ्टवेयरको परीक्षण अवधि थप गर्न वा स्थायी लाइसेन्स सक्रिय गर्न सुपर एडमिन पासकोड प्रविष्ट गरी लगइन गर्नुहोस्।'
                  : 'Authenticate with the Super Admin passcode to extend the trial period, set a custom expiry date, or activate a permanent license.'}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="super-admin-code-input">
                  {lang === 'ne' ? 'सुपर एडमिन पासकोड *' : 'Super Admin Passcode *'}
                </label>
                <div className="login-input-wrap">
                  <KeyRound size={15} className="login-input-icon" />
                  <input
                    id="super-admin-code-input"
                    type={showCode ? 'text' : 'password'}
                    className="input login-input-with-icon login-input-with-toggle"
                    autoFocus
                    value={adminCode}
                    onChange={(e) => setAdminCode(e.target.value)}
                    placeholder={
                      lang === 'ne'
                        ? 'सुपर एडमिन कोड प्रविष्ट गर्नुहोस्'
                        : 'Enter Super Admin passcode'
                    }
                    style={{ fontSize: 14.5, letterSpacing: showCode ? '0.06em' : '0.16em' }}
                  />
                  <button
                    type="button"
                    className="login-eye-btn"
                    onClick={() => setShowCode((v) => !v)}
                    aria-label={showCode ? 'Hide passcode' : 'Show passcode'}
                  >
                    {showCode ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="form-error" style={{ marginBottom: 0 }}>
                  {error}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  {lang === 'ne' ? 'रद्द गर्नुहोस्' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !adminCode.trim()}
                >
                  <ShieldCheck size={15} />
                  {lang === 'ne' ? 'सुपर एडमिन लगइन' : 'Verify & Login'}
                </button>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Current License Status Summary */}
              {license && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: license.isExpired
                      ? '#fef2f2'
                      : license.licenseType === 'LIFETIME'
                      ? '#ecfdf5'
                      : '#f0f7ff',
                    border: `1px solid ${
                      license.isExpired
                        ? '#fecaca'
                        : license.licenseType === 'LIFETIME'
                        ? '#a7f3d0'
                        : '#bfdbfe'
                    }`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a' }}>
                      {license.licenseType === 'LIFETIME'
                        ? lang === 'ne'
                          ? 'स्थायी / आजीवन लाइसेन्स (Lifetime)'
                          : 'Permanent / Lifetime License'
                        : license.licenseType === 'LICENSED'
                        ? lang === 'ne'
                          ? 'सक्रिय इजाजतपत्र (Licensed)'
                          : 'Active Municipal License'
                        : lang === 'ne'
                        ? '३०-दिने परीक्षण संस्करण (Trial)'
                        : '30-Day Trial Edition'}
                    </div>
                    <span
                      className={`badge ${
                        license.isExpired
                          ? 'badge-expired'
                          : license.licenseType === 'LIFETIME'
                          ? 'badge-verified'
                          : (license.daysRemaining ?? 0) <= 7
                          ? 'badge-expiring'
                          : 'badge-active'
                      }`}
                    >
                      {license.isExpired
                        ? lang === 'ne'
                          ? 'म्याद समाप्त (Expired)'
                          : 'Expired'
                        : license.licenseType === 'LIFETIME'
                        ? lang === 'ne'
                          ? 'स्थायी सक्रिय'
                          : 'Active Forever'
                        : lang === 'ne'
                        ? `${license.daysRemaining} दिन बाँकी`
                        : `${license.daysRemaining} days left`}
                    </span>
                  </div>

                  {license.expiryDateAd && (
                    <div
                      className="tabular"
                      style={{ fontSize: 12, color: '#334155', marginTop: 6 }}
                    >
                      <strong>{lang === 'ne' ? 'म्याद सकिने मिति:' : 'Valid Until:'}</strong>{' '}
                      {license.expiryDateBs ? `${formatBsReadable(license.expiryDateBs, lang)} ` : ''}
                      ({license.expiryDateAd})
                    </div>
                  )}
                  {license.clockTampered && (
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#b91c1c',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <AlertTriangle size={13} />
                      {lang === 'ne'
                        ? 'कम्प्युटरको मिति पछाडि सारिएको पाइयो। नयाँ अवधि सेट गर्दा यो स्वतः रिसेट हुन्छ।'
                        : 'System clock rollback detected. Extending or updating the license resets the clock watermark.'}
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="form-error" style={{ marginBottom: 0 }}>
                  {error}
                </div>
              )}

              {successMsg && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: 12.5,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Optional License Note */}
              <div className="form-field">
                <label className="form-label" htmlFor="license-note-input">
                  {lang === 'ne'
                    ? 'लाइसेन्स / सम्झौता विवरण (ऐच्छिक)'
                    : 'License / Agreement Note (Optional)'}
                </label>
                <input
                  id="license-note-input"
                  type="text"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    lang === 'ne'
                      ? 'जस्तै: वीरेन्द्रनगर नगरपालिका — वार्षिक नवीकरण २०८३/८४'
                      : 'e.g. Birendranagar Municipality Annual License FY 2083/84'
                  }
                />
              </div>

              {/* Quick 1-Click Extensions */}
              <div>
                <div className="form-label" style={{ marginBottom: 7 }}>
                  {lang === 'ne'
                    ? 'द्रुत अवधि थप (Quick Extension)'
                    : 'Quick One-Click Extension'}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() =>
                      void applyUpdate(
                        { mode: 'extend_days', days: 30 },
                        '+३० दिन (१ महिना) सफलतापूर्वक थपियो।',
                        'Extended license by +30 days (1 month).'
                      )
                    }
                    style={{ justifyContent: 'center' }}
                  >
                    <Clock size={14} />
                    {lang === 'ne' ? '+१ महिना (+30 दिन)' : '+1 Month (+30 Days)'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() =>
                      void applyUpdate(
                        { mode: 'extend_days', days: 90 },
                        '+९० दिन (३ महिना) सफलतापूर्वक थपियो।',
                        'Extended license by +90 days (3 months).'
                      )
                    }
                    style={{ justifyContent: 'center' }}
                  >
                    <Clock size={14} />
                    {lang === 'ne' ? '+३ महिना (+90 दिन)' : '+3 Months (+90 Days)'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() =>
                      void applyUpdate(
                        { mode: 'extend_days', days: 180 },
                        '+१८० दिन (६ महिना) सफलतापूर्वक थपियो।',
                        'Extended license by +180 days (6 months).'
                      )
                    }
                    style={{ justifyContent: 'center' }}
                  >
                    <Clock size={14} />
                    {lang === 'ne' ? '+६ महिना (+180 दिन)' : '+6 Months (+180 Days)'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() =>
                      void applyUpdate(
                        { mode: 'extend_days', days: 365 },
                        '+३६५ दिन (१ वर्ष) सफलतापूर्वक थपियो।',
                        'Extended license by +365 days (1 year).'
                      )
                    }
                    style={{ justifyContent: 'center' }}
                  >
                    <Calendar size={14} />
                    {lang === 'ne' ? '+१ वर्ष (+365 दिन)' : '+1 Year (+365 Days)'}
                  </button>
                </div>
              </div>

              {/* Custom Days & Custom Date */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 10,
                  paddingTop: 10,
                  borderTop: '1px solid #e2e8f0',
                }}
              >
                <div className="form-field">
                  <label className="form-label" htmlFor="custom-days-input">
                    {lang === 'ne' ? 'आफ्नै दिन थप (Custom Days)' : 'Extend by Custom Days'}
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      id="custom-days-input"
                      type="number"
                      min={1}
                      max={3650}
                      className="input tabular"
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() => {
                        const d = Math.trunc(Number(customDays));
                        void applyUpdate(
                          { mode: 'extend_days', days: d },
                          `+${d} दिन सफलतापूर्वक थपियो।`,
                          `Extended license by +${d} days.`
                        );
                      }}
                    >
                      {lang === 'ne' ? 'थप' : 'Add'}
                    </button>
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="custom-expiry-date">
                    {lang === 'ne' ? 'अन्तिम मिति सेट (AD)' : 'Set Exact Expiry Date (AD)'}
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      id="custom-expiry-date"
                      type="date"
                      className="input tabular"
                      value={customExpiryAd}
                      onChange={(e) => setCustomExpiryAd(e.target.value)}
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy || !customExpiryAd}
                      onClick={() =>
                        void applyUpdate(
                          { mode: 'set_expiry_date', expiryDateAd: customExpiryAd },
                          `म्याद मिति ${customExpiryAd} सेट भयो।`,
                          `License expiry set to ${customExpiryAd}.`
                        )
                      }
                    >
                      {lang === 'ne' ? 'सेट' : 'Set'}
                    </button>
                  </div>
                  {previewBs && (
                    <span className="form-hint tabular">
                      BS: {formatBsReadable(previewBs, lang)}
                    </span>
                  )}
                </div>
              </div>

              {/* Lifetime / Reset Trial */}
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  paddingTop: 10,
                  borderTop: '1px solid #e2e8f0',
                }}
              >
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() =>
                    void applyUpdate(
                      { mode: 'lifetime' },
                      'स्थायी / आजीवन लाइसेन्स (Lifetime) सक्रिय भयो।',
                      'Permanent / Lifetime License activated.'
                    )
                  }
                  style={{
                    background: '#065f46',
                    color: '#ffffff',
                    borderColor: '#065f46',
                    flex: 1,
                    justifyContent: 'center',
                  }}
                >
                  <InfinityIcon size={15} />
                  {lang === 'ne'
                    ? 'स्थायी लाइसेन्स सक्रिय गर्नुहोस् (Lifetime)'
                    : 'Activate Permanent / Lifetime License'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    void applyUpdate(
                      { mode: 'reset_trial' },
                      '३०-दिने परीक्षण अवधि रिसेट भयो।',
                      'Reset to a fresh 30-day trial.'
                    )
                  }
                  title="Reset to 30-day trial"
                >
                  <RotateCcw size={14} />
                  {lang === 'ne' ? '३०-दिन ट्रायल रिसेट' : 'Reset 30d Trial'}
                </button>
              </div>
            </div>
          )}
        </div>

        {step === 'manage' && (
          <div className="modal-footer">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              {lang === 'ne' ? 'सम्पन्न (बन्द गर्नुहोस्)' : 'Done / Close'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
