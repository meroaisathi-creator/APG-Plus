import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck, User } from 'lucide-react';
import type { Language, OperationResult } from '../types/guarantee';
import nexoraLogo from '../assets/nexora-logo.png';
import { MunicipalCrest } from './MunicipalCrest';

interface Props {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  logoDataUrl?: string | null;
  defaultOfficerName?: string;
  usingDefaultPin?: boolean;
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
  usingDefaultPin = false,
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

  return (
    <div className="lock-screen">
      <div className="lock-card login-card-elevated">
        <div className="login-top-accent" />

        {/* Language Toggle */}
        <div className="login-lang-row">
          <span className="login-offline-tag">
            <span className="offline-dot" />
            {lang === 'ne' ? '१००% अफलाइन' : '100% Offline'}
          </span>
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

        {mode === 'login' ? (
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

            {usingDefaultPin && (
              <div className="login-default-hint">
                {lang === 'ne'
                  ? 'सुरुवाती डिफल्ट PIN: 1234 (लगइन पछि Settings बाट परिवर्तन गर्न सकिन्छ)'
                  : 'Default initial PIN: 1234 (can be changed anytime in Backup & Settings)'}
              </div>
            )}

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

            <div style={{ textAlign: 'center', marginTop: 2 }}>
              <button
                type="button"
                className="login-link-btn"
                onClick={() => switchMode('forgot')}
              >
                <KeyRound size={13} />
                {lang === 'ne' ? 'PIN बिर्सिनुभयो? (Forgot PIN)' : 'Forgot PIN? Recover Access'}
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
