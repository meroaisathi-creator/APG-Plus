# Birendranagar Municipality — Offline Bank Guarantee Tracker
### वीरेन्द्रनगर नगरपालिका (सुर्खेत, कर्णाली प्रदेश, नेपाल) — बैंक जमानत व्यवस्थापन प्रणाली

A 100% offline Windows desktop application built with **Electron + React + TypeScript + SQLite** (`better-sqlite3`) for **Birendranagar Municipality (वीरेन्द्रनगर नगरपालिका, Surkhet)** to track **APG, Performance Bond (PB), Bid Bond, and Retention Money Guarantees** — designed specifically for offices where paper hard copies are physically filed in cabinets (zero file/document upload; mandatory physical cabinet/file/darta reference tracking).

---

## Key Features

1. **100% Offline & Single-File SQLite (`birendranagar_bg.db`)**
   - Zero internet or cloud dependency; bundles `Inter` and `Noto Sans Devanagari` fonts locally.
   - **One-Click Backup** saves a consistent timestamped `.db` snapshot to any chosen folder or USB drive via SQLite's online `.backup()` API.
   - **Verified Restore** checks SQLite schema integrity, asks for explicit confirmation, and saves an automatic pre-restore safety snapshot before restoring.
   - **Optional Local PIN/Password Lock** stored with salted `crypto.scryptSync` hashes (`timingSafeEqual` verification).

2. **Verified Nepali BS ↔ AD Date Converter (with Unit Tests)**
   - Zero-dependency converter in `src/utils/bsDate.ts` covering **BS 1970–2090 (AD 1913–2034)** including official Nepal Panchanga updates for BS 2081, 2082, and 2083.
   - Bidirectional auto-conversion on forms with optional **Manual BS Override**.
   - Nepal Fiscal Year calculator (Shrawan 1 boundary, e.g., `2083/84`), Devanagari numeral conversion, and automatic `claim_deadline_ad` calculation.

3. **Startup Alert Modal & Institutional Dashboard**
   - Automatically flags guarantees **Expired**, **Expiring ≤ 7 / 15 / 30 days**, and **Pending Verification** with their **Physical File Ref** immediately visible.
   - 5 KPI cards: Active Guarantees, Active Portfolio (NPR), Expiring ≤ 30 Days, Pending Verification, Active APG Balance.
   - Interactive breakdown views by **BG Type**, **Wards 1–16 & Municipal Branches**, and **Issuing Bank**.

4. **Audit-Safe Lifecycle Management & Physical File Tracking**
   - Add, Edit, Renew/Extend Expiry, Record APG Partial Adjustment/Release, Update Verification Status, Mark Released, Mark Claimed/Forfeited (with Chalani/Darta ref), and Soft-Archive/Restore.
   - Every mutation is logged permanently in `guarantee_history`.

5. **Reports & Exports (Nepali Unicode Ready)**
   - **Excel (`.xlsx`)**: Multi-sheet formatted workbook (Register, Summary by Type & Ward, Audit History).
   - **CSV (`.csv`)**: UTF-8 with BOM so Microsoft Excel on Windows displays Devanagari cleanly.
   - **Print-Ready PDF & Print**: Official bilingual municipal letterhead + signature block (`तयार पार्ने / रुजु गर्ने / स्वीकृत गर्ने`), rendered via Chromium HarfBuzz for flawless Devanagari shaping.

6. **Future Online / Intranet Migration Ready**
   - The frontend communicates strictly through the `BgTrackerApi` interface (`src/services/api.ts`).
   - Desktop mode uses Electron IPC (`electron/preload.ts` -> `electron/main.ts`).
   - Web/LAN mode automatically speaks to `electron/devServer.ts` (HTTP REST adapter) backed by the exact same `DatabaseService`, making future migration to a municipal intranet server or cloud backend seamless without rewriting UI components.

---

## Project Structure

```text
birendranagar-bg-tracker/
├── database/
│   └── schema.sql               # Standalone SQLite initialization script
├── electron/
│   ├── main.ts                  # Electron main process, IPC, native Backup/Restore, PDF/Excel
│   ├── preload.ts               # Typed contextBridge API (window.bgApi)
│   ├── db.ts                    # SQLite DatabaseService (better-sqlite3)
│   ├── seed.ts                  # Removable sample data (Wards 1–16 + municipal branches)
│   ├── exportService.ts         # Multi-sheet ExcelJS (.xlsx) & UTF-8 BOM CSV exports
│   └── devServer.ts             # Local HTTP API bridge (dev preview & future online starter)
├── src/
│   ├── main.tsx                 # React entry + offline bundled Inter & Noto Sans Devanagari
│   ├── App.tsx                  # Application shell, navigation, modals, notifications
│   ├── index.css                # Government-grade design system & A4 landscape print styles
│   ├── types/guarantee.ts       # Shared TypeScript domain types & BgTrackerApi contract
│   ├── services/api.ts          # Unified IPC / HTTP adapter
│   ├── utils/
│   │   ├── bsDate.ts            # Verified BS <-> AD converter, FY & Nepali digit helpers
│   │   ├── format.ts            # Nepali comma grouping (NPR 1,23,45,678.00) & CSV helpers
│   │   └── i18n.ts              # Bilingual English / नेपाली dictionary
│   └── components/              # Dashboard, Register, Form, Detail Drawer, Lifecycle Modals, Reports, Audit, Settings
├── tests/
│   ├── bsDate.test.ts           # BS <-> AD converter unit tests
│   ├── database.test.ts         # SQLite CRUD, APG math, audit log, PIN lock, backup/restore tests
│   └── export.test.ts           # Excel (.xlsx) & UTF-8 BOM CSV export tests
├── assets/
│   └── icon.svg                 # Municipal shield emblem icon
├── electron-builder.yml         # Windows NSIS (.exe) & Portable installer configuration
└── package.json
```

---

## Setup & Development Commands

### Prerequisites (Windows 10/11 or Linux/macOS)
- **Node.js 20+ or 22 LTS** (`node -v`)
- On Windows (for building native `better-sqlite3` if prebuild is unavailable): Visual Studio Build Tools ("Desktop development with C++") or prebuilt binaries downloaded automatically.

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Unit & Integration Tests (BS-AD Converter, SQLite DB, Excel/CSV Exports)
```bash
npm test
```

### 3. Typecheck Both Renderer & Electron Main
```bash
npm run typecheck
```

### 4. Run in Desktop Development Mode (Electron + Vite)
```bash
npm run rebuild:electron
npm run dev
```

### 5. Build Standalone Windows `.exe` Installer (NSIS Setup + Portable)
Run on a Windows x64 machine (or Windows GitHub Actions runner):
```bash
npm run dist:win
```
For a single-file portable `.exe` (no installation needed):
```bash
npm run dist:win:portable
```
Generated installers appear in `release/`:
- `release/Birendranagar BG Tracker-1.0.0-Setup-x64.exe` (NSIS installer with Desktop & Start Menu shortcuts)
- `release/Birendranagar BG Tracker-1.0.0-Portable-x64.exe` (Portable standalone executable)

### Manual SQLite Initialization (Optional)
The app initializes `birendranagar_bg.db` automatically on first launch inside `%APPDATA%\Birendranagar BG Tracker\birendranagar_bg.db`. To inspect or initialize manually via `sqlite3`:
```bash
sqlite3 birendranagar_bg.db < database/schema.sql
```
