-- =============================================================================
-- Birendranagar Municipality (वीरेन्द्रनगर नगरपालिका, Surkhet, Nepal)
-- Bank Guarantee Tracking System — Offline SQLite Database Schema
-- Database file: birendranagar_bg.db
-- =============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- -----------------------------------------------------------------------------
-- 1. Core Bank Guarantees Register (Hard copies are physically filed in office)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bank_guarantees (
  id                        INTEGER PRIMARY KEY AUTOINCREMENT,
  fiscal_year               TEXT NOT NULL,                          -- e.g., '2083/84'
  contract_id               TEXT NOT NULL,                          -- IFB / Contract No.
  project_name              TEXT NOT NULL,
  ward_or_branch            TEXT NOT NULL,                          -- 'Ward 1'..'Ward 16', 'Infrastructure', 'Health', 'Education', 'Admin'
  contractor_name           TEXT NOT NULL,
  proprietor_name           TEXT NOT NULL DEFAULT '',
  contact_phone             TEXT NOT NULL DEFAULT '',
  pan_vat                   TEXT NOT NULL DEFAULT '',
  bg_type                   TEXT NOT NULL CHECK (
                              bg_type IN ('Bid Bond', 'PB', 'APG', 'Retention Guarantee')
                            ),
  bank_name                 TEXT NOT NULL,
  bank_branch               TEXT NOT NULL DEFAULT '',
  bg_number                 TEXT NOT NULL,
  amount_npr                REAL NOT NULL CHECK (amount_npr >= 0),
  issue_date_ad             TEXT NOT NULL,                          -- ISO YYYY-MM-DD
  expiry_date_ad            TEXT NOT NULL,                          -- ISO YYYY-MM-DD
  expiry_date_bs            TEXT NOT NULL,                          -- YYYY-MM-DD (BS)
  expiry_bs_manual_override INTEGER NOT NULL DEFAULT 0 CHECK (expiry_bs_manual_override IN (0, 1)),
  claim_period_days         INTEGER NOT NULL DEFAULT 30 CHECK (claim_period_days >= 0),
  claim_deadline_ad         TEXT NOT NULL,                          -- Computed: expiry_date_ad + claim_period_days
  verification_status       TEXT NOT NULL DEFAULT 'Pending Verification' CHECK (
                              verification_status IN ('Pending Verification', 'Verified', 'Rejected')
                            ),
  physical_file_ref         TEXT NOT NULL CHECK (length(trim(physical_file_ref)) > 0), -- Mandatory hard-copy cabinet/file/darta ref
  status                    TEXT NOT NULL DEFAULT 'Active' CHECK (
                              status IN (
                                'Active',
                                'Expiring Soon',
                                'Expired',
                                'Renewed',
                                'Partial Released',
                                'Released',
                                'Claimed'
                              )
                            ),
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

-- -----------------------------------------------------------------------------
-- 2. Immutable Audit Trail & Lifecycle History
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS guarantee_history (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  guarantee_id        INTEGER NOT NULL,
  action_type         TEXT NOT NULL CHECK (
                        action_type IN (
                          'CREATE',
                          'EDIT',
                          'RENEWAL',
                          'APG_ADJUSTMENT',
                          'VERIFICATION_CHANGE',
                          'RELEASE',
                          'CLAIM',
                          'ARCHIVE',
                          'RESTORE'
                        )
                      ),
  changed_fields_json TEXT,
  amount_delta_npr    REAL NOT NULL DEFAULT 0,
  previous_expiry_ad  TEXT,
  new_expiry_ad       TEXT,
  previous_status     TEXT,
  new_status          TEXT,
  reference_no        TEXT NOT NULL DEFAULT '',                     -- Chalani / Darta / Bank Amendment Ref
  reason              TEXT NOT NULL,
  performed_by        TEXT NOT NULL DEFAULT 'Accounts Officer',
  created_at          TEXT NOT NULL,
  FOREIGN KEY (guarantee_id) REFERENCES bank_guarantees(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 3. Local Application Settings & Optional Staff PIN Lock
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- -----------------------------------------------------------------------------
-- 4. Indexes for Instant Search, Dashboard Aggregations, and Audit Queries
-- -----------------------------------------------------------------------------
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
