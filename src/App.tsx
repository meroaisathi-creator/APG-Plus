import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Clock,
  FileSpreadsheet,
  HardDrive,
  History,
  LayoutDashboard,
  Lock,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { AuditLogView } from './components/AuditLogView';
import { DashboardView } from './components/DashboardView';
import {
  GuaranteeDetailDrawer,
  type LifecycleActionKind,
} from './components/GuaranteeDetailDrawer';
import { GuaranteeFormModal } from './components/GuaranteeFormModal';
import { GuaranteesView } from './components/GuaranteesView';
import { LifecycleActionModal } from './components/LifecycleActionModal';
import { LockScreen } from './components/LockScreen';
import { MunicipalCrest } from './components/MunicipalCrest';
import nexoraLogo from './assets/nexora-logo.png';
import { OfficialLettersView } from './components/OfficialLettersView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { StartupAlertModal } from './components/StartupAlertModal';
import { SuperAdminLicenseModal } from './components/SuperAdminLicenseModal';
import { getBgApi } from './services/api';
import type {
  AppSettingsInfo,
  AppSettingsPatch,
  BankGuarantee,
  DashboardSummary,
  GuaranteeFilters,
  GuaranteeHistory,
  GuaranteeInput,
  Language,
  LicenseStatusInfo,
  SuperAdminLicensePayload,
} from './types/guarantee';
import { adToBsString, formatBsReadable, getFiscalYearFromAd, getTodayNepalAd } from './utils/bsDate';
import { t } from './utils/i18n';
import type { OfficialLetterType } from './utils/letterTemplates';

type NavTab = 'dashboard' | 'guarantees' | 'letters' | 'reports' | 'history' | 'settings';

const DEFAULT_FILTERS: GuaranteeFilters = {
  search: '',
  fiscal_year: 'ALL',
  bg_type: 'ALL',
  status: 'ALL',
  verification_status: 'ALL',
  bank_name: 'ALL',
  ward_or_branch: 'ALL',
  expiry_from_ad: '',
  expiry_to_ad: '',
  expiry_window_days: null,
  include_archived: false,
};

