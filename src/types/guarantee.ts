export type BgType = 'Bid Bond' | 'PB' | 'APG' | 'Retention Guarantee';

export type VerificationStatus = 'Pending Verification' | 'Verified' | 'Rejected';

export type GuaranteeStatus =
  | 'Active'
  | 'Expiring Soon'
  | 'Expired'
  | 'Renewed'
  | 'Partial Released'
  | 'Released'
  | 'Claimed';

export type HistoryActionType =
  | 'CREATE'
  | 'EDIT'
  | 'RENEWAL'
  | 'APG_ADJUSTMENT'
  | 'VERIFICATION_CHANGE'
  | 'RELEASE'
  | 'CLAIM'
  | 'ARCHIVE'
  | 'RESTORE';

export type Language = 'en' | 'ne';

export const BG_TYPES: BgType[] = [
  'Bid Bond',
  'PB',
  'APG',
  'Retention Guarantee',
];

export const VERIFICATION_STATUSES: VerificationStatus[] = [
  'Pending Verification',
  'Verified',
  'Rejected',
];

export const GUARANTEE_STATUSES: GuaranteeStatus[] = [
  'Active',
  'Expiring Soon',
  'Expired',
  'Renewed',
  'Partial Released',
  'Released',
  'Claimed',
];

export const WARDS_AND_BRANCHES: string[] = [
  'Ward 1',
  'Ward 2',
  'Ward 3',
  'Ward 4',
  'Ward 5',
  'Ward 6',
  'Ward 7',
  'Ward 8',
  'Ward 9',
  'Ward 10',
  'Ward 11',
  'Ward 12',
  'Ward 13',
  'Ward 14',
  'Ward 15',
  'Ward 16',
  'Infrastructure',
  'Health',
  'Education',
  'Admin',
  'Urban Development',
  'Water & Sanitation',
  'Procurement Unit',
];

export const FISCAL_YEARS: string[] = [
  '2080/81',
  '2081/82',
  '2082/83',
  '2083/84',
  '2084/85',
];

export const NEPAL_BANKS: string[] = [
  'Rastriya Banijya Bank Ltd.',
  'Nepal Bank Ltd.',
  'Agriculture Development Bank Ltd.',
  'Nabil Bank Ltd.',
  'Global IME Bank Ltd.',
  'NIC Asia Bank Ltd.',
  'Himalayan Bank Ltd.',
  'Everest Bank Ltd.',
  'Siddhartha Bank Ltd.',
  'Sanima Bank Ltd.',
  'Nepal Investment Mega Bank Ltd.',
  'Prabhu Bank Ltd.',
  'Kumari Bank Ltd.',
  'Laxmi Sunrise Bank Ltd.',
  'NMB Bank Ltd.',
  'Citizens Bank International Ltd.',
  'Machhapuchchhre Bank Ltd.',
  'Prime Commercial Bank Ltd.',
  'Nepal SBI Bank Ltd.',
  'Standard Chartered Bank Nepal Ltd.',
];

