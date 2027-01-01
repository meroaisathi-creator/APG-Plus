import type {
  ApgAdjustmentPayload,
  AppSettingsInfo,
  BankGuarantee,
  BgTrackerApi,
  DashboardSummary,
  GuaranteeFilters,
  GuaranteeHistory,
  GuaranteeInput,
  OperationResult,
  RenewPayload,
  StatusTransitionPayload,
  VerificationPayload,
} from '../types/guarantee';

declare global {
  interface Window {
    bgApi?: BgTrackerApi;
  }
}

async function httpJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

/**
 * HTTP adapter used automatically when running outside Electron
 * (e.g. local Vite dev preview or future municipal intranet / online deployment).
 */
const httpFallbackApi: BgTrackerApi = {
  listGuarantees: (filters?: GuaranteeFilters) =>
    httpJson<BankGuarantee[]>('/api/guarantees/list', {
      method: 'POST',
      body: JSON.stringify(filters ?? {}),
    }),
  getGuarantee: (id: number) =>
    httpJson<{ guarantee: BankGuarantee; history: GuaranteeHistory[] } | null>(`/api/guarantees/${id}`),
  createGuarantee: (input: GuaranteeInput) =>
    httpJson<BankGuarantee>('/api/guarantees', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateGuarantee: (id: number, input: GuaranteeInput) =>
    httpJson<BankGuarantee>(`/api/guarantees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  renewGuarantee: (payload: RenewPayload) =>
    httpJson<BankGuarantee>('/api/actions/renew', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adjustApg: (payload: ApgAdjustmentPayload) =>
    httpJson<BankGuarantee>('/api/actions/adjust-apg', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateVerification: (payload: VerificationPayload) =>
    httpJson<BankGuarantee>('/api/actions/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markReleased: (payload: StatusTransitionPayload) =>
    httpJson<BankGuarantee>('/api/actions/release', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markClaimed: (payload: StatusTransitionPayload) =>
    httpJson<BankGuarantee>('/api/actions/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  archiveGuarantee: (payload: StatusTransitionPayload) =>
    httpJson<BankGuarantee>('/api/actions/archive', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  restoreGuarantee: (payload: StatusTransitionPayload) =>
    httpJson<BankGuarantee>('/api/actions/restore', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDashboard: () => httpJson<DashboardSummary>('/api/dashboard'),
  getRecentHistory: (limit = 40) =>
    httpJson<Array<GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }>>(
      `/api/history?limit=${limit}`
    ),
  getSettings: () => httpJson<AppSettingsInfo>('/api/settings'),
  updateSettings: (patch) =>
    httpJson<AppSettingsInfo>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  checkPinStatus: () => httpJson<{ pinEnabled: boolean; usingDefaultPin: boolean }>('/api/pin/status'),
  verifyPin: (pin: string) =>
    httpJson<{ valid: boolean }>('/api/pin/verify', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  setPin: (newPin: string, currentPin?: string) =>
    httpJson<OperationResult>('/api/pin/set', {
      method: 'POST',
      body: JSON.stringify({ newPin, currentPin }),
    }),
  disablePin: (currentPin: string) =>
    httpJson<OperationResult>('/api/pin/disable', {
      method: 'POST',
      body: JSON.stringify({ currentPin }),
    }),
  recoverPin: (recoveryCode: string, newPin?: string) =>
    httpJson<OperationResult<{ pinReset: boolean }>>('/api/pin/recover', {
      method: 'POST',
      body: JSON.stringify({ recoveryCode, newPin }),
    }),
  getLicenseStatus: () => httpJson('/api/license/status'),
  verifySuperAdmin: (code: string) =>
    httpJson<{ valid: boolean }>('/api/license/verify-super-admin', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  updateLicenseBySuperAdmin: (payload) =>
    httpJson('/api/license/update', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSmsConfig: (patch) =>
    httpJson('/api/sms/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  getSmsLogs: (limit = 30) => httpJson(`/api/sms/logs?limit=${limit}`),
  sendTestSms: (recipientOverride?: string) =>
    httpJson<OperationResult<{ recipients: string[]; detail: string }>>('/api/sms/test', {
      method: 'POST',
      body: JSON.stringify({ recipientOverride }),
    }),
  sendDailyAlertSmsNow: () =>
    httpJson<OperationResult<{ recipients: string[]; alertCount: number; contractorSent: number }>>(
      '/api/sms/send-daily',
      { method: 'POST' }
    ),
  sendContractorSms: (guaranteeId: number) =>
    httpJson<OperationResult<{ recipient: string; detail: string }>>('/api/sms/send-contractor', {
      method: 'POST',
      body: JSON.stringify({ guaranteeId }),
    }),
  loadSampleData: () => httpJson<{ inserted: number }>('/api/seed/load', { method: 'POST' }),
  removeSampleData: () => httpJson<{ removed: number }>('/api/seed/remove', { method: 'POST' }),
  backupDatabase: () =>
    httpJson<OperationResult<{ path: string; timestamp: string }>>('/api/backup', { method: 'POST' }),
  restoreDatabase: async () => ({
    ok: false,
    error: 'Native file restore dialog is available in the Electron Desktop Application.',
  }),
  exportExcel: (filters?: GuaranteeFilters) =>
    httpJson<OperationResult<{ path: string; count: number }>>('/api/export/excel', {
      method: 'POST',
      body: JSON.stringify(filters ?? {}),
    }),
  exportCsv: (filters?: GuaranteeFilters) =>
    httpJson<OperationResult<{ path: string; count: number }>>('/api/export/csv', {
      method: 'POST',
      body: JSON.stringify(filters ?? {}),
    }),
  exportPdf: async (_title?: string, _options?: { landscape?: boolean }) => {
    window.print();
    return { ok: true, data: { path: 'Browser Print Dialog' } };
  },
};

export function getBgApi(): BgTrackerApi {
  return window.bgApi ?? httpFallbackApi;
}

export function isElectronRuntime(): boolean {
  return Boolean(window.bgApi);
}
