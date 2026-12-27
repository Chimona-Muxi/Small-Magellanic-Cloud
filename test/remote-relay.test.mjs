import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRelay } from "../remote.mjs";
import { channel, credential, digest, randomId, retry, transport } from "../public/remote/channel.mjs";
import { startHost } from "../public/remote/host.mjs";

const minute = 60000;

function fixture() {
  let now = Date.now();
  const relay = createRelay({ now: () => now });
  const call = (action, body = {}, res = new EventEmitter()) => relay.dispatch(action, body, res);
  const advance = ms => { now += ms; relay.prune(); };
  return { call, advance, now };
}

async function room(ttl = 15 * minute) {
  const { call, advance, now } = fixture();
  const token = randomId();
  const root = await digest(randomId());
  const route = await digest(randomId());
  const id = randomId();
  const rooms = [{ route, until: now + ttl }];
  await call("share", { token, root });
  await call("routes", { token, rooms, version: 1 });
  const { nonce } = await call("join", { id, route });
  return { call, advance, token, root, rooms, route, id, nonce };
}

test("pairing codes last 30 minutes, are single-use and tolerate a lost registration response", async () => {
  const { call, advance, now } = fixture();
  const old = await call("pair");
  const { key: code, until } = await call("pair");
  assert.equal(until, now + 30 * minute);
  const host = { token: randomId(), root: await digest(randomId()), code };
  await assert.rejects(call("register", { ...host, code: old.key }), { message: "pairExpired" });
  advance(30 * minute - 1);
  await call("register", host);
  await call("register", host);
  await assert.rejects(call("register", { ...host, token: randomId() }), { message: "pairExpired" });
  await assert.rejects(call("register", { ...host, root: await digest("other") }), { message: "busy" });
  const expiring = await call("pair");
  advance(30 * minute);
  await assert.rejects(call("register", { ...host, code: expiring.key }), { message: "pairExpired" });
});

test("joins are exclusive, host-scoped and revocation wins over delayed route updates", async () => {
  const { call, id, route, rooms, root, token, nonce } = await room();
  assert.deepEqual(await call("join", { id, route }), { nonce });
  await assert.rejects(call("join", { id: randomId(), route }), { message: "occupied" });
  await assert.rejects(call("join", { id, route: root }), { message: "occupied" });
  await assert.rejects(call("join", { id: randomId(), route: await digest("unknown") }), { message: "invalidKey" });
  const other = randomId();
  await call("share", { token: other, root: await digest(other) });
  assert.deepEqual((await call("sync", { token: other })).peers, []);
  await assert.rejects(call("publish", { token: other, id, box: "x", seq: 1 }), { message: "ended" });
  await assert.rejects(call("drop", { token: other, id }), { message: "ended" });
  const pending = call("poll", { id, seq: 0 });
  await call("routes", { token, version: 2, rooms: [] });
  await assert.rejects(pending, { message: "revoked" });
  await call("routes", { token, version: 1, rooms });
  await assert.rejects(call("join", { id: randomId(), route }), { message: "revoked" });
  await call("join", { id: randomId(), route: root });
});

test("short outages keep the room and nonce, with distinct errors for offline and expired rooms", async () => {
  const { call, id, route, token, nonce, advance } = await room(minute);
  await call("publish", { token, id, seq: 1, box: "before disconnect" });
  advance(26000);
  await assert.rejects(call("poll", { id, seq: 0 }), { message: "reconnecting" });
  await assert.rejects(call("join", { id: randomId(), route }), { message: "reconnecting" });
  assert.equal((await call("sync", { token })).peers[0].nonce, nonce);
  await call("publish", { token, id, seq: 2, box: "after reconnect" });
  assert.equal((await call("poll", { id, seq: 1 })).box, "after reconnect");
  advance(34000);
  await assert.rejects(call("poll", { id, seq: 2 }), { message: "expired" });
  await assert.rejects(call("join", { id: randomId(), route }), { message: "expired" });
  advance(90000);
  await assert.rejects(call("sync", { token }), { message: "restart" });
  await assert.rejects(call("join", { id: randomId(), route: await digest("other") }), { message: "offline" });
});

test("a suspended guest can join again while the host keeps the invitation alive", async () => {
  const { call, advance, id, token, route, nonce } = await room();
  for (let i = 0; i < 5; i++) {
    advance(18000);
    await call("sync", { token });
  }
  await assert.rejects(call("poll", { id, seq: 0 }), { message: "interrupted" });
  assert.notEqual((await call("join", { id: randomId(), route })).nonce, nonce);
});

test("disconnecting a long poll frees its waiter, while denial and departure permit a fresh visitor", async () => {
  const { call, id, token, route, nonce } = await room();
  const response = new EventEmitter();
  const pending = call("poll", { id, seq: 0 }, response);
  response.emit("close");
  await pending;
  assert.equal(response.listenerCount("close"), 0);
  await call("drop", { token, id, reason: "denied" });
  await assert.rejects(call("poll", { id, seq: 0 }), { message: "denied" });
  const replacement = randomId();
  assert.notEqual((await call("join", { route, id: replacement })).nonce, nonce);
  await call("leave", { id: replacement });
  await assert.rejects(call("send", { id: replacement, seq: 1, box: "late" }), { message: "ended" });
  await call("join", { id: randomId(), route });
});