export interface BankGuarantee {
  id: number;
  fiscal_year: string;
  contract_id: string;
  project_name: string;
  ward_or_branch: string;
  contractor_name: string;
  proprietor_name: string;
  contact_phone: string;
  pan_vat: string;
  bg_type: BgType;
  bank_name: string;
  bank_branch: string;
  bg_number: string;
  amount_npr: number;
  issue_date_ad: string;
  expiry_date_ad: string;
  expiry_date_bs: string;
  expiry_bs_manual_override: number;
  claim_period_days: number;
  claim_deadline_ad: string;
  verification_status: VerificationStatus;
  physical_file_ref: string;
  status: GuaranteeStatus;
  apg_adjusted_npr: number;
  remaining_balance_npr: number;
  remarks: string;
  is_archived: number;
  archived_at: string | null;
  archived_reason: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface GuaranteeHistory {
  id: number;
  guarantee_id: number;
  action_type: HistoryActionType;
  changed_fields_json: string | null;
  amount_delta_npr: number;
  previous_expiry_ad: string | null;
  new_expiry_ad: string | null;
  previous_status: string | null;
  new_status: string | null;
  reference_no: string;
  reason: string;
  performed_by: string;
  created_at: string;
}

export interface GuaranteeInput {
  fiscal_year: string;
  contract_id: string;
  project_name: string;
  ward_or_branch: string;
  contractor_name: string;
  proprietor_name?: string;
  contact_phone?: string;
  pan_vat?: string;
  bg_type: BgType;
  bank_name: string;
  bank_branch?: string;
  bg_number: string;
  amount_npr: number;
  issue_date_ad: string;
  expiry_date_ad: string;
  expiry_date_bs: string;
  expiry_bs_manual_override?: boolean;
  claim_period_days: number;
  verification_status?: VerificationStatus;
  physical_file_ref: string;
  status?: GuaranteeStatus;
  apg_adjusted_npr?: number;
  remarks?: string;
  performed_by?: string;
  edit_reason?: string;
}

export interface GuaranteeFilters {
  search?: string;
  fiscal_year?: string;
  bg_type?: string;
  status?: string;
  verification_status?: string;
  bank_name?: string;
  ward_or_branch?: string;
  expiry_from_ad?: string;
  expiry_to_ad?: string;
  expiry_window_days?: number | 'expired' | null;
  include_archived?: boolean;
}

export interface RenewPayload {
  id: number;
  new_expiry_date_ad: string;
  new_expiry_date_bs: string;
  expiry_bs_manual_override?: boolean;
  new_claim_period_days?: number;
  new_amount_npr?: number;
  reference_no: string;
  reason: string;
  performed_by?: string;
}

export interface ApgAdjustmentPayload {
  id: number;
  adjustment_amount_npr: number;
  reference_no: string;
  reason: string;
  performed_by?: string;
}

export interface VerificationPayload {
  id: number;
  verification_status: VerificationStatus;
  reference_no: string;
  reason: string;
  performed_by?: string;
}

export interface StatusTransitionPayload {
  id: number;
  reference_no: string;
  reason: string;
  performed_by?: string;
}

export interface DashboardSummary {
  totalActiveCount: number;
  totalActiveAmountNpr: number;
  expiring30Count: number;
  expiring30AmountNpr: number;
  expiring15Count: number;
  expiring7Count: number;
  expiredCount: number;
  expiredAmountNpr: number;
  pendingVerificationCount: number;
  activeApgBalanceNpr: number;
  byBgType: Array<{ bg_type: BgType; count: number; total_amount_npr: number; remaining_balance_npr: number }>;
  byWardOrBranch: Array<{ ward_or_branch: string; count: number; total_amount_npr: number }>;
  byBank: Array<{ bank_name: string; count: number; total_amount_npr: number }>;
  alerts: {
    expired: BankGuarantee[];
    expiring7: BankGuarantee[];
    expiring15: BankGuarantee[];
    expiring30: BankGuarantee[];
    pendingVerification: BankGuarantee[];
  };
  sampleCount: number;
  totalCount: number;
  referenceDateAd: string;
}

export type SmsProvider = 'sparrow' | 'aakash' | 'custom';

export interface SmsConfig {
  enabled: boolean;
  provider: SmsProvider;
  apiUrl: string;
  apiToken: string;
  senderId: string;
  recipientPhones: string;
  sendTime: string; // HH:MM (Nepal Time)
  alertDays: number; // 7 | 15 | 30
  includeContractors: boolean;
  customTokenParam: string;
  customFromParam: string;
  customToParam: string;
  customTextParam: string;
  lastAutoSentDate: string | null;
  lastStatus: string | null;
}

export type SmsConfigPatch = Partial<Omit<SmsConfig, 'lastAutoSentDate' | 'lastStatus'>>;

export interface SmsLogEntry {
  id: number;
  sent_at: string;
  trigger_type: 'AUTO_DAILY' | 'MANUAL_DAILY' | 'TEST' | 'CONTRACTOR';
  provider: SmsProvider;
  recipients: string;
  message_text: string;
  status: 'SENT' | 'FAILED';
  response_detail: string;
  guarantee_id: number | null;
}

export type LicenseType = 'TRIAL' | 'LICENSED' | 'LIFETIME';

export interface LicenseStatusInfo {
  licenseType: LicenseType;
  startDateAd: string;
  expiryDateAd: string | null; // null when LIFETIME
  expiryDateBs: string | null;
  daysRemaining: number | null; // null when LIFETIME
  isExpired: boolean;
  clockTampered: boolean;
  note: string;
  updatedAt: string | null;
}

export interface SuperAdminLicensePayload {
  superAdminCode: string;
  mode: 'extend_days' | 'set_expiry_date' | 'lifetime' | 'reset_trial';
  days?: number;
  expiryDateAd?: string;
  note?: string;
}

export interface AppSettingsInfo {
  pinEnabled: boolean;
  usingDefaultPin: boolean;
  dbEncrypted: boolean;
  dbEncryptionCipher: string;
  municipalityNameEn: string;
  municipalityNameNe: string;
  officeAddressEn: string;
  officeAddressNe: string;
  defaultOfficerName: string;
  patraSankhyaPrefix: string;
  defaultChalaniPrefix: string;
  signatoryName: string;
  signatoryTitleNe: string;
  signatoryTitleEn: string;
  officePhone: string;
  officeEmail: string;
  officeWebsite: string;
  municipalityLogoDataUrl: string | null;
  dbPath: string;
  dbSizeBytes: number;
  lastBackupAt: string | null;
  sampleCount: number;
  smsConfig: SmsConfig;
  license: LicenseStatusInfo;
}

export type AppSettingsPatch = Partial<{
  defaultOfficerName: string;
  patraSankhyaPrefix: string;
  defaultChalaniPrefix: string;
  signatoryName: string;
  signatoryTitleNe: string;
  signatoryTitleEn: string;
  officePhone: string;
  officeEmail: string;
  officeWebsite: string;
  municipalityLogoDataUrl: string | null;
}>;

export interface OperationResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  canceled?: boolean;
}

