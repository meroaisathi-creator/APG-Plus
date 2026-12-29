import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import type { Language } from '../types/guarantee';
import { t } from '../utils/i18n';

interface Props {
  lang: Language;
  onUnlock: (pin: string) => Promise<boolean>;
}

export const LockScreen: React.FC<Props> = ({ lang, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setBusy(true);
    setError('');
    try {
      const valid = await onUnlock(pin);
      if (!valid) {
        setError(
          lang === 'ne'
            ? 'गलत PIN / पासवर्ड। कृपया पुन: प्रयास गर्नुहोस्।'
            : 'Invalid PIN / Password. Please try again.'
        );
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lock-screen">
      <div className="lock-card">
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 14,
            background: 'linear-gradient(135deg, #b91c1c, #991b1b)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 14px',
            boxShadow: '0 8px 18px rgba(153, 27, 27, 0.3)',
          }}
        >
          <Lock size={26} />
        </div>
        <h2 style={{ margin: '0 0 4px', fontSize: 18, color: '#0f172a' }}>
          {lang === 'ne' ? 'वीरेन्द्रनगर नगरपालिका' : 'Birendranagar Municipality'}
        </h2>
        <p style={{ margin: '0 0 18px', fontSize: 12.5, color: '#64748b' }}>
          {t(lang, 'appTitle')} • {t(lang, 'offlineBadge')}
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            type="password"
            className="input"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder={
              lang === 'ne'
                ? 'प्रशासन / लेखा PIN प्रविष्ट गर्नुहोस्'
                : 'Enter Admin / Accounts PIN'
            }
            style={{ textAlign: 'center', fontSize: 16, letterSpacing: '0.18em', padding: '10px 12px' }}
          />
          {error && <div className="form-error" style={{ marginBottom: 0 }}>{error}</div>}
          <button type="submit" className="btn btn-primary" disabled={busy || !pin.trim()} style={{ padding: '10px 14px' }}>
            <ShieldCheck size={16} />
            {lang === 'ne' ? 'प्रणाली खोल्नुहोस्' : 'Unlock Register'}
          </button>
        </form>
      </div>
    </div>
  );
};
