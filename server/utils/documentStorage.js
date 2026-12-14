const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/**
 * Document storage — files are written to disk OUTSIDE MongoDB.
 *
 * Layout: <UPLOAD_ROOT>/<ownerId>/<yyyy-mm>/<random>.<ext>
 * Only the relative path is persisted (Document.storagePath) and it is
 * never returned to clients. Files are read back exclusively through the
 * authenticated /api/documents/:id/content endpoint.
 */

const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, '..', 'uploads');

const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES) || 10 * 1024 * 1024; // 10 MB

/** MIME → file extension, for the types we accept. */
const ALLOWED_TYPES = {
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'application/pdf': { ext: 'pdf', kind: 'pdf' },
};

const ALLOWED_MIME_LIST = Object.keys(ALLOWED_TYPES);

/**
 * Sniff the real file type from the leading bytes. Returns a MIME type
 * from ALLOWED_TYPES, or null when the content is not one of them.
 */
function sniffMime(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;

  // %PDF-
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return 'application/pdf';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: 'RIFF' ???? 'WEBP'
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Parse an upload payload. Accepts either a data URL
 * ("data:image/jpeg;base64,....") or a bare base64 string.
 * @returns {{ buffer: Buffer, declaredMime: string }}
 */
function decodePayload(data) {
  if (typeof data !== 'string' || !data.trim()) {
    const err = new Error('No file data provided');
    err.statusCode = 400;
    throw err;
  }

  let declaredMime = '';
  let base64 = data;

  const match = /^data:([^;,]+);base64,(.*)$/s.exec(data);
  if (match) {
    declaredMime = match[1].toLowerCase();
    base64 = match[2];
  }

  const buffer = Buffer.from(base64, 'base64');
  return { buffer, declaredMime };
}

/**
 * Validate a decoded buffer against the type/size policy.
 * @returns {{ mimeType: string, kind: string, ext: string, sizeBytes: number, checksum: string }}
 */
function validateBuffer(buffer, declaredMime) {
  const sizeBytes = buffer.length;
  if (!sizeBytes) {
    const err = new Error('Uploaded file is empty');
    err.statusCode = 400;
    throw err;
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    const err = new Error(
      `File is too large. Maximum allowed size is ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB`
    );
    err.statusCode = 413;
    throw err;
  }

  const sniffed = sniffMime(buffer);
  const mimeType = sniffed || (ALLOWED_TYPES[declaredMime] ? declaredMime : null);

  if (!mimeType || !ALLOWED_TYPES[mimeType]) {
    const err = new Error('Unsupported file type. Allowed: JPG, PNG, WEBP, PDF');
    err.statusCode = 415;
    throw err;
  }

  return {
    mimeType,
    kind: ALLOWED_TYPES[mimeType].kind,
    ext: ALLOWED_TYPES[mimeType].ext,
    sizeBytes,
    checksum: crypto.createHash('sha256').update(buffer).digest('hex'),
  };
}

function safeOwnerSegment(ownerId) {
  return String(ownerId).replace(/[^a-zA-Z0-9]/g, '');
}

/** Persist a validated buffer to disk. Returns relative + absolute paths. */
async function saveBuffer(ownerId, buffer, ext) {
  const now = new Date();
  const monthDir = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const storedFilename = `${crypto.randomUUID()}.${ext}`;
  const relativeDir = path.join(safeOwnerSegment(ownerId), monthDir);
  const absoluteDir = path.join(UPLOAD_ROOT, relativeDir);

  await fs.promises.mkdir(absoluteDir, { recursive: true });
  const absolutePath = path.join(absoluteDir, storedFilename);
  await fs.promises.writeFile(absolutePath, buffer);

  return {
    storedFilename,
    storagePath: path.join(relativeDir, storedFilename).split(path.sep).join('/'),
    absolutePath,
  };
}

/** Resolve a stored relative path to an absolute path (path-traversal safe). */
function resolveStoragePath(storagePath) {
  const absolute = path.resolve(UPLOAD_ROOT, storagePath);
  const rootWithSep = UPLOAD_ROOT.endsWith(path.sep) ? UPLOAD_ROOT : UPLOAD_ROOT + path.sep;
  if (absolute !== UPLOAD_ROOT && !absolute.startsWith(rootWithSep)) {
    const err = new Error('Invalid storage path');
    err.statusCode = 400;
    throw err;
  }
  return absolute;
}

/** Best-effort delete of a stored file. Never throws. */
async function removeStoredFile(storagePath) {
  if (!storagePath) return;
  try {
    await fs.promises.unlink(resolveStoragePath(storagePath));
  } catch {
    // Missing file is not an error for our purposes.
  }
}

module.exports = {
  UPLOAD_ROOT,
  MAX_UPLOAD_BYTES,
  ALLOWED_TYPES,
  ALLOWED_MIME_LIST,
  sniffMime,
  decodePayload,
  validateBuffer,
  saveBuffer,
  resolveStoragePath,
  removeStoredFile,
};
