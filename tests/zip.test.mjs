// ZIP oluşturucunun geçerli ve Türkçe dosya adlarını koruyan arşiv ürettiğini test eder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import zlib from "node:zlib";
import vm from "node:vm";

const ctx = { TextEncoder, Uint8Array, Uint32Array, DataView, ArrayBuffer, Date };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../extension/zip.js", import.meta.url), "utf8"), ctx);

// Merkezi dizini okuyup dosyaları geri çıkaran küçük bir zip okuyucu.
function readZip(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const eocd = buf.length - 22;
  assert.equal(dv.getUint32(eocd, true), 0x06054b50);
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    assert.equal(dv.getUint32(p, true), 0x02014b50);
    const crc = dv.getUint32(p + 16, true);
    const size = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    const lNameLen = dv.getUint16(local + 26, true);
    const data = buf.subarray(local + 30 + lNameLen, local + 30 + lNameLen + size);
    assert.equal(zlib.crc32(data), crc, `CRC hatalı: ${name}`);
    files[name] = new TextDecoder().decode(data);
    p += 46 + nameLen;
  }
  return files;
}

test("zip geçerli ve içerik bozulmadan geri okunuyor", () => {
  const input = {
    "Hackviser/_İçindekiler.md": "# İçindekiler\nçğıöşü ÇĞİÖŞÜ",
    "Hackviser/1. Hafta/Eğitimler/Cyber Kill Chain/Sınav.md": "1. İlk aşama?\n",
  };
  const zip = ctx.HveZip.makeZip(Object.entries(input).map(([name, text]) => ({ name, text })));
  assert.deepEqual(readZip(Buffer.from(zip)), input);
});
