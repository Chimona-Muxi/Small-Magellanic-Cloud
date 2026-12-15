import { createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

const week = 7 * 86400000;
const monday = Date.parse("2024-01-01T04:00:00+08:00");
const maxHeader = 16384;
const maxBytes = 50 * 1024 * 1024;
const maxFiles = 20;
const capacity = 512 * 1024 * 1024;
const digest = key => createHash("sha256").update(key).digest("base64url");

export function nextCleanup(now) {
  return monday + (Math.floor((now - monday) / week) + 1) * week;
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

// One UTF-8 JSON line followed by the unmodified file bytes in selection order.
// File names never form part of a path. A completed batch is a single atomic rename.
async function inspect(path, length) {
  const handle = await open(path, "r");
  try {
    const header = Buffer.alloc(Math.min(length, maxHeader));
    const { bytesRead } = await handle.read(header);
    const end = header.subarray(0, bytesRead).indexOf(10);
    if (end < 0) fail(400, "invalid");
    let files;
    try {
      files = JSON.parse(header.toString("utf8", 0, end));
    } catch {
      fail(400, "invalid");
    }
    if (!Array.isArray(files) || !files.length || files.length > maxFiles) fail(400, "invalid");
    let offset = end + 1;
    const entries = files.map(file => {
      const { name, size } = file ?? {};
      if (typeof name !== "string" || !name.trim() || name === "." || name === ".." ||
          /[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name) ||
          Buffer.byteLength(name) > 255 || Buffer.from(name).toString() !== name ||
          !Number.isSafeInteger(size) || size < 0) fail(400, "invalid");
      const entry = { name, size, offset, path };
      offset += size;
      return entry;
    });
    if (offset !== length) fail(400, "invalid");
    if (length - end - 1 > maxBytes) fail(413, "limit");
    return entries;
  } finally {
    await handle.close();
  }
}

export function createTransfers({ directory, now = Date.now, ephemeral = false, sameOrigin, clientIp }) {
  const spaces = new Map();
  const attempts = new Map();
  let pending = 0;
  let reserved = 0;
  let timer;

  async function remove(id) {
    const space = spaces.get(id);
    if (!space) return;
    await rm(space.path, { recursive: true, force: true });
    spaces.delete(id);
  }

  async function sweep() {
    const expired = [...spaces].filter(([, space]) => space.expiresAt <= now());
    await Promise.all(expired.map(([id]) => remove(id)));
  }

  function schedule(delay = nextCleanup(now()) - now()) {
    timer = setTimeout(async () => {
      try {
        await sweep();
        schedule();
      } catch {
        console.error("Temporary file cleanup failed. Retrying in one minute.");
        schedule(60000);
      }
    }, delay);
    timer.unref();
  }

  async function restore() {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    for (const name of await readdir(directory)) {
      const path = join(directory, name);
      if (/^[\w-]{43}\.part$/.test(name)) {
        await rm(path, { force: true });
        continue;
      }
      const match = /^(\d{13})-([\w-]{43})\.space$/.exec(name);
      if (!match) continue;
      const expiresAt = Number(match[1]);
      if (expiresAt <= now()) {
        await rm(path, { recursive: true, force: true });
        continue;
      }
      const space = { path, expiresAt, size: 0, files: [] };
      for (const batch of (await readdir(path)).sort()) {
        if (!/^\d{2}\.drop$/.test(batch)) continue;
        const source = join(path, batch);
        const { size } = await stat(source);
        space.files.push(...await inspect(source, size));
        space.size += size;
      }
      if (space.files.length) spaces.set(match[2], space);
      else await rm(path, { recursive: true, force: true });
    }
    schedule();
  }

  const ready = restore();
  ready.catch(() => console.error("Temporary file storage unavailable. Check the transfer directory."));

  function describe(id) {
    const { files, expiresAt } = spaces.get(id);
    return { id, expiresAt, serverTime: now(), maxFiles, maxBytes, ephemeral,
      files: files.map(({ name, size }) => ({ name, size })) };
  }

  function readFileBytes(file) {
    return createReadStream(file.path, { start: file.offset, end: file.offset + file.size - 1 });
  }

  // Copy the chosen byte range, never a reference. Revoking the source won't affect the copy.
  function copySource(source, target) {
    const match = /^([\w-]{43})\/(\d{1,2})$/.exec(source);
    if (!match || match[1] === target) fail(400, "invalidSource");
    const space = spaces.get(match[1]);
    const file = space?.files[Number(match[2])];
    if (!file || space.expiresAt <= now()) fail(404, "invalidSource");
    const header = Buffer.from(JSON.stringify([{ name: file.name, size: file.size }]) + "\n");
    async function* bytes() {
      yield header;
      if (file.size) yield* readFileBytes(file);
    }
    return { stream: bytes(), size: header.length + file.size };
  }

  async function upload(req, target) {
    const existing = spaces.get(target);
    if (existing?.busy) fail(429, "busy");
    const source = req.headers["x-transfer-source"];
    if (!source && req.headers["content-type"] !== "application/octet-stream") fail(415, "invalid");
    const { stream, size } = source ? copySource(source, target)
      : { stream: req, size: Number(req.headers["content-length"]) };
    if (!Number.isSafeInteger(size) || size < 1) fail(400, "invalid");
    if (size > maxBytes + maxHeader) fail(413, "limit");
    const ip = clientIp(req);
    for (const [key, value] of attempts) if (value.until <= now()) attempts.delete(key);
    const record = attempts.get(ip) || { count: 0, until: now() + 600000 };
    if (record.count >= 15 || attempts.size >= 4096 || pending >= 4) fail(429, "busy");
    record.count++;
    attempts.set(ip, record);
    const used = [...spaces.values()].reduce((sum, item) => sum + item.size, reserved);
    if ((!existing && spaces.size + pending >= 256) || used + size > capacity) fail(507, "full");

    const secret = existing ? undefined : randomBytes(32).toString("base64url");
    const id = target || digest(secret);
    const temp = join(directory, id + ".part");
    const expiresAt = existing?.expiresAt ?? nextCleanup(now());
    const space = existing || {
      path: join(directory, expiresAt + "-" + id + ".space"), expiresAt, size: 0, files: []
    };
    space.busy = true;
    pending++;
    reserved += size;
    try {
      await pipeline(stream, createWriteStream(temp, { flags: "wx", mode: 0o600 }));
      const files = await inspect(temp, size);
      const combined = [...space.files, ...files];
      if (combined.length > maxFiles || combined.reduce((sum, f) => sum + f.size, 0) > maxBytes) {
        fail(413, "limit");
      }
      if (now() >= expiresAt) fail(410, "gone");
      if (!existing) await mkdir(space.path, { mode: 0o700 });
      const path = join(space.path, String(space.files.length).padStart(2, "0") + ".drop");
      await rename(temp, path);
      space.files.push(...files.map(file => ({ ...file, path })));
      space.size += size;
      spaces.set(id, space);
      if (now() >= expiresAt) {
        await remove(id);
        fail(410, "gone");
      }
      return { ...describe(id), secret };
    } catch (error) {
      await rm(temp, { force: true });
      if (!existing) await rm(space.path, { recursive: true, force: true });
      throw error;
    } finally {
      space.busy = false;
      pending--;
      reserved -= size;
    }
  }

  async function handle(req, res, url) {
    const base = "/api/transfers";
    if (url.pathname !== base && !url.pathname.startsWith(base + "/")) return false;
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    const send = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(data));
    };
    try {
      if (!sameOrigin(req)) fail(403, "denied");
      await ready;
      if (url.pathname === base) {
        if (req.method === "GET") send(200, { maxBytes, maxFiles, serverTime: now(), expiresAt: nextCleanup(now()), ephemeral });
        else if (req.method === "POST") send(201, await upload(req));
        else fail(405, "invalid");
        return true;
      }
      const match = /^\/api\/transfers\/([\w-]{43})(?:\/(\d{1,2}))?$/.exec(url.pathname);
      const id = match?.[1];
      const space = spaces.get(id);
      if (!space || space.expiresAt <= now()) fail(404, "gone");
      if (["DELETE", "POST"].includes(req.method) && !match[2]) {
        const secret = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization || "")?.[1];
        if (!secret || digest(secret) !== id) fail(403, "denied");
        if (space.busy) fail(429, "busy");
        if (req.method === "POST") {
          send(201, await upload(req, id));
        } else {
          space.busy = true;
          try {
            await remove(id);
            send(200, { deleted: true });
          } finally {
            space.busy = false;
          }
        }
      } else if (req.method !== "GET") {
        fail(405, "invalid");
      } else if (!match[2]) {
        send(200, describe(id));
      } else {
        const file = space.files[Number(match[2])];
        if (!file) fail(404, "gone");
        const name = encodeURIComponent(file.name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
        res.writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": "attachment; filename*=UTF-8''" + name,
          "Content-Length": file.size,
          "Content-Security-Policy": "default-src 'none'; sandbox"
        });
        if (!file.size) res.end();
        else await pipeline(readFileBytes(file), res);
      }
    } catch (error) {
      if (res.headersSent || res.destroyed) res.destroy();
      else send(error.status || 503, { error: error.status ? error.message : "unavailable" });
    }
    return true;
  }

  return { handle, ready, sweep, close: () => clearTimeout(timer) };
}
