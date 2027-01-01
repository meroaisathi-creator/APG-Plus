import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { Language, LicenseStatusInfo, OperationResult } from '../types/guarantee';
import { formatBsReadable } from '../utils/bsDate';
import nexoraLogo from '../assets/nexora-logo.png';
import { MunicipalCrest } from './MunicipalCrest';

interface Props {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  logoDataUrl?: string | null;
  defaultOfficerName?: string;
  license?: LicenseStatusInfo | null;
  onOpenSuperAdmin: () => void;
  onUnlock: (pin: string, officerName?: string) => Promise<boolean>;
  onRecover: (
    recoveryCode: string,
    newPin?: string,
    officerName?: string
  ) => Promise<OperationResult<{ pinReset: boolean }>>;
}

export const LockScreen: React.FC<Props> = ({
  lang,
  onChangeLang,
  logoDataUrl,
  defaultOfficerName = 'Accounts Officer',
  license = null,
  onOpenSuperAdmin,
  onUnlock,
  onRecover,
}) => {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [officerName, setOfficerName] = useState(defaultOfficerName);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [recoveryCode, setRecoveryCode] = useState('');
  const [showRecoveryCode, setShowRecoveryCode] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (defaultOfficerName) {
      setOfficerName(defaultOfficerName);
    }
  }, [defaultOfficerName]);

  const switchMode = (next: 'login' | 'forgot') => {
    setMode(next);
    setError('');
    setPin('');
    setRecoveryCode('');
    setNewPin('');
    setConfirmNewPin('');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setBusy(true);
    setError('');
    try {
      const valid = await onUnlock(pin, officerName.trim() || undefined);
      if (!valid) {
        setError(
          lang === 'ne'
            ? 'गलत PIN / पासवर्ड। कृपया पुन: प्रयास गर्नुहोस् वा "PIN बिर्सिनुभयो?" प्रयोग गर्नुहोस्।'
            : 'Invalid PIN / Password. Please try again or use "Forgot PIN?".'
        );
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryCode.trim()) return;

    const trimmedNew = newPin.trim();
    if (trimmedNew && trimmedNew !== confirmNewPin.trim()) {
      setError(
        lang === 'ne'
          ? 'नयाँ PIN र पुष्टि PIN मिलेन।'
          : 'New PIN and confirmation PIN do not match.'
      );
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await onRecover(
        recoveryCode,
        trimmedNew || undefined,
        officerName.trim() || undefined
      );
      if (!res.ok) {
        setError(
          res.error ||
            (lang === 'ne'
              ? 'गलत मास्टर रिकभरी कोड। कृपया पुन: जाँच गर्नुहोस्।'
              : 'Invalid master recovery code. Please check and try again.')
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const isExpired = Boolean(license?.isExpired);
  const showTrialBadge =
    license &&
    !license.isExpired &&
    (license.licenseType === 'TRIAL' ||
      (license.daysRemaining !== null && license.daysRemaining <= 7));

  return (
    <div className="lock-screen">
      <div className="lock-card login-card-elevated">
        <div className="login-top-accent" />

        {/* Language Toggle */}
        <div className="login-lang-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="login-offline-tag">
              <span className="offline-dot" />
              {lang === 'ne' ? '१००% अफलाइन' : '100% Offline'}
            </span>
            {showTrialBadge && license && (
              <button
                type="button"
                onClick={onOpenSuperAdmin}
                title={
                  lang === 'ne'
                    ? 'सुपर एडमिनबाट अवधि थप गर्नुहोस्'
                    : 'Manage trial / license as Super Admin'
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 999,
                  border: '1px solid #fed7aa',
                  background: '#fff7ed',
                  color: '#9a3412',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <Clock size={11} />
                <span className="tabular">
                  {lang === 'ne'
                    ? `परीक्षण: ${license.daysRemaining} दिन बाँकी`
                    : `Trial: ${license.daysRemaining}d left`}
                </span>
              </button>
            )}
          </div>
          <div className="lang-toggle" role="group" aria-label="Language Switcher">
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => onChangeLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'ne' ? 'active' : ''}`}
              onClick={() => onChangeLang('ne')}
            >
              नेपाली
            </button>
          </div>
        </div>

        {/* Official Municipal Branding */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 18 }}>
          <div
            style={{
              padding: 4,
              borderRadius: '50%',
              background: '#ffffff',
              border: '2px solid #e2e8f0',
              boxShadow: '0 6px 18px rgba(15, 23, 42, 0.12)',
              marginBottom: 12,
            }}
          >
            <MunicipalCrest logoDataUrl={logoDataUrl} size={68} flat />
          </div>
          <h2 style={{ margin: '0 0 2px', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
            वीरेन्द्रनगर नगरपालिका, सुर्खेत
          </h2>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1e3a5f' }}>
            Bank Guarantee Management System
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
            {lang === 'ne' ? 'बैंक जमानत व्यवस्थापन प्रणाली' : 'Birendranagar Municipality • Accounts & Procurement'}
          </div>
        </div>

        {isExpired ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
            <div
              style={{
                padding: '14px 14px',
                borderRadius: 10,
                background: '#fef2f2',
                border: '1px solid #fecaca',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  color: '#991b1b',
                  fontWeight: 800,
                  fontSize: 14,
                  marginBottom: 6,
                }}
              >
                <AlertTriangle size={18} />
                <span>
                  {lang === 'ne'
                    ? 'परीक्षण / लाइसेन्स अवधि समाप्त भयो'
                    : 'Trial / License Period Expired'}
                </span>
              </div>
              <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#475569', lineHeight: 1.55 }}>
                {license?.clockTampered
                  ? lang === 'ne'
                    ? 'कम्प्युटरको मिति पछाडि सारिएको वा लाइसेन्स प्रमाणीकरण नमिल्दा प्रणाली लक गरिएको छ। कृपया मिति मिलाउनुहोस् वा सुपर एडमिनमार्फत नवीकरण गर्नुहोस्।'
                    : 'System clock rollback or license verification mismatch was detected. Please verify the system date or renew via Super Admin.'
                  : lang === 'ne'
                  ? 'यस सफ्टवेयरको १-महिने परीक्षण (वा लाइसेन्स) अवधि समाप्त भइसकेको छ। तपाईंको सम्पूर्ण सुरक्षित डाटाबेस यथावत् छ। निरन्तर प्रयोगका लागि सुपर एडमिनमार्फत अवधि थप गर्नुहोस्।'
                  : 'Your 1-month trial (or license) period has ended. All your encrypted municipal data remains safely preserved. Please log in as Super Admin to extend or activate your license.'}
              </p>
              {license?.expiryDateAd && (
                <div
                  className="tabular"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: '#7f1d1d',
                    background: '#fee2e2',
                    padding: '5px 8px',
                    borderRadius: 6,
                  }}
                >
                  {lang === 'ne' ? 'म्याद सकिएको मिति:' : 'Expired On:'}{' '}
                  {license.expiryDateBs
                    ? `${formatBsReadable(license.expiryDateBs, lang)} `
                    : ''}
                  ({license.expiryDateAd})
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-crimson"
              onClick={onOpenSuperAdmin}
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '11px 14px',
                fontSize: 13.5,
              }}
            >
              <Crown size={16} />
              {lang === 'ne'
                ? 'सुपर एडमिन लगइन गरी अवधि थप गर्नुहोस्'
                : 'Super Admin Login & Extend License'}
            </button>
          </div>
        ) : mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
            <div className="form-field">
              <label className="form-label" htmlFor="login-officer-name">
                {lang === 'ne' ? 'कर्मचारी / प्रयोगकर्ताको नाम' : 'Staff / Operator Name'}
              </label>
              <div className="login-input-wrap">
                <User size={15} className="login-input-icon" />
                <input
                  id="login-officer-name"
                  type="text"
                  className="input login-input-with-icon"
                  value={officerName}
                  onChange={(e) => setOfficerName(e.target.value)}
                  placeholder={lang === 'ne' ? 'जस्तै: लेखा अधिकृत' : 'e.g. Accounts Officer'}
                />
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="login-pin-input">
                {lang === 'ne' ? 'प्रशासन / लेखा PIN' : 'Admin / Accounts PIN'}
              </label>
              <div className="login-input-wrap">
                <Lock size={15} className="login-input-icon" />
                <input
                  id="login-pin-input"
                  type={showPin ? 'text' : 'password'}
                  className="input login-input-with-icon login-input-with-toggle"
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={lang === 'ne' ? 'PIN प्रविष्ट गर्नुहोस्' : 'Enter PIN / Password'}
                  style={{ letterSpacing: showPin ? '0.06em' : '0.18em', fontSize: 15 }}
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showPin ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && <div className="form-error" style={{ marginBottom: 0 }}>{error}</div>}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || !pin.trim()}
              style={{ width: '100%', justifyContent: 'center', padding: '10px 14px', fontSize: 14 }}
            >
              <ShieldCheck size={16} />
              {lang === 'ne' ? 'लगइन गर्नुहोस्' : 'Sign In / Unlock'}
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginTop: 2,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                className="login-link-btn"
                onClick={() => switchMode('forgot')}
              >
                <KeyRound size={13} />
                {lang === 'ne' ? 'PIN बिर्सिनुभयो?' : 'Forgot PIN?'}
              </button>
              <button
                type="button"
                className="login-link-btn"
                onClick={onOpenSuperAdmin}
              >
                <Crown size={13} />
                {lang === 'ne' ? 'सुपर एडमिन / लाइसेन्स' : 'Super Admin / License'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRecoverySubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11, textAlign: 'left' }}>
            <div className="login-recovery-banner">
              <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13 }}>
                {lang === 'ne' ? 'PIN पुनर्प्राप्ति (Forgot PIN)' : 'Forgot PIN Recovery'}
              </div>
              <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                {lang === 'ne'
                  ? 'मास्टर अनलक कोड हालेर सीधै प्रणाली खोल्नुहोस् वा नयाँ PIN सेट गर्नुहोस्।'
                  : 'Enter the Master Recovery Code to unlock directly or set a new PIN.'}
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="recovery-code-input">
                {lang === 'ne' ? 'मास्टर अनलक कोड *' : 'Master Recovery Code *'}
              </label>
              <div className="login-input-wrap">
                <KeyRound size={15} className="login-input-icon" />
                <input
                  id="recovery-code-input"
                  type={showRecoveryCode ? 'text' : 'password'}
                  className="input login-input-with-icon login-input-with-toggle"
                  autoFocus
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder={lang === 'ne' ? 'मास्टर कोड प्रविष्ट गर्नुहोस्' : 'Enter master recovery code'}
                  style={{ fontSize: 14.5 }}
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowRecoveryCode((v) => !v)}
                  aria-label={showRecoveryCode ? 'Hide code' : 'Show code'}
                >
                  {showRecoveryCode ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="recovery-new-pin">
                {lang === 'ne' ? 'नयाँ PIN राख्नुहोस् (ऐच्छिक)' : 'Set New PIN (Optional)'}
              </label>
              <input
                id="recovery-new-pin"
                type="password"
                className="input"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder={
                  lang === 'ne'
                    ? 'खाली छोड्दा सीधै अनलक हुन्छ (४+ अंक)'
                    : 'Leave blank to unlock directly (4+ chars)'
                }
              />
            </div>

            {newPin.trim().length > 0 && (
              <div className="form-field">
                <label className="form-label" htmlFor="recovery-confirm-pin">
                  {lang === 'ne' ? 'नयाँ PIN पुष्टि गर्नुहोस्' : 'Confirm New PIN'}
                </label>
                <input
                  id="recovery-confirm-pin"
                  type="password"
                  className="input"
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value)}
                  placeholder={lang === 'ne' ? 'नयाँ PIN पुन: लेख्नुहोस्' : 'Re-enter new PIN'}
                />
              </div>
            )}

            {error && <div className="form-error" style={{ marginBottom: 0 }}>{error}</div>}

            <button
              type="submit"
              className="btn btn-crimson"
              disabled={busy || !recoveryCode.trim()}
              style={{ width: '100%', justifyContent: 'center', padding: '10px 14px', fontSize: 14 }}
            >
              <ShieldCheck size={16} />
              {newPin.trim()
                ? lang === 'ne'
                  ? 'नयाँ PIN सेभ गरी अनलक गर्नुहोस्'
                  : 'Reset PIN & Unlock'
                : lang === 'ne'
                ? 'अनलक गर्नुहोस्'
                : 'Unlock System'}
            </button>

            <div style={{ textAlign: 'center', marginTop: 2 }}>
              <button
                type="button"
                className="login-link-btn"
                onClick={() => switchMode('login')}
              >
                <ArrowLeft size={13} />
                {lang === 'ne' ? 'लगइन स्क्रिनमा फर्कनुहोस्' : 'Back to Login'}
              </button>
            </div>
          </form>
        )}

        <div className="login-vendor-footer">
          <div className="login-vendor-brand">
            <img
              src={nexoraLogo}
              alt="Nexora Digitech"
              className="login-vendor-logo"
            />
            <div style={{ textAlign: 'left', lineHeight: 1.25 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {lang === 'ne' ? 'प्रविधि साझेदार / Powered by' : 'Developed & Powered by'}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', letterSpacing: '0.01em' }}>
                Nexora Digitech
              </div>
            </div>
          </div>
          <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 6 }}>
            {lang === 'ne'
              ? 'स्थानीय SQLite डाटाबेस सुरक्षित छ • कुनै इन्टरनेट आवश्यक पर्दैन'
              : 'Local SQLite Database Protected • Zero Internet Dependency'}
          </div>
        </div>
      </div>
    </div>
  );
};
