import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRelay } from "../remote.mjs";
import { fileSession } from "../public/remote/files.mjs";
import { digest, randomId } from "../public/remote/channel.mjs";
import { maxFileSize, chunkSize } from "../public/remote/file-limits.mjs";

async function room(t) {
  const relay = createRelay();
  const api = (action, body) => relay.dispatch(action, body, new EventEmitter());
  const id = randomId(), token = randomId(), secret = randomId();
  const route = await digest(randomId());
  await api("share", { token, root: await digest(randomId()) });
  t.after(() => api("stop", { token }));
  await api("routes", { token, version: 1, rooms: [{ route, until: Date.now() + 60000 }] });
  await api("join", { id, route });
  const enable = () => api("publish", { token, id, allowFiles: true, seq: 1, box: "frame" });
  const signal = new AbortController().signal;
  return {
    api, id, token, enable,
    host: fileSession(api, { id, token, secret }, signal),
    guest: fileSession(api, { id, secret }, signal)
  };
}

test("file mailboxes require approval and are discarded on disconnect", async t => {
  const { api, id, token, enable } = await room(t);
  await assert.rejects(api("file", { id, op: "wait" }), /ended/);
  await enable();
  await assert.rejects(api("file", { id, op: "wait", token: randomId() }), /ended/);
  const file = randomId();
  const data = { id, op: "put", file, count: 1 };
  await assert.rejects(api("file", { ...data, box: "bad", index: 1 }), /occupied/);
  await api("file", { ...data, index: 0, box: "head" });
  await assert.rejects(api("file", { ...data, index: 0, box: "other" }), /invalid/);
  const waiting = api("file", { id, op: "wait", token });
  await api("leave", { id });
  await assert.rejects(waiting, /ended/);
  await assert.rejects(api("file", { id, op: "get", token, file, index: 1 }), /ended/);
});

test("files travel both ways with encrypted chunks, bounded size and no paths", async t => {
  const { enable, host, guest } = await room(t);
  const noop = () => {};
  await enable();
  const bytes = new Uint8Array(chunkSize + 9).fill(234);
  const first = new File([bytes], "../资料.txt");
  const second = new File(["hello"], "reply.txt");
  await Promise.all([guest.send(first, noop), host.send(second, noop)]);
  await assert.rejects(guest.send(second, noop), /occupied/);
  const left = await host.wait();
  const right = await guest.wait();
  assert.equal(left.name, "_资料.txt");
  assert.equal(right.name, "reply.txt");
  assert.deepEqual(new Uint8Array(await (await left.receive(noop)).arrayBuffer()), bytes);
  assert.equal(await (await right.receive(noop)).text(), "hello");
  await left.dismiss();
  await right.dismiss();
  await assert.rejects(guest.send({ size: 0 }, noop), /fileLimit/);
  await assert.rejects(guest.send({ size: maxFileSize + 1 }, noop), /fileLimit/);
  await guest.send(second, noop);
  await (await host.wait()).dismiss();
});

test("folder uploads preserve UTF-8 relative paths and reject traversal and oversize input", async () => {
  const { zipFolder } = await import("../public/remote/folder.mjs");
  const entry = path => Object.assign(new File(["abc"], "a.txt"), { webkitRelativePath: path });
  const zip = await zipFolder([entry("资料/a.txt"), entry("资料/b/a.txt")]);
  assert.equal(zip.name, "资料.zip");
  const data = Buffer.from(await zip.arrayBuffer());
  assert.equal(data.readUInt32LE(14), 0x352441c2);
  assert.ok(data.includes(Buffer.from("资料/b/a.txt")));
  assert.equal(data.readUInt16LE(data.length - 12), 2);
  await assert.rejects(zipFolder([entry("资料/../a.txt")]), /fileFailed/);
  await assert.rejects(zipFolder([{ webkitRelativePath: "root/large", size: maxFileSize }]), /fileLimit/);
});
