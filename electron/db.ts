import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addDaysAd,
  daysBetweenAd,
  fromNepaliDigits,
  getCurrentFiscalYearNe,
  getTodayNepalAd,
  isValidAdDate,
  tryAdToBsString,
} from '../src/utils/bsDate';
import type {
  ApgAdjustmentPayload,
  AppSettingsInfo,
  AppSettingsPatch,
  BankGuarantee,
  BgType,
  DashboardSummary,
  GuaranteeFilters,
  GuaranteeHistory,
  GuaranteeInput,
  GuaranteeStatus,
  HistoryActionType,
  LicenseStatusInfo,
  LicenseType,
  OperationResult,
  RenewPayload,
  SmsConfig,
  SmsConfigPatch,
  SmsLogEntry,
  SmsProvider,
  StatusTransitionPayload,
  SuperAdminLicensePayload,
  VerificationPayload,
} from '../src/types/guarantee';
import {
  decryptDatabaseBuffer,
  encryptDatabaseBuffer,
  isEncryptedVaultBuffer,
  isPlaintextSqliteBuffer,
  normalizeSqliteBufferForMemory,
  secureDeleteFile,
  writeFileAtomic,
} from './cryptoVault';
import { buildSampleSeedRecords } from './seed';
import {
  SMS_PROVIDER_DEFAULTS,
  buildContractorReminderSms,
  buildDailyAlertSms,
  dispatchBulkSms,
  getNepalDateTime,
  normalizeNepalPhones,
} from './smsService';

