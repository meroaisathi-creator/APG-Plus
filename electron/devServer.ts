/**
 * Local Node HTTP API + Static Web Server backed by the exact same SQLite DatabaseService.
 *
 * Used for:
 *  1) Live browser preview / QA verification of the built offline bundle (dist/)
 *  2) Future municipal LAN / online web deployment (single self-contained server!)
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseService } from './db';
import { exportToCsvFile, exportToExcelFile } from './exportService';

const PORT = Number(process.env.BG_API_PORT || 47821);
const DB_PATH =
  process.env.BG_TRACKER_DB_PATH ||
  path.join(process.cwd(), 'data', 'birendranagar_bg.db');
const DIST_DIR = path.join(process.cwd(), 'dist');

const db = new DatabaseService(DB_PATH);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json; charset=utf-8',
};

function readBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

function tryServeStatic(pathname: string, res: http.ServerResponse): boolean {
  if (!fs.existsSync(DIST_DIR)) return false;

  const cleanPath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(DIST_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(DIST_DIR)) return false;

  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(resolved).pipe(res);
    return true;
  }

  if (pathname === '/favicon.ico') {
    const svgFav = path.join(DIST_DIR, 'favicon.svg');
    if (fs.existsSync(svgFav)) {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      fs.createReadStream(svgFav).pipe(res);
      return true;
    }
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  // Serve built static frontend directly when not calling /api/*
  if (!p.startsWith('/api/')) {
    if (tryServeStatic(p, res)) return;
    if (tryServeStatic('/index.html', res)) return;
    res.writeHead(404);
    res.end('Frontend not built yet. Run npm run build:renderer first.');
    return;
  }

  try {
    if (p === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, dbPath: db.dbPath });
    }
    if (p === '/api/dashboard' && req.method === 'GET') {
      return sendJson(res, 200, db.getDashboardSummary());
    }
    if (p === '/api/history' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 40);
      return sendJson(res, 200, db.getRecentHistory(limit));
    }
    if (p === '/api/guarantees/list' && (req.method === 'POST' || req.method === 'GET')) {
      const body = req.method === 'POST' ? await readBody(req) : {};
      return sendJson(res, 200, db.listGuarantees(body));
    }
    if (p.startsWith('/api/guarantees/') && req.method === 'GET') {
      const id = Number(p.split('/').pop());
      return sendJson(res, 200, db.getGuaranteeWithHistory(id));
    }
    if (p === '/api/guarantees' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 201, db.createGuarantee(body));
    }
    if (p.startsWith('/api/guarantees/') && req.method === 'PUT') {
      const id = Number(p.split('/').pop());
      const body = await readBody(req);
      return sendJson(res, 200, db.updateGuarantee(id, body));
    }
    if (p === '/api/actions/renew' && req.method === 'POST') {
      return sendJson(res, 200, db.renewGuarantee(await readBody(req)));
    }
    if (p === '/api/actions/adjust-apg' && req.method === 'POST') {
      return sendJson(res, 200, db.adjustApg(await readBody(req)));
    }
    if (p === '/api/actions/verify' && req.method === 'POST') {
      return sendJson(res, 200, db.updateVerification(await readBody(req)));
    }
    if (p === '/api/actions/release' && req.method === 'POST') {
      return sendJson(res, 200, db.markReleased(await readBody(req)));
    }
    if (p === '/api/actions/claim' && req.method === 'POST') {
      return sendJson(res, 200, db.markClaimed(await readBody(req)));
    }
    if (p === '/api/actions/archive' && req.method === 'POST') {
      return sendJson(res, 200, db.archiveGuarantee(await readBody(req)));
    }
    if (p === '/api/actions/restore' && req.method === 'POST') {
      return sendJson(res, 200, db.restoreGuarantee(await readBody(req)));
    }
    if (p === '/api/settings' && req.method === 'GET') {
      return sendJson(res, 200, db.getSettingsInfo());
    }
    if (p === '/api/settings' && req.method === 'PUT') {
      return sendJson(res, 200, db.updateSettings(await readBody(req)));
    }
    if (p === '/api/pin/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        pinEnabled: db.isPinEnabled(),
        usingDefaultPin: db.isUsingDefaultPin(),
      });
    }
    if (p === '/api/pin/verify' && req.method === 'POST') {
      const { pin } = await readBody(req);
      return sendJson(res, 200, { valid: db.verifyPin(pin) });
    }
    if (p === '/api/pin/set' && req.method === 'POST') {
      const { newPin, currentPin } = await readBody(req);
      return sendJson(res, 200, db.setPin(newPin, currentPin));
    }
    if (p === '/api/pin/disable' && req.method === 'POST') {
      const { currentPin } = await readBody(req);
      return sendJson(res, 200, db.disablePin(currentPin));
    }
    if (p === '/api/pin/recover' && req.method === 'POST') {
      const { recoveryCode, newPin } = await readBody(req);
      return sendJson(res, 200, db.recoverPin(recoveryCode, newPin));
    }
    if (p === '/api/license/status' && req.method === 'GET') {
      return sendJson(res, 200, db.getLicenseStatus());
    }
    if (p === '/api/license/verify-super-admin' && req.method === 'POST') {
      const { code } = await readBody(req);
      return sendJson(res, 200, { valid: db.verifySuperAdminCode(code) });
    }
    if (p === '/api/license/update' && req.method === 'POST') {
      return sendJson(res, 200, db.updateLicenseBySuperAdmin(await readBody(req)));
    }
    if (p === '/api/sms/config' && req.method === 'PUT') {
      return sendJson(res, 200, db.updateSmsConfig(await readBody(req)));
    }
    if (p === '/api/sms/logs' && req.method === 'GET') {
      const limit = Number(url.searchParams.get('limit') || 30);
      return sendJson(res, 200, db.getSmsLogs(limit));
    }
    if (p === '/api/sms/test' && req.method === 'POST') {
      const { recipientOverride } = await readBody(req);
      return sendJson(res, 200, await db.sendTestSms(recipientOverride));
    }
    if (p === '/api/sms/send-daily' && req.method === 'POST') {
      return sendJson(res, 200, await db.sendDailyAlertSms('MANUAL_DAILY'));
    }
    if (p === '/api/sms/send-contractor' && req.method === 'POST') {
      const { guaranteeId } = await readBody(req);
      return sendJson(res, 200, await db.sendContractorSms(Number(guaranteeId)));
    }
    if (p === '/api/seed/load' && req.method === 'POST') {
      return sendJson(res, 200, db.loadSampleData());
    }
    if (p === '/api/seed/remove' && req.method === 'POST') {
      return sendJson(res, 200, db.removeSampleData());
    }
    if (p === '/api/backup' && req.method === 'POST') {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dest = path.join(path.dirname(db.dbPath), 'backups', `birendranagar_bg_${stamp}.db`);
      const data = await db.backupToFile(dest);
      return sendJson(res, 200, { ok: true, data });
    }
    if (p === '/api/export/excel' && req.method === 'POST') {
      const filters = await readBody(req);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dest = path.join(path.dirname(db.dbPath), 'exports', `Birendranagar_BG_${stamp}.xlsx`);
      const info = db.getSettingsInfo();
      const data = await exportToExcelFile(db.listGuarantees(filters), db.getRecentHistory(500), dest, {
        municipalityEn: info.municipalityNameEn,
        municipalityNe: info.municipalityNameNe,
        addressEn: info.officeAddressEn,
        generatedAtIso: new Date().toISOString(),
      });
      return sendJson(res, 200, { ok: true, data });
    }
    if (p === '/api/export/csv' && req.method === 'POST') {
      const filters = await readBody(req);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dest = path.join(path.dirname(db.dbPath), 'exports', `Birendranagar_BG_${stamp}.csv`);
      const data = exportToCsvFile(db.listGuarantees(filters), dest);
      return sendJson(res, 200, { ok: true, data });
    }

    sendJson(res, 404, { error: `Not found: ${p}` });
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
  }
});

// Automatic daily Bulk SMS scheduler (checks every 60 seconds in Nepal Time)
setTimeout(() => {
  void db.checkAndRunDailyAutoSms().catch(() => {});
}, 8_000);
setInterval(() => {
  void db.checkAndRunDailyAutoSms().catch(() => {});
}, 60_000);

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Birendranagar BG Tracker] Standalone Encrypted SQLite + Web Server running on http://localhost:${PORT}`);
  console.log(`[Birendranagar BG Tracker] Encrypted DB (AES-256-GCM): ${db.dbPath}`);
});
