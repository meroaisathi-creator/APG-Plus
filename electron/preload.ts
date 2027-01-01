import { contextBridge, ipcRenderer } from 'electron';
import type {
  ApgAdjustmentPayload,
  BgTrackerApi,
  GuaranteeFilters,
  GuaranteeInput,
  RenewPayload,
  StatusTransitionPayload,
  VerificationPayload,
} from '../src/types/guarantee';

const api: BgTrackerApi = {
  listGuarantees: (filters?: GuaranteeFilters) => ipcRenderer.invoke('bg:list', filters),
  getGuarantee: (id: number) => ipcRenderer.invoke('bg:get', id),
  createGuarantee: (input: GuaranteeInput) => ipcRenderer.invoke('bg:create', input),
  updateGuarantee: (id: number, input: GuaranteeInput) => ipcRenderer.invoke('bg:update', id, input),
  renewGuarantee: (payload: RenewPayload) => ipcRenderer.invoke('bg:renew', payload),
  adjustApg: (payload: ApgAdjustmentPayload) => ipcRenderer.invoke('bg:adjustApg', payload),
  updateVerification: (payload: VerificationPayload) => ipcRenderer.invoke('bg:verify', payload),
  markReleased: (payload: StatusTransitionPayload) => ipcRenderer.invoke('bg:release', payload),
  markClaimed: (payload: StatusTransitionPayload) => ipcRenderer.invoke('bg:claim', payload),
  archiveGuarantee: (payload: StatusTransitionPayload) => ipcRenderer.invoke('bg:archive', payload),
  restoreGuarantee: (payload: StatusTransitionPayload) => ipcRenderer.invoke('bg:restore', payload),
  getDashboard: () => ipcRenderer.invoke('bg:dashboard'),
  getRecentHistory: (limit?: number) => ipcRenderer.invoke('bg:history', limit),
  getSettings: () => ipcRenderer.invoke('bg:settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('bg:settings:update', patch),
  checkPinStatus: () => ipcRenderer.invoke('bg:pin:status'),
  verifyPin: (pin: string) => ipcRenderer.invoke('bg:pin:verify', pin),
  setPin: (newPin: string, currentPin?: string) => ipcRenderer.invoke('bg:pin:set', newPin, currentPin),
  disablePin: (currentPin: string) => ipcRenderer.invoke('bg:pin:disable', currentPin),
  recoverPin: (recoveryCode: string, newPin?: string) =>
    ipcRenderer.invoke('bg:pin:recover', recoveryCode, newPin),
  getLicenseStatus: () => ipcRenderer.invoke('bg:license:status'),
  verifySuperAdmin: (code: string) => ipcRenderer.invoke('bg:license:verifySuperAdmin', code),
  updateLicenseBySuperAdmin: (payload) => ipcRenderer.invoke('bg:license:update', payload),
  updateSmsConfig: (patch) => ipcRenderer.invoke('bg:sms:updateConfig', patch),
  getSmsLogs: (limit?: number) => ipcRenderer.invoke('bg:sms:logs', limit),
  sendTestSms: (recipientOverride?: string) => ipcRenderer.invoke('bg:sms:test', recipientOverride),
  sendDailyAlertSmsNow: () => ipcRenderer.invoke('bg:sms:sendDaily'),
  sendContractorSms: (guaranteeId: number) =>
    ipcRenderer.invoke('bg:sms:sendContractor', guaranteeId),
  loadSampleData: () => ipcRenderer.invoke('bg:seed:load'),
  removeSampleData: () => ipcRenderer.invoke('bg:seed:remove'),
  backupDatabase: () => ipcRenderer.invoke('bg:backup'),
  restoreDatabase: () => ipcRenderer.invoke('bg:restore-db'),
  exportExcel: (filters?: GuaranteeFilters) => ipcRenderer.invoke('bg:export:excel', filters),
  exportCsv: (filters?: GuaranteeFilters) => ipcRenderer.invoke('bg:export:csv', filters),
  exportPdf: (title?: string, options?: { landscape?: boolean }) =>
    ipcRenderer.invoke('bg:export:pdf', title, options),
};

contextBridge.exposeInMainWorld('bgApi', api);
