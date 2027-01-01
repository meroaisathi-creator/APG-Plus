import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Building2,
  Calendar,
  Clock,
  Crown,
  Database,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Lock,
  MessageSquare,
  RefreshCw,
  Save,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppSettingsInfo,
  AppSettingsPatch,
  Language,
  OperationResult,
  SmsConfig,
  SmsConfigPatch,
  SmsLogEntry,
  SmsProvider,
} from '../types/guarantee';
import {
  adToBsString,
  formatBsReadable,
  fromNepaliDigits,
  getFiscalYearFromAd,
  getTodayNepalAd,
  tryAdToBsString,
  tryBsToAd,
} from '../utils/bsDate';
import { formatBytes } from '../utils/format';
import { t } from '../utils/i18n';
import emblemNepal from '../assets/emblem-nepal.png';
import nexoraLogo from '../assets/nexora-logo.png';
import { MunicipalCrest } from './MunicipalCrest';

const PROVIDER_DEFAULT_URLS: Record<SmsProvider, string> = {
  sparrow: 'https://api.sparrowsms.com/v2/sms/',
  aakash: 'https://sms.aakashsms.com/sms/v3/send/',
  custom: '',
};

function parseValidNepalPhones(raw: string): string[] {
  if (!raw.trim()) return [];
  const parts = fromNepaliDigits(raw).split(/[,;\n\r\t|]+/);
  const out = new Set<string>();
  for (const part of parts) {
    let digits = part.replace(/\D/g, '');
    if (digits.startsWith('977') && digits.length === 13) digits = digits.slice(3);
    else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
    if (/^(96|97|98)\d{8}$/.test(digits)) out.add(digits);
  }
  return Array.from(out);
}