const EMBEDDED_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS bank_guarantees (
  id                        INTEGER PRIMARY KEY AUTOINCREMENT,
  fiscal_year               TEXT NOT NULL,
  contract_id               TEXT NOT NULL,
  project_name              TEXT NOT NULL,
  ward_or_branch            TEXT NOT NULL,
  contractor_name           TEXT NOT NULL,
  proprietor_name           TEXT NOT NULL DEFAULT '',
  contact_phone             TEXT NOT NULL DEFAULT '',
  pan_vat                   TEXT NOT NULL DEFAULT '',
  bg_type                   TEXT NOT NULL CHECK (bg_type IN ('Bid Bond', 'PB', 'APG', 'Retention Guarantee')),
  bank_name                 TEXT NOT NULL,
  bank_branch               TEXT NOT NULL DEFAULT '',
  bg_number                 TEXT NOT NULL,
  amount_npr                REAL NOT NULL CHECK (amount_npr >= 0),
  issue_date_ad             TEXT NOT NULL,
  expiry_date_ad            TEXT NOT NULL,
  expiry_date_bs            TEXT NOT NULL,
  expiry_bs_manual_override INTEGER NOT NULL DEFAULT 0 CHECK (expiry_bs_manual_override IN (0, 1)),
  claim_period_days         INTEGER NOT NULL DEFAULT 30 CHECK (claim_period_days >= 0),
  claim_deadline_ad         TEXT NOT NULL,
  verification_status       TEXT NOT NULL DEFAULT 'Pending Verification' CHECK (verification_status IN ('Pending Verification', 'Verified', 'Rejected')),
  physical_file_ref         TEXT NOT NULL CHECK (length(trim(physical_file_ref)) > 0),
  status                    TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Expiring Soon', 'Expired', 'Renewed', 'Partial Released', 'Released', 'Claimed')),
  apg_adjusted_npr          REAL NOT NULL DEFAULT 0 CHECK (apg_adjusted_npr >= 0),
  remaining_balance_npr     REAL NOT NULL CHECK (remaining_balance_npr >= 0),
  remarks                   TEXT NOT NULL DEFAULT '',
  is_archived               INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  archived_at               TEXT,
  archived_reason           TEXT,
  is_sample                 INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at                TEXT NOT NULL,
  updated_at                TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guarantee_history (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  guarantee_id        INTEGER NOT NULL,
  action_type         TEXT NOT NULL CHECK (action_type IN ('CREATE', 'EDIT', 'RENEWAL', 'APG_ADJUSTMENT', 'VERIFICATION_CHANGE', 'RELEASE', 'CLAIM', 'ARCHIVE', 'RESTORE')),
  changed_fields_json TEXT,
  amount_delta_npr    REAL NOT NULL DEFAULT 0,
  previous_expiry_ad  TEXT,
  new_expiry_ad       TEXT,
  previous_status     TEXT,
  new_status          TEXT,
  reference_no        TEXT NOT NULL DEFAULT '',
  reason              TEXT NOT NULL,
  performed_by        TEXT NOT NULL DEFAULT 'Accounts Officer',
  created_at          TEXT NOT NULL,
  FOREIGN KEY (guarantee_id) REFERENCES bank_guarantees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sms_logs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  sent_at         TEXT    NOT NULL,
  trigger_type    TEXT    NOT NULL CHECK (trigger_type IN ('AUTO_DAILY', 'MANUAL_DAILY', 'TEST', 'CONTRACTOR')),
  provider        TEXT    NOT NULL,
  recipients      TEXT    NOT NULL,
  message_text    TEXT    NOT NULL,
  status          TEXT    NOT NULL CHECK (status IN ('SENT', 'FAILED')),
  response_detail TEXT    NOT NULL DEFAULT '',
  guarantee_id    INTEGER
);

CREATE INDEX IF NOT EXISTS idx_bg_fiscal_year     ON bank_guarantees(fiscal_year);
CREATE INDEX IF NOT EXISTS idx_bg_type            ON bank_guarantees(bg_type);
CREATE INDEX IF NOT EXISTS idx_bg_status          ON bank_guarantees(status);
CREATE INDEX IF NOT EXISTS idx_bg_verification    ON bank_guarantees(verification_status);
CREATE INDEX IF NOT EXISTS idx_bg_ward_branch     ON bank_guarantees(ward_or_branch);
CREATE INDEX IF NOT EXISTS idx_bg_bank            ON bank_guarantees(bank_name);
CREATE INDEX IF NOT EXISTS idx_bg_expiry_ad       ON bank_guarantees(expiry_date_ad);
CREATE INDEX IF NOT EXISTS idx_bg_archived        ON bank_guarantees(is_archived);
CREATE INDEX IF NOT EXISTS idx_bg_number          ON bank_guarantees(bg_number);
CREATE INDEX IF NOT EXISTS idx_history_bg_id      ON guarantee_history(guarantee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sms_logs_sent_at   ON sms_logs(sent_at DESC);
`;

const DEFAULT_SETTINGS: Record<string, string> = {
  municipality_name_en: 'Birendranagar Municipality',
  municipality_name_ne: 'वीरेन्द्रनगर नगरपालिका',
  office_address_en: 'Office of the Municipal Executive, Surkhet, Karnali Province, Nepal',
  office_address_ne: 'नगर कार्यपालिकाको कार्यालय, सुर्खेत, कर्णाली प्रदेश, नेपाल',
  default_officer_name: 'Accounts Officer',
  patra_sankhya_prefix: 'AUTO',
  default_chalani_prefix: 'आ.प्र.शा.',
  signatory_name: '',
  signatory_title_ne: 'प्रमुख प्रशासकीय अधिकृत',
  signatory_title_en: 'Chief Administrative Officer',
  office_phone: '०८३-५२०१११',
  office_email: 'info@birendranagarmun.gov.np',
  office_website: 'www.birendranagarmun.gov.np',
  municipality_logo_data_url: '',
  pin_enabled: '1',
  pin_hash: '',
  pin_salt: '',
  pin_initialized: '0',
  pin_using_default: '1',
  last_backup_at: '',
  initial_seed_done: '0',
  sms_enabled: '0',
  sms_provider: 'sparrow',
  sms_api_url: SMS_PROVIDER_DEFAULTS.sparrow.apiUrl,
  sms_api_token: '',
  sms_sender_id: 'TheAlert',
  sms_recipient_phones: '',
  sms_send_time: '10:00',
  sms_alert_days: '30',
  sms_include_contractors: '0',
  sms_custom_token_param: 'token',
  sms_custom_from_param: 'from',
  sms_custom_to_param: 'to',
  sms_custom_text_param: 'text',
  sms_last_auto_sent_date: '',
  sms_last_status: '',
  license_initialized: '0',
  license_type: 'TRIAL',
  license_start_ad: '',
  license_expiry_ad: '',
  license_last_seen_ad: '',
  license_note: '३०-दिने निःशुल्क परीक्षण संस्करण (30-Day Trial)',
  license_updated_at: '',
  license_sig: '',
};

const DEFAULT_LOGIN_PIN = '1234';
const DEFAULT_TRIAL_DAYS = 30;
const MASTER_RECOVERY_SALT = 'bnm-bgms-master-recovery-v1-salt-2083';
const MASTER_RECOVERY_HASH =
  '6de2a9959e947522f7c866dfc1a7a2d21ec847c615f40ddb8382e4e4e99005f28e8bf843f72295b70016028b34f39bf4b513e151ccd031ca0998d47b31109c05';
const LICENSE_HMAC_SECRET = 'NexoraDigitech::BirendranagarBGMS::LicenseVault-2083-v1';

function normalizePinInput(raw: string): string {
  return fromNepaliDigits(String(raw ?? '').trim());
}

function signLicenseRecord(
  type: string,
  startAd: string,
  expiryAd: string,
  lastSeenAd: string
): string {
  return crypto
    .createHmac('sha256', LICENSE_HMAC_SECRET)
    .update(`${type}|${startAd}|${expiryAd}|${lastSeenAd}`)
    .digest('hex');
}

function nowIso(): string {
  return new Date().toISOString();
}

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

export function computeLiveStatus(
  currentStatus: GuaranteeStatus,
  expiryDateAd: string,
  referenceDateAd: string
): GuaranteeStatus {
  if (currentStatus === 'Released' || currentStatus === 'Claimed') {
    return currentStatus;
  }
  const daysLeft = daysBetweenAd(referenceDateAd, expiryDateAd);
  if (daysLeft < 0) {
    return 'Expired';
  }
  if (currentStatus === 'Partial Released') {
    return 'Partial Released';
  }
  if (daysLeft <= 30) {
    return 'Expiring Soon';
  }
  if (currentStatus === 'Renewed') {
    return 'Renewed';
  }
  return 'Active';
}

export class DatabaseService {
  private db: Database.Database;
  public readonly dbPath: string;
  private readonly sessionTempPath: string;
  private readonly exitCleanupHandler: () => void;
  private referenceDateProvider: () => string;

  constructor(
    dbPath: string,
    options?: { autoSeedOnFirstRun?: boolean; referenceDateProvider?: () => string }
  ) {
    this.dbPath = dbPath;
    this.referenceDateProvider = options?.referenceDateProvider ?? (() => getTodayNepalAd());
    this.sessionTempPath = path.join(
      os.tmpdir(),
      `.bgms_vault_${process.pid}_${crypto.randomBytes(10).toString('hex')}.tmp`
    );
    this.exitCleanupHandler = () => {
      secureDeleteFile(this.sessionTempPath);
      secureDeleteFile(`${this.sessionTempPath}-journal`);
    };
    process.once('exit', this.exitCleanupHandler);

    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = this.openEncryptedSession();
    this.initializeSchema();
    this.ensureDefaultSettings();

    if (options?.autoSeedOnFirstRun !== false) {
      const seedDone = this.getSetting('initial_seed_done');
      const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM bank_guarantees').get() as { cnt: number };
      if (seedDone !== '1' && countRow.cnt === 0) {
        this.loadSampleData();
        this.setSetting('initial_seed_done', '1', false);
      }
    }

    this.syncExpiryStatuses(false);
    this.persistEncrypted();
  }

  /**
   * Decrypts the AES-256-GCM vault into a private, zero-wiped temporary session file
   * so better-sqlite3 uses standard file I/O (100% safe under Electron 33's V8 Sandbox —
   * never calls db.serialize() or new Database(Buffer)).
   * Transparently migrates legacy plaintext SQLite files from v1.0.x on first run.
   */
  private openEncryptedSession(): Database.Database {
    if (!fs.existsSync(this.dbPath)) {
      return new Database(this.sessionTempPath);
    }

    const raw = fs.readFileSync(this.dbPath);
    if (raw.length === 0) {
      return new Database(this.sessionTempPath);
    }

    if (isEncryptedVaultBuffer(raw)) {
      const plain = normalizeSqliteBufferForMemory(decryptDatabaseBuffer(raw));
      fs.writeFileSync(this.sessionTempPath, plain, { mode: 0o600 });
      return new Database(this.sessionTempPath);
    }

    if (isPlaintextSqliteBuffer(raw)) {
      const legacy = new Database(this.dbPath);
      try {
        legacy.pragma('wal_checkpoint(TRUNCATE)');
        legacy.pragma('journal_mode = DELETE');
        legacy.close();
      } catch (err) {
        if (legacy.open) legacy.close();
        throw err;
      }

      const migratedRaw = normalizeSqliteBufferForMemory(fs.readFileSync(this.dbPath));
      fs.writeFileSync(this.sessionTempPath, migratedRaw, { mode: 0o600 });

      for (const suffix of ['-wal', '-shm']) {
        const sidecar = `${this.dbPath}${suffix}`;
        if (fs.existsSync(sidecar)) {
          try {
            fs.unlinkSync(sidecar);
          } catch {
            // ignore cleanup errors
          }
        }
      }
      return new Database(this.sessionTempPath);
    }

    throw new Error('Database file is corrupted or not a valid BGMS encrypted database.');
  }

  public persistEncrypted(): void {
    if (!this.db || !this.db.open) return;
    if (!fs.existsSync(this.sessionTempPath)) return;
    const plain = fs.readFileSync(this.sessionTempPath);
    const encrypted = encryptDatabaseBuffer(plain);
    writeFileAtomic(this.dbPath, encrypted);
  }

  private initializeSchema(): void {
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('journal_mode = DELETE');
    this.db.exec(EMBEDDED_SCHEMA_SQL);
  }

  private ensureDefaultSettings(): void {
    const insert = this.db.prepare(
      'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)'
    );
    const ts = nowIso();
    const tx = this.db.transaction(() => {
      for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
        insert.run(k, v, ts);
      }
    });
    tx();

    // Ensure upfront Login Screen is active out-of-the-box with default PIN `1234`
    // unless the administrator has already configured or explicitly disabled PIN lock.
    if (this.getSetting('pin_initialized') !== '1' && !this.getSetting('pin_hash')) {
      const salt = crypto.randomBytes(16).toString('hex');
      const hashed = hashPin(DEFAULT_LOGIN_PIN, salt);
      this.setSetting('pin_salt', salt, false);
      this.setSetting('pin_hash', hashed, false);
      this.setSetting('pin_enabled', '1', false);
      this.setSetting('pin_using_default', '1', false);
      this.setSetting('pin_initialized', '1', false);
    }

    // Initialize 30-day Trial License automatically on first run (protected by HMAC + AES-256-GCM vault)
    if (this.getSetting('license_initialized') !== '1' || !this.getSetting('license_start_ad')) {
      const todayAd = this.getReferenceDateAd();
      const expiryAd = addDaysAd(todayAd, DEFAULT_TRIAL_DAYS);
      const sig = signLicenseRecord('TRIAL', todayAd, expiryAd, todayAd);
      this.setSetting('license_type', 'TRIAL', false);
      this.setSetting('license_start_ad', todayAd, false);
      this.setSetting('license_expiry_ad', expiryAd, false);
      this.setSetting('license_last_seen_ad', todayAd, false);
      this.setSetting('license_note', '३०-दिने निःशुल्क परीक्षण संस्करण (30-Day Trial)', false);
      this.setSetting('license_updated_at', nowIso(), false);
      this.setSetting('license_sig', sig, false);
      this.setSetting('license_initialized', '1', false);
    }
  }

  public getReferenceDateAd(): string {
    return this.referenceDateProvider();
  }

  public getSetting(key: string): string {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? DEFAULT_SETTINGS[key] ?? '';
  }

  public setSetting(key: string, value: string, persist = true): void {
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, nowIso());
    if (persist) {
      this.persistEncrypted();
    }
  }

  public close(): void {
    if (this.db.open) {
      this.persistEncrypted();
      this.db.close();
    }
    process.removeListener('exit', this.exitCleanupHandler);
    secureDeleteFile(this.sessionTempPath);
    secureDeleteFile(`${this.sessionTempPath}-journal`);
  }

  /**
   * Synchronizes non-terminal statuses (`Active`, `Expiring Soon`, `Expired`) against current date.
   */
  public syncExpiryStatuses(persistIfChanged = true): void {
    const todayAd = this.getReferenceDateAd();
    const rows = this.db
      .prepare(
        `SELECT id, status, expiry_date_ad FROM bank_guarantees
         WHERE is_archived = 0 AND status NOT IN ('Released', 'Claimed')`
      )
      .all() as Array<{ id: number; status: GuaranteeStatus; expiry_date_ad: string }>;

    const update = this.db.prepare(
      'UPDATE bank_guarantees SET status = ?, updated_at = ? WHERE id = ?'
    );
    const ts = nowIso();
    let changed = 0;
    const tx = this.db.transaction(() => {
      for (const r of rows) {
        const nextStatus = computeLiveStatus(r.status, r.expiry_date_ad, todayAd);
        if (nextStatus !== r.status) {
          update.run(nextStatus, ts, r.id);
          changed++;
        }
      }
    });
    tx();
    if (changed > 0 && persistIfChanged) {
      this.persistEncrypted();
    }
  }

  private validateGuaranteeInput(input: GuaranteeInput): void {
    if (!input.fiscal_year?.trim()) throw new Error('Fiscal year is required.');
    if (!input.contract_id?.trim()) throw new Error('Contract / IFB ID is required.');
    if (!input.project_name?.trim()) throw new Error('Project name is required.');
    if (!input.ward_or_branch?.trim()) throw new Error('Ward or Branch is required.');
    if (!input.contractor_name?.trim()) throw new Error('Contractor name is required.');
    if (!input.bank_name?.trim()) throw new Error('Bank name is required.');
    if (!input.bg_number?.trim()) throw new Error('Bank Guarantee number is required.');
    if (!input.physical_file_ref?.trim()) {
      throw new Error('Physical file reference (Cabinet/File/Darta) is mandatory.');
    }
    if (!Number.isFinite(input.amount_npr) || input.amount_npr <= 0) {
      throw new Error('Guarantee amount (NPR) must be greater than zero.');
    }
    if (!isValidAdDate(input.issue_date_ad)) {
      throw new Error('Issue date (AD) must be a valid YYYY-MM-DD date.');
    }
    if (!isValidAdDate(input.expiry_date_ad)) {
      throw new Error('Expiry date (AD) must be a valid YYYY-MM-DD date.');
    }
    if (daysBetweenAd(input.issue_date_ad, input.expiry_date_ad) < 0) {
      throw new Error('Expiry date cannot be earlier than Issue date.');
    }
    if (!Number.isInteger(input.claim_period_days) || input.claim_period_days < 0) {
      throw new Error('Claim period days must be a non-negative integer.');
    }
    const apgAdjusted = input.apg_adjusted_npr ?? 0;
    if (apgAdjusted < 0 || apgAdjusted > input.amount_npr) {
      throw new Error('APG adjusted amount must be between 0 and total guarantee amount.');
    }
  }

  private insertHistory(entry: {
    guarantee_id: number;
    action_type: HistoryActionType;
    changed_fields_json?: string | null;
    amount_delta_npr?: number;
    previous_expiry_ad?: string | null;
    new_expiry_ad?: string | null;
    previous_status?: string | null;
    new_status?: string | null;
    reference_no?: string;
    reason: string;
    performed_by?: string;
    created_at?: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO guarantee_history (
          guarantee_id, action_type, changed_fields_json, amount_delta_npr,
          previous_expiry_ad, new_expiry_ad, previous_status, new_status,
          reference_no, reason, performed_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.guarantee_id,
        entry.action_type,
        entry.changed_fields_json ?? null,
        entry.amount_delta_npr ?? 0,
        entry.previous_expiry_ad ?? null,
        entry.new_expiry_ad ?? null,
        entry.previous_status ?? null,
        entry.new_status ?? null,
        entry.reference_no?.trim() ?? '',
        entry.reason.trim(),
        entry.performed_by?.trim() || this.getSetting('default_officer_name') || 'Accounts Officer',
        entry.created_at ?? nowIso()
      );
  }

  public getGuaranteeById(id: number): BankGuarantee | null {
    const row = this.db.prepare('SELECT * FROM bank_guarantees WHERE id = ?').get(id) as
      | BankGuarantee
      | undefined;
    return row ?? null;
  }

  public getGuaranteeWithHistory(
    id: number
  ): { guarantee: BankGuarantee; history: GuaranteeHistory[] } | null {
    const guarantee = this.getGuaranteeById(id);
    if (!guarantee) return null;
    const history = this.db
      .prepare(
        'SELECT * FROM guarantee_history WHERE guarantee_id = ? ORDER BY created_at DESC, id DESC'
      )
      .all(id) as GuaranteeHistory[];
    return { guarantee, history };
  }

  public createGuarantee(input: GuaranteeInput): BankGuarantee {
    this.validateGuaranteeInput(input);

    const todayAd = this.getReferenceDateAd();
    const ts = nowIso();
    const claimDeadlineAd = addDaysAd(input.expiry_date_ad, input.claim_period_days);
    const expiryBs =
      input.expiry_date_bs?.trim() || tryAdToBsString(input.expiry_date_ad) || '';
    const apgAdjusted = input.apg_adjusted_npr ?? 0;
    const initialStatus = computeLiveStatus(
      input.status ?? 'Active',
      input.expiry_date_ad,
      todayAd
    );
    const remainingBalance =
      initialStatus === 'Released' || initialStatus === 'Claimed'
        ? 0
        : Math.max(0, Number((input.amount_npr - apgAdjusted).toFixed(2)));

    const tx = this.db.transaction(() => {
      const info = this.db
        .prepare(
          `INSERT INTO bank_guarantees (
            fiscal_year, contract_id, project_name, ward_or_branch,
            contractor_name, proprietor_name, contact_phone, pan_vat,
            bg_type, bank_name, bank_branch, bg_number, amount_npr,
            issue_date_ad, expiry_date_ad, expiry_date_bs, expiry_bs_manual_override,
            claim_period_days, claim_deadline_ad, verification_status,
            physical_file_ref, status, apg_adjusted_npr, remaining_balance_npr,
            remarks, is_archived, is_sample, created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?,
            ?, 0, 0, ?, ?
          )`
        )
        .run(
          input.fiscal_year.trim(),
          input.contract_id.trim(),
          input.project_name.trim(),
          input.ward_or_branch.trim(),
          input.contractor_name.trim(),
          input.proprietor_name?.trim() ?? '',
          input.contact_phone?.trim() ?? '',
          input.pan_vat?.trim() ?? '',
          input.bg_type,
          input.bank_name.trim(),
          input.bank_branch?.trim() ?? '',
          input.bg_number.trim(),
          input.amount_npr,
          input.issue_date_ad.trim(),
          input.expiry_date_ad.trim(),
          expiryBs,
          input.expiry_bs_manual_override ? 1 : 0,
          input.claim_period_days,
          claimDeadlineAd,
          input.verification_status ?? 'Pending Verification',
          input.physical_file_ref.trim(),
          initialStatus,
          apgAdjusted,
          remainingBalance,
          input.remarks?.trim() ?? '',
          ts,
          ts
        );

      const id = Number(info.lastInsertRowid);
      this.insertHistory({
        guarantee_id: id,
        action_type: 'CREATE',
        new_expiry_ad: input.expiry_date_ad.trim(),
        new_status: initialStatus,
        amount_delta_npr: input.amount_npr,
        reference_no: input.physical_file_ref.trim(),
        reason: input.edit_reason?.trim() || 'Initial bank guarantee registration',
        performed_by: input.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public updateGuarantee(id: number, input: GuaranteeInput): BankGuarantee {
    const existing = this.getGuaranteeById(id);
    if (!existing) throw new Error(`Bank Guarantee #${id} not found.`);
    this.validateGuaranteeInput(input);

    const todayAd = this.getReferenceDateAd();
    const ts = nowIso();
    const claimDeadlineAd = addDaysAd(input.expiry_date_ad, input.claim_period_days);
    const expiryBs =
      input.expiry_date_bs?.trim() || tryAdToBsString(input.expiry_date_ad) || existing.expiry_date_bs;
    const apgAdjusted = input.apg_adjusted_npr ?? existing.apg_adjusted_npr;
    const nextStatus = computeLiveStatus(
      input.status ?? existing.status,
      input.expiry_date_ad,
      todayAd
    );
    const remainingBalance =
      nextStatus === 'Released' || nextStatus === 'Claimed'
        ? 0
        : Math.max(0, Number((input.amount_npr - apgAdjusted).toFixed(2)));

    const nextFields: Record<string, unknown> = {
      fiscal_year: input.fiscal_year.trim(),
      contract_id: input.contract_id.trim(),
      project_name: input.project_name.trim(),
      ward_or_branch: input.ward_or_branch.trim(),
      contractor_name: input.contractor_name.trim(),
      proprietor_name: input.proprietor_name?.trim() ?? '',
      contact_phone: input.contact_phone?.trim() ?? '',
      pan_vat: input.pan_vat?.trim() ?? '',
      bg_type: input.bg_type,
      bank_name: input.bank_name.trim(),
      bank_branch: input.bank_branch?.trim() ?? '',
      bg_number: input.bg_number.trim(),
      amount_npr: input.amount_npr,
      issue_date_ad: input.issue_date_ad.trim(),
      expiry_date_ad: input.expiry_date_ad.trim(),
      expiry_date_bs: expiryBs,
      expiry_bs_manual_override: input.expiry_bs_manual_override ? 1 : 0,
      claim_period_days: input.claim_period_days,
      claim_deadline_ad: claimDeadlineAd,
      verification_status: input.verification_status ?? existing.verification_status,
      physical_file_ref: input.physical_file_ref.trim(),
      status: nextStatus,
      apg_adjusted_npr: apgAdjusted,
      remaining_balance_npr: remainingBalance,
      remarks: input.remarks?.trim() ?? '',
    };

    const diff: Record<string, { old: unknown; new: unknown }> = {};
    for (const [k, v] of Object.entries(nextFields)) {
      const oldVal = (existing as unknown as Record<string, unknown>)[k];
      if (oldVal !== v) {
        diff[k] = { old: oldVal, new: v };
      }
    }

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bank_guarantees SET
            fiscal_year = ?, contract_id = ?, project_name = ?, ward_or_branch = ?,
            contractor_name = ?, proprietor_name = ?, contact_phone = ?, pan_vat = ?,
            bg_type = ?, bank_name = ?, bank_branch = ?, bg_number = ?, amount_npr = ?,
            issue_date_ad = ?, expiry_date_ad = ?, expiry_date_bs = ?, expiry_bs_manual_override = ?,
            claim_period_days = ?, claim_deadline_ad = ?, verification_status = ?,
            physical_file_ref = ?, status = ?, apg_adjusted_npr = ?, remaining_balance_npr = ?,
            remarks = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(
          nextFields.fiscal_year,
          nextFields.contract_id,
          nextFields.project_name,
          nextFields.ward_or_branch,
          nextFields.contractor_name,
          nextFields.proprietor_name,
          nextFields.contact_phone,
          nextFields.pan_vat,
          nextFields.bg_type,
          nextFields.bank_name,
          nextFields.bank_branch,
          nextFields.bg_number,
          nextFields.amount_npr,
          nextFields.issue_date_ad,
          nextFields.expiry_date_ad,
          nextFields.expiry_date_bs,
          nextFields.expiry_bs_manual_override,
          nextFields.claim_period_days,
          nextFields.claim_deadline_ad,
          nextFields.verification_status,
          nextFields.physical_file_ref,
          nextFields.status,
          nextFields.apg_adjusted_npr,
          nextFields.remaining_balance_npr,
          nextFields.remarks,
          ts,
          id
        );

      this.insertHistory({
        guarantee_id: id,
        action_type: 'EDIT',
        changed_fields_json: Object.keys(diff).length > 0 ? JSON.stringify(diff) : null,
        amount_delta_npr: Number((input.amount_npr - existing.amount_npr).toFixed(2)),
        previous_expiry_ad: existing.expiry_date_ad,
        new_expiry_ad: input.expiry_date_ad.trim(),
        previous_status: existing.status,
        new_status: nextStatus,
        reference_no: input.physical_file_ref.trim(),
        reason: input.edit_reason?.trim() || 'Updated guarantee details',
        performed_by: input.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public renewGuarantee(payload: RenewPayload): BankGuarantee {
    const existing = this.getGuaranteeById(payload.id);
    if (!existing) throw new Error(`Bank Guarantee #${payload.id} not found.`);
    if (!isValidAdDate(payload.new_expiry_date_ad)) {
      throw new Error('New expiry date (AD) is invalid.');
    }
    if (!payload.reason?.trim()) {
      throw new Error('Renewal reason is required.');
    }

    const todayAd = this.getReferenceDateAd();
    const ts = nowIso();
    const nextClaimDays = payload.new_claim_period_days ?? existing.claim_period_days;
    const nextClaimDeadline = addDaysAd(payload.new_expiry_date_ad, nextClaimDays);
    const nextAmount = payload.new_amount_npr ?? existing.amount_npr;
    const nextRemaining = Math.max(0, Number((nextAmount - existing.apg_adjusted_npr).toFixed(2)));
    const nextExpiryBs =
      payload.new_expiry_date_bs?.trim() || tryAdToBsString(payload.new_expiry_date_ad) || existing.expiry_date_bs;
    const nextStatus = computeLiveStatus('Renewed', payload.new_expiry_date_ad, todayAd);

    const updatedRemarks = [
      existing.remarks,
      `[Renewed ${todayAd}${payload.reference_no ? ` | Ref: ${payload.reference_no}` : ''}] ${payload.reason.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bank_guarantees SET
            expiry_date_ad = ?, expiry_date_bs = ?, expiry_bs_manual_override = ?,
            claim_period_days = ?, claim_deadline_ad = ?,
            amount_npr = ?, remaining_balance_npr = ?,
            status = ?, remarks = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(
          payload.new_expiry_date_ad,
          nextExpiryBs,
          payload.expiry_bs_manual_override ? 1 : 0,
          nextClaimDays,
          nextClaimDeadline,
          nextAmount,
          nextRemaining,
          nextStatus,
          updatedRemarks,
          ts,
          payload.id
        );

      this.insertHistory({
        guarantee_id: payload.id,
        action_type: 'RENEWAL',
        changed_fields_json: JSON.stringify({
          expiry_date_ad: { old: existing.expiry_date_ad, new: payload.new_expiry_date_ad },
          expiry_date_bs: { old: existing.expiry_date_bs, new: nextExpiryBs },
          amount_npr: { old: existing.amount_npr, new: nextAmount },
        }),
        amount_delta_npr: Number((nextAmount - existing.amount_npr).toFixed(2)),
        previous_expiry_ad: existing.expiry_date_ad,
        new_expiry_ad: payload.new_expiry_date_ad,
        previous_status: existing.status,
        new_status: nextStatus,
        reference_no: payload.reference_no,
        reason: payload.reason,
        performed_by: payload.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(payload.id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public adjustApg(payload: ApgAdjustmentPayload): BankGuarantee {
    const existing = this.getGuaranteeById(payload.id);
    if (!existing) throw new Error(`Bank Guarantee #${payload.id} not found.`);
    if (!Number.isFinite(payload.adjustment_amount_npr) || payload.adjustment_amount_npr <= 0) {
      throw new Error('Adjustment amount must be greater than zero.');
    }
    if (payload.adjustment_amount_npr > existing.remaining_balance_npr + 0.001) {
      throw new Error(
        `Adjustment amount (${payload.adjustment_amount_npr}) exceeds remaining balance (${existing.remaining_balance_npr}).`
      );
    }
    if (!payload.reason?.trim()) {
      throw new Error('Adjustment reason / running bill note is required.');
    }

    const ts = nowIso();
    const todayAd = this.getReferenceDateAd();
    const nextAdjusted = Number((existing.apg_adjusted_npr + payload.adjustment_amount_npr).toFixed(2));
    const nextRemaining = Math.max(0, Number((existing.amount_npr - nextAdjusted).toFixed(2)));
    const nextStatus: GuaranteeStatus = nextRemaining <= 0.01 ? 'Released' : 'Partial Released';

    const updatedRemarks = [
      existing.remarks,
      `[APG Adjusted ${todayAd}: -NPR ${payload.adjustment_amount_npr.toFixed(2)}${payload.reference_no ? ` | Ref: ${payload.reference_no}` : ''}] ${payload.reason.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bank_guarantees SET
            apg_adjusted_npr = ?, remaining_balance_npr = ?, status = ?, remarks = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(nextAdjusted, nextRemaining, nextStatus, updatedRemarks, ts, payload.id);

      this.insertHistory({
        guarantee_id: payload.id,
        action_type: 'APG_ADJUSTMENT',
        changed_fields_json: JSON.stringify({
          apg_adjusted_npr: { old: existing.apg_adjusted_npr, new: nextAdjusted },
          remaining_balance_npr: { old: existing.remaining_balance_npr, new: nextRemaining },
        }),
        amount_delta_npr: -payload.adjustment_amount_npr,
        previous_status: existing.status,
        new_status: nextStatus,
        reference_no: payload.reference_no,
        reason: payload.reason,
        performed_by: payload.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(payload.id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public updateVerification(payload: VerificationPayload): BankGuarantee {
    const existing = this.getGuaranteeById(payload.id);
    if (!existing) throw new Error(`Bank Guarantee #${payload.id} not found.`);
    if (!payload.reason?.trim()) throw new Error('Verification note / reason is required.');

    const ts = nowIso();
    const todayAd = this.getReferenceDateAd();
    const updatedRemarks = [
      existing.remarks,
      `[Verification: ${payload.verification_status} on ${todayAd}${payload.reference_no ? ` | Ref: ${payload.reference_no}` : ''}] ${payload.reason.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          'UPDATE bank_guarantees SET verification_status = ?, remarks = ?, updated_at = ? WHERE id = ?'
        )
        .run(payload.verification_status, updatedRemarks, ts, payload.id);

      this.insertHistory({
        guarantee_id: payload.id,
        action_type: 'VERIFICATION_CHANGE',
        changed_fields_json: JSON.stringify({
          verification_status: {
            old: existing.verification_status,
            new: payload.verification_status,
          },
        }),
        previous_status: existing.status,
        new_status: existing.status,
        reference_no: payload.reference_no,
        reason: payload.reason,
        performed_by: payload.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(payload.id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public markReleased(payload: StatusTransitionPayload): BankGuarantee {
    return this.transitionTerminalStatus(payload, 'Released', 'RELEASE');
  }

  public markClaimed(payload: StatusTransitionPayload): BankGuarantee {
    return this.transitionTerminalStatus(payload, 'Claimed', 'CLAIM');
  }

  private transitionTerminalStatus(
    payload: StatusTransitionPayload,
    targetStatus: 'Released' | 'Claimed',
    actionType: 'RELEASE' | 'CLAIM'
  ): BankGuarantee {
    const existing = this.getGuaranteeById(payload.id);
    if (!existing) throw new Error(`Bank Guarantee #${payload.id} not found.`);
    if (!payload.reason?.trim()) throw new Error('Reason and Chalani/Darta details are required.');

    const ts = nowIso();
    const todayAd = this.getReferenceDateAd();
    const label = targetStatus === 'Released' ? 'Released' : 'Claimed/Forfeited';
    const updatedRemarks = [
      existing.remarks,
      `[${label} ${todayAd}${payload.reference_no ? ` | Chalani/Darta: ${payload.reference_no}` : ''}] ${payload.reason.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bank_guarantees SET
            status = ?, remaining_balance_npr = 0, remarks = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(targetStatus, updatedRemarks, ts, payload.id);

      this.insertHistory({
        guarantee_id: payload.id,
        action_type: actionType,
        changed_fields_json: JSON.stringify({
          status: { old: existing.status, new: targetStatus },
          remaining_balance_npr: { old: existing.remaining_balance_npr, new: 0 },
        }),
        amount_delta_npr: -existing.remaining_balance_npr,
        previous_status: existing.status,
        new_status: targetStatus,
        reference_no: payload.reference_no,
        reason: payload.reason,
        performed_by: payload.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(payload.id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public archiveGuarantee(payload: StatusTransitionPayload): BankGuarantee {
    const existing = this.getGuaranteeById(payload.id);
    if (!existing) throw new Error(`Bank Guarantee #${payload.id} not found.`);
    if (!payload.reason?.trim()) throw new Error('Archive reason is required for audit compliance.');

    const ts = nowIso();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bank_guarantees SET
            is_archived = 1, archived_at = ?, archived_reason = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(ts, payload.reason.trim(), ts, payload.id);

      this.insertHistory({
        guarantee_id: payload.id,
        action_type: 'ARCHIVE',
        previous_status: existing.status,
        new_status: existing.status,
        reference_no: payload.reference_no,
        reason: payload.reason,
        performed_by: payload.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(payload.id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public restoreGuarantee(payload: StatusTransitionPayload): BankGuarantee {
    const existing = this.getGuaranteeById(payload.id);
    if (!existing) throw new Error(`Bank Guarantee #${payload.id} not found.`);

    const ts = nowIso();
    const nextStatus = computeLiveStatus(existing.status, existing.expiry_date_ad, this.getReferenceDateAd());

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE bank_guarantees SET
            is_archived = 0, archived_at = NULL, archived_reason = NULL, status = ?, updated_at = ?
          WHERE id = ?`
        )
        .run(nextStatus, ts, payload.id);

      this.insertHistory({
        guarantee_id: payload.id,
        action_type: 'RESTORE',
        previous_status: existing.status,
        new_status: nextStatus,
        reference_no: payload.reference_no,
        reason: payload.reason?.trim() || 'Restored from archive',
        performed_by: payload.performed_by,
        created_at: ts,
      });

      return this.getGuaranteeById(payload.id)!;
    });

    const result = tx();
    this.persistEncrypted();
    return result;
  }

  public listGuarantees(filters: GuaranteeFilters = {}): BankGuarantee[] {
    this.syncExpiryStatuses();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!filters.include_archived) {
      conditions.push('is_archived = 0');
    }

    if (filters.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      conditions.push(
        `(contract_id LIKE ? OR project_name LIKE ? OR contractor_name LIKE ? OR proprietor_name LIKE ?
          OR bg_number LIKE ? OR bank_name LIKE ? OR physical_file_ref LIKE ? OR pan_vat LIKE ? OR remarks LIKE ?)`
      );
      params.push(like, like, like, like, like, like, like, like, like);
    }

    if (filters.fiscal_year && filters.fiscal_year !== 'ALL') {
      conditions.push('fiscal_year = ?');
      params.push(filters.fiscal_year);
    }

    if (filters.bg_type && filters.bg_type !== 'ALL') {
      conditions.push('bg_type = ?');
      params.push(filters.bg_type);
    }

    if (filters.status && filters.status !== 'ALL') {
      conditions.push('status = ?');
      params.push(filters.status);
    }

    if (filters.verification_status && filters.verification_status !== 'ALL') {
      conditions.push('verification_status = ?');
      params.push(filters.verification_status);
    }

    if (filters.bank_name && filters.bank_name !== 'ALL') {
      conditions.push('bank_name = ?');
      params.push(filters.bank_name);
    }

    if (filters.ward_or_branch && filters.ward_or_branch !== 'ALL') {
      conditions.push('ward_or_branch = ?');
      params.push(filters.ward_or_branch);
    }

    if (filters.expiry_from_ad?.trim()) {
      conditions.push('expiry_date_ad >= ?');
      params.push(filters.expiry_from_ad.trim());
    }

    if (filters.expiry_to_ad?.trim()) {
      conditions.push('expiry_date_ad <= ?');
      params.push(filters.expiry_to_ad.trim());
    }

    if (filters.expiry_window_days === 'expired') {
      conditions.push("expiry_date_ad < ? AND status NOT IN ('Released', 'Claimed')");
      params.push(this.getReferenceDateAd());
    } else if (typeof filters.expiry_window_days === 'number' && filters.expiry_window_days > 0) {
      const todayAd = this.getReferenceDateAd();
      const maxAd = addDaysAd(todayAd, filters.expiry_window_days);
      conditions.push(
        "expiry_date_ad >= ? AND expiry_date_ad <= ? AND status NOT IN ('Released', 'Claimed')"
      );
      params.push(todayAd, maxAd);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT * FROM bank_guarantees
      ${whereClause}
      ORDER BY
        CASE status
          WHEN 'Expired' THEN 1
          WHEN 'Expiring Soon' THEN 2
          WHEN 'Partial Released' THEN 3
          WHEN 'Active' THEN 4
          WHEN 'Renewed' THEN 5
          WHEN 'Released' THEN 6
          WHEN 'Claimed' THEN 7
          ELSE 8
        END,
        expiry_date_ad ASC,
        id DESC
    `;
    return this.db.prepare(sql).all(...params) as BankGuarantee[];
  }

  public getDashboardSummary(): DashboardSummary {
    this.syncExpiryStatuses();
    const todayAd = this.getReferenceDateAd();
    const allActiveRows = this.db
      .prepare('SELECT * FROM bank_guarantees WHERE is_archived = 0')
      .all() as BankGuarantee[];

    const openStatuses = new Set<GuaranteeStatus>([
      'Active',
      'Expiring Soon',
      'Renewed',
      'Partial Released',
    ]);
    const liveOrExpiredStatuses = new Set<GuaranteeStatus>([...openStatuses, 'Expired']);

    let totalActiveCount = 0;
    let totalActiveAmountNpr = 0;
    let activeApgBalanceNpr = 0;

    const expired: BankGuarantee[] = [];
    const expiring7: BankGuarantee[] = [];
    const expiring15: BankGuarantee[] = [];
    const expiring30: BankGuarantee[] = [];
    const pendingVerification: BankGuarantee[] = [];

    const byTypeMap = new Map<
      BgType,
      { bg_type: BgType; count: number; total_amount_npr: number; remaining_balance_npr: number }
    >([
      ['Bid Bond', { bg_type: 'Bid Bond', count: 0, total_amount_npr: 0, remaining_balance_npr: 0 }],
      ['PB', { bg_type: 'PB', count: 0, total_amount_npr: 0, remaining_balance_npr: 0 }],
      ['APG', { bg_type: 'APG', count: 0, total_amount_npr: 0, remaining_balance_npr: 0 }],
      [
        'Retention Guarantee',
        { bg_type: 'Retention Guarantee', count: 0, total_amount_npr: 0, remaining_balance_npr: 0 },
      ],
    ]);

    const byWardMap = new Map<string, { ward_or_branch: string; count: number; total_amount_npr: number }>();
    const byBankMap = new Map<string, { bank_name: string; count: number; total_amount_npr: number }>();

    let sampleCount = 0;

    for (const row of allActiveRows) {
      if (row.is_sample === 1) sampleCount++;

      const isOpen = openStatuses.has(row.status);
      const isLiveOrExpired = liveOrExpiredStatuses.has(row.status);
      const daysLeft = daysBetweenAd(todayAd, row.expiry_date_ad);

      if (isOpen) {
        totalActiveCount++;
        totalActiveAmountNpr += row.remaining_balance_npr;
        if (row.bg_type === 'APG') {
          activeApgBalanceNpr += row.remaining_balance_npr;
        }
      }

      if (isLiveOrExpired) {
        if (daysLeft < 0 || row.status === 'Expired') {
          expired.push(row);
        } else if (daysLeft <= 7) {
          expiring7.push(row);
        } else if (daysLeft <= 15) {
          expiring15.push(row);
        } else if (daysLeft <= 30) {
          expiring30.push(row);
        }

        if (row.verification_status === 'Pending Verification') {
          pendingVerification.push(row);
        }

        // Aggregations cover currently held / open & unclosed guarantees
        const tEntry = byTypeMap.get(row.bg_type);
        if (tEntry) {
          tEntry.count += 1;
          tEntry.total_amount_npr += row.amount_npr;
          tEntry.remaining_balance_npr += row.remaining_balance_npr;
        }

        const wEntry = byWardMap.get(row.ward_or_branch) ?? {
          ward_or_branch: row.ward_or_branch,
          count: 0,
          total_amount_npr: 0,
        };
        wEntry.count += 1;
        wEntry.total_amount_npr += row.remaining_balance_npr;
        byWardMap.set(row.ward_or_branch, wEntry);

        const bEntry = byBankMap.get(row.bank_name) ?? {
          bank_name: row.bank_name,
          count: 0,
          total_amount_npr: 0,
        };
        bEntry.count += 1;
        bEntry.total_amount_npr += row.remaining_balance_npr;
        byBankMap.set(row.bank_name, bEntry);
      }
    }

    const sortByExpiry = (a: BankGuarantee, b: BankGuarantee) =>
      a.expiry_date_ad.localeCompare(b.expiry_date_ad);
    expired.sort(sortByExpiry);
    expiring7.sort(sortByExpiry);
    expiring15.sort(sortByExpiry);
    expiring30.sort(sortByExpiry);
    pendingVerification.sort(sortByExpiry);

    const allExpiring30 = [...expiring7, ...expiring15, ...expiring30];
    const expiring30AmountNpr = allExpiring30.reduce((s, r) => s + r.remaining_balance_npr, 0);
    const expiredAmountNpr = expired.reduce((s, r) => s + r.remaining_balance_npr, 0);

    const wardSortOrder = (name: string): number => {
      const m = /^Ward\s+(\d+)$/i.exec(name);
      return m ? Number(m[1]) : 100 + name.charCodeAt(0);
    };

    return {
      totalActiveCount,
      totalActiveAmountNpr: Number(totalActiveAmountNpr.toFixed(2)),
      expiring30Count: allExpiring30.length,
      expiring30AmountNpr: Number(expiring30AmountNpr.toFixed(2)),
      expiring15Count: expiring7.length + expiring15.length,
      expiring7Count: expiring7.length,
      expiredCount: expired.length,
      expiredAmountNpr: Number(expiredAmountNpr.toFixed(2)),
      pendingVerificationCount: pendingVerification.length,
      activeApgBalanceNpr: Number(activeApgBalanceNpr.toFixed(2)),
      byBgType: Array.from(byTypeMap.values()),
      byWardOrBranch: Array.from(byWardMap.values()).sort(
        (a, b) => wardSortOrder(a.ward_or_branch) - wardSortOrder(b.ward_or_branch)
      ),
      byBank: Array.from(byBankMap.values()).sort((a, b) => b.total_amount_npr - a.total_amount_npr),
      alerts: {
        expired,
        expiring7,
        expiring15,
        expiring30,
        pendingVerification,
      },
      sampleCount,
      totalCount: allActiveRows.length,
      referenceDateAd: todayAd,
    };
  }

  public getRecentHistory(
    limit = 40
  ): Array<GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }> {
    return this.db
      .prepare(
        `SELECT h.*, g.contract_id, g.bg_number, g.contractor_name
         FROM guarantee_history h
         JOIN bank_guarantees g ON g.id = h.guarantee_id
         ORDER BY h.created_at DESC, h.id DESC
         LIMIT ?`
      )
      .all(limit) as Array<
      GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }
    >;
  }

  public getSettingsInfo(): AppSettingsInfo {
    const sampleRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM bank_guarantees WHERE is_sample = 1')
      .get() as { cnt: number };

    let dbSizeBytes = 0;
    try {
      dbSizeBytes = fs.statSync(this.dbPath).size;
    } catch {
      dbSizeBytes = 0;
    }

    const rawPatra = this.getSetting('patra_sankhya_prefix');
    const resolvedPatra =
      !rawPatra || rawPatra.toUpperCase() === 'AUTO'
        ? getCurrentFiscalYearNe(this.getReferenceDateAd())
        : rawPatra;

    return {
      pinEnabled: this.isPinEnabled(),
      usingDefaultPin: this.isUsingDefaultPin(),
      dbEncrypted: true,
      dbEncryptionCipher: 'AES-256-GCM',
      municipalityNameEn: this.getSetting('municipality_name_en'),
      municipalityNameNe: this.getSetting('municipality_name_ne'),
      officeAddressEn: this.getSetting('office_address_en'),
      officeAddressNe: this.getSetting('office_address_ne'),
      defaultOfficerName: this.getSetting('default_officer_name'),
      patraSankhyaPrefix: resolvedPatra,
      defaultChalaniPrefix: this.getSetting('default_chalani_prefix'),
      signatoryName: this.getSetting('signatory_name'),
      signatoryTitleNe: this.getSetting('signatory_title_ne'),
      signatoryTitleEn: this.getSetting('signatory_title_en'),
      officePhone: this.getSetting('office_phone'),
      officeEmail: this.getSetting('office_email'),
      officeWebsite: this.getSetting('office_website'),
      municipalityLogoDataUrl: this.getSetting('municipality_logo_data_url') || null,
      dbPath: this.dbPath,
      dbSizeBytes,
      lastBackupAt: this.getSetting('last_backup_at') || null,
      sampleCount: sampleRow.cnt,
      smsConfig: this.getSmsConfig(),
      license: this.getLicenseStatus(),
    };
  }

  public updateSettings(patch: AppSettingsPatch): AppSettingsInfo {
    const map: Array<[keyof AppSettingsPatch, string]> = [
      ['defaultOfficerName', 'default_officer_name'],
      ['patraSankhyaPrefix', 'patra_sankhya_prefix'],
      ['defaultChalaniPrefix', 'default_chalani_prefix'],
      ['signatoryName', 'signatory_name'],
      ['signatoryTitleNe', 'signatory_title_ne'],
      ['signatoryTitleEn', 'signatory_title_en'],
      ['officePhone', 'office_phone'],
      ['officeEmail', 'office_email'],
      ['officeWebsite', 'office_website'],
    ];

    for (const [prop, dbKey] of map) {
      const val = patch[prop];
      if (typeof val === 'string') {
        this.setSetting(dbKey, val.trim());
      }
    }

    if (patch.municipalityLogoDataUrl !== undefined) {
      this.setSetting('municipality_logo_data_url', patch.municipalityLogoDataUrl ?? '');
    }

    return this.getSettingsInfo();
  }

  // --- PIN Lock Security & Forgot PIN Master Recovery ---
  public isPinEnabled(): boolean {
    return this.getSetting('pin_enabled') === '1' && Boolean(this.getSetting('pin_hash'));
  }

  public isUsingDefaultPin(): boolean {
    return this.isPinEnabled() && this.getSetting('pin_using_default') === '1';
  }

  public verifyPin(pin: string): boolean {
    if (!this.isPinEnabled()) return true;
    const normalized = normalizePinInput(pin);
    const salt = this.getSetting('pin_salt');
    const storedHash = this.getSetting('pin_hash');
    if (!salt || !storedHash) return false;
    const computed = hashPin(normalized, salt);
    try {
      return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(storedHash, 'hex'));
    } catch {
      return false;
    }
  }

  public setPin(newPin: string, currentPin?: string): { ok: boolean; error?: string } {
    const normalizedNew = normalizePinInput(newPin);
    if (!normalizedNew || normalizedNew.length < 4 || normalizedNew.length > 32) {
      return { ok: false, error: 'PIN/Password must be between 4 and 32 characters.' };
    }
    if (this.isPinEnabled() && !this.verifyPin(currentPin ?? '')) {
      return { ok: false, error: 'Current PIN is incorrect.' };
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashed = hashPin(normalizedNew, salt);
    this.setSetting('pin_salt', salt);
    this.setSetting('pin_hash', hashed);
    this.setSetting('pin_enabled', '1');
    this.setSetting('pin_using_default', '0');
    this.setSetting('pin_initialized', '1');
    return { ok: true };
  }

  public disablePin(currentPin: string): { ok: boolean; error?: string } {
    if (!this.isPinEnabled()) return { ok: true };
    if (!this.verifyPin(currentPin)) {
      return { ok: false, error: 'Current PIN is incorrect.' };
    }
    this.setSetting('pin_enabled', '0');
    this.setSetting('pin_hash', '');
    this.setSetting('pin_salt', '');
    this.setSetting('pin_using_default', '0');
    this.setSetting('pin_initialized', '1');
    return { ok: true };
  }

  public verifySuperAdminCode(code: string): boolean {
    const normalizedCode = normalizePinInput(code);
    if (!normalizedCode) return false;
    const computed = hashPin(normalizedCode, MASTER_RECOVERY_SALT);
    try {
      return crypto.timingSafeEqual(
        Buffer.from(computed, 'hex'),
        Buffer.from(MASTER_RECOVERY_HASH, 'hex')
      );
    } catch {
      return false;
    }
  }

  public recoverPin(
    recoveryCode: string,
    newPin?: string
  ): { ok: boolean; error?: string; data?: { pinReset: boolean } } {
    if (!normalizePinInput(recoveryCode)) {
      return { ok: false, error: 'Please enter the recovery code.' };
    }
    if (!this.verifySuperAdminCode(recoveryCode)) {
      return {
        ok: false,
        error: 'गलत रिकभरी कोड। कृपया सही मास्टर कोड प्रविष्ट गर्नुहोस्। (Invalid recovery code.)',
      };
    }

    const trimmedNew = normalizePinInput(newPin ?? '');
    if (trimmedNew) {
      if (trimmedNew.length < 4 || trimmedNew.length > 32) {
        return { ok: false, error: 'New PIN must be between 4 and 32 characters.' };
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hashed = hashPin(trimmedNew, salt);
      this.setSetting('pin_salt', salt, false);
      this.setSetting('pin_hash', hashed, false);
      this.setSetting('pin_enabled', '1', false);
      this.setSetting('pin_using_default', '0', false);
      this.setSetting('pin_initialized', '1', false);
      this.persistEncrypted();
      return { ok: true, data: { pinReset: true } };
    }

    return { ok: true, data: { pinReset: false } };
  }

  // --- 30-Day Trial & Super Admin License Management ---
  public getLicenseStatus(): LicenseStatusInfo {
    const todayAd = this.getReferenceDateAd();
    const rawType = this.getSetting('license_type');
    const licenseType: LicenseType =
      rawType === 'LIFETIME' || rawType === 'LICENSED' ? rawType : 'TRIAL';
    const startDateAd = this.getSetting('license_start_ad') || todayAd;
    const rawExpiry = this.getSetting('license_expiry_ad') || '';
    const lastSeenAd = this.getSetting('license_last_seen_ad') || startDateAd;
    const storedSig = this.getSetting('license_sig') || '';
    const note = this.getSetting('license_note') || '';
    const updatedAt = this.getSetting('license_updated_at') || null;

    const expectedSig = signLicenseRecord(licenseType, startDateAd, rawExpiry, lastSeenAd);
    let sigValid = false;
    try {
      sigValid =
        Boolean(storedSig) &&
        storedSig.length === expectedSig.length &&
        crypto.timingSafeEqual(Buffer.from(storedSig, 'hex'), Buffer.from(expectedSig, 'hex'));
    } catch {
      sigValid = false;
    }

    // Detect system clock rollback (if Windows clock is set backward past lastSeenAd)
    let clockTampered = false;
    let effectiveTodayAd = todayAd;
    if (isValidAdDate(lastSeenAd) && daysBetweenAd(todayAd, lastSeenAd) > 0) {
      clockTampered = true;
      effectiveTodayAd = lastSeenAd;
    } else if (sigValid && isValidAdDate(lastSeenAd) && daysBetweenAd(lastSeenAd, todayAd) > 0) {
      // Advance high-water mark cleanly when system date moves forward
      const nextSig = signLicenseRecord(licenseType, startDateAd, rawExpiry, todayAd);
      this.setSetting('license_last_seen_ad', todayAd, false);
      this.setSetting('license_sig', nextSig, false);
      this.persistEncrypted();
    }

    if (licenseType === 'LIFETIME' && sigValid) {
      return {
        licenseType: 'LIFETIME',
        startDateAd,
        expiryDateAd: null,
        expiryDateBs: null,
        daysRemaining: null,
        isExpired: false,
        clockTampered: false,
        note,
        updatedAt,
      };
    }

    const expiryDateAd = isValidAdDate(rawExpiry) ? rawExpiry : addDaysAd(startDateAd, DEFAULT_TRIAL_DAYS);
    const daysRemaining = daysBetweenAd(effectiveTodayAd, expiryDateAd);
    const isExpired = !sigValid || daysRemaining < 0;

    return {
      licenseType,
      startDateAd,
      expiryDateAd,
      expiryDateBs: tryAdToBsString(expiryDateAd),
      daysRemaining,
      isExpired,
      clockTampered,
      note,
      updatedAt,
    };
  }

  public updateLicenseBySuperAdmin(
    payload: SuperAdminLicensePayload
  ): OperationResult<LicenseStatusInfo> {
    if (!this.verifySuperAdminCode(payload.superAdminCode)) {
      return {
        ok: false,
        error: 'गलत सुपर एडमिन कोड। कृपया सही सुपर एडमिन पासकोड प्रविष्ट गर्नुहोस्। (Invalid Super Admin code.)',
      };
    }

    const todayAd = this.getReferenceDateAd();
    const current = this.getLicenseStatus();
    const startAd = current.startDateAd || todayAd;
    const ts = nowIso();

    let nextType: LicenseType = 'LICENSED';
    let nextStartAd = startAd;
    let nextExpiryAd = '';
    let nextNote = payload.note?.trim() || '';

    if (payload.mode === 'lifetime') {
      nextType = 'LIFETIME';
      nextExpiryAd = '';
      nextNote = nextNote || 'स्थायी / आजीवन नगरपालिका इजाजतपत्र (Lifetime License)';
    } else if (payload.mode === 'reset_trial') {
      nextType = 'TRIAL';
      nextStartAd = todayAd;
      nextExpiryAd = addDaysAd(todayAd, DEFAULT_TRIAL_DAYS);
      nextNote = nextNote || '३०-दिने निःशुल्क परीक्षण संस्करण (30-Day Trial)';
    } else if (payload.mode === 'extend_days') {
      const days = Math.trunc(Number(payload.days));
      if (!Number.isFinite(days) || days < 1 || days > 3650) {
        return { ok: false, error: 'थप गरिने दिन १ देखि ३६५० बीच हुनुपर्छ। (Days must be 1–3650.)' };
      }
      // If active, add on top of remaining expiry; if expired, start fresh from today
      const baseAd =
        current.expiryDateAd &&
        !current.isExpired &&
        daysBetweenAd(todayAd, current.expiryDateAd) > 0
          ? current.expiryDateAd
          : todayAd;
      nextType = 'LICENSED';
      nextExpiryAd = addDaysAd(baseAd, days);
      nextNote = nextNote || `सुपर एडमिनद्वारा +${days} दिन थप (Extended by ${days} days)`;
    } else if (payload.mode === 'set_expiry_date') {
      const target = (payload.expiryDateAd ?? '').trim();
      if (!isValidAdDate(target)) {
        return { ok: false, error: 'मान्य मिति (YYYY-MM-DD) छान्नुहोस्।' };
      }
      if (daysBetweenAd(todayAd, target) < 0) {
        return { ok: false, error: 'म्याद सकिने मिति आजभन्दा पछाडिको हुनुपर्छ।' };
      }
      nextType = 'LICENSED';
      nextExpiryAd = target;
      nextNote = nextNote || `सुपर एडमिनद्वारा मिति ${target} सम्म मान्य`;
    } else {
      return { ok: false, error: 'Invalid license update mode.' };
    }

    const sig = signLicenseRecord(nextType, nextStartAd, nextExpiryAd, todayAd);
    this.setSetting('license_type', nextType, false);
    this.setSetting('license_start_ad', nextStartAd, false);
    this.setSetting('license_expiry_ad', nextExpiryAd, false);
    this.setSetting('license_last_seen_ad', todayAd, false);
    this.setSetting('license_note', nextNote, false);
    this.setSetting('license_updated_at', ts, false);
    this.setSetting('license_sig', sig, false);
    this.setSetting('license_initialized', '1', false);
    this.persistEncrypted();

    return { ok: true, data: this.getLicenseStatus() };
  }

  // --- Sample Seed Management ---
  public loadSampleData(): { inserted: number } {
    const existingSample = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM bank_guarantees WHERE is_sample = 1')
      .get() as { cnt: number };
    if (existingSample.cnt > 0) {
      return { inserted: 0 };
    }

    const todayAd = this.getReferenceDateAd();
    const records = buildSampleSeedRecords(todayAd);
    const ts = nowIso();

    const insertBg = this.db.prepare(
      `INSERT INTO bank_guarantees (
        fiscal_year, contract_id, project_name, ward_or_branch,
        contractor_name, proprietor_name, contact_phone, pan_vat,
        bg_type, bank_name, bank_branch, bg_number, amount_npr,
        issue_date_ad, expiry_date_ad, expiry_date_bs, expiry_bs_manual_override,
        claim_period_days, claim_deadline_ad, verification_status,
        physical_file_ref, status, apg_adjusted_npr, remaining_balance_npr,
        remarks, is_archived, is_sample, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, 0, 1, ?, ?
      )`
    );

    const tx = this.db.transaction(() => {
      let inserted = 0;
      for (const rec of records) {
        const info = insertBg.run(
          rec.fiscal_year,
          rec.contract_id,
          rec.project_name,
          rec.ward_or_branch,
          rec.contractor_name,
          rec.proprietor_name,
          rec.contact_phone,
          rec.pan_vat,
          rec.bg_type,
          rec.bank_name,
          rec.bank_branch,
          rec.bg_number,
          rec.amount_npr,
          rec.issue_date_ad,
          rec.expiry_date_ad,
          rec.expiry_date_bs,
          rec.expiry_bs_manual_override,
          rec.claim_period_days,
          rec.claim_deadline_ad,
          rec.verification_status,
          rec.physical_file_ref,
          rec.status,
          rec.apg_adjusted_npr,
          rec.remaining_balance_npr,
          rec.remarks,
          ts,
          ts
        );
        const id = Number(info.lastInsertRowid);
        this.insertHistory({
          guarantee_id: id,
          action_type: 'CREATE',
          new_expiry_ad: rec.expiry_date_ad,
          new_status: rec.status,
          amount_delta_npr: rec.amount_npr,
          reference_no: rec.physical_file_ref,
          reason: 'Sample municipal record loaded',
          performed_by: 'System Seed',
          created_at: ts,
        });
        if (rec.history_note) {
          this.insertHistory({
            guarantee_id: id,
            action_type: rec.history_note.action_type,
            amount_delta_npr: rec.history_note.amount_delta_npr ?? 0,
            new_expiry_ad: rec.expiry_date_ad,
            new_status: rec.status,
            reference_no: rec.history_note.reference_no,
            reason: rec.history_note.reason,
            performed_by: 'Accounts Officer',
            created_at: ts,
          });
        }
        inserted++;
      }
      return inserted;
    });

    const inserted = tx();
    this.syncExpiryStatuses(false);
    this.persistEncrypted();
    return { inserted };
  }

  public removeSampleData(): { removed: number } {
    const info = this.db.prepare('DELETE FROM bank_guarantees WHERE is_sample = 1').run();
    if (info.changes > 0) {
      this.persistEncrypted();
    }
    return { removed: info.changes };
  }

  // --- Bulk SMS API Configuration, Logs & Daily Automatic Alerts ---
  public getSmsConfig(): SmsConfig {
    const providerRaw = this.getSetting('sms_provider');
    const provider: SmsProvider =
      providerRaw === 'aakash' || providerRaw === 'custom' ? providerRaw : 'sparrow';
    const alertDaysNum = Number(this.getSetting('sms_alert_days')) || 30;
    return {
      enabled: this.getSetting('sms_enabled') === '1',
      provider,
      apiUrl: this.getSetting('sms_api_url') || SMS_PROVIDER_DEFAULTS[provider].apiUrl,
      apiToken: this.getSetting('sms_api_token'),
      senderId: this.getSetting('sms_sender_id'),
      recipientPhones: this.getSetting('sms_recipient_phones'),
      sendTime: this.getSetting('sms_send_time') || '10:00',
      alertDays: [7, 15, 30].includes(alertDaysNum) ? alertDaysNum : 30,
      includeContractors: this.getSetting('sms_include_contractors') === '1',
      customTokenParam: this.getSetting('sms_custom_token_param') || 'token',
      customFromParam: this.getSetting('sms_custom_from_param') || 'from',
      customToParam: this.getSetting('sms_custom_to_param') || 'to',
      customTextParam: this.getSetting('sms_custom_text_param') || 'text',
      lastAutoSentDate: this.getSetting('sms_last_auto_sent_date') || null,
      lastStatus: this.getSetting('sms_last_status') || null,
    };
  }

  public updateSmsConfig(patch: SmsConfigPatch): SmsConfig {
    if (typeof patch.enabled === 'boolean') {
      this.setSetting('sms_enabled', patch.enabled ? '1' : '0', false);
    }
    if (patch.provider === 'sparrow' || patch.provider === 'aakash' || patch.provider === 'custom') {
      this.setSetting('sms_provider', patch.provider, false);
    }
    if (typeof patch.apiUrl === 'string') {
      this.setSetting('sms_api_url', patch.apiUrl.trim(), false);
    }
    if (typeof patch.apiToken === 'string') {
      this.setSetting('sms_api_token', patch.apiToken.trim(), false);
    }
    if (typeof patch.senderId === 'string') {
      this.setSetting('sms_sender_id', patch.senderId.trim(), false);
    }
    if (typeof patch.recipientPhones === 'string') {
      this.setSetting('sms_recipient_phones', patch.recipientPhones.trim(), false);
    }
    if (typeof patch.sendTime === 'string' && /^\d{2}:\d{2}$/.test(patch.sendTime.trim())) {
      this.setSetting('sms_send_time', patch.sendTime.trim(), false);
    }
    if (typeof patch.alertDays === 'number' && [7, 15, 30].includes(patch.alertDays)) {
      this.setSetting('sms_alert_days', String(patch.alertDays), false);
    }
    if (typeof patch.includeContractors === 'boolean') {
      this.setSetting('sms_include_contractors', patch.includeContractors ? '1' : '0', false);
    }
    if (typeof patch.customTokenParam === 'string') {
      this.setSetting('sms_custom_token_param', patch.customTokenParam.trim() || 'token', false);
    }
    if (typeof patch.customFromParam === 'string') {
      this.setSetting('sms_custom_from_param', patch.customFromParam.trim(), false);
    }
    if (typeof patch.customToParam === 'string') {
      this.setSetting('sms_custom_to_param', patch.customToParam.trim() || 'to', false);
    }
    if (typeof patch.customTextParam === 'string') {
      this.setSetting('sms_custom_text_param', patch.customTextParam.trim() || 'text', false);
    }
    this.persistEncrypted();
    return this.getSmsConfig();
  }

  public getSmsLogs(limit = 30): SmsLogEntry[] {
    return this.db
      .prepare('SELECT * FROM sms_logs ORDER BY sent_at DESC, id DESC LIMIT ?')
      .all(Math.max(1, Math.min(200, limit))) as SmsLogEntry[];
  }

  private logSmsAttempt(entry: Omit<SmsLogEntry, 'id'>): void {
    this.db
      .prepare(
        `INSERT INTO sms_logs (
          sent_at, trigger_type, provider, recipients, message_text,
          status, response_detail, guarantee_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.sent_at,
        entry.trigger_type,
        entry.provider,
        entry.recipients,
        entry.message_text,
        entry.status,
        entry.response_detail.slice(0, 500),
        entry.guarantee_id
      );
    this.persistEncrypted();
  }

  public async sendTestSms(
    recipientOverride?: string
  ): Promise<OperationResult<{ recipients: string[]; detail: string }>> {
    const cfg = this.getSmsConfig();
    const targetRaw = recipientOverride?.trim() || cfg.recipientPhones;
    const todayBs = tryAdToBsString(this.getReferenceDateAd()) ?? this.getReferenceDateAd();
    const text = `Test SMS from Birendranagar Municipality BGMS (${todayBs} BS). Bulk SMS API is connected properly. - Nexora Digitech`;

    const res = await dispatchBulkSms(cfg, targetRaw, text);
    const ts = nowIso();
    this.logSmsAttempt({
      sent_at: ts,
      trigger_type: 'TEST',
      provider: cfg.provider,
      recipients: res.recipients.join(', ') || targetRaw,
      message_text: text,
      status: res.ok ? 'SENT' : 'FAILED',
      response_detail: res.ok ? res.responseText || 'OK' : res.error || 'Failed',
      guarantee_id: null,
    });
    this.setSetting(
      'sms_last_status',
      res.ok
        ? `Test SMS sent to ${res.recipients.length} number(s) at ${ts}`
        : `Test SMS failed: ${res.error || 'Unknown error'}`
    );

    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    return {
      ok: true,
      data: {
        recipients: res.recipients,
        detail: res.responseText || 'Sent',
      },
    };
  }

  public async sendDailyAlertSms(
    triggerType: 'AUTO_DAILY' | 'MANUAL_DAILY' = 'MANUAL_DAILY',
    now: Date = new Date()
  ): Promise<OperationResult<{ recipients: string[]; alertCount: number; contractorSent: number }>> {
    const cfg = this.getSmsConfig();
    const summary = this.getDashboardSummary();
    const { text, alertCount, urgentItems } = buildDailyAlertSms(summary, cfg.alertDays);

    if (alertCount === 0) {
      const msg = 'No expired, expiring, or pending verification guarantees today.';
      if (triggerType === 'AUTO_DAILY') {
        const { dateAd } = getNepalDateTime(now);
        this.setSetting('sms_last_auto_sent_date', dateAd, false);
        this.setSetting('sms_last_status', `Auto-check (${dateAd}): ${msg}`);
      }
      return { ok: true, data: { recipients: [], alertCount: 0, contractorSent: 0 } };
    }

    const res = await dispatchBulkSms(cfg, cfg.recipientPhones, text);
    const ts = nowIso();
    this.logSmsAttempt({
      sent_at: ts,
      trigger_type: triggerType,
      provider: cfg.provider,
      recipients: res.recipients.join(', ') || cfg.recipientPhones,
      message_text: text,
      status: res.ok ? 'SENT' : 'FAILED',
      response_detail: res.ok ? res.responseText || 'OK' : res.error || 'Failed',
      guarantee_id: null,
    });

    if (!res.ok) {
      this.setSetting(
        'sms_last_status',
        `${triggerType === 'AUTO_DAILY' ? 'Auto' : 'Manual'} SMS failed: ${res.error || 'Error'}`
      );
      return { ok: false, error: res.error };
    }

    let contractorSent = 0;
    if (cfg.includeContractors) {
      const urgentContractors = urgentItems.filter((g) => {
        const days = daysBetweenAd(summary.referenceDateAd, g.expiry_date_ad);
        return days <= 15 && normalizeNepalPhones(g.contact_phone).length > 0;
      });
      for (const g of urgentContractors) {
        const cText = buildContractorReminderSms(g, summary.referenceDateAd);
        const cRes = await dispatchBulkSms(cfg, g.contact_phone, cText);
        this.logSmsAttempt({
          sent_at: nowIso(),
          trigger_type: 'CONTRACTOR',
          provider: cfg.provider,
          recipients: cRes.recipients.join(', ') || g.contact_phone,
          message_text: cText,
          status: cRes.ok ? 'SENT' : 'FAILED',
          response_detail: cRes.ok ? cRes.responseText || 'OK' : cRes.error || 'Failed',
          guarantee_id: g.id,
        });
        if (cRes.ok) contractorSent++;
      }
    }

    const { dateAd } = getNepalDateTime(now);
    if (triggerType === 'AUTO_DAILY') {
      this.setSetting('sms_last_auto_sent_date', dateAd, false);
    }
    this.setSetting(
      'sms_last_status',
      `${triggerType === 'AUTO_DAILY' ? 'Auto-daily' : 'Manual'} SMS sent to ${res.recipients.length} official(s)${contractorSent > 0 ? ` + ${contractorSent} contractor(s)` : ''} (${alertCount} alerts)`
    );

    return {
      ok: true,
      data: {
        recipients: res.recipients,
        alertCount,
        contractorSent,
      },
    };
  }

  public async sendContractorSms(
    guaranteeId: number
  ): Promise<OperationResult<{ recipient: string; detail: string }>> {
    const g = this.getGuaranteeById(guaranteeId);
    if (!g) return { ok: false, error: 'Bank Guarantee not found.' };
    const phones = normalizeNepalPhones(g.contact_phone);
    if (phones.length === 0) {
      return {
        ok: false,
        error: 'यस निर्माण व्यवसायीको मान्य १०-अंकीय मोबाइल नम्बर दर्ता छैन।',
      };
    }

    const cfg = this.getSmsConfig();
    const text = buildContractorReminderSms(g, this.getReferenceDateAd());
    const res = await dispatchBulkSms(cfg, phones, text);
    const ts = nowIso();

    this.logSmsAttempt({
      sent_at: ts,
      trigger_type: 'CONTRACTOR',
      provider: cfg.provider,
      recipients: phones.join(', '),
      message_text: text,
      status: res.ok ? 'SENT' : 'FAILED',
      response_detail: res.ok ? res.responseText || 'OK' : res.error || 'Failed',
      guarantee_id: g.id,
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    return {
      ok: true,
      data: {
        recipient: phones[0],
        detail: res.responseText || 'Sent',
      },
    };
  }

  /**
   * Periodic check invoked by the background timer (every 60s).
   * Sends today's automatic SMS alert once Nepal time reaches `sms_send_time`,
   * automatically catching up if internet returns later in the day, without duplicates.
   */
  public async checkAndRunDailyAutoSms(now: Date = new Date()): Promise<boolean> {
    const cfg = this.getSmsConfig();
    if (!cfg.enabled || !cfg.apiToken.trim()) return false;
    if (normalizeNepalPhones(cfg.recipientPhones).length === 0) return false;

    const { dateAd, timeHm } = getNepalDateTime(now);
    if (cfg.lastAutoSentDate === dateAd) return false;
    if (timeHm < (cfg.sendTime || '10:00')) return false;

    const res = await this.sendDailyAlertSms('AUTO_DAILY', now);
    return res.ok;
  }

  // --- Safe AES-256-GCM Encrypted Backup & Verified Restore ---
  public async backupToFile(destinationPath: string): Promise<{ path: string; timestamp: string }> {
    const destDir = path.dirname(destinationPath);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    const ts = nowIso();
    this.setSetting('last_backup_at', ts, false);
    const plain = fs.readFileSync(this.sessionTempPath);
    const encrypted = encryptDatabaseBuffer(plain);
    writeFileAtomic(destinationPath, encrypted);
    this.persistEncrypted();
    return { path: destinationPath, timestamp: ts };
  }

  public static validateBackupFile(candidatePath: string): { valid: boolean; error?: string } {
    if (!fs.existsSync(candidatePath)) {
      return { valid: false, error: 'Selected backup file does not exist.' };
    }
    let testDb: Database.Database | null = null;
    const tmpCheckPath = path.join(
      os.tmpdir(),
      `.bgms_validate_${process.pid}_${crypto.randomBytes(8).toString('hex')}.tmp`
    );
    try {
      const raw = fs.readFileSync(candidatePath);
      let sqliteBuf: Buffer;
      if (isEncryptedVaultBuffer(raw)) {
        sqliteBuf = normalizeSqliteBufferForMemory(decryptDatabaseBuffer(raw));
      } else if (isPlaintextSqliteBuffer(raw)) {
        sqliteBuf = normalizeSqliteBufferForMemory(raw);
      } else {
        return {
          valid: false,
          error: 'Selected file is neither a valid BGMS encrypted database nor a SQLite 3 database.',
        };
      }

      fs.writeFileSync(tmpCheckPath, sqliteBuf, { mode: 0o600 });
      testDb = new Database(tmpCheckPath, { readonly: true });
      const tables = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as Array<{ name: string }>;
      const names = new Set(tables.map((t) => t.name));
      if (!names.has('bank_guarantees') || !names.has('guarantee_history')) {
        return {
          valid: false,
          error: 'Backup database is missing required bank_guarantees or guarantee_history tables.',
        };
      }
      return { valid: true };
    } catch (err) {
      return {
        valid: false,
        error: `Failed to verify backup file: ${err instanceof Error ? err.message : String(err)}`,
      };
    } finally {
      if (testDb && testDb.open) testDb.close();
      secureDeleteFile(tmpCheckPath);
    }
  }

  public async restoreFromFile(
    sourcePath: string
  ): Promise<{ restoredFrom: string; safetyBackup: string }> {
    const check = DatabaseService.validateBackupFile(sourcePath);
    if (!check.valid) {
      throw new Error(check.error || 'Invalid backup file.');
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safetyDir = path.join(path.dirname(this.dbPath), 'pre_restore_backups');
    fs.mkdirSync(safetyDir, { recursive: true });
    const safetyBackup = path.join(safetyDir, `birendranagar_bg_pre_restore_${stamp}.db`);

    // Create AES-256-GCM encrypted safety snapshot before touching active DB
    writeFileAtomic(safetyBackup, encryptDatabaseBuffer(fs.readFileSync(this.sessionTempPath)));

    const rawSource = fs.readFileSync(sourcePath);
    const plainRestored = normalizeSqliteBufferForMemory(
      isEncryptedVaultBuffer(rawSource) ? decryptDatabaseBuffer(rawSource) : rawSource
    );

    this.db.close();

    // Remove any legacy WAL/SHM sidecar files if present
    for (const suffix of ['-wal', '-shm']) {
      const sidecar = `${this.dbPath}${suffix}`;
      if (fs.existsSync(sidecar)) {
        fs.unlinkSync(sidecar);
      }
    }

    // Write restored database into private session file, verify schema, and immediately persist encrypted
    fs.writeFileSync(this.sessionTempPath, plainRestored, { mode: 0o600 });
    this.db = new Database(this.sessionTempPath);
    this.initializeSchema();
    this.ensureDefaultSettings();
    this.syncExpiryStatuses(false);
    this.persistEncrypted();

    return { restoredFrom: sourcePath, safetyBackup };
  }
}
