import React, { useState } from 'react';
import {
  Building2,
  Calendar,
  Database,
  Download,
  HardDrive,
  Lock,
  RefreshCw,
  Save,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppSettingsInfo, AppSettingsPatch, Language } from '../types/guarantee';
import {
  adToBsString,
  formatBsReadable,
  getFiscalYearFromAd,
  getTodayNepalAd,
  tryAdToBsString,
  tryBsToAd,
} from '../utils/bsDate';
import { formatBytes } from '../utils/format';
import { t } from '../utils/i18n';
import emblemNepal from '../assets/emblem-nepal.png';
import { MunicipalCrest } from './MunicipalCrest';

interface Props {
  settings: AppSettingsInfo;
  lang: Language;
  onBackup: () => Promise<void>;
  onRestore: () => Promise<void>;
  onSetPin: (newPin: string, currentPin?: string) => Promise<{ ok: boolean; error?: string }>;
  onDisablePin: (currentPin: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSettings: (patch: AppSettingsPatch) => Promise<void>;
  onLoadSamples: () => Promise<void>;
  onRemoveSamples: () => Promise<void>;
}

export const SettingsView: React.FC<Props> = ({
  settings,
  lang,
  onBackup,
  onRestore,
  onSetPin,
  onDisablePin,
  onUpdateSettings,
  onLoadSamples,
  onRemoveSamples,
}) => {
  const [officerName, setOfficerName] = useState(settings.defaultOfficerName);
  const [patraSankhyaPrefix, setPatraSankhyaPrefix] = useState(settings.patraSankhyaPrefix);
  const [defaultChalaniPrefix, setDefaultChalaniPrefix] = useState(settings.defaultChalaniPrefix);
  const [signatoryName, setSignatoryName] = useState(settings.signatoryName);
  const [signatoryTitleNe, setSignatoryTitleNe] = useState(settings.signatoryTitleNe);
  const [officePhone, setOfficePhone] = useState(settings.officePhone);
  const [officeEmail, setOfficeEmail] = useState(settings.officeEmail);
  const [officeWebsite, setOfficeWebsite] = useState(settings.officeWebsite);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Built-in BS <-> AD converter tool
  const [convAd, setConvAd] = useState(getTodayNepalAd());
  const [convBs, setConvBs] = useState(adToBsString(getTodayNepalAd()));

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    if (newPin !== confirmPin) {
      setPinMsg({ type: 'err', text: 'New PIN and confirmation do not match.' });
      return;
    }
    const res = await onSetPin(newPin, settings.pinEnabled ? currentPin : undefined);
    if (res.ok) {
      setPinMsg({ type: 'ok', text: 'Local PIN lock updated successfully.' });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } else {
      setPinMsg({ type: 'err', text: res.error || 'Failed to update PIN.' });
    }
  };

  const handleDisablePin = async () => {
    setPinMsg(null);
    const res = await onDisablePin(currentPin);
    if (res.ok) {
      setPinMsg({ type: 'ok', text: 'Local PIN lock disabled.' });
      setCurrentPin('');
    } else {
      setPinMsg({ type: 'err', text: res.error || 'Failed to disable PIN.' });
    }
  };

