import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTransfers, nextCleanup } from "../transfers.mjs";

const boundary = Date.parse("2026-12-21T04:00:00+08:00");
const files = [
  { name: "样例 (1).txt", size: 3 },
  { name: "empty", size: 0 },
  { name: "page.html", size: 4 }
];
const data = Buffer.from([0, 1, 255, 10, 20, 30, 40]);

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), "smc-transfer-"));
  let now = boundary - 60000;
  let storage;
  async function restart() {
    storage?.close();
    storage = createTransfers({
      directory, now: () => now, clientIp: () => "test",
      sameOrigin: req => !req.headers.origin
    });
    await storage.ready;
  }
  await restart();
  const server = createServer((req, res) => storage.handle(req, res, new URL(req.url, "http://localhost")));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    storage.close();
    server.close();
    server.closeAllConnections();
    await rm(directory, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api/transfers";
  function upload(entries = files, bytes = data, headers = {}) {
    return fetch(base, {
      method: "POST", headers: { "Content-Type": "application/octet-stream", ...headers },
      body: Buffer.concat([Buffer.from(JSON.stringify(entries) + "\n"), bytes])
    });
  }
  return { directory, restart, base, upload, setTime: time => now = time, sweep: () => storage.sweep() };
}

test("shared files survive restart, download separately and only the creator can revoke", async t => {
  const { upload, base, restart, directory } = await setup(t);
  const created = await upload();
  assert.equal(created.status, 201);
  const { id, secret, expiresAt } = await created.json();
  assert.equal(expiresAt, boundary);
  const url = base + "/" + id;
  await restart();
  const view = await (await fetch(url)).json();
  assert.deepEqual(view.files, files);
  assert.equal(view.secret, undefined);
  assert.equal((await fetch(base)).headers.get("access-control-allow-origin"), null);
  assert.ok(!(await (await fetch(base)).text()).includes(id));
  for (const [i, bytes] of [data.subarray(0, 3), Buffer.alloc(0), data.subarray(3)].entries()) {
    const res = await fetch(url + "/" + i);
    assert.match(res.headers.get("content-disposition"), /^attachment;/);
    assert.equal(res.headers.get("content-type"), "application/octet-stream");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
  }
  assert.equal((await fetch(url + "/3")).status, 404);
  const revoke = key => fetch(url, { method: "DELETE", headers: { Authorization: "Bearer " + key } });
  assert.equal((await revoke(id)).status, 403);
  assert.equal((await revoke(secret)).status, 200);
  assert.equal((await fetch(url)).status, 404);
  assert.deepEqual(await readdir(directory), []);
});

test("Monday cleanup denies expired links immediately, including across downtime", async t => {
  const { upload, base, setTime, directory, restart, sweep } = await setup(t);
  assert.equal(nextCleanup(boundary - 1), boundary);
  assert.equal(nextCleanup(boundary), boundary + 7 * 86400000);
  const { id } = await (await upload()).json();
  setTime(boundary);
  assert.equal((await fetch(base + "/" + id + "/0")).status, 404);
  const next = await (await upload()).json();
  await sweep();
  assert.equal((await readdir(directory)).length, 1);
  assert.equal((await fetch(base + "/" + next.id)).status, 200);
  setTime(next.expiresAt + 1);
  await writeFile(join(directory, id + ".part"), "interrupted");
  await restart();
  assert.deepEqual(await readdir(directory), []);
});

test("rejects invalid paths, sizes, counts, cross-origin requests and excessive upload attempts", async t => {
  const { upload, directory } = await setup(t);
  for (const entries of [
    [], [{ name: "../bad", size: 7 }], [{ name: "bad\nheader", size: 7 }],
    [{ name: "test", size: 6 }], [{ name: "test", size: -1 }],
    [{ name: "test", size: 7 }, ...Array(20).fill(files[1])]
  ]) assert.equal((await upload(entries)).status, 400);
  assert.equal((await upload(files, data, { Origin: "https://example.org" })).status, 403);
  assert.deepEqual(await readdir(directory), []);
  for (let i = 0; i < 9; i++) assert.equal((await upload()).status, 201);
  assert.equal((await upload()).status, 429);
});

test("spaces have separate directories, stable links and independent copies", async t => {
  const { upload, base, restart, directory } = await setup(t);
  const a = await (await upload()).json();
  const b = await (await upload([{ name: "b.txt", size: 7 }])).json();
  assert.notEqual(a.id, b.id);
  assert.equal((await readdir(directory)).length, 2);
  const url = base + "/" + b.id;
  const copy = key => fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "X-Transfer-Source": a.id + "/0" }
  });
  assert.equal((await copy(a.secret)).status, 403);
  assert.equal((await copy(b.secret)).status, 201);
  const append = entries => fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + b.secret, "Content-Type": "application/octet-stream" },
    body: Buffer.from(JSON.stringify(entries) + "\n")
  });
  assert.equal((await append([files[1]])).status, 201);
  assert.equal((await append(Array(18).fill(files[1]))).status, 413);
  assert.deepEqual((await (await fetch(base + "/" + a.id)).json()).files, files);
  await fetch(base + "/" + a.id, { method: "DELETE", headers: { Authorization: "Bearer " + a.secret } });
  await restart();
  assert.equal((await copy(b.secret)).status, 404);
  assert.deepEqual((await (await fetch(url)).json()).files, [
    { name: "b.txt", size: 7 }, files[0], files[1]
  ]);
  assert.deepEqual(Buffer.from(await (await fetch(url + "/1")).arrayBuffer()), data.subarray(0, 3));
});

test("the 50 MiB limit applies across batches and is isolated per space", async t => {
  const { upload, base } = await setup(t);
  const size = 50 * 1024 * 1024;
  const full = await upload([{ name: "large", size }], Buffer.alloc(size));
  assert.equal(full.status, 201);
  const a = await full.json();
  const b = await (await upload()).json();
  const result = await fetch(base + "/" + a.id, {
    method: "POST",
    headers: { Authorization: "Bearer " + a.secret, "X-Transfer-Source": b.id + "/0" }
  });
  assert.equal(result.status, 413);
  assert.deepEqual((await (await fetch(base + "/" + a.id)).json()).files, [{ name: "large", size }]);
});
