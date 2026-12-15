import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { connect } from "node:net";
import { pairingBridge } from "../scripts/remote/pairing.mjs";

const site = "https://example.invalid";
const token = () => randomBytes(32).toString("base64url");

async function fixture(t, pair) {
  const bridge = await pairingBridge(site, pair, () => assert.fail("early timeout"));
  t.after(bridge.close);
  const [port, challenge] = new URL(bridge.url).hash.slice(5).split(".");
  const origin = "http://127.0.0.1:" + port;
  const url = origin + "/smc-pair/" + challenge;
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const html = await response.text();
  const proof = html.match(/const proof = "([a-f0-9]{64})"/)?.[1];
  assert.equal(createHash("sha256").update(proof).digest("hex"), challenge);
  assert.ok(!bridge.url.includes(proof));
  function post(overrides = {}) {
    return fetch(url, {
      method: "POST", headers: { origin, "x-smc-proof": proof, "x-smc-pair": token(), ...overrides }
    });
  }
  return { url, post, port };
}

test("pairing requires the expected site, loopback origin, proof, path and code", async t => {
  await assert.rejects(pairingBridge("http://example.invalid"), /Invalid pairing origin/);
  await assert.rejects(pairingBridge(site + "/remote/"), /Invalid pairing origin/);
  let calls = 0;
  const { url, post } = await fixture(t, () => { calls++; });
  assert.equal((await fetch(url + "/other")).status, 403);
  assert.equal((await post({ origin: site })).status, 403);
  assert.equal((await post({ "x-smc-proof": "wrong" })).status, 403);
  assert.equal((await post({ "x-smc-pair": "wrong" })).status, 403);
  assert.equal(calls, 0);
});

test("a failed pairing can retry, only one succeeds and all sockets close", { timeout: 5000 }, async t => {
  let release, started;
  const ready = new Promise(resolve => { started = resolve; });
  const pending = new Promise(resolve => { release = resolve; });
  const master = "M-" + token();
  let attempts = 0;
  const { url, port, post } = await fixture(t, async () => {
    if (++attempts === 1) throw Error("temporary network failure");
    started();
    return pending;
  });
  const idle = connect(Number(port), "127.0.0.1");
  t.after(() => idle.destroy());
  await once(idle, "connect");
  const disconnected = once(idle, "close");
  assert.equal((await post()).status, 502);
  const request = post();
  await ready;
  assert.equal((await post()).status, 409);
  release(master);
  assert.deepEqual(await (await request).json(), { master });
  await disconnected;
  await assert.rejects(fetch(url));
  assert.equal(attempts, 2);
});

test("expiry shuts down loopback and cannot consume a code", { timeout: 3000 }, async () => {
  let notify;
  const expired = new Promise(resolve => { notify = resolve; });
  const bridge = await pairingBridge(site, () => assert.fail("paired after expiry"), notify, 20);
  await expired;
  bridge.close();
  const [port, hash] = new URL(bridge.url).hash.slice(5).split(".");
  await assert.rejects(fetch("http://127.0.0.1:" + port + "/smc-pair/" + hash));
});
