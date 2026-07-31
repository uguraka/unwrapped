/**
 * Minimal ZIP reader built on the platform's own inflate.
 *
 * `DecompressionStream('deflate-raw')` is in every current browser, so a zip
 * library would be dead weight — all that is missing is the container format,
 * which is a few dozen lines of header parsing.
 *
 * Entries are read straight out of the Blob with slice(), so the whole archive
 * is never held in memory alongside the inflated JSON.
 *
 * Scope: the 32-bit format Spotify actually emits. Zip64 (>4 GB, or >65534
 * entries) is detected and reported rather than silently mis-parsed.
 */

import { t } from './i18n.js';

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const ZIP64_LOCATOR_SIG = 0x07064b50;

export class ZipError extends Error {}

async function slice(blob, start, end) {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

/** Locates the end-of-central-directory record, which lives in the last 64 KB. */
async function findEocd(blob) {
  const tailLen = Math.min(blob.size, 65557 + 22);
  const tail = new DataView(
    await blob.slice(blob.size - tailLen, blob.size).arrayBuffer(),
  );
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIG) {
      const base = blob.size - tailLen + i;
      if (i >= 20 && tail.getUint32(i - 20, true) === ZIP64_LOCATOR_SIG) {
        throw new ZipError(t('errors.zip64'));
      }
      return {
        entries: tail.getUint16(i + 10, true),
        size: tail.getUint32(i + 12, true),
        offset: tail.getUint32(i + 16, true),
        at: base,
      };
    }
  }
  throw new ZipError(t('errors.notZip'));
}

/**
 * Reads the central directory and returns one descriptor per file.
 * Directories (trailing slash, zero length) are skipped.
 */
export async function listEntries(blob) {
  const eocd = await findEocd(blob);
  if (eocd.entries === 0xffff) {
    throw new ZipError(t('errors.zip64'));
  }
  const dir = await slice(blob, eocd.offset, eocd.offset + eocd.size);
  const names = new TextDecoder('utf-8');
  const out = [];
  let p = 0;
  for (let i = 0; i < eocd.entries; i++) {
    if (p + 46 > dir.byteLength || dir.getUint32(p, true) !== CENTRAL_SIG) {
      throw new ZipError(t('errors.badDirectory'));
    }
    const method = dir.getUint16(p + 10, true);
    const compressedSize = dir.getUint32(p + 20, true);
    const uncompressedSize = dir.getUint32(p + 24, true);
    const nameLen = dir.getUint16(p + 28, true);
    const extraLen = dir.getUint16(p + 30, true);
    const commentLen = dir.getUint16(p + 32, true);
    const localOffset = dir.getUint32(p + 42, true);
    const name = names.decode(
      new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLen),
    );
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    out.push({ name, method, compressedSize, uncompressedSize, localOffset });
  }
  return out;
}

/** Inflates one entry and decodes it as UTF-8 text. */
export async function readEntryText(blob, entry) {
  const head = await slice(blob, entry.localOffset, entry.localOffset + 30);
  if (head.getUint32(0, true) !== LOCAL_SIG) {
    throw new ZipError(t('errors.badLocalHeader', { name: entry.name }));
  }
  const dataStart = entry.localOffset + 30
    + head.getUint16(26, true)   // file name
    + head.getUint16(28, true);  // extra field
  const raw = blob.slice(dataStart, dataStart + entry.compressedSize);

  if (entry.method === 0) return raw.text();
  if (entry.method !== 8) {
    throw new ZipError(t('errors.unsupportedMethod', { method: entry.method }));
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new ZipError(t('errors.noDecompression'));
  }
  const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

/** True for the JSON files that carry streaming history. */
export function isHistoryEntry(name) {
  const base = name.slice(name.lastIndexOf('/') + 1);
  return /^Streaming_History.*\.json$/i.test(base);
}