interface Props {
  settings: AppSettingsInfo;
  lang: Language;
  onBackup: () => Promise<void>;
  onRestore: () => Promise<void>;
  onSetPin: (newPin: string, currentPin?: string) => Promise<{ ok: boolean; error?: string }>;
  onDisablePin: (currentPin: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSettings: (patch: AppSettingsPatch) => Promise<void>;
  onUpdateSmsConfig: (patch: SmsConfigPatch) => Promise<SmsConfig>;
  onGetSmsLogs: () => Promise<SmsLogEntry[]>;
  onSendTestSms: (
    recipientOverride?: string
  ) => Promise<OperationResult<{ recipients: string[]; detail: string }>>;
  onSendDailyAlertNow: () => Promise<
    OperationResult<{ recipients: string[]; alertCount: number; contractorSent: number }>
  >;
  onLoadSamples: () => Promise<void>;
  onRemoveSamples: () => Promise<void>;
  onOpenLicenseManager: () => void;
}

export const SettingsView: React.FC<Props> = ({
  settings,
  lang,
  onBackup,
  onRestore,
  onSetPin,
  onDisablePin,
  onUpdateSettings,
  onUpdateSmsConfig,
  onGetSmsLogs,
  onSendTestSms,
  onSendDailyAlertNow,
  onLoadSamples,
  onRemoveSamples,
  onOpenLicenseManager,
}) => {
  const [officerName, setOfficerName] = useState(settings.defaultOfficerName);
  const [patraSankhyaPrefix, setPatraSankhyaPrefix] = useState(settings.patraSankhyaPrefix);
  const [defaultChalaniPrefix, setDefaultChalaniPrefix] = useState(settings.defaultChalaniPrefix);
  const [signatoryName, setSignatoryName] = useState(settings.signatoryName);
  const [signatoryTitleNe, setSignatoryTitleNe] = useState(settings.signatoryTitleNe);
  const [officePhone, setOfficePhone] = useState(settings.officePhone);
  const [officeEmail, setOfficeEmail] = useState(settings.officeEmail);
  const [officeWebsite, setOfficeWebsite] = useState(settings.officeWebsite);

  // Bulk SMS API & Daily Auto-Alert state
  const [smsEnabled, setSmsEnabled] = useState(settings.smsConfig.enabled);
  const [smsProvider, setSmsProvider] = useState<SmsProvider>(settings.smsConfig.provider);
  const [smsApiUrl, setSmsApiUrl] = useState(settings.smsConfig.apiUrl);
  const [smsApiToken, setSmsApiToken] = useState(settings.smsConfig.apiToken);
  const [showSmsToken, setShowSmsToken] = useState(false);
  const [smsSenderId, setSmsSenderId] = useState(settings.smsConfig.senderId);
  const [smsRecipientPhones, setSmsRecipientPhones] = useState(settings.smsConfig.recipientPhones);
  const [smsSendTime, setSmsSendTime] = useState(settings.smsConfig.sendTime || '10:00');
  const [smsAlertDays, setSmsAlertDays] = useState<number>(settings.smsConfig.alertDays || 30);
  const [smsIncludeContractors, setSmsIncludeContractors] = useState(
    settings.smsConfig.includeContractors
  );
  const [smsCustomTokenParam, setSmsCustomTokenParam] = useState(
    settings.smsConfig.customTokenParam || 'token'
  );
  const [smsCustomFromParam, setSmsCustomFromParam] = useState(
    settings.smsConfig.customFromParam || 'from'
  );
  const [smsCustomToParam, setSmsCustomToParam] = useState(
    settings.smsConfig.customToParam || 'to'
  );
  const [smsCustomTextParam, setSmsCustomTextParam] = useState(
    settings.smsConfig.customTextParam || 'text'
  );
  const [smsLogs, setSmsLogs] = useState<SmsLogEntry[]>([]);
  const [smsBusy, setSmsBusy] = useState(false);

  const validPhones = useMemo(
    () => parseValidNepalPhones(smsRecipientPhones),
    [smsRecipientPhones]
  );

  const loadSmsLogs = async () => {
    try {
      const rows = await onGetSmsLogs();
      setSmsLogs(rows);
    } catch {
      // ignore log fetch error
    }
  };

  useEffect(() => {
    void loadSmsLogs();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleProviderChange = (next: SmsProvider) => {
    setSmsProvider(next);
    if (next !== 'custom') {
      setSmsApiUrl(PROVIDER_DEFAULT_URLS[next]);
    }
  };

  const handleSaveSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmsBusy(true);
    try {
      await onUpdateSmsConfig({
        enabled: smsEnabled,
        provider: smsProvider,
        apiUrl: smsApiUrl,
        apiToken: smsApiToken,
        senderId: smsSenderId,
        recipientPhones: smsRecipientPhones,
        sendTime: smsSendTime,
        alertDays: smsAlertDays,
        includeContractors: smsIncludeContractors,
        customTokenParam: smsCustomTokenParam,
        customFromParam: smsCustomFromParam,
        customToParam: smsCustomToParam,
        customTextParam: smsCustomTextParam,
      });
    } finally {
      setSmsBusy(false);
    }
  };

  const handleTestSms = async () => {
    setSmsBusy(true);
    try {
      await onUpdateSmsConfig({
        enabled: smsEnabled,
        provider: smsProvider,
        apiUrl: smsApiUrl,
        apiToken: smsApiToken,
        senderId: smsSenderId,
        recipientPhones: smsRecipientPhones,
        sendTime: smsSendTime,
        alertDays: smsAlertDays,
        includeContractors: smsIncludeContractors,
        customTokenParam: smsCustomTokenParam,
        customFromParam: smsCustomFromParam,
        customToParam: smsCustomToParam,
        customTextParam: smsCustomTextParam,
      });
      await onSendTestSms(smsRecipientPhones);
      await loadSmsLogs();
    } finally {
      setSmsBusy(false);
    }
  };

  const handleSendDailyNow = async () => {
    setSmsBusy(true);
    try {
      await onUpdateSmsConfig({
        enabled: smsEnabled,
        provider: smsProvider,
        apiUrl: smsApiUrl,
        apiToken: smsApiToken,
        senderId: smsSenderId,
        recipientPhones: smsRecipientPhones,
        sendTime: smsSendTime,
        alertDays: smsAlertDays,
        includeContractors: smsIncludeContractors,
        customTokenParam: smsCustomTokenParam,
        customFromParam: smsCustomFromParam,
        customToParam: smsCustomToParam,
        customTextParam: smsCustomTextParam,
      });
      await onSendDailyAlertNow();
      await loadSmsLogs();
    } finally {
      setSmsBusy(false);
    }
  };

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

  const lic = settings.license;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(430px, 1fr))', gap: 16 }}>
      {/* Software License & 30-Day Trial Status */}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <div className="card-header">
          <h3 className="card-title">
            <Crown size={16} color="#1e3a5f" />
            {lang === 'ne'
              ? 'सफ्टवेयर लाइसेन्स तथा परीक्षण अवधि (License & Trial Status)'
              : 'Software License & Trial Period'}
          </h3>
          <span
            className={`badge ${
              lic.isExpired
                ? 'badge-expired'
                : lic.licenseType === 'LIFETIME'
                ? 'badge-verified'
                : (lic.daysRemaining ?? 0) <= 7
                ? 'badge-expiring'
                : 'badge-active'
            }`}
          >
            {lic.isExpired
              ? lang === 'ne'
                ? 'म्याद समाप्त (Expired)'
                : 'Expired'
              : lic.licenseType === 'LIFETIME'
              ? lang === 'ne'
                ? 'स्थायी / आजीवन लाइसेन्स'
                : 'Lifetime License'
              : lic.licenseType === 'LICENSED'
              ? lang === 'ne'
                ? `सक्रिय लाइसेन्स (${lic.daysRemaining} दिन बाँकी)`
                : `Licensed (${lic.daysRemaining}d left)`
              : lang === 'ne'
              ? `३०-दिने परीक्षण (${lic.daysRemaining} दिन बाँकी)`
              : `30-Day Trial (${lic.daysRemaining}d left)`}
          </span>
        </div>
        <div className="card-body">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                {lic.licenseType === 'LIFETIME'
                  ? lang === 'ne'
                    ? 'आजीवन / स्थायी नगरपालिका इजाजतपत्र सक्रिय छ'
                    : 'Permanent Municipal License is active (no expiry)'
                  : lic.expiryDateAd
                  ? lang === 'ne'
                    ? `म्याद सकिने मिति: ${lic.expiryDateBs ? formatBsReadable(lic.expiryDateBs, 'ne') + ' ' : ''}(${lic.expiryDateAd})`
                    : `Valid Until: ${lic.expiryDateBs ? formatBsReadable(lic.expiryDateBs, 'en') + ' ' : ''}(${lic.expiryDateAd})`
                  : ''}
              </div>
              <div style={{ fontSize: 12, color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={13} />
                <span>
                  {lic.note ||
                    (lang === 'ne'
                      ? 'सुपर एडमिन लगइनमार्फत परीक्षण अवधि थप वा स्थायी लाइसेन्स सक्रिय गर्न सकिन्छ।'
                      : 'Super Admin can extend the license period or activate a permanent license anytime.')}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onOpenLicenseManager}
            >
              <Crown size={14} />
              {lang === 'ne'
                ? 'सुपर एडमिन लगइन / अवधि थप'
                : 'Super Admin Login / Extend'}
            </button>
          </div>
        </div>
      </div>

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

      {/* Bulk SMS API & Daily Automatic Mobile Alerts */}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <div className="card-header">
          <h3 className="card-title">
            <BellRing size={16} color="#1e3a5f" />
            {lang === 'ne'
              ? 'दैनिक स्वचालित SMS अलर्ट तथा Bulk SMS API सेटिङ'
              : 'Daily Automatic SMS Alerts & Nepal Bulk SMS API Settings'}
          </h3>
          <span className={`badge ${smsEnabled ? 'badge-verified' : 'badge-released'}`}>
            {smsEnabled
              ? lang === 'ne'
                ? `दैनिक ${smsSendTime} बजे सक्रिय`
                : `Auto-Daily @ ${smsSendTime} NPT`
              : lang === 'ne'
              ? 'निष्क्रिय (API राखेपछि अन गर्नुहोस्)'
              : 'Inactive (Configure API to Enable)'}
          </span>
        </div>
        <div className="card-body">
          <form onSubmit={handleSaveSms} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Enable Auto-Daily Toggle Banner */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 8,
                background: smsEnabled ? '#ecfdf5' : '#f8fafc',
                border: `1px solid ${smsEnabled ? '#86efac' : '#e2e8f0'}`,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={smsEnabled}
                onChange={(e) => setSmsEnabled(e.target.checked)}
                style={{ width: 17, height: 17, accentColor: '#15803d' }}
              />
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  {lang === 'ne'
                    ? 'दैनिक स्वचालित रूपमा मोबाइलमा SMS अलर्ट पठाउनुहोस् (Auto-Daily SMS)'
                    : 'Enable Automatic Daily Expiry & Verification SMS Alerts'}
                </div>
                <div style={{ fontSize: 11.5, color: '#475569' }}>
                  {lang === 'ne'
                    ? 'SMS API र फोन नं. राखेपछि हरेक दिन तोकिएको समयमा (नेपाली समय) स्वतः म्याद सकिएका / सकिन लागेका जमानतको सन्देश जान्छ (दिनमा एक पटक मात्र)।'
                    : 'Once API Token & phone numbers are saved, daily summary SMS is sent automatically at the scheduled Nepal time (deduplicated once per day, auto-catches up when internet connects).'}
                </div>
              </div>
            </label>

            {/* Provider, Token, Sender ID */}
            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label">Bulk SMS Provider</label>
                <select
                  className="select"
                  value={smsProvider}
                  onChange={(e) => handleProviderChange(e.target.value as SmsProvider)}
                >
                  <option value="sparrow">Sparrow SMS (Nepal — api.sparrowsms.com)</option>
                  <option value="aakash">Aakash SMS (Nepal — sms.aakashsms.com)</option>
                  <option value="custom">Custom Bulk SMS HTTP API (अन्य गेटवे)</option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">SMS API Token / Auth Key *</label>
                <div className="login-input-wrap">
                  <input
                    type={showSmsToken ? 'text' : 'password'}
                    className="input login-input-with-toggle"
                    style={{ width: '100%' }}
                    value={smsApiToken}
                    onChange={(e) => setSmsApiToken(e.target.value)}
                    placeholder={
                      smsProvider === 'aakash'
                        ? 'Aakash SMS auth_token'
                        : 'Sparrow / Bulk SMS API Token'
                    }
                  />
                  <button
                    type="button"
                    className="login-eye-btn"
                    onClick={() => setShowSmsToken((v) => !v)}
                    aria-label={showSmsToken ? 'Hide token' : 'Show token'}
                  >
                    {showSmsToken ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label">
                  Sender ID / Identity {smsProvider === 'aakash' ? '(Optional)' : '(from)'}
                </label>
                <input
                  className="input"
                  value={smsSenderId}
                  onChange={(e) => setSmsSenderId(e.target.value)}
                  placeholder="e.g. Birendranagar / TheAlert"
                  disabled={smsProvider === 'aakash'}
                />
              </div>
            </div>

            {/* API Endpoint URL + Schedule Time + Alert Window */}
            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label">Bulk SMS API Endpoint URL</label>
                <input
                  className="input"
                  value={smsApiUrl}
                  onChange={(e) => setSmsApiUrl(e.target.value)}
                  placeholder="https://api.sparrowsms.com/v2/sms/"
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'दैनिक SMS जाने समय (नेपाली समय)' : 'Daily Auto-Send Time (Nepal Time)'}
                </label>
                <input
                  type="time"
                  className="input tabular"
                  value={smsSendTime}
                  onChange={(e) => setSmsSendTime(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label">
                  {lang === 'ne' ? 'म्याद सतर्कता दायरा' : 'Expiry Alert Window'}
                </label>
                <select
                  className="select"
                  value={smsAlertDays}
                  onChange={(e) => setSmsAlertDays(Number(e.target.value))}
                >
                  <option value={30}>
                    {lang === 'ne' ? 'म्याद सकिएको + ३० दिनभित्र (सिफारिस)' : 'Expired + Expiring <= 30 Days (Recommended)'}
                  </option>
                  <option value={15}>
                    {lang === 'ne' ? 'म्याद सकिएको + १५ दिनभित्र' : 'Expired + Expiring <= 15 Days'}
                  </option>
                  <option value={7}>
                    {lang === 'ne' ? 'म्याद सकिएको + ७ दिनभित्र मात्र' : 'Expired + Expiring <= 7 Days Only'}
                  </option>
                </select>
              </div>
            </div>

            {/* Custom Gateway Field Mapping (shown only for Custom provider) */}
            {smsProvider === 'custom' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: 10,
                  padding: 10,
                  borderRadius: 8,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div className="form-field">
                  <label className="form-label">Token Field Name</label>
                  <input
                    className="input"
                    value={smsCustomTokenParam}
                    onChange={(e) => setSmsCustomTokenParam(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Sender Field Name</label>
                  <input
                    className="input"
                    value={smsCustomFromParam}
                    onChange={(e) => setSmsCustomFromParam(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Recipient Field Name</label>
                  <input
                    className="input"
                    value={smsCustomToParam}
                    onChange={(e) => setSmsCustomToParam(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Message Field Name</label>
                  <input
                    className="input"
                    value={smsCustomTextParam}
                    onChange={(e) => setSmsCustomTextParam(e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* Recipient Mobile Numbers */}
            <div className="form-field">
              <label className="form-label">
                {lang === 'ne'
                  ? 'म्यासेज जाने मोबाइल नम्बरहरू (कार्यालय / लेखा / खरिद शाखा — एकभन्दा बढी राख्न कमा `,` प्रयोग गर्नुहोस्)'
                  : 'Alert Recipient Mobile Numbers (Municipal Officials — comma or newline separated, 10-digit NTC/Ncell)'}
              </label>
              <textarea
                className="textarea tabular"
                rows={2}
                value={smsRecipientPhones}
                onChange={(e) => setSmsRecipientPhones(e.target.value)}
                placeholder="जस्तै: 9858012345, 9848054321 (नेपाली वा अंग्रेजी दुवै अंक मिल्छ)"
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                <span className="form-hint">
                  {validPhones.length > 0 ? (
                    <span style={{ color: '#15803d', fontWeight: 700 }}>
                      ✓ मान्य मोबाइल नम्बर ({validPhones.length}): {validPhones.join(', ')}
                    </span>
                  ) : (
                    <span>
                      {lang === 'ne'
                        ? 'कम्तीमा एउटा १०-अंकीय मोबाइल नम्बर राख्नुहोस् (98... / 97...)'
                        : 'Enter at least one 10-digit Nepal mobile number (98... / 97...)'}
                    </span>
                  )}
                </span>
                {settings.smsConfig.lastAutoSentDate && (
                  <span className="form-hint tabular">
                    Last Auto-Sent: <strong>{settings.smsConfig.lastAutoSentDate}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Optional Contractor Auto-Reminder Toggle */}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={smsIncludeContractors}
                onChange={(e) => setSmsIncludeContractors(e.target.checked)}
                style={{ width: 15, height: 15 }}
              />
              <span>
                {lang === 'ne'
                  ? 'दैनिक अलर्टसँगै १५ दिनभित्र म्याद सकिने / म्याद सकिएका सम्बन्धित निर्माण व्यवसायीको मोबाइलमा पनि स्वतः ताकेता SMS पठाउनुहोस्'
                  : 'Also auto-send renewal reminder SMS to contractors with guarantees expired or expiring within 15 days'}
              </span>
            </label>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={smsBusy}>
                <Save size={14} />
                {lang === 'ne' ? 'SMS सेटिङ सेभ गर्नुहोस्' : 'Save SMS Settings'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={smsBusy || !smsApiToken.trim() || validPhones.length === 0}
                onClick={handleTestSms}
              >
                <MessageSquare size={14} />
                {lang === 'ne' ? 'परीक्षण SMS पठाउनुहोस्' : 'Send Test SMS'}
              </button>
              <button
                type="button"
                className="btn btn-alert btn-sm"
                disabled={smsBusy || !smsApiToken.trim() || validPhones.length === 0}
                onClick={handleSendDailyNow}
              >
                <Send size={14} />
                {lang === 'ne' ? 'अहिले दैनिक अलर्ट पठाउनुहोस्' : 'Send Daily Alert Now'}
              </button>
            </div>

            {settings.smsConfig.lastStatus && (
              <div
                style={{
                  padding: '8px 11px',
                  borderRadius: 6,
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  color: '#334155',
                }}
              >
                <strong>{lang === 'ne' ? 'पछिल्लो SMS स्थिति:' : 'Latest SMS Status:'}</strong>{' '}
                {settings.smsConfig.lastStatus}
              </div>
            )}

            {/* Recent SMS Audit Log */}
            {smsLogs.length > 0 && (
              <div style={{ marginTop: 4 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  {lang === 'ne' ? 'पछिल्ला पठाइएका SMS विवरण (SMS Log)' : 'Recent SMS Delivery Log'}
                </div>
                <div className="table-wrap" style={{ maxHeight: 190, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  <table className="data-table" style={{ fontSize: 11.5 }}>
                    <thead>
                      <tr>
                        <th>Time (UTC)</th>
                        <th>Type</th>
                        <th>Recipients</th>
                        <th>Status</th>
                        <th>Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {smsLogs.slice(0, 8).map((log) => (
                        <tr key={log.id} style={{ cursor: 'default' }}>
                          <td className="tabular nowrap">{log.sent_at.slice(0, 19).replace('T', ' ')}</td>
                          <td><span className="badge badge-type">{log.trigger_type}</span></td>
                          <td className="tabular">{log.recipients}</td>
                          <td>
                            <span className={`badge ${log.status === 'SENT' ? 'badge-verified' : 'badge-expired'}`}>
                              {log.status}
                            </span>
                          </td>
                          <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {log.response_detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Backup & Restore Card */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <HardDrive size={16} color="#1e3a5f" />
            {lang === 'ne' ? 'इनक्रिप्टेड SQLite ब्याकअप तथा पुनर्स्थापना (USB / फोल्डर)' : 'Encrypted SQLite Backup & Restore (Folder / USB)'}
          </h3>
          <span className="badge badge-verified" title="All records & backups are protected with AES-256-GCM">
            <ShieldCheck size={12} /> {settings.dbEncryptionCipher || 'AES-256-GCM'}
          </span>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 12.5, background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#0f172a' }}>
                <Database size={14} /> birendranagar_bg.db ({formatBytes(settings.dbSizeBytes)})
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: 999 }}>
                {lang === 'ne' ? 'AES-256-GCM इनक्रिप्टेड' : 'AES-256-GCM Encrypted at Rest'}
              </span>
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
              ? 'मुख्य डाटाबेस र USB ब्याकअप दुवै AES-256-GCM प्रविधिबाट पूर्ण रूपमा इनक्रिप्टेड रहन्छन्। पुनर्स्थापना गर्नुअघि हालको डाटाबेसको सुरक्षित प्रतिलिपि स्वचालित रूपमा सेभ हुन्छ।'
              : 'Both the active database and USB backups are fully encrypted with AES-256-GCM. Restoring validates integrity and creates an encrypted safety snapshot first.'}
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

      {/* Software Developer & Technology Partner Branding */}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <div className="card-header">
          <h3 className="card-title">
            <Shield size={16} color="#1e3a5f" />
            {lang === 'ne'
              ? 'सफ्टवेयर विवरण तथा प्रविधि साझेदार (Nexora Digitech)'
              : 'Software & Technology Partner — Nexora Digitech'}
          </h3>
        </div>
        <div className="card-body">
          <div className="vendor-about-wrap">
            <div className="vendor-about-logo-box">
              <img src={nexoraLogo} alt="Nexora Digitech Logo" />
            </div>
            <div style={{ flex: 1, minWidth: 260 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                <span style={{ fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                  Nexora Digitech
                </span>
                <span className="badge badge-type">
                  {lang === 'ne' ? 'आधिकारिक सफ्टवेयर विकासकर्ता' : 'Official Software Developer'}
                </span>
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1e3a5f', marginBottom: 4 }}>
                Bank Guarantee Management System (बैंक जमानत व्यवस्थापन प्रणाली)
              </div>
              <div style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.55 }}>
                {lang === 'ne'
                  ? 'वीरेन्द्रनगर नगरपालिका, सुर्खेतका लागि विशेष रूपमा तयार गरिएको १००% अफलाइन बैंक जमानत व्यवस्थापन तथा अनुगमन प्रणाली। स्थानीय SQLite डाटाबेस, आधिकारिक वि.सं./ई.सं. पात्रो, र सरकारी लेटरप्याड पत्राचारसहित।'
                  : 'Purpose-built 100% offline Bank Guarantee Management & Audit System crafted for Birendranagar Municipality, Surkhet, Nepal — featuring local SQLite storage, official Nepal BS/AD calendar, and municipal letterhead automation.'}
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 8 }}>
                © 2026 <strong>Nexora Digitech</strong> • All Rights Reserved
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