export const App: React.FC = () => {
  const api = getBgApi();

  const [lang, setLang] = useState<Language>('en');
  const [nav, setNav] = useState<NavTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bg_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [locked, setLocked] = useState<boolean>(true);
  const [license, setLicense] = useState<LicenseStatusInfo | null>(null);
  const [showSuperAdminModal, setShowSuperAdminModal] = useState<boolean>(false);
  const [booting, setBooting] = useState<boolean>(true);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('bg_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar]);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [guarantees, setGuarantees] = useState<BankGuarantee[]>([]);
  const [allGuarantees, setAllGuarantees] = useState<BankGuarantee[]>([]);
  const [filters, setFilters] = useState<GuaranteeFilters>(DEFAULT_FILTERS);
  const [recentHistory, setRecentHistory] = useState<
    Array<GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }>
  >([]);
  const [settings, setSettings] = useState<AppSettingsInfo | null>(null);

  const [letterTarget, setLetterTarget] = useState<{
    guaranteeId: number;
    letterType: OfficialLetterType;
  } | null>(null);

  const [showStartupAlerts, setShowStartupAlerts] = useState(false);
  const [startupAlertShownOnce, setStartupAlertShownOnce] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingGuarantee, setEditingGuarantee] = useState<BankGuarantee | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<{
    guarantee: BankGuarantee;
    history: GuaranteeHistory[];
  } | null>(null);
  const [activeAction, setActiveAction] = useState<LifecycleActionKind | null>(null);

  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);

  const notify = useCallback((text: string, error = false) => {
    setToast({ text, error });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4200);
  }, []);

  const refreshAll = useCallback(
    async (activeFilters: GuaranteeFilters = filters) => {
      const [dash, list, fullList, hist, sett] = await Promise.all([
        api.getDashboard(),
        api.listGuarantees(activeFilters),
        api.listGuarantees({ include_archived: false }),
        api.getRecentHistory(120),
        api.getSettings(),
      ]);
      setDashboard(dash);
      setGuarantees(list);
      setAllGuarantees(fullList);
      setRecentHistory(hist);
      setSettings(sett);
      setLicense(sett.license);
      return dash;
    },
    [api, filters]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pinStatus, licStatus] = await Promise.all([
          api.checkPinStatus(),
          api.getLicenseStatus(),
        ]);
        if (!active) return;
        setLicense(licStatus);
        setLocked(pinStatus.pinEnabled || licStatus.isExpired);
        const dash = await refreshAll(DEFAULT_FILTERS);
        if (!active) return;
        const alertCount =
          dash.expiredCount + dash.expiring30Count + dash.pendingVerificationCount;
        if (!pinStatus.pinEnabled && !licStatus.isExpired && alertCount > 0 && !startupAlertShownOnce) {
          setShowStartupAlerts(true);
          setStartupAlertShownOnce(true);
        }
      } catch (err) {
        notify(`Initialization error: ${err instanceof Error ? err.message : String(err)}`, true);
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (booting) return;
    api
      .listGuarantees(filters)
      .then(setGuarantees)
      .catch((err) => notify(String(err), true));
  }, [filters, booting, api, notify]);

  const openDetail = useCallback(
    async (id: number) => {
      const detail = await api.getGuarantee(id);
      if (detail) {
        setSelectedDetail(detail);
      }
    },
    [api]
  );

  const handleDraftLetter = (guaranteeId: number, letterType: OfficialLetterType) => {
    setSelectedDetail(null);
    setLetterTarget({ guaranteeId, letterType });
    setNav('letters');
  };

  const handleSaveGuarantee = async (input: GuaranteeInput, editingId?: number) => {
    if (editingId) {
      await api.updateGuarantee(editingId, input);
      notify(lang === 'ne' ? 'बैंक जमानत अद्यावधिक भयो।' : 'Bank Guarantee updated & logged.');
      await refreshAll();
      await openDetail(editingId);
    } else {
      const created = await api.createGuarantee(input);
      notify(lang === 'ne' ? 'नयाँ बैंक जमानत दर्ता भयो।' : 'New Bank Guarantee registered.');
      await refreshAll();
      await openDetail(created.id);
    }
  };

  const handleLifecycleConfirm = async (payload: Record<string, unknown>) => {
    if (!activeAction || !selectedDetail) return;
    const id = selectedDetail.guarantee.id;
    switch (activeAction) {
      case 'renew':
        await api.renewGuarantee(payload as any);
        notify('Guarantee renewed and logged to history.');
        break;
      case 'adjustApg':
        await api.adjustApg(payload as any);
        notify('APG partial adjustment recorded.');
        break;
      case 'verify':
        await api.updateVerification(payload as any);
        notify('Verification status updated.');
        break;
      case 'release':
        await api.markReleased(payload as any);
        notify('Guarantee marked as Released.');
        break;
      case 'claim':
        await api.markClaimed(payload as any);
        notify('Guarantee marked as Claimed / Forfeited.');
        break;
      case 'archive':
        await api.archiveGuarantee(payload as any);
        notify('Guarantee archived (audit history preserved).');
        break;
      case 'restore':
        await api.restoreGuarantee(payload as any);
        notify('Guarantee restored from archive.');
        break;
    }
    await refreshAll();
    await openDetail(id);
  };

  const handleBackup = async () => {
    const res = await api.backupDatabase();
    if (res.canceled) return;
    if (res.ok && res.data) {
      notify(`Backup saved: ${res.data.path}`);
      await refreshAll();
    } else {
      notify(res.error || 'Backup failed.', true);
    }
  };

  const handleRestore = async () => {
    const res = await api.restoreDatabase();
    if (res.canceled) return;
    if (res.ok && res.data) {
      notify('Database restored cleanly. Safety snapshot saved.');
      await refreshAll();
    } else {
      notify(res.error || 'Restore failed.', true);
    }
  };

  const handleExportExcel = async (customFilters?: GuaranteeFilters) => {
    const res = await api.exportExcel(customFilters ?? filters);
    if (res.canceled) return;
    if (res.ok && res.data) {
      notify(`Excel exported (${res.data.count} records): ${res.data.path}`);
    } else {
      notify(res.error || 'Excel export failed.', true);
    }
  };

  const handleExportCsv = async (customFilters?: GuaranteeFilters) => {
    const res = await api.exportCsv(customFilters ?? filters);
    if (res.canceled) return;
    if (res.ok && res.data) {
      notify(`UTF-8 CSV exported (${res.data.count} records): ${res.data.path}`);
    } else {
      notify(res.error || 'CSV export failed.', true);
    }
  };

  const handleExportPdf = async (title: string, landscape = true) => {
    const res = await api.exportPdf(title, { landscape });
    if (res.canceled) return;
    if (res.ok && res.data) {
      notify(`PDF saved: ${res.data.path}`);
    } else {
      notify(res.error || 'PDF export failed.', true);
    }
  };

  const handleUpdateSettings = async (patch: AppSettingsPatch) => {
    await api.updateSettings(patch);
    notify(lang === 'ne' ? 'सेटिङ सुरक्षित भयो।' : 'Settings saved successfully.');
    await refreshAll();
  };

  const handleLoadSamples = async () => {
    const res = await api.loadSampleData();
    notify(`Loaded ${res.inserted} sample records (Wards 1–16 + Branches).`);
    await refreshAll();
  };

  const handleRemoveSamples = async () => {
    const res = await api.removeSampleData();
    notify(`Removed ${res.removed} sample records. Real municipal entries remain intact.`);
    await refreshAll();
  };

  const handleNavigateFiltered = (partial: GuaranteeFilters) => {
    setFilters({ ...DEFAULT_FILTERS, ...partial });
    setNav('guarantees');
  };

  const completeUnlock = async (officerName?: string) => {
    if (officerName && officerName !== settings?.defaultOfficerName) {
      await api.updateSettings({ defaultOfficerName: officerName });
    }
    const dash = await refreshAll();
    setLocked(false);
    const alertCount =
      dash.expiredCount + dash.expiring30Count + dash.pendingVerificationCount;
    if (alertCount > 0 && !startupAlertShownOnce) {
      setShowStartupAlerts(true);
      setStartupAlertShownOnce(true);
    }
  };

  const handleUpdateLicenseBySuperAdmin = async (payload: SuperAdminLicensePayload) => {
    const res = await api.updateLicenseBySuperAdmin(payload);
    if (res.ok && res.data) {
      setLicense(res.data);
      await refreshAll();
      if (!res.data.isExpired && settings && !settings.pinEnabled) {
        setLocked(false);
      }
      notify(
        lang === 'ne'
          ? 'सफ्टवेयर लाइसेन्स सफलतापूर्वक अद्यावधिक भयो।'
          : 'Software license updated successfully.'
      );
    }
    return res;
  };

  if (booting) {
    return (
      <div className="lock-screen">
        <div style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 600 }}>
          Loading Bank Guarantee Management System...
        </div>
      </div>
    );
  }

  const superAdminModalNode = showSuperAdminModal ? (
    <SuperAdminLicenseModal
      lang={lang}
      license={license}
      onVerifySuperAdmin={(code) => api.verifySuperAdmin(code)}
      onUpdateLicense={handleUpdateLicenseBySuperAdmin}
      onClose={() => setShowSuperAdminModal(false)}
    />
  ) : null;

  if (locked || license?.isExpired) {
    return (
      <>
        <LockScreen
          lang={lang}
          onChangeLang={setLang}
          logoDataUrl={settings?.municipalityLogoDataUrl}
          defaultOfficerName={settings?.defaultOfficerName}
          license={license}
          onOpenSuperAdmin={() => setShowSuperAdminModal(true)}
          onUnlock={async (pin, officerName) => {
            if (license?.isExpired) return false;
            const res = await api.verifyPin(pin);
            if (res.valid) {
              await completeUnlock(officerName);
              return true;
            }
            return false;
          }}
          onRecover={async (recoveryCode, newPin, officerName) => {
            if (license?.isExpired) {
              return {
                ok: false,
                error:
                  lang === 'ne'
                    ? 'पहिले सुपर एडमिनमार्फत लाइसेन्स अवधि थप गर्नुहोस्।'
                    : 'Please extend the software license via Super Admin first.',
              };
            }
            const res = await api.recoverPin(recoveryCode, newPin);
            if (res.ok) {
              await completeUnlock(officerName);
              notify(
                res.data?.pinReset
                  ? lang === 'ne'
                    ? 'मास्टर कोडबाट नयाँ PIN सेभ भई प्रणाली अनलक भयो।'
                    : 'New PIN saved and system unlocked via Master Recovery Code.'
                  : lang === 'ne'
                  ? 'मास्टर कोडबाट प्रणाली अनलक भयो।'
                  : 'System unlocked via Master Recovery Code.'
              );
            }
            return res;
          }}
        />
        {superAdminModalNode}
        {toast && (
          <div className={`toast ${toast.error ? 'error' : ''}`} role="status">
            {toast.text}
          </div>
        )}
      </>
    );
  }

  const todayAd = dashboard?.referenceDateAd ?? getTodayNepalAd();
  const todayBs = adToBsString(todayAd);
  const currentFy = getFiscalYearFromAd(todayAd);
  const totalAlertCount = dashboard
    ? dashboard.expiredCount + dashboard.expiring30Count + dashboard.pendingVerificationCount
    : 0;

  const navTitle: Record<NavTab, string> = {
    dashboard: t(lang, 'navDashboard'),
    guarantees: t(lang, 'navGuarantees'),
    letters: t(lang, 'navLetters'),
    reports: t(lang, 'navReports'),
    history: t(lang, 'navHistory'),
    settings: t(lang, 'navSettings'),
  };

  return (
    <div className="app-shell">
      {/* Left Institutional Sidebar (Expandable / Minimizable) */}
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand">
          {!sidebarCollapsed ? (
            <div className="brand-text">
              <h2 style={{ fontSize: 15, lineHeight: 1.3, letterSpacing: '-0.01em' }}>
                {lang === 'ne' ? (
                  <>
                    बैंक जमानत
                    <br />
                    व्यवस्थापन प्रणाली
                  </>
                ) : (
                  <>
                    Bank Guarantee
                    <br />
                    Management System
                  </>
                )}
              </h2>
            </div>
          ) : (
            <div
              style={{
                fontWeight: 800,
                fontSize: 13,
                letterSpacing: '0.06em',
                color: '#f8fafc',
              }}
              title="Bank Guarantee Management System"
            >
              BGMS
            </div>
          )}
          <button
            className="sidebar-collapse-btn"
            onClick={toggleSidebar}
            title={
              sidebarCollapsed
                ? lang === 'ne'
                  ? 'साइडबार विस्तार गर्नुहोस् (Ctrl+B)'
                  : 'Expand sidebar (Ctrl+B)'
                : lang === 'ne'
                ? 'साइडबार सानो पार्नुहोस् (Ctrl+B)'
                : 'Minimize sidebar (Ctrl+B)'
            }
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Minimize sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main Navigation">
          <button
            className={`nav-item ${nav === 'dashboard' ? 'active' : ''}`}
            onClick={() => setNav('dashboard')}
            title={t(lang, 'navDashboard')}
          >
            <LayoutDashboard size={18} />
            {!sidebarCollapsed && <span>{t(lang, 'navDashboard')}</span>}
          </button>

          <button
            className={`nav-item ${nav === 'guarantees' ? 'active' : ''}`}
            onClick={() => setNav('guarantees')}
            title={`${t(lang, 'navGuarantees')}${dashboard ? ` (${dashboard.totalCount})` : ''}`}
          >
            <FileSpreadsheet size={18} />
            {!sidebarCollapsed && <span>{t(lang, 'navGuarantees')}</span>}
            {!sidebarCollapsed && dashboard && (
              <span className="nav-badge" style={{ background: 'rgba(255,255,255,0.18)' }}>
                {dashboard.totalCount}
              </span>
            )}
          </button>

          <button
            className={`nav-item ${nav === 'letters' ? 'active' : ''}`}
            onClick={() => setNav('letters')}
            title={t(lang, 'navLetters')}
          >
            <Mail size={18} />
            {!sidebarCollapsed && <span>{t(lang, 'navLetters')}</span>}
          </button>

          <button
            className={`nav-item ${nav === 'reports' ? 'active' : ''}`}
            onClick={() => setNav('reports')}
            title={t(lang, 'navReports')}
          >
            <Printer size={18} />
            {!sidebarCollapsed && <span>{t(lang, 'navReports')}</span>}
          </button>

          <button
            className={`nav-item ${nav === 'history' ? 'active' : ''}`}
            onClick={() => setNav('history')}
            title={t(lang, 'navHistory')}
          >
            <History size={18} />
            {!sidebarCollapsed && <span>{t(lang, 'navHistory')}</span>}
          </button>

          <button
            className={`nav-item ${nav === 'settings' ? 'active' : ''}`}
            onClick={() => setNav('settings')}
            title={t(lang, 'navSettings')}
          >
            <Settings size={18} />
            {!sidebarCollapsed && <span>{t(lang, 'navSettings')}</span>}
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="offline-pill" title={t(lang, 'offlineBadge')}>
            <span className="offline-dot" />
            {!sidebarCollapsed && <span>{t(lang, 'offlineBadge')}</span>}
          </div>

          <button
            className="sidebar-action-btn"
            onClick={handleBackup}
            title={t(lang, 'quickBackup')}
          >
            <HardDrive size={15} />
            {!sidebarCollapsed && <span>{t(lang, 'quickBackup')}</span>}
          </button>

          {settings?.pinEnabled && (
            <button
              className="sidebar-action-btn"
              onClick={() => setLocked(true)}
              title={t(lang, 'lockApp')}
            >
              <Lock size={15} />
              {!sidebarCollapsed && <span>{t(lang, 'lockApp')}</span>}
            </button>
          )}

          <div
            className="sidebar-vendor-badge"
            title="Powered by Nexora Digitech"
          >
            <img
              src={nexoraLogo}
              alt="Nexora Digitech"
              className="sidebar-vendor-logo"
            />
            {!sidebarCollapsed && (
              <div className="sidebar-vendor-text">
                <div className="sidebar-vendor-sub">
                  {lang === 'ne' ? 'प्रविधि साझेदार' : 'Powered by'}
                </div>
                <div className="sidebar-vendor-name">Nexora Digitech</div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-column">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <MunicipalCrest
              logoDataUrl={settings?.municipalityLogoDataUrl}
              size={42}
            />
            <div className="topbar-left">
              <h1 className="topbar-title">वीरेन्द्रनगर नगरपालिका, सुर्खेत</h1>
              <div className="topbar-meta tabular">
                <span style={{ fontWeight: 700, color: '#1e3a5f', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {lang === 'ne'
                    ? navTitle[nav]
                    : nav === 'dashboard'
                    ? `ड्यासबोर्ड (${navTitle[nav]})`
                    : navTitle[nav]}
                </span>
                <span>•</span>
                <span style={{ flexShrink: 0 }}>
                  {formatBsReadable(todayBs, lang)} ({todayAd})
                </span>
                <span className="fy-chip">FY {currentFy}</span>
              </div>
            </div>
          </div>

          <div className="topbar-right">
            {license &&
              !license.isExpired &&
              (license.licenseType === 'TRIAL' ||
                (license.daysRemaining !== null && license.daysRemaining <= 7)) && (
                <button
                  type="button"
                  onClick={() => setShowSuperAdminModal(true)}
                  title={
                    lang === 'ne'
                      ? 'सुपर एडमिन लगइन गरी अवधि थप गर्नुहोस्'
                      : 'Click to extend or manage license as Super Admin'
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 10px',
                    borderRadius: 999,
                    border: '1px solid #fed7aa',
                    background: '#fff7ed',
                    color: '#9a3412',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <Clock size={13} />
                  <span className="tabular">
                    {license.licenseType === 'TRIAL'
                      ? lang === 'ne'
                        ? `परीक्षण: ${license.daysRemaining} दिन`
                        : `Trial: ${license.daysRemaining}d`
                      : lang === 'ne'
                      ? `म्याद: ${license.daysRemaining} दिन`
                      : `Expires: ${license.daysRemaining}d`}
                  </span>
                </button>
              )}

            {totalAlertCount > 0 && (
              <button
                className="btn btn-alert btn-sm"
                onClick={() => setShowStartupAlerts(true)}
                title={t(lang, 'alertsTitle')}
              >
                <Bell size={14} />
                <span>{t(lang, 'viewAlerts')}</span>
                <span className="tabular">({totalAlertCount})</span>
              </button>
            )}

            <div className="lang-toggle" role="group" aria-label="Language Switcher">
              <button
                className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                onClick={() => setLang('en')}
              >
                EN
              </button>
              <button
                className={`lang-btn ${lang === 'ne' ? 'active' : ''}`}
                onClick={() => setLang('ne')}
              >
                नेपाली
              </button>
            </div>

            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingGuarantee(null);
                setShowFormModal(true);
              }}
            >
              <Plus size={15} />
              <span>{t(lang, 'addGuarantee')}</span>
            </button>
          </div>
        </header>

        <main className="content-scroll">
          {booting || !dashboard || !settings ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
              <ShieldCheck size={28} style={{ marginBottom: 8 }} />
              <div>Loading Birendranagar Municipality Bank Guarantee Register...</div>
            </div>
          ) : (
            <>
              {nav === 'dashboard' && (
                <DashboardView
                  summary={dashboard}
                  lang={lang}
                  onNavigateFiltered={handleNavigateFiltered}
                  onSelectGuarantee={openDetail}
                  onOpenAlerts={() => setShowStartupAlerts(true)}
                  onRemoveSamples={handleRemoveSamples}
                />
              )}

              {nav === 'guarantees' && (
                <GuaranteesView
                  guarantees={guarantees}
                  filters={filters}
                  referenceDateAd={todayAd}
                  lang={lang}
                  onChangeFilters={setFilters}
                  onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                  onSelectGuarantee={openDetail}
                  onExportExcel={() => handleExportExcel()}
                  onExportCsv={() => handleExportCsv()}
                />
              )}

              {nav === 'letters' && (
                <OfficialLettersView
                  guarantees={allGuarantees}
                  initialGuaranteeId={letterTarget?.guaranteeId}
                  initialLetterType={letterTarget?.letterType}
                  referenceDateAd={todayAd}
                  settings={settings}
                  lang={lang}
                  onExportPdf={handleExportPdf}
                  onNotify={(msg) => notify(msg)}
                />
              )}

              {nav === 'reports' && (
                <ReportsView
                  allGuarantees={allGuarantees}
                  summary={dashboard}
                  settings={settings}
                  lang={lang}
                  onExportExcel={(rf) => handleExportExcel(rf)}
                  onExportCsv={(rf) => handleExportCsv(rf)}
                  onExportPdf={handleExportPdf}
                />
              )}

              {nav === 'history' && (
                <AuditLogView
                  history={recentHistory}
                  lang={lang}
                  onSelectGuarantee={openDetail}
                />
              )}

              {nav === 'settings' && (
                <SettingsView
                  settings={settings}
                  lang={lang}
                  onBackup={handleBackup}
                  onRestore={handleRestore}
                  onSetPin={async (newPin, curPin) => {
                    const res = await api.setPin(newPin, curPin);
                    await refreshAll();
                    return res;
                  }}
                  onDisablePin={async (curPin) => {
                    const res = await api.disablePin(curPin);
                    await refreshAll();
                    return res;
                  }}
                  onUpdateSettings={handleUpdateSettings}
                  onUpdateSmsConfig={async (patch) => {
                    const updated = await api.updateSmsConfig(patch);
                    await refreshAll();
                    notify(
                      lang === 'ne'
                        ? 'Bulk SMS API तथा दैनिक अलर्ट सेटिङ सुरक्षित भयो।'
                        : 'Bulk SMS API & daily alert settings saved.'
                    );
                    return updated;
                  }}
                  onGetSmsLogs={() => api.getSmsLogs(25)}
                  onSendTestSms={async (recipientOverride) => {
                    const res = await api.sendTestSms(recipientOverride);
                    await refreshAll();
                    if (res.ok) {
                      notify(
                        lang === 'ne'
                          ? `परीक्षण SMS पठाइयो (${res.data?.recipients.join(', ')})।`
                          : `Test SMS sent to ${res.data?.recipients.join(', ')}.`
                      );
                    } else {
                      notify(res.error || 'Test SMS failed.', true);
                    }
                    return res;
                  }}
                  onSendDailyAlertNow={async () => {
                    const res = await api.sendDailyAlertSmsNow();
                    await refreshAll();
                    if (res.ok) {
                      notify(
                        res.data?.alertCount === 0
                          ? lang === 'ne'
                            ? 'आज कुनै म्याद सकिएको वा ३० दिनभित्रको अलर्ट छैन।'
                            : 'No urgent expiry or verification alerts today.'
                          : lang === 'ne'
                          ? `दैनिक SMS अलर्ट पठाइयो (${res.data?.recipients.length} नम्बर, ${res.data?.alertCount} अलर्ट)।`
                          : `Daily SMS alert sent to ${res.data?.recipients.length} recipient(s) (${res.data?.alertCount} alerts).`
                      );
                    } else {
                      notify(res.error || 'Failed to send daily alert SMS.', true);
                    }
                    return res;
                  }}
                  onLoadSamples={handleLoadSamples}
                  onRemoveSamples={handleRemoveSamples}
                  onOpenLicenseManager={() => setShowSuperAdminModal(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Startup Alerts Modal */}
      {showStartupAlerts && dashboard && (
        <StartupAlertModal
          summary={dashboard}
          lang={lang}
          onSelectGuarantee={openDetail}
          onClose={() => setShowStartupAlerts(false)}
        />
      )}

      {/* Register / Edit Guarantee Modal */}
      {showFormModal && (
        <GuaranteeFormModal
          editing={editingGuarantee}
          lang={lang}
          defaultOfficerName={settings?.defaultOfficerName ?? 'Accounts Officer'}
          onSave={handleSaveGuarantee}
          onClose={() => {
            setShowFormModal(false);
            setEditingGuarantee(null);
          }}
        />
      )}

      {/* Guarantee Detail & Audit Timeline Drawer */}
      {selectedDetail && (
        <GuaranteeDetailDrawer
          guarantee={selectedDetail.guarantee}
          history={selectedDetail.history}
          referenceDateAd={todayAd}
          lang={lang}
          onEdit={() => {
            setEditingGuarantee(selectedDetail.guarantee);
            setShowFormModal(true);
          }}
          onAction={(kind) => setActiveAction(kind)}
          onDraftLetter={handleDraftLetter}
          onSendContractorSms={async (guaranteeId) => {
            const res = await api.sendContractorSms(guaranteeId);
            if (res.ok) {
              notify(
                lang === 'ne'
                  ? `व्यवसायीलाई SMS ताकेता पठाइयो (${res.data?.recipient})।`
                  : `Contractor SMS reminder sent to ${res.data?.recipient}.`
              );
            } else {
              notify(res.error || 'Failed to send contractor SMS.', true);
            }
          }}
          onClose={() => setSelectedDetail(null)}
        />
      )}

      {/* Lifecycle Action Modal */}
      {activeAction && selectedDetail && (
        <LifecycleActionModal
          action={activeAction}
          guarantee={selectedDetail.guarantee}
          defaultOfficerName={settings?.defaultOfficerName ?? 'Accounts Officer'}
          lang={lang}
          onConfirm={handleLifecycleConfirm}
          onClose={() => setActiveAction(null)}
        />
      )}

      {/* Super Admin License Modal */}
      {superAdminModalNode}

      {/* Toast Notification */}
      {toast && (
        <div className={`toast ${toast.error ? 'error' : ''}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
};
