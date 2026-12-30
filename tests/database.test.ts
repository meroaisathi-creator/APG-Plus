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

    // Backup & Restore round-trip
    svc.loadSampleData();
    const backupPath = path.join(tmpDir, 'usb_backup_birendranagar.db');
    await svc.backupToFile(backupPath);
    expect(fs.existsSync(backupPath)).toBe(true);

    svc.removeSampleData();
    expect(svc.listGuarantees()).toHaveLength(0);

    const restored = await svc.restoreFromFile(backupPath);
    expect(fs.existsSync(restored.safetyBackup)).toBe(true);
    expect(svc.listGuarantees()).toHaveLength(24);
  });
});
