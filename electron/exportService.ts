import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import type { BankGuarantee, GuaranteeHistory } from '../src/types/guarantee';
import { escapeCsvCell } from '../src/utils/format';

export interface ExportMetadata {
  municipalityEn: string;
  municipalityNe: string;
  addressEn: string;
  generatedAtIso: string;
  filterSummary?: string;
}

const CSV_HEADERS = [
  'ID',
  'Fiscal Year',
  'Contract / IFB No.',
  'Project Name',
  'Ward / Branch',
  'Contractor Name',
  'Proprietor Name',
  'Contact Phone',
  'PAN / VAT',
  'BG Type',
  'Bank Name',
  'Bank Branch',
  'BG Number',
  'Amount (NPR)',
  'APG Adjusted (NPR)',
  'Remaining Balance (NPR)',
  'Issue Date (AD)',
  'Expiry Date (AD)',
  'Expiry Date (BS)',
  'Claim Period (Days)',
  'Claim Deadline (AD)',
  'Verification Status',
  'Status',
  'Physical File Ref (Hard Copy Location)',
  'Remarks',
];

export function buildCsvContent(guarantees: BankGuarantee[]): string {
  const rows = guarantees.map((g) =>
    [
      g.id,
      g.fiscal_year,
      g.contract_id,
      g.project_name,
      g.ward_or_branch,
      g.contractor_name,
      g.proprietor_name,
      g.contact_phone,
      g.pan_vat,
      g.bg_type,
      g.bank_name,
      g.bank_branch,
      g.bg_number,
      g.amount_npr.toFixed(2),
      g.apg_adjusted_npr.toFixed(2),
      g.remaining_balance_npr.toFixed(2),
      g.issue_date_ad,
      g.expiry_date_ad,
      g.expiry_date_bs,
      g.claim_period_days,
      g.claim_deadline_ad,
      g.verification_status,
      g.status,
      g.physical_file_ref,
      g.remarks.replace(/\r?\n/g, ' | '),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  // UTF-8 BOM ensures Microsoft Excel on Windows displays Nepali Devanagari cleanly.
  return `\uFEFF${CSV_HEADERS.map(escapeCsvCell).join(',')}\r\n${rows.join('\r\n')}\r\n`;
}

export function exportToCsvFile(guarantees: BankGuarantee[], destinationPath: string): { path: string; count: number } {
  const dir = path.dirname(destinationPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const csv = buildCsvContent(guarantees);
  fs.writeFileSync(destinationPath, csv, 'utf8');
  return { path: destinationPath, count: guarantees.length };
}

export async function exportToExcelFile(
  guarantees: BankGuarantee[],
  history: Array<GuaranteeHistory & { contract_id: string; bg_number: string; contractor_name: string }>,
  destinationPath: string,
  meta: ExportMetadata
): Promise<{ path: string; count: number }> {
  const dir = path.dirname(destinationPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = meta.municipalityEn;
  workbook.created = new Date(meta.generatedAtIso);

  // --- Sheet 1: Bank Guarantees Register ---
  const sheet = workbook.addWorksheet('Bank Guarantees Register', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });

  sheet.mergeCells('A1:U1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `${meta.municipalityNe} | ${meta.municipalityEn} — Bank Guarantee Register`;
  titleCell.font = { name: 'Noto Sans Devanagari', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 30;

  sheet.mergeCells('A2:U2');
  const subCell = sheet.getCell('A2');
  subCell.value = `${meta.addressEn}  |  Generated: ${meta.generatedAtIso.slice(0, 19).replace('T', ' ')} UTC  |  Records: ${guarantees.length}${meta.filterSummary ? `  |  Filter: ${meta.filterSummary}` : ''}`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 20;

  sheet.mergeCells('A3:U3');
  const noteCell = sheet.getCell('A3');
  noteCell.value = 'Note: Original hard-copy Bank Guarantees are physically filed in the Municipal Accounts Vault. Use the Physical File Ref column to locate hard copies.';
  noteCell.font = { name: 'Calibri', size: 9, color: { argb: 'FF991B1B' } };
  noteCell.alignment = { horizontal: 'left', vertical: 'middle' };
  sheet.getRow(3).height = 18;

  const headers = [
    'S.N.',
    'Fiscal Year',
    'Contract / IFB No.',
    'Project Name',
    'Ward / Branch',
    'Contractor Name',
    'Proprietor & Phone',
    'PAN / VAT',
    'BG Type',
    'Bank & Branch',
    'BG Number',
    'Amount (NPR)',
    'APG Adjusted (NPR)',
    'Remaining Balance (NPR)',
    'Issue Date (AD)',
    'Expiry Date (AD)',
    'Expiry Date (BS)',
    'Claim Deadline (AD)',
    'Verification',
    'Status',
    'Physical File Ref (Hard Copy)',
  ];

  const headerRow = sheet.getRow(5);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2942' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  let totalAmount = 0;
  let totalApgAdjusted = 0;
  let totalRemaining = 0;

  guarantees.forEach((g, idx) => {
    totalAmount += g.amount_npr;
    totalApgAdjusted += g.apg_adjusted_npr;
    totalRemaining += g.remaining_balance_npr;

    const row = sheet.addRow([
      idx + 1,
      g.fiscal_year,
      g.contract_id,
      g.project_name,
      g.ward_or_branch,
      g.contractor_name,
      [g.proprietor_name, g.contact_phone].filter(Boolean).join(' / '),
      g.pan_vat,
      g.bg_type,
      [g.bank_name, g.bank_branch].filter(Boolean).join(', '),
      g.bg_number,
      g.amount_npr,
      g.apg_adjusted_npr,
      g.remaining_balance_npr,
      g.issue_date_ad,
      g.expiry_date_ad,
      g.expiry_date_bs,
      g.claim_deadline_ad,
      g.verification_status,
      g.status,
      g.physical_file_ref,
    ]);

    row.font = { name: 'Noto Sans Devanagari', size: 10 };
    row.alignment = { vertical: 'middle', wrapText: true };
    row.getCell(12).numFmt = '#,##0.00';
    row.getCell(13).numFmt = '#,##0.00';
    row.getCell(14).numFmt = '#,##0.00';

    // Highlight Physical File Ref cell subtly
    row.getCell(21).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
    row.getCell(21).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF713F12' } };

    // Status color indicator
    const statusCell = row.getCell(20);
    if (g.status === 'Expired' || g.status === 'Claimed') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      statusCell.font = { bold: true, color: { argb: 'FF991B1B' } };
    } else if (g.status === 'Expiring Soon') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEDD5' } };
      statusCell.font = { bold: true, color: { argb: 'FF9A3412' } };
    } else if (g.status === 'Active' || g.status === 'Renewed') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      statusCell.font = { bold: true, color: { argb: 'FF166534' } };
    }
  });

  // Totals row
  const totalsRow = sheet.addRow([
    '',
    'TOTAL',
    `${guarantees.length} Guarantees`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    totalAmount,
    totalApgAdjusted,
    totalRemaining,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  totalsRow.font = { name: 'Calibri', size: 10, bold: true };
  totalsRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  totalsRow.getCell(12).numFmt = '#,##0.00';
  totalsRow.getCell(13).numFmt = '#,##0.00';
  totalsRow.getCell(14).numFmt = '#,##0.00';

  const colWidths = [6, 11, 24, 38, 15, 30, 26, 13, 18, 30, 24, 16, 16, 18, 13, 13, 13, 15, 19, 16, 34];
  colWidths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  // --- Sheet 2: Summary by Type & Ward ---
  const summarySheet = workbook.addWorksheet('Summary by Type & Ward');
  summarySheet.addRow(['Summary by BG Type']);
  summarySheet.getRow(1).font = { size: 12, bold: true, color: { argb: 'FF1E3A5F' } };
  summarySheet.addRow(['BG Type', 'Count', 'Total Amount (NPR)', 'Remaining Balance (NPR)']);
  summarySheet.getRow(2).font = { bold: true };

  const byType = new Map<string, { count: number; total: number; rem: number }>();
  const byWard = new Map<string, { count: number; total: number; rem: number }>();

  for (const g of guarantees) {
    const t = byType.get(g.bg_type) ?? { count: 0, total: 0, rem: 0 };
    t.count++;
    t.total += g.amount_npr;
    t.rem += g.remaining_balance_npr;
    byType.set(g.bg_type, t);

    const w = byWard.get(g.ward_or_branch) ?? { count: 0, total: 0, rem: 0 };
    w.count++;
    w.total += g.amount_npr;
    w.rem += g.remaining_balance_npr;
    byWard.set(g.ward_or_branch, w);
  }

  for (const [k, v] of byType.entries()) {
    const r = summarySheet.addRow([k, v.count, v.total, v.rem]);
    r.getCell(3).numFmt = '#,##0.00';
    r.getCell(4).numFmt = '#,##0.00';
  }

  summarySheet.addRow([]);
  const wardHeaderTitle = summarySheet.addRow(['Summary by Ward / Branch']);
  wardHeaderTitle.font = { size: 12, bold: true, color: { argb: 'FF1E3A5F' } };
  const wardHeader = summarySheet.addRow(['Ward / Branch', 'Count', 'Total Amount (NPR)', 'Remaining Balance (NPR)']);
  wardHeader.font = { bold: true };

  for (const [k, v] of byWard.entries()) {
    const r = summarySheet.addRow([k, v.count, v.total, v.rem]);
    r.getCell(3).numFmt = '#,##0.00';
    r.getCell(4).numFmt = '#,##0.00';
  }
  summarySheet.getColumn(1).width = 24;
  summarySheet.getColumn(2).width = 12;
  summarySheet.getColumn(3).width = 22;
  summarySheet.getColumn(4).width = 24;

  // --- Sheet 3: Audit History ---
  const historySheet = workbook.addWorksheet('Audit History');
  historySheet.addRow([
    'Timestamp (UTC)',
    'Contract ID',
    'BG Number',
    'Contractor',
    'Action',
    'Amount Delta (NPR)',
    'Prev Status',
    'New Status',
    'Reference / Chalani / Darta',
    'Reason',
    'Officer',
  ]);
  historySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  historySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };

  for (const h of history) {
    const r = historySheet.addRow([
      h.created_at,
      h.contract_id,
      h.bg_number,
      h.contractor_name,
      h.action_type,
      h.amount_delta_npr,
      h.previous_status ?? '',
      h.new_status ?? '',
      h.reference_no,
      h.reason,
      h.performed_by,
    ]);
    r.getCell(6).numFmt = '#,##0.00';
  }
  [22, 24, 24, 28, 20, 18, 16, 16, 26, 42, 20].forEach((w, i) => {
    historySheet.getColumn(i + 1).width = w;
  });

  await workbook.xlsx.writeFile(destinationPath);
  return { path: destinationPath, count: guarantees.length };
}
