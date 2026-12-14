import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildZipArchive, collectProjectFiles, crc32 } from './zipBuilder';

test('crc32 matches standard IEEE 802.3 test vector', () => {
  assert.equal(crc32(Buffer.from('123456789', 'utf8')), 0xcbf43926);
});

test('buildZipArchive produces valid deflated PKZIP headers and payload', () => {
  const hello = 'Hello USCSS Aegis-09 Keymaker! '.repeat(12);
  const empty = Buffer.alloc(0);
  const zip = buildZipArchive([
    { name: 'folder/readme.txt', data: hello },
    { name: 'empty.txt', data: empty },
  ]);

  // Local file header signature PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const method = zip.readUInt16LE(8);
  const expectedCrc = zip.readUInt32LE(14);
  const compressedSize = zip.readUInt32LE(18);
  const uncompressedSize = zip.readUInt32LE(22);
  const nameLen = zip.readUInt16LE(26);
  const extraLen = zip.readUInt16LE(28);

  assert.equal(method, 8);
  assert.equal(expectedCrc, crc32(Buffer.from(hello, 'utf8')));
  assert.equal(uncompressedSize, Buffer.byteLength(hello, 'utf8'));
  const fileName = zip.subarray(30, 30 + nameLen).toString('utf8');
  assert.equal(fileName, 'folder/readme.txt');

  const dataStart = 30 + nameLen + extraLen;
  const inflated = zlib.inflateRawSync(zip.subarray(dataStart, dataStart + compressedSize));
  assert.equal(inflated.toString('utf8'), hello);

  // End of Central Directory signature PK\x05\x06 at the tail
  const eocdOffset = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocdOffset), 0x06054b50);
  assert.equal(zip.readUInt16LE(eocdOffset + 10), 2);
});

test('collectProjectFiles excludes build/secret directories and injects README', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aegis-zip-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'node_modules', 'pkg'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, '.git'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'package.json'), '{"name":"test"}');
    fs.writeFileSync(path.join(tmpDir, 'src', 'index.ts'), 'export const ok = true;\n');
    fs.writeFileSync(path.join(tmpDir, 'node_modules', 'pkg', 'index.js'), 'skip');
    fs.writeFileSync(path.join(tmpDir, '.git', 'HEAD'), 'skip');
    fs.writeFileSync(path.join(tmpDir, '.env'), 'SECRET=skip');

    const entries = collectProjectFiles(tmpDir);
    const names = entries.map((e) => e.name);
    assert.ok(names.includes('uscss-aegis-09/README-HOW-TO-RUN.txt'));
    assert.ok(names.includes('uscss-aegis-09/package.json'));
    assert.ok(names.includes('uscss-aegis-09/src/index.ts'));
    assert.ok(!names.some((n) => n.includes('node_modules')));
    assert.ok(!names.some((n) => n.includes('.git')));
    assert.ok(!names.some((n) => n.endsWith('.env')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