test("a lost HTTP response retries the same encrypted command once without a duplicate keystroke", async () => {
  const { call, id, token, nonce } = await room();
  const secret = credential("测试", "G-" + randomId());
  const sender = await channel(secret, id, nonce, false);
  const receiver = await channel(secret, id, nonce, true);
  const event = { events: [{ type: "text", text: "测试输入" }] };
  const command = { id, ...await sender.seal(event) };
  let attempts = 0;
  const api = transport("https://example.invalid", async (url, options) => {
    assert.equal(url, "https://example.invalid/api/remote/send");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), command);
    const result = await call("send", command);
    if (++attempts === 1) throw new TypeError("response lost");
    return Response.json(result);
  });
  const { revision } = await call("sync", { token });
  const waiting = call("sync", { token, revision });
  await retry(() => api("send", command));
  assert.equal(attempts, 2);
  const [peer] = (await waiting).peers;
  assert.equal(peer.inbox.length, 1);
  assert.deepEqual(await receiver.open(peer.inbox[0]), event);
  await call("sync", { token, ack: { [id]: 1 } });
  await call("send", command);
  assert.deepEqual((await call("sync", { token })).peers[0].inbox, []);
  await assert.rejects(call("send", { ...command, seq: 3 }), { message: "overload" });
});

test("frames may skip sequence numbers but stale snapshots cannot replace a newer one", async () => {
  const { call, id, token } = await room();
  const waiting = call("poll", { id, seq: 0 });
  const packet = { seq: 5, box: "current" };
  await call("publish", { token, id, ...packet });
  assert.deepEqual(await waiting, packet);
  await call("publish", { token, id, seq: 4, box: "delayed" });
  assert.deepEqual(await call("poll", { id, seq: 0 }), packet);
  await assert.rejects(call("publish", { token, id, seq: 6, box: "x".repeat(2450001) }), { message: "invalid" });
  await assert.rejects(call("send", { id, seq: 1, box: "x".repeat(48001) }), { message: "invalid" });
});

test("encryption binds room, direction, session, sequence and ciphertext", async () => {
  const key = "G-" + randomId();
  const secret = credential(" 空间 ", key);
  const id = randomId();
  const nonce = randomId();
  const host = await channel(secret, id, nonce, true);
  const guest = await channel(secret, id, nonce, false);
  const one = await guest.seal({ type: "join" });
  const two = await guest.seal({ type: "events" });
  await assert.rejects(host.open(two));
  await assert.rejects(guest.open(one));
  for (const [name, session, salt] of [["其他", id, nonce], ["空间", randomId(), nonce], ["空间", id, randomId()]]) {
    const wrong = await channel(credential(name, key), session, salt, true);
    await assert.rejects(wrong.open(one));
  }
  const altered = Buffer.from(one.box, "base64");
  altered[0] ^= 1;
  await assert.rejects(host.open({ seq: 1, box: altered.toString("base64") }));
  const pair = await Promise.allSettled([host.open(one), host.open(one)]);
  assert.deepEqual(pair.filter(p => p.status === "fulfilled").map(p => p.value), [{ type: "join" }]);
  await assert.rejects(host.open(one));
  assert.deepEqual(await host.open(two), { type: "events" });
  const old = await host.seal({ status: "pending" });
  const latest = await host.seal({ status: "active" });
  assert.deepEqual(await guest.open(latest), { status: "active" });
  await assert.rejects(guest.open(old));
  await assert.rejects(guest.open(latest));
});

test("a shared tab requires explicit approval, ignores input and immediately revokes its invitation", async t => {
  const { call } = fixture();
  const api = (action, body) => call(action, body);
  let snapshot, opened = 0, inputs = 0;
  const host = await startHost({
    api, targets: ["Share"], update: value => { snapshot = value; },
    open: async () => {
      opened++;
      return {
        frame: async () => ({ domain: "Share", image: "first" }),
        input: () => { inputs++; }
      };
    }
  });
  t.after(() => host.shutdown());
  const name = "分享";
  await host.command({ type: "issue", name, target: "Share", minutes: 15, approval: false });
  const secret = credential(name, snapshot.rooms[0].key);
  const route = await digest(secret);
  const id = randomId();
  const { nonce } = await call("join", { id, route });
  const guest = await channel(secret, id, nonce, false);
  await call("send", { id, ...await guest.seal({ type: "join" }) });
  const pending = await call("poll", { id, seq: 0 });
  assert.equal((await guest.open(pending)).status, "pending");
  await host.command({ type: "approve", request: randomId() });
  assert.equal(opened, 0);
  await host.command({ type: "approve", request: snapshot.rooms[0].request });
  let packet = await call("poll", { id, seq: pending.seq });
  let frame = await guest.open(packet);
  if (frame.status === "starting") {
    packet = await call("poll", { id, seq: packet.seq });
    frame = await guest.open(packet);
  }
  assert.equal(opened, 1);
  assert.equal(frame.image, "first");
  await call("send", { id, ...await guest.seal({ events: [{ type: "text", text: "输入" }] }) });
  // The bad packet is processed after the valid command in the same peer queue.
  await call("send", { id, seq: 3, box: "broken" });
  await assert.rejects(call("poll", { id, seq: packet.seq }), { message: "invalidKey" });
  assert.equal(inputs, 0);
  await host.command({ type: "revoke", name });
  await assert.rejects(call("join", { id: randomId(), route }), { message: "revoked" });
});
