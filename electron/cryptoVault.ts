import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Authenticated AES-256-GCM binary envelope for Birendranagar BGMS SQLite database & backups.
 *
 * File layout:
 * - Bytes 0..7   : Magic header `"BGMSENC1"` (8 bytes)
 * - Bytes 8..23  : Random salt (16 bytes) for scrypt key derivation
 * - Bytes 24..35 : Random GCM IV / nonce (12 bytes)
 * - Bytes 36..51 : GCM authentication tag (16 bytes)
 * - Bytes 52..N  : AES-256-GCM encrypted SQLite database buffer
 */
export const VAULT_MAGIC = Buffer.from('BGMSENC1', 'ascii');
const SQLITE_MAGIC = Buffer.from('SQLite format 3\0', 'ascii');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = VAULT_MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;

// Application-bound vault master secret (portable across authorized municipality PCs for USB restore)
const VAULT_SECRET_PARTS = [
  'BirendranagarMun',
  'BGMS-Vault-2083',
  'NexoraDigitech',
  'AES256GCM-v1',
];

function deriveKey(salt: Buffer): Buffer {
  const passphrase = VAULT_SECRET_PARTS.join('::');
  return crypto.scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 });
}

export function isEncryptedVaultBuffer(buf: Buffer): boolean {
  return buf.length >= HEADER_LEN && buf.subarray(0, VAULT_MAGIC.length).equals(VAULT_MAGIC);
}

export function isPlaintextSqliteBuffer(buf: Buffer): boolean {
  return buf.length >= SQLITE_MAGIC.length && buf.subarray(0, SQLITE_MAGIC.length).equals(SQLITE_MAGIC);
}

/**
 * Ensures a SQLite database buffer has legacy journal header bytes (1, 1) instead of WAL (2, 2),
 * because SQLite's in-memory `sqlite3_deserialize` cannot write to buffers flagged as WAL mode.
 */
export function normalizeSqliteBufferForMemory(sqliteBuf: Buffer): Buffer {
  if (sqliteBuf.length >= 20 && (sqliteBuf[18] === 2 || sqliteBuf[19] === 2)) {
    const copy = Buffer.from(sqliteBuf);
    copy[18] = 1;
    copy[19] = 1;
    return copy;
  }
  return sqliteBuf;
}

export function encryptDatabaseBuffer(plainSqliteBuffer: Buffer): Buffer {
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = deriveKey(salt);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(VAULT_MAGIC);
  const encrypted = Buffer.concat([cipher.update(plainSqliteBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([VAULT_MAGIC, salt, iv, authTag, encrypted]);
}

export function decryptDatabaseBuffer(vaultBuffer: Buffer): Buffer {
  if (!isEncryptedVaultBuffer(vaultBuffer)) {
    throw new Error('File is not a valid BGMS AES-256-GCM encrypted database.');
  }

  let offset = VAULT_MAGIC.length;
  const salt = vaultBuffer.subarray(offset, offset + SALT_LEN);
  offset += SALT_LEN;
  const iv = vaultBuffer.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const authTag = vaultBuffer.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const ciphertext = vaultBuffer.subarray(offset);

  const key = deriveKey(salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(VAULT_MAGIC);
  decipher.setAuthTag(authTag);

  try {
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (!isPlaintextSqliteBuffer(plain)) {
      throw new Error('Decrypted payload is not a valid SQLite database.');
    }
    return plain;
  } catch (err) {
    throw new Error(
      `Database decryption failed (corrupted or tampered file): ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

/**
 * Atomically writes an encrypted buffer to disk via temp file + rename so
 * sudden power outages never corrupt the encrypted database file.
 * Includes a Windows-safe fallback when Antivirus/Defender momentarily locks renameSync.
 */
export function writeFileAtomic(targetPath: string, data: Buffer): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(tmpPath, 'w', 0o600);
  try {
    fs.writeSync(fd, data, 0, data.length, 0);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  try {
    fs.renameSync(tmpPath, targetPath);
  } catch {
    // Fallback for Windows Defender / Indexer momentary EPERM/EBUSY lock on rename
    fs.writeFileSync(targetPath, data, { mode: 0o600 });
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp cleanup failure
    }
  }
}

/**
 * Overwrites and removes a temporary decrypted SQLite session file so no plaintext remains on disk.
 */
export function secureDeleteFile(filePath: string): void {
  if (!filePath || !fs.existsSync(filePath)) return;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > 0 && stat.size <= 50 * 1024 * 1024) {
      const zeros = Buffer.alloc(Math.min(stat.size, 65536), 0);
      const fd = fs.openSync(filePath, 'r+');
      try {
        let written = 0;
        while (written < stat.size) {
          const chunk = Math.min(zeros.length, stat.size - written);
          fs.writeSync(fd, zeros, 0, chunk, written);
          written += chunk;
        }
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch {
    // best-effort zero wipe
  }
  try {
    fs.unlinkSync(filePath);
  } catch {
    // ignore unlink errors
  }
}
