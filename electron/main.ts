import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseService } from './db';
import { exportToCsvFile, exportToExcelFile } from './exportService';
import type {
  ApgAdjustmentPayload,
  AppSettingsPatch,
  GuaranteeFilters,
  GuaranteeInput,
  RenewPayload,
  SmsConfigPatch,
  StatusTransitionPayload,
  SuperAdminLicensePayload,
  VerificationPayload,
} from '../src/types/guarantee';

let mainWindow: BrowserWindow | null = null;
let dbService: DatabaseService;
let smsSchedulerTimer: NodeJS.Timeout | null = null;

function getDatabasePath(): string {
  if (process.env.BG_TRACKER_DB_PATH) {
    return path.resolve(process.env.BG_TRACKER_DB_PATH);
  }
  return path.join(app.getPath('userData'), 'birendranagar_bg.db');
}

function timestampForFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function createWindow(): void {
  Menu.setApplicationMenu(null);

  const windowIconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
  const icon = fs.existsSync(windowIconPath) ? windowIconPath : undefined;

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    title: 'Bank Guarantee Management System — Birendranagar Municipality',
    backgroundColor: '#f4f6f9',
    icon,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.removeMenu();
  mainWindow.setMenuBarVisibility(false);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('bg:list', (_e, filters?: GuaranteeFilters) => dbService.listGuarantees(filters));
  ipcMain.handle('bg:get', (_e, id: number) => dbService.getGuaranteeWithHistory(id));
  ipcMain.handle('bg:create', (_e, input: GuaranteeInput) => dbService.createGuarantee(input));
  ipcMain.handle('bg:update', (_e, id: number, input: GuaranteeInput) =>
    dbService.updateGuarantee(id, input)
  );
  ipcMain.handle('bg:renew', (_e, payload: RenewPayload) => dbService.renewGuarantee(payload));
  ipcMain.handle('bg:adjustApg', (_e, payload: ApgAdjustmentPayload) =>
    dbService.adjustApg(payload)
  );
  ipcMain.handle('bg:verify', (_e, payload: VerificationPayload) =>
    dbService.updateVerification(payload)
  );
  ipcMain.handle('bg:release', (_e, payload: StatusTransitionPayload) =>
    dbService.markReleased(payload)
  );
  ipcMain.handle('bg:claim', (_e, payload: StatusTransitionPayload) =>
    dbService.markClaimed(payload)
  );
  ipcMain.handle('bg:archive', (_e, payload: StatusTransitionPayload) =>
    dbService.archiveGuarantee(payload)
  );
  ipcMain.handle('bg:restore', (_e, payload: StatusTransitionPayload) =>
    dbService.restoreGuarantee(payload)
  );
  ipcMain.handle('bg:dashboard', () => dbService.getDashboardSummary());
  ipcMain.handle('bg:history', (_e, limit?: number) => dbService.getRecentHistory(limit));
  ipcMain.handle('bg:settings:get', () => dbService.getSettingsInfo());
  ipcMain.handle('bg:settings:update', (_e, patch: AppSettingsPatch) =>
    dbService.updateSettings(patch)
  );

  // PIN Lock & Forgot PIN Recovery
  ipcMain.handle('bg:pin:status', () => ({
    pinEnabled: dbService.isPinEnabled(),
    usingDefaultPin: dbService.isUsingDefaultPin(),
  }));
  ipcMain.handle('bg:pin:verify', (_e, pin: string) => ({ valid: dbService.verifyPin(pin) }));
  ipcMain.handle('bg:pin:set', (_e, newPin: string, currentPin?: string) =>
    dbService.setPin(newPin, currentPin)
  );
  ipcMain.handle('bg:pin:disable', (_e, currentPin: string) => dbService.disablePin(currentPin));
  ipcMain.handle('bg:pin:recover', (_e, recoveryCode: string, newPin?: string) =>
    dbService.recoverPin(recoveryCode, newPin)
  );

  // 30-Day Trial & Super Admin License Management
  ipcMain.handle('bg:license:status', () => dbService.getLicenseStatus());
  ipcMain.handle('bg:license:verifySuperAdmin', (_e, code: string) => ({
    valid: dbService.verifySuperAdminCode(code),
  }));
  ipcMain.handle('bg:license:update', (_e, payload: SuperAdminLicensePayload) =>
    dbService.updateLicenseBySuperAdmin(payload)
  );

  // Bulk SMS API & Daily Auto-Alerts
  ipcMain.handle('bg:sms:updateConfig', (_e, patch: SmsConfigPatch) =>
    dbService.updateSmsConfig(patch)
  );
  ipcMain.handle('bg:sms:logs', (_e, limit?: number) => dbService.getSmsLogs(limit));
  ipcMain.handle('bg:sms:test', (_e, recipientOverride?: string) =>
    dbService.sendTestSms(recipientOverride)
  );
  ipcMain.handle('bg:sms:sendDaily', () => dbService.sendDailyAlertSms('MANUAL_DAILY'));
  ipcMain.handle('bg:sms:sendContractor', (_e, guaranteeId: number) =>
    dbService.sendContractorSms(guaranteeId)
  );

  // Sample seed toggle
  ipcMain.handle('bg:seed:load', () => dbService.loadSampleData());
  ipcMain.handle('bg:seed:remove', () => dbService.removeSampleData());

  // One-click Backup to folder/USB
  ipcMain.handle('bg:backup', async () => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    const defaultName = `birendranagar_bg_${timestampForFilename()}.db`;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Backup Bank Guarantee Database (Choose Folder or USB Drive)',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (res.canceled || !res.filePath) {
      return { ok: false, canceled: true };
    }
    try {
      const data = await dbService.backupToFile(res.filePath);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Restore with validation & native confirmation
  ipcMain.handle('bg:restore-db', async () => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Bank Guarantee Database Backup (.db) to Restore',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const sourcePath = picked.filePaths[0];
    const check = DatabaseService.validateBackupFile(sourcePath);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const confirm = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Cancel', 'Restore Database'],
      defaultId: 0,
      cancelId: 0,
      title: 'Confirm Database Restore',
      message: 'Replace current database with selected backup?',
      detail: `Backup file:\n${sourcePath}\n\nA safety snapshot of the current database will be saved automatically before restoring.`,
    });

    if (confirm.response !== 1) {
      return { ok: false, canceled: true };
    }

    try {
      const data = await dbService.restoreFromFile(sourcePath);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Excel (.xlsx) Export
  ipcMain.handle('bg:export:excel', async (_e, filters?: GuaranteeFilters) => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    const defaultName = `Birendranagar_BG_Register_${timestampForFilename()}.xlsx`;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Bank Guarantees to Excel (.xlsx)',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };

    try {
      const rows = dbService.listGuarantees(filters);
      const history = dbService.getRecentHistory(500);
      const info = dbService.getSettingsInfo();
      const data = await exportToExcelFile(rows, history, res.filePath, {
        municipalityEn: info.municipalityNameEn,
        municipalityNe: info.municipalityNameNe,
        addressEn: info.officeAddressEn,
        generatedAtIso: new Date().toISOString(),
      });
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // CSV Export (UTF-8 BOM)
  ipcMain.handle('bg:export:csv', async (_e, filters?: GuaranteeFilters) => {
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    const defaultName = `Birendranagar_BG_Register_${timestampForFilename()}.csv`;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Bank Guarantees to CSV (UTF-8)',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters: [{ name: 'CSV (UTF-8)', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };

    try {
      const rows = dbService.listGuarantees(filters);
      const data = exportToCsvFile(rows, res.filePath);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Print-ready PDF Export via Chromium HarfBuzz (crisp Nepali Devanagari Unicode)
  ipcMain.handle(
    'bg:export:pdf',
    async (_e, title?: string, options?: { landscape?: boolean }) => {
      if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
      const slug = (title || 'Birendranagar_BG_Report').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const defaultName = `${slug}_${timestampForFilename()}.pdf`;
      const res = await dialog.showSaveDialog(mainWindow, {
        title: 'Save Print-Ready PDF Document',
        defaultPath: path.join(app.getPath('documents'), defaultName),
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
      });
      if (res.canceled || !res.filePath) return { ok: false, canceled: true };

      try {
        const pdfBuffer = await mainWindow.webContents.printToPDF({
          printBackground: true,
          landscape: options?.landscape ?? true,
          pageSize: 'A4',
          margins: { top: 0.4, bottom: 0.4, left: 0.45, right: 0.45 },
        });
        fs.writeFileSync(res.filePath, pdfBuffer);
        return { ok: true, data: { path: res.filePath } };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
  );
}

app.whenReady().then(() => {
  try {
    dbService = new DatabaseService(getDatabasePath());

    if (process.env.BG_TRACKER_SMOKE_TEST === '1') {
      const summary = dbService.getDashboardSummary();
      const settings = dbService.getSettingsInfo();
      dbService.persistEncrypted();
      dbService.close();
      console.log(
        `[BGMS Electron Smoke Test OK] total=${summary.totalCount} encrypted=${settings.dbEncrypted} pin=${settings.pinEnabled}`
      );
      app.exit(0);
      return;
    }

    registerIpcHandlers();
    createWindow();

    // Check for due daily automatic SMS alert shortly after startup and every 60s
    setTimeout(() => {
      void dbService?.checkAndRunDailyAutoSms().catch(() => {});
    }, 8_000);
    smsSchedulerTimer = setInterval(() => {
      void dbService?.checkAndRunDailyAutoSms().catch(() => {});
    }, 60_000);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  } catch (err) {
    const detail = err instanceof Error ? `${err.message}\n\n${err.stack || ''}` : String(err);
    try {
      const logPath = path.join(app.getPath('userData'), 'startup-error.log');
      fs.mkdirSync(path.dirname(logPath), { recursive: true });
      fs.writeFileSync(logPath, `[${new Date().toISOString()}]\n${detail}\n`, 'utf8');
    } catch {
      // ignore log write failure
    }
    if (process.env.BG_TRACKER_SMOKE_TEST === '1') {
      console.error('[BGMS Electron Smoke Test FAILED]', detail);
      app.exit(1);
      return;
    }
    dialog.showErrorBox(
      'Bank Guarantee Management System — Startup Error',
      `Failed to start application:\n\n${err instanceof Error ? err.message : String(err)}`
    );
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (smsSchedulerTimer) {
    clearInterval(smsSchedulerTimer);
    smsSchedulerTimer = null;
  }
  if (dbService) {
    dbService.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
