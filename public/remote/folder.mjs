import { maxFileSize } from "./file-limits.mjs";

// Stored ZIP entries preserve relative paths without needing a compressor.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

export async function zipFolder(files) {
  if (!files.length || files.length > 1000) throw Error("fileLimit");
  const local = [], directory = [], seen = new Set();
  const encoder = new TextEncoder();
  let root, offset = 0, length = 0;
  for (const file of files) {
    const path = file.webkitRelativePath?.normalize("NFC");
    const parts = path?.split("/");
    if (!parts || parts.length < 2 || parts.some(p => !p || p === "." || p === ".." || /[\\:\p{Cc}\p{Cf}]/u.test(p)) ||
        seen.has(path) || (root && root !== parts[0])) throw Error("fileFailed");
    root = parts[0];
    seen.add(path);
    const name = encoder.encode(path);
    if (name.length > 65535 || offset + length + 98 + 2 * name.length + file.size > maxFileSize) throw Error("fileLimit");
    const bytes = new Uint8Array(await file.arrayBuffer());
    let crc = -1;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x800, true);
    header.setUint16(12, 33, true);
    header.setUint32(14, ~crc, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, name.length, true);
    local.push(header, name, bytes);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer).set(new Uint8Array(header.buffer, 4), 6);
    entry.setUint32(42, offset, true);
    directory.push(entry, name);
    offset += 30 + name.length + bytes.length;
    length += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, length, true);
  end.setUint32(16, offset, true);
  return new File([...local, ...directory, end], root + ".zip", { type: "application/zip" });
}