export interface BgTrackerApi {
  listGuarantees(filters?: GuaranteeFilters): Promise<BankGuarantee[]>;
  getGuarantee(id: number): Promise<{ guarantee: BankGuarantee; history: GuaranteeHistory[] } | null>;
  createGuarantee(input: GuaranteeInput): Promise<BankGuarantee>;
  updateGuarantee(id: number, input: GuaranteeInput): Promise<BankGuarantee>;
  renewGuarantee(payload: RenewPayload): Promise<BankGuarantee>;
  adjustApg(payload: ApgAdjustmentPayload): Promise<BankGuarantee>;
  updateVerification(payload: VerificationPayload): Promise<BankGuarantee>;
  markReleased(payload: StatusTransitionPayload): Promise<BankGuarantee>;
  markClaimed(payload: StatusTransitionPayload): Promise<BankGuarantee>;
  archiveGuarantee(payload: StatusTransitionPayload): Promise<BankGuarantee>;
  restoreGuarantee(payload: StatusTransitionPayload): Promise<BankGuarantee>;
  getDashboard(): Promise<DashboardSummary>;
  getSettings(): Promise<AppSettingsInfo>;
  updateSettings(patch: AppSettingsPatch): Promise<AppSettingsInfo>;
  checkPinStatus(): Promise<{ pinEnabled: boolean; usingDefaultPin: boolean }>;
  verifyPin(pin: string): Promise<{ valid: boolean }>;
  setPin(newPin: string, currentPin?: string): Promise<OperationResult>;
  disablePin(currentPin: string): Promise<OperationResult>;
  recoverPin(recoveryCode: string, newPin?: string): Promise<OperationResult<{ pinReset: boolean }>>;
  getLicenseStatus(): Promise<LicenseStatusInfo>;
  verifySuperAdmin(code: string): Promise<{ valid: boolean }>;
  updateLicenseBySuperAdmin(
    payload: SuperAdminLicensePayload
  ): Promise<OperationResult<LicenseStatusInfo>>;
  updateSmsConfig(patch: SmsConfigPatch): Promise<SmsConfig>;
  getSmsLogs(limit?: number): Promise<SmsLogEntry[]>;
  sendTestSms(recipientOverride?: string): Promise<OperationResult<{ recipients: string[]; detail: string }>>;
  sendDailyAlertSmsNow(): Promise<OperationResult<{ recipients: string[]; alertCount: number; contractorSent: number }>>;
  sendContractorSms(guaranteeId: number): Promise<OperationResult<{ recipient: string; detail: string }>>;
  loadSampleData(): Promise<{ inserted: number }>;
  removeSampleData(): Promise<{ removed: number }>;
  backupDatabase(): Promise<OperationResult<{ path: string; timestamp: string }>>;
  restoreDatabase(): Promise<OperationResult<{ restoredFrom: string; safetyBackup: string }>>;
  exportExcel(filters?: GuaranteeFilters): Promise<OperationResult<{ path: string; count: number }>>;
  exportCsv(filters?: GuaranteeFilters): Promise<OperationResult<{ path: string; count: number }>>;
  exportPdf(title?: string, options?: { landscape?: boolean }): Promise<OperationResult<{ path: string }>>;
  getRecentHistory(limit?: number): Promise<Array<GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }>>;
}
