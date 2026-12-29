import ExcelJS from 'exceljs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService } from '../electron/db';
import { exportToCsvFile, exportToExcelFile } from '../electron/exportService';

describe('Excel (.xlsx) and UTF-8 CSV Export Service', () => {
  let tmpDir: string;
  let svc: DatabaseService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'birendranagar-export-test-'));
    svc = new DatabaseService(path.join(tmpDir, 'birendranagar_bg.db'), {
      autoSeedOnFirstRun: true,
      referenceDateProvider: () => '2026-12-29',
    });
  });

  afterEach(() => {
    svc.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('exports a formatted multi-sheet Excel workbook with Nepali Unicode header and totals', async () => {
    const rows = svc.listGuarantees();
    const history = svc.getRecentHistory(100);
    const outPath = path.join(tmpDir, 'register.xlsx');

    const result = await exportToExcelFile(rows, history, outPath, {
      municipalityEn: 'Birendranagar Municipality',
      municipalityNe: 'वीरेन्द्रनगर नगरपालिका',
      addressEn: 'Surkhet, Karnali Province, Nepal',
      generatedAtIso: '2026-12-29T10:00:00.000Z',
    });

    expect(result.count).toBe(rows.length);
    expect(fs.existsSync(outPath)).toBe(true);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(outPath);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Bank Guarantees Register',
      'Summary by Type & Ward',
      'Audit History',
    ]);

    const mainSheet = wb.getWorksheet('Bank Guarantees Register')!;
    expect(String(mainSheet.getCell('A1').value)).toContain('वीरेन्द्रनगर नगरपालिका');
    // 5 header rows + data rows + 1 total row
    expect(mainSheet.rowCount).toBe(5 + rows.length + 1);
  });

  it('exports UTF-8 BOM CSV cleanly preserving Devanagari and Physical File Ref', () => {
    svc.createGuarantee({
      fiscal_year: '2083/84',
      contract_id: 'BM/NE/01',
      project_name: 'वीरेन्द्रनगर खानेपानी आयोजना',
      ward_or_branch: 'Ward 6',
      contractor_name: 'सुर्खेत निर्माण सेवा',
      bg_type: 'PB',
      bank_name: 'Rastriya Banijya Bank Ltd.',
      bg_number: 'RBB/NE/01',
      amount_npr: 1500000,
      issue_date_ad: '2026-10-01',
      expiry_date_ad: '2027-05-01',
      expiry_date_bs: '2084-01-18',
      claim_period_days: 30,
      physical_file_ref: 'Cabinet 2, File 14, Darta 223',
    });

    const outPath = path.join(tmpDir, 'register.csv');
    const rows = svc.listGuarantees();
    exportToCsvFile(rows, outPath);

    const raw = fs.readFileSync(outPath, 'utf8');
    expect(raw.startsWith('\uFEFF')).toBe(true);
    expect(raw).toContain('वीरेन्द्रनगर खानेपानी आयोजना');
    expect(raw).toContain('Cabinet 2, File 14, Darta 223');
  });
});
