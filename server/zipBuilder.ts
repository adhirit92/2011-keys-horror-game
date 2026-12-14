import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface ZipEntryInput {
  name: string;
  data: Buffer | string;
  mtime?: Date;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Builds a standards-compliant compressed PKZIP archive buffer using only Node's built-in zlib.
 */
export function buildZipArchive(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanName) continue;

    const nameBuf = Buffer.from(cleanName, 'utf8');
    const rawBuf = typeof entry.data === 'string' ? Buffer.from(entry.data, 'utf8') : entry.data;
    const crc = crc32(rawBuf);
    const deflated = zlib.deflateRawSync(rawBuf, { level: 6 });
    const useDeflate = rawBuf.length > 0 && deflated.length < rawBuf.length;
    const payload = useDeflate ? deflated : rawBuf;
    const method = useDeflate ? 8 : 0;
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime ?? new Date());

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBuf, payload);

    // Central Directory File Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk start
    centralHeader.writeUInt16LE(0, 36); // Internal attrs
    centralHeader.writeUInt32LE(0, 38); // External attrs
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Start disk
  eocd.writeUInt16LE(centralParts.length / 2, 8);
  eocd.writeUInt16LE(centralParts.length / 2, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localParts, centralDirBuffer, eocd]);
}

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  '.playwright-cli',
  'dist',
  '.aistudio',
  'tmp',
  '.vite',
  'android',
  'release',
  'out',
]);

const EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  '.DS_Store',
]);

const README_TEXT = `USCSS AEGIS-09: PROJECT KEYMAKER — COMPLETE SOURCE & BUILD ARCHIVE
====================================================================

1. RUN WEB + ONLINE MULTIPLAYER SERVER (PORT 3000)
   npm install
   npm run dev
   Open http://localhost:3000

2. BUILD STANDALONE SINGLE-FILE PLAYABLE HTML
   npm run build:html
   Output: dist-html/index.html

3. BUILD DESKTOP WINDOWS (.EXE) / MAC / LINUX APP (ELECTRON)
   npm run build:exe
   Outputs into release/

4. BUILD ANDROID .APK (CAPACITOR) OR INSTALL AS PWA
   - Fastest on Android phone/tablet: Open the web game in Chrome -> tap "Install App / PWA"
   - Native Android Studio APK:
     npx cap add android
     npm run build:apk
     Open android/ in Android Studio -> Build > Build APK(s)

5. CONTROLS SUMMARY
   - PC: WASD Move · Shift Sprint · C Sneak · Click/G Hands · E Interact · F/Y Torch · T Medkit · R Load Battery
   - Mobile / Tablet: Dual Touch Analog + Interact / Hands / Fire / Torch / Medkit HUD buttons
   - VR (WebXR): Left Thumbstick Move · Right Thumbstick Turn · Y Torch · Physical Hand Tracking
   - Console / Gamepad: Left Stick Move · Right Stick Look · A/Cross Act · RT/R2 Fire · Y/Triangle Torch
`;

export function collectProjectFiles(rootDir: string): ZipEntryInput[] {
  const entries: ZipEntryInput[] = [];

  const walk = (dir: string, relBase: string) => {
    const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (EXCLUDED_FILES.has(item.name)) continue;
      if (item.name.endsWith('.tsbuildinfo')) continue;

      const fullPath = path.join(dir, item.name);
      const relPath = relBase ? `${relBase}/${item.name}` : item.name;

      if (item.isDirectory()) {
        if (EXCLUDED_DIRS.has(item.name)) continue;
        walk(fullPath, relPath);
      } else if (item.isFile()) {
        // Skip oversized user-uploaded screenshots if > 2MB or binary installers
        const stat = fs.statSync(fullPath);
        if (stat.size > 8 * 1024 * 1024) continue;
        entries.push({
          name: `uscss-aegis-09/${relPath}`,
          data: fs.readFileSync(fullPath),
          mtime: stat.mtime,
        });
      }
    }
  };

  walk(rootDir, '');
  entries.unshift({
    name: 'uscss-aegis-09/README-HOW-TO-RUN.txt',
    data: README_TEXT,
    mtime: new Date(),
  });
  return entries;
}
