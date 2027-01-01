import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService } from '../electron/db';

describe('SQLite DatabaseService (birendranagar_bg.db)', () => {
  let tmpDir: string;
  let dbPath: string;
  let svc: DatabaseService;
  const FIXED_TODAY = '2026-12-29';

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'birendranagar-bg-test-'));
    dbPath = path.join(tmpDir, 'birendranagar_bg.db');
    svc = new DatabaseService(dbPath, {
      autoSeedOnFirstRun: false,
      referenceDateProvider: () => FIXED_TODAY,
    });
  });

  afterEach(() => {
    svc.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates a guarantee, computes claim_deadline_ad & BS date, and logs CREATE history', () => {
    const created = svc.createGuarantee({
      fiscal_year: '2083/84',
      contract_id: 'BM/SUR/NCB/W-01/083-84',
      project_name: 'Ward 1 Road Blacktopping',
      ward_or_branch: 'Ward 1',
      contractor_name: 'Surkhet Builders Pvt. Ltd.',
      proprietor_name: 'Ram Bahadur Shahi',
      contact_phone: '9858012345',
      pan_vat: '601234567',
      bg_type: 'APG',
      bank_name: 'Rastriya Banijya Bank Ltd.',
      bank_branch: 'Birendranagar',
      bg_number: 'RBB/SKT/APG/001',
      amount_npr: 5000000,
      issue_date_ad: '2026-10-01',
      expiry_date_ad: '2027-06-30',
      expiry_date_bs: '',
      claim_period_days: 30,
      physical_file_ref: 'Cabinet 2, File 14, Darta 223',
      remarks: 'Initial mobilization APG',
    });

    expect(created.id).toBeGreaterThan(0);
    expect(created.claim_deadline_ad).toBe('2027-07-30');
    expect(created.expiry_date_bs).toBe('2084-03-16');
    expect(created.remaining_balance_npr).toBe(5000000);
    expect(created.status).toBe('Active');
    expect(created.verification_status).toBe('Pending Verification');

    const detail = svc.getGuaranteeWithHistory(created.id);
    expect(detail?.history.length).toBe(1);
    expect(detail?.history[0].action_type).toBe('CREATE');
  });

  it('rejects guarantees missing mandatory physical_file_ref', () => {
    expect(() =>
      svc.createGuarantee({
        fiscal_year: '2083/84',
        contract_id: 'BM/TEST/01',
        project_name: 'Test Project',
        ward_or_branch: 'Ward 2',
        contractor_name: 'Test Contractor',
        bg_type: 'PB',
        bank_name: 'Nabil Bank Ltd.',
        bg_number: 'NABIL/001',
        amount_npr: 1000000,
        issue_date_ad: '2026-10-01',
        expiry_date_ad: '2027-04-01',
        expiry_date_bs: '2083-12-18',
        claim_period_days: 30,
        physical_file_ref: '   ',
      })
    ).toThrow(/physical file reference/i);
  });

  it('handles APG partial adjustments, renewals, verification, release, claim, and soft-archive audit trail', () => {
    const bg = svc.createGuarantee({
      fiscal_year: '2083/84',
      contract_id: 'BM/SUR/NCB/W-07/083-84',
      project_name: 'Itram Drainage',
      ward_or_branch: 'Ward 7',
      contractor_name: 'Karnali Builders',
      bg_type: 'APG',
      bank_name: 'Nepal Bank Ltd.',
      bg_number: 'NBL/APG/099',
      amount_npr: 4000000,
      issue_date_ad: '2026-08-01',
      expiry_date_ad: '2027-01-10', // 12 days from FIXED_TODAY => Expiring Soon
      expiry_date_bs: '2083-09-26',
      claim_period_days: 30,
      physical_file_ref: 'Cabinet 1, File 7, Darta 105',
    });

    expect(bg.status).toBe('Expiring Soon');

    // Verify
    const verified = svc.updateVerification({
      id: bg.id,
      verification_status: 'Verified',
      reference_no: 'Bank Letter 99',
      reason: 'Confirmed by branch manager',
    });
    expect(verified.verification_status).toBe('Verified');

    // Renew expiry
    const renewed = svc.renewGuarantee({
      id: bg.id,
      new_expiry_date_ad: '2027-07-10',
      new_expiry_date_bs: '2084-03-26',
      reference_no: 'Amend-01',
      reason: 'Time extension approved',
    });
    expect(renewed.status).toBe('Renewed');
    expect(renewed.claim_deadline_ad).toBe('2027-08-09');

    // Partial APG adjustment
    const adjusted = svc.adjustApg({
      id: bg.id,
      adjustment_amount_npr: 1500000,
      reference_no: 'IPC-01',
      reason: 'Recovered from 1st running bill',
    });
    expect(adjusted.apg_adjusted_npr).toBe(1500000);
    expect(adjusted.remaining_balance_npr).toBe(2500000);
    expect(adjusted.status).toBe('Partial Released');

    // Reject over-adjustment
    expect(() =>
      svc.adjustApg({
        id: bg.id,
        adjustment_amount_npr: 3000000,
        reference_no: 'IPC-02',
        reason: 'Over adjustment',
      })
    ).toThrow(/exceeds remaining balance/i);

    // Release
    const released = svc.markReleased({
      id: bg.id,
      reference_no: 'Chalani 332',
      reason: 'Full APG recovered and BG released',
    });
    expect(released.status).toBe('Released');
    expect(released.remaining_balance_npr).toBe(0);

    // Soft-archive & restore
    const archived = svc.archiveGuarantee({
      id: bg.id,
      reference_no: 'Audit-01',
      reason: 'FY close archive',
    });
    expect(archived.is_archived).toBe(1);
    expect(svc.listGuarantees()).toHaveLength(0);
    expect(svc.listGuarantees({ include_archived: true })).toHaveLength(1);

    const restored = svc.restoreGuarantee({
      id: bg.id,
      reference_no: 'Audit-02',
      reason: 'Reopened for audit verification',
    });
    expect(restored.is_archived).toBe(0);

    const detail = svc.getGuaranteeWithHistory(bg.id)!;
    expect(detail.history.map((h) => h.action_type)).toEqual([
      'RESTORE',
      'ARCHIVE',
      'RELEASE',
      'APG_ADJUSTMENT',
      'RENEWAL',
      'VERIFICATION_CHANGE',
      'CREATE',
    ]);
  });

  it('loads and cleanly removes sample seed data covering Wards 1-16 without touching real entries', () => {
    svc.createGuarantee({
      fiscal_year: '2083/84',
      contract_id: 'REAL/001',
      project_name: 'Real Municipal Project',
      ward_or_branch: 'Ward 1',
      contractor_name: 'Real Contractor',
      bg_type: 'PB',
      bank_name: 'Nabil Bank Ltd.',
      bg_number: 'REAL-BG-01',
      amount_npr: 1000000,
      issue_date_ad: '2026-10-01',
      expiry_date_ad: '2027-06-01',
      expiry_date_bs: '2084-02-18',
      claim_period_days: 30,
      physical_file_ref: 'Cabinet 9, File 1, Darta 1',
    });

    const loaded = svc.loadSampleData();
    expect(loaded.inserted).toBe(24);

    const dash = svc.getDashboardSummary();
    expect(dash.alerts.expired.length).toBeGreaterThan(0);
    expect(dash.alerts.expiring7.length).toBeGreaterThan(0);
    expect(dash.alerts.expiring15.length).toBeGreaterThan(0);
    expect(dash.alerts.expiring30.length).toBeGreaterThan(0);
    expect(dash.alerts.pendingVerification.length).toBeGreaterThan(0);
    expect(dash.activeApgBalanceNpr).toBeGreaterThan(0);

    // Check Wards 1-16 are represented
    const allRows = svc.listGuarantees();
    for (let w = 1; w <= 16; w++) {
      expect(allRows.some((r) => r.ward_or_branch === `Ward ${w}`)).toBe(true);
    }

    const removed = svc.removeSampleData();
    expect(removed.removed).toBe(24);
    expect(svc.listGuarantees()).toHaveLength(1);
    expect(svc.listGuarantees()[0].contract_id).toBe('REAL/001');
  });

  it('supports default login PIN, salted PIN updates, Forgot PIN recovery (English & Nepali digits), and backup & restore', async () => {
    // Upfront Login Screen is enabled out-of-the-box with default PIN 1234
    expect(svc.isPinEnabled()).toBe(true);
    expect(svc.isUsingDefaultPin()).toBe(true);
    expect(svc.verifyPin('1234')).toBe(true);
    expect(svc.verifyPin('१२३४')).toBe(true);
    expect(svc.verifyPin('9999')).toBe(false);

    // Changing PIN requires current PIN and clears default-PIN notice
    expect(svc.setPin('123', '1234').ok).toBe(false); // too short
    expect(svc.setPin('2083', '0000').ok).toBe(false); // wrong current PIN
    expect(svc.setPin('2083', '1234').ok).toBe(true);
    expect(svc.isUsingDefaultPin()).toBe(false);
    expect(svc.verifyPin('1234')).toBe(false);
    expect(svc.verifyPin('2083')).toBe(true);
    expect(svc.verifyPin('२०८३')).toBe(true);

    // Forgot PIN master recovery works with both English and Nepali digits
    expect(svc.recoverPin('1111111111').ok).toBe(false);
    const directUnlock = svc.recoverPin('९७१५४६५२६५');
    expect(directUnlock.ok).toBe(true);
    expect(directUnlock.data?.pinReset).toBe(false);
    expect(svc.verifyPin('2083')).toBe(true);

    const resetViaMaster = svc.recoverPin('9715465265', '5678');
    expect(resetViaMaster.ok).toBe(true);
    expect(resetViaMaster.data?.pinReset).toBe(true);
    expect(svc.verifyPin('2083')).toBe(false);
    expect(svc.verifyPin('5678')).toBe(true);

    // Admin can still disable PIN lock if desired
    expect(svc.disablePin('0000').ok).toBe(false);
    expect(svc.disablePin('5678').ok).toBe(true);
    expect(svc.isPinEnabled()).toBe(false);

    // Backup & Restore round-trip (verifying both active DB and USB backup are AES-256-GCM encrypted)
    svc.loadSampleData();
    const activeBytes = fs.readFileSync(svc.dbPath);
    expect(activeBytes.subarray(0, 8).toString('ascii')).toBe('BGMSENC1');
    expect(activeBytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    expect(activeBytes.includes(Buffer.from('Bulbule'))).toBe(false);

    const backupPath = path.join(tmpDir, 'usb_backup_birendranagar.db');
    await svc.backupToFile(backupPath);
    expect(fs.existsSync(backupPath)).toBe(true);
    const backupBytes = fs.readFileSync(backupPath);
    expect(backupBytes.subarray(0, 8).toString('ascii')).toBe('BGMSENC1');
    expect(backupBytes.includes(Buffer.from('SQLite format 3'))).toBe(false);

    // Tampering with encrypted backup fails GCM authentication cleanly
    const tamperedPath = path.join(tmpDir, 'tampered_backup.db');
    const tampered = Buffer.from(backupBytes);
    tampered[tampered.length - 10] ^= 0xff;
    fs.writeFileSync(tamperedPath, tampered);
    expect(DatabaseService.validateBackupFile(tamperedPath).valid).toBe(false);

    svc.removeSampleData();
    expect(svc.listGuarantees()).toHaveLength(0);

    const restored = await svc.restoreFromFile(backupPath);
    expect(fs.existsSync(restored.safetyBackup)).toBe(true);
    expect(svc.listGuarantees()).toHaveLength(24);
  });

  it('persists Bulk SMS API settings securely inside the encrypted database across restarts', () => {
    const updated = svc.updateSmsConfig({
      enabled: true,
      provider: 'aakash',
      apiUrl: 'https://sms.aakashsms.com/sms/v3/send/',
      apiToken: 'super-secret-sms-token',
      recipientPhones: '9858012345, ९८४८०५४३२१',
      sendTime: '09:30',
      alertDays: 15,
      includeContractors: true,
    });
    expect(updated.enabled).toBe(true);
    expect(updated.provider).toBe('aakash');
    expect(updated.sendTime).toBe('09:30');

    // Secret SMS API token must NOT appear in plaintext inside the encrypted DB file on disk
    const rawOnDisk = fs.readFileSync(svc.dbPath);
    expect(rawOnDisk.includes(Buffer.from('super-secret-sms-token'))).toBe(false);

    // Reopening from encrypted disk preserves all SMS config cleanly
    svc.close();
    const reopened = new DatabaseService(svc.dbPath, {
      autoSeedOnFirstRun: false,
      referenceDateProvider: () => '2026-12-29',
    });
    try {
      const cfg = reopened.getSmsConfig();
      expect(cfg.enabled).toBe(true);
      expect(cfg.provider).toBe('aakash');
      expect(cfg.apiToken).toBe('super-secret-sms-token');
      expect(cfg.recipientPhones).toBe('9858012345, ९८४८०५४३२१');
      expect(cfg.alertDays).toBe(15);
      expect(cfg.includeContractors).toBe(true);
    } finally {
      reopened.close();
    }
  });

  it('transparently migrates a legacy WAL-mode plaintext SQLite file to AES-256-GCM encrypted storage', () => {
    const legacyPath = path.join(tmpDir, 'legacy_wal.db');
    const Database = require('better-sqlite3');
    const rawDb = new Database(legacyPath);
    rawDb.pragma('journal_mode = WAL');
    rawDb.exec(`
      CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO app_settings (key, value, updated_at) VALUES ('default_officer_name', 'Legacy Officer', '2026-01-01T00:00:00Z');
    `);
    rawDb.close();

    // Opening via DatabaseService must migrate cleanly without SQLITE_CANTOPEN
    const migrated = new DatabaseService(legacyPath, {
      autoSeedOnFirstRun: false,
      referenceDateProvider: () => '2026-12-29',
    });
    try {
      expect(migrated.getSetting('default_officer_name')).toBe('Legacy Officer');
      const onDisk = fs.readFileSync(legacyPath);
      expect(onDisk.subarray(0, 8).toString('ascii')).toBe('BGMSENC1');
      expect(onDisk.includes(Buffer.from('Legacy Officer'))).toBe(false);
    } finally {
      migrated.close();
    }
  });

  it('enforces a 30-day trial with clock-rollback protection and allows Super Admin (9715465265) to extend or activate lifetime', () => {
    let mockToday = '2026-12-29';
    const trialPath = path.join(tmpDir, 'trial_license.db');
    const trialDb = new DatabaseService(trialPath, {
      autoSeedOnFirstRun: false,
      referenceDateProvider: () => mockToday,
    });

    try {
      // 1. Fresh install starts a 30-day trial
      const initial = trialDb.getLicenseStatus();
      expect(initial.licenseType).toBe('TRIAL');
      expect(initial.startDateAd).toBe('2026-12-29');
      expect(initial.expiryDateAd).toBe('2027-01-28');
      expect(initial.daysRemaining).toBe(30);
      expect(initial.isExpired).toBe(false);
      expect(initial.clockTampered).toBe(false);

      // 2. Day 31 -> trial expires
      mockToday = '2027-01-29';
      const expired = trialDb.getLicenseStatus();
      expect(expired.isExpired).toBe(true);
      expect(expired.daysRemaining).toBe(-1);

      // 3. Rolling system clock backward cannot bypass expiry
      mockToday = '2027-01-05';
      const rolledBack = trialDb.getLicenseStatus();
      expect(rolledBack.clockTampered).toBe(true);
      expect(rolledBack.isExpired).toBe(true);

      // Restore date to day 31
      mockToday = '2027-01-29';

      // 4. Wrong Super Admin code is rejected
      expect(trialDb.verifySuperAdminCode('1234567890')).toBe(false);
      const denied = trialDb.updateLicenseBySuperAdmin({
        superAdminCode: '0000000000',
        mode: 'extend_days',
        days: 30,
      });
      expect(denied.ok).toBe(false);

      // 5. Valid Super Admin code (Nepali digits) extends expired trial by +30 days
      expect(trialDb.verifySuperAdminCode('९७१५४६५२६५')).toBe(true);
      const ext30 = trialDb.updateLicenseBySuperAdmin({
        superAdminCode: '९७१५४६५२६५',
        mode: 'extend_days',
        days: 30,
        note: 'थप १ महिना नवीकरण',
      });
      expect(ext30.ok).toBe(true);
      expect(ext30.data?.licenseType).toBe('LICENSED');
      expect(ext30.data?.isExpired).toBe(false);
      expect(ext30.data?.daysRemaining).toBe(30);
      expect(ext30.data?.expiryDateAd).toBe('2027-02-28');

      // 6. Extending an already-active license adds on top of current expiry
      const ext365 = trialDb.updateLicenseBySuperAdmin({
        superAdminCode: '9715465265',
        mode: 'extend_days',
        days: 365,
      });
      expect(ext365.ok).toBe(true);
      expect(ext365.data?.daysRemaining).toBe(395);

      // 7. Lifetime license activation
      const life = trialDb.updateLicenseBySuperAdmin({
        superAdminCode: '9715465265',
        mode: 'lifetime',
        note: 'वीरेन्द्रनगर नगरपालिका स्थायी इजाजतपत्र',
      });
      expect(life.ok).toBe(true);
      expect(life.data?.licenseType).toBe('LIFETIME');
      expect(life.data?.isExpired).toBe(false);
      expect(life.data?.expiryDateAd).toBeNull();
    } finally {
      trialDb.close();
    }

    // 8. Reopening from encrypted disk preserves Lifetime license cleanly
    const reopened = new DatabaseService(trialPath, {
      autoSeedOnFirstRun: false,
      referenceDateProvider: () => '2035-06-15',
    });
    try {
      const persisted = reopened.getLicenseStatus();
      expect(persisted.licenseType).toBe('LIFETIME');
      expect(persisted.isExpired).toBe(false);
      expect(persisted.note).toBe('वीरेन्द्रनगर नगरपालिका स्थायी इजाजतपत्र');

      // 9. Super Admin can also reset back to a 30-day trial
      const reset = reopened.updateLicenseBySuperAdmin({
        superAdminCode: '9715465265',
        mode: 'reset_trial',
      });
      expect(reset.ok).toBe(true);
      expect(reset.data?.licenseType).toBe('TRIAL');
      expect(reset.data?.daysRemaining).toBe(30);
      expect(reset.data?.isExpired).toBe(false);
    } finally {
      reopened.close();
    }
  });
});