  const handleSaveLetterhead = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      defaultOfficerName: officerName,
      patraSankhyaPrefix,
      defaultChalaniPrefix,
      signatoryName,
      signatoryTitleNe,
      officePhone,
      officeEmail,
      officeWebsite,
    });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(430px, 1fr))', gap: 16 }}>
      {/* Official Municipal Letterhead, Emblem & Patra/Chalani Settings */}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <div className="card-header">
          <h3 className="card-title">
            <Building2 size={16} color="#1e3a5f" />
            {lang === 'ne'
              ? 'नगरपालिका लोगो, लेटरहेड तथा दर्ता / चलानी सेटिङ'
              : 'Municipal Emblem, Official Letterhead & Patra / Chalani Defaults'}
          </h3>
        </div>
        <div className="card-body">
          <form onSubmit={handleSaveLetterhead}>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {/* Dual Official Letterhead Seals Preview */}
              <div
                style={{
                  width: 210,
                  padding: 14,
                  borderRadius: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  textAlign: 'center',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
                  <img
                    src={emblemNepal}
                    alt="नेपालको निशान छाप"
                    style={{ width: 68, height: 60, objectFit: 'contain', display: 'block' }}
                  />
                  <MunicipalCrest logoDataUrl={settings.municipalityLogoDataUrl} size={62} flat />
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#dc2626' }}>
                  {settings.municipalityNameNe}
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>
                  {lang === 'ne'
                    ? 'प्रिन्ट रिपोर्ट र आधिकारिक लेटरप्याडमा प्रयोग हुने निशान छाप र पालिका लोगो'
                    : 'Dual official emblems used on Letterhead & Print Reports'}
                </div>
                {settings.municipalityLogoDataUrl && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onUpdateSettings({ municipalityLogoDataUrl: null })}
                  >
                    Reset Default Crest
                  </button>
                )}
              </div>

              {/* Letterhead Metadata Fields */}
              <div style={{ flex: 1, minWidth: 320 }}>
                <div className="form-grid-3" style={{ marginBottom: 12 }}>
                  <div className="form-field">
                    <label className="form-label">पत्र संख्या (Patra Sankhya — AUTO FY)</label>
                    <input
                      className="input"
                      value={patraSankhyaPrefix}
                      onChange={(e) => setPatraSankhyaPrefix(e.target.value)}
                      placeholder="AUTO (साउन १ मा स्वतः अद्यावधिक)"
                    />
                    <span className="form-hint">
                      AUTO लेख्दा साउन १ गते स्वतः नयाँ आ.व. बन्छ।
                    </span>
                  </div>
                  <div className="form-field">
                    <label className="form-label">चलानी कोड (Chalani Prefix)</label>
                    <input
                      className="input"
                      value={defaultChalaniPrefix}
                      onChange={(e) => setDefaultChalaniPrefix(e.target.value)}
                      placeholder="आ.प्र.शा."
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Default Officer (Audit Trail)</label>
                    <input
                      className="input"
                      value={officerName}
                      onChange={(e) => setOfficerName(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">हस्ताक्षरकर्ताको नाम (Signatory)</label>
                    <input
                      className="input"
                      value={signatoryName}
                      onChange={(e) => setSignatoryName(e.target.value)}
                      placeholder="(ऐच्छिक नाम)"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">हस्ताक्षरकर्ताको पद (Title)</label>
                    <input
                      className="input"
                      value={signatoryTitleNe}
                      onChange={(e) => setSignatoryTitleNe(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">कार्यालय फोन (Office Phone)</label>
                    <input
                      className="input"
                      value={officePhone}
                      onChange={(e) => setOfficePhone(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">इमेल (Office Email)</label>
                    <input
                      className="input"
                      value={officeEmail}
                      onChange={(e) => setOfficeEmail(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">वेबसाइट (Website)</label>
                    <input
                      className="input"
                      value={officeWebsite}
                      onChange={(e) => setOfficeWebsite(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  <Save size={14} />
                  {lang === 'ne' ? 'लेटरहेड सेटिङ सुरक्षित गर्नुहोस्' : 'Save Letterhead & Chalani Settings'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Backup & Restore Card */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <HardDrive size={16} color="#1e3a5f" />
            {lang === 'ne' ? 'SQLite ब्याकअप तथा पुनर्स्थापना (USB / फोल्डर)' : 'SQLite Backup & Restore (Folder / USB)'}
          </h3>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 12.5, background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#0f172a' }}>
              <Database size={14} /> birendranagar_bg.db ({formatBytes(settings.dbSizeBytes)})
            </div>
            <div style={{ fontSize: 11.5, color: '#475569', wordBreak: 'break-all', marginTop: 4 }}>
              {settings.dbPath}
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
              Last Backup:{' '}
              {settings.lastBackupAt
                ? settings.lastBackupAt.slice(0, 19).replace('T', ' ') + ' UTC'
                : 'Not yet backed up'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={onBackup}>
              <Download size={15} />
              {t(lang, 'quickBackup')}
            </button>
            <button className="btn btn-secondary" onClick={onRestore}>
              <Upload size={15} />
              {lang === 'ne' ? 'ब्याकअपबाट पुनर्स्थापना (.db)' : 'Restore from Backup (.db)'}
            </button>
          </div>
          <p className="form-hint" style={{ margin: 0 }}>
            {lang === 'ne'
              ? 'पुनर्स्थापना गर्नुअघि हालको डाटाबेसको सुरक्षित प्रतिलिपि स्वचालित रूपमा सुरक्षित गरिन्छ।'
              : 'Restoring validates the SQLite schema and automatically creates a pre-restore safety snapshot of your current database.'}
          </p>
        </div>
      </div>

      {/* Local PIN / Password Lock */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Lock size={16} color="#1e3a5f" />
            {lang === 'ne' ? 'स्थानीय PIN / पासवर्ड सुरक्षा' : 'Optional Local Admin / Accounts PIN Lock'}
          </h3>
          <span className={`badge ${settings.pinEnabled ? 'badge-verified' : 'badge-released'}`}>
            {settings.pinEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>
        <div className="card-body">
          <form onSubmit={handleSavePin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {settings.pinEnabled && (
              <div className="form-field">
                <label className="form-label">Current PIN / Password</label>
                <input
                  type="password"
                  className="input"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">New PIN / Password (4–32 chars)</label>
                <input
                  type="password"
                  className="input"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  minLength={4}
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label">Confirm New PIN</label>
                <input
                  type="password"
                  className="input"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  minLength={4}
                  required
                />
              </div>
            </div>

            {pinMsg && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: pinMsg.type === 'ok' ? '#dcfce7' : '#fee2e2',
                  color: pinMsg.type === 'ok' ? '#166534' : '#991b1b',
                }}
              >
                {pinMsg.text}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary btn-sm">
                <Shield size={14} />
                {settings.pinEnabled ? 'Update PIN' : 'Enable PIN Lock'}
              </button>
              {settings.pinEnabled && (
                <button
                  type="button"
                  className="btn btn-alert btn-sm"
                  onClick={handleDisablePin}
                  disabled={!currentPin}
                >
                  Disable PIN Lock
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Sample Data Control */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <RefreshCw size={16} color="#1e3a5f" />
            {lang === 'ne' ? 'नमुना डेटा व्यवस्थापन (वडा १–१६)' : 'Sample Municipal Data Toggle (Wards 1–16)'}
          </h3>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="form-hint" style={{ margin: 0 }}>
            Currently loaded sample records: <strong>{settings.sampleCount}</strong>. Removing sample
            data never deletes real municipal records created by staff.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={onLoadSamples}
              disabled={settings.sampleCount > 0}
            >
              <RefreshCw size={14} />
              {t(lang, 'loadSamples')}
            </button>
            <button
              className="btn btn-alert btn-sm"
              onClick={onRemoveSamples}
              disabled={settings.sampleCount === 0}
            >
              <Trash2 size={14} />
              {t(lang, 'removeSamples')}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Offline BS <-> AD Date Converter Utility */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Calendar size={16} color="#1e3a5f" />
            {lang === 'ne' ? 'अफलाइन BS ↔ AD मिति रूपान्तरण' : 'Offline BS ↔ AD Date Converter Utility'}
          </h3>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Gregorian Date (AD)</label>
              <input
                type="date"
                className="input tabular"
                value={convAd}
                onChange={(e) => {
                  setConvAd(e.target.value);
                  const bs = tryAdToBsString(e.target.value);
                  if (bs) setConvBs(bs);
                }}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Bikram Sambat (BS)</label>
              <input
                className="input tabular"
                value={convBs}
                onChange={(e) => {
                  setConvBs(e.target.value);
                  const ad = tryBsToAd(e.target.value);
                  if (ad) setConvAd(ad);
                }}
                placeholder="2083-09-14"
              />
            </div>
          </div>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: '#f2f6fb',
              border: '1px solid #d8e4f2',
              fontSize: 13,
            }}
          >
            <div>
              <strong>नेपाली मिति:</strong> {formatBsReadable(convBs, 'ne')} (
              {formatBsReadable(convBs, 'en')})
            </div>
            <div style={{ marginTop: 2, color: '#334155' }} className="tabular">
              <strong>Nepal Fiscal Year:</strong> FY {convAd ? getFiscalYearFromAd(convAd) : '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
