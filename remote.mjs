import { WebSocketServer } from "ws";
import { chunkEnvelope, maxChunks } from "./public/remote/file-limits.mjs";
import { envelopeLimit } from "./public/remote/quality.mjs";
import { createHmac, randomBytes } from "node:crypto";

const token = () => randomBytes(32).toString("base64url");
const idOK = value => typeof value === "string" && /^[\w-]{43}$/.test(value);
const routeOK = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const positive = n => Number.isSafeInteger(n) && n > 0;
const reasons = new Set(["denied", "expired", "revoked", "failed", "ended", "interrupted", "invalidKey", "noApproval"]);
const minute = 60000;
const lease = 90000;
const waitMs = 7000;

function fail(error, status = 400) {
  throw Object.assign(new Error(error), { status });
}

// One replaceable waiter per endpoint. Dropped HTTP responses are harmless:
// commands stay queued until acknowledged, and frames are complete snapshots.
function waitForChange(item, res) {
  item.wake?.();
  return new Promise(resolve => {
    function done() {
      clearTimeout(timer);
      res.off("close", done);
      item.wake = null;
      resolve();
    }
    const timer = setTimeout(done, waitMs);
    item.wake = done;
    res.once("close", done);
    if (res.destroyed) done();
  });
}

export function createRelay({ now = Date.now } = {}) {
  const hosts = new Map();
  const peers = new Map();
  const ended = new Map();
  const retired = new Map();
  let pair;

  function changed(host) {
    host.revision++;
    host.wake?.();
  }

  function remember(map, key, reason) {
    map.set(key, { reason, until: now() + 10 * minute });
    if (map.size > 512) map.delete(map.keys().next().value);
  }

  function disconnect(peer, reason) {
    if (!peers.delete(peer.id)) return;
    remember(ended, peer.id, reason);
    peer.host.peers.delete(peer.id);
    peer.wake?.();
    if (peer.files) {
      for (const slot of peer.files) {
        slot.file = null;
        slot.wake?.();
      }
      peer.files = null;
    }
    changed(peer.host);
  }

  function removeHost(host, reason) {
    hosts.delete(host.token);
    for (const route of host.routes.keys()) remember(retired, route, reason);
    for (const peer of host.peers.values()) disconnect(peer, reason);
    host.wake?.();
  }

  function prune() {
    for (const map of [ended, retired]) {
      for (const [key, item] of map) if (item.until <= now()) map.delete(key);
    }
    for (const host of hosts.values()) {
      if (now() - host.seen >= lease) removeHost(host, "offline");
      else for (const [route, until] of host.routes) {
        if (until <= now()) {
          host.routes.delete(route);
          remember(retired, route, "expired");
        }
      }
    }
    for (const peer of peers.values()) {
      for (const slot of peer.files || []) if (slot.file?.until <= now()) slot.file = null;
      if (!peer.host.routes.has(peer.route)) disconnect(peer, "expired");
      else if (now() - peer.seen >= lease) disconnect(peer, "interrupted");
    }
  }

  function register({ code, token: secret, root }, local) {
    if (!idOK(secret) || !routeOK(root)) fail("invalidKey");
    const existing = hosts.get(secret);
    if (existing?.root === root) return {};
    if (existing || hosts.size >= 4) fail("busy", 409);
    if (!local) {
      if (!pair || pair.until <= now() || code !== pair.key) fail("pairExpired", 403);
      pair = null;
    }
    hosts.set(secret, {
      token: secret, root, local, seen: now(), revision: 1, version: 0,
      routes: new Map([[root, Infinity]]), peers: new Map()
    });
    return {};
  }

  function join({ id, route }) {
    if (!idOK(id) || !routeOK(route)) fail("invalidKey");
    const prior = peers.get(id);
    if (prior?.route === route) return { nonce: prior.nonce };
    if (prior || ended.has(id)) fail(ended.get(id)?.reason || "occupied", 409);
    const host = [...hosts.values()].find(h => h.routes.has(route));
    if (!host) fail(retired.get(route)?.reason || (hosts.size ? "invalidKey" : "offline"), 404);
    if (now() - host.seen > 25000) fail("reconnecting", 503);
    if ([...host.peers.values()].some(p => p.route === route)) fail("occupied", 409);
    const peer = {
      id, nonce: token(), route, host, seen: now(), inbox: [], received: 0, seq: 0
    };
    peers.set(id, peer);
    host.peers.set(id, peer);
    changed(host);
    return { nonce: peer.nonce };
  }

  async function attachment(peer, body, res) {
    if (!peer?.files || (body.token !== undefined && body.token !== peer.host.token)) fail("ended", 410);
    const sender = body.token === undefined ? 0 : 1;
    const { op, file, index, count, box } = body;
    const slot = peer.files[op === "put" || op === "cancel" ? sender : 1 - sender];
    if (op === "wait") {
      if (!slot.file?.complete) await waitForChange(slot, res);
      if (!peer.files) fail("ended", 410);
      const current = slot.file;
      return current?.complete ? { file: current.id, box: current.parts[0] } : {};
    }
    if (!idOK(file)) fail("invalid");
    if (op === "put") {
      if (!positive(count) || count > maxChunks || !Number.isInteger(index) || index < 0 || index > count ||
          typeof box !== "string" || !box.length || box.length > (index ? chunkEnvelope : 4096)) fail("invalid");
      if (!index && (!slot.file || slot.file.until <= now())) {
        slot.file = { id: file, count, parts: [], complete: false };
      }
      const entry = slot.file;
      if (entry?.id !== file) fail("occupied", 409);
      if (entry.count !== count || index > entry.parts.length) fail("invalid");
      if (index < entry.parts.length) {
        if (entry.parts[index] !== box) fail("invalid");
        return {};
      }
      entry.parts.push(box);
      entry.complete = index === count;
      entry.until = now() + (entry.complete ? 10 * minute : lease);
      if (entry.complete) slot.wake?.();
      return {};
    }
    if (slot.file?.id !== file) fail("expired", 410);
    if (op === "dismiss" || op === "cancel") {
      slot.file = null;
      return {};
    }
    if (op !== "get" || !slot.file.complete || !positive(index) || index > slot.file.count) fail("invalid");
    return { box: slot.file.parts[index] };
  }

  async function dispatch(action, body, res) {
    prune();
    if (action === "pair") {
      pair = { key: token(), until: now() + 30 * minute };
      return pair;
    }
    if (action === "register" || action === "share") return register(body, action === "share");
    if (action === "join") return join(body);

    const { id, seq, box } = body;
    const peer = peers.get(id);
    if (action === "file") return attachment(peer, body, res);
    if (["poll", "send", "leave"].includes(action)) {
      if (!peer) fail(ended.get(id)?.reason || "ended", 410);
      if (action === "leave") {
        disconnect(peer, "ended");
        return {};
      }
      peer.seen = now();
      if (action === "send") {
        if (!positive(seq) || typeof box !== "string" || box.length > 48000) fail("invalid");
        if (seq <= peer.received) return {};
        if (seq !== peer.received + 1 || peer.inbox.length >= 20) fail("overload", 429);
        peer.inbox.push({ seq, box });
        peer.received = seq;
        changed(peer.host);
        return {};
      }
      if (peer.seq === seq) await waitForChange(peer, res);
      if (!peers.has(id)) fail(ended.get(id)?.reason || "ended", 410);
      if (now() - peer.host.seen > 25000) fail("reconnecting", 503);
      return peer.seq > seq ? { seq: peer.seq, box: peer.box } : {};
    }

    const host = hosts.get(body.token);
    if (!host) fail("restart", 410);
    if (action === "stop") {
      removeHost(host, "ended");
      return {};
    }
    if (action === "routes") {
      if (!positive(body.version) || !Array.isArray(body.rooms) || body.rooms.length > 8) fail("invalid");
      if (body.version <= host.version) return {};
      const routes = new Map([[host.root, Infinity]]);
      for (const room of body.rooms) {
        if (!routeOK(room?.route) || !positive(room.until) || room.route === host.root) fail("invalid");
        routes.set(room.route, room.until);
      }
      for (const [route, until] of host.routes) {
        if (!routes.has(route)) remember(retired, route, until <= now() ? "expired" : "revoked");
      }
      host.routes = routes;
      host.version = body.version;
      for (const p of host.peers.values()) {
        if (!routes.has(p.route)) disconnect(p, retired.get(p.route)?.reason || "revoked");
      }
      return {};
    }
    if (action === "sync") {
      host.seen = now();
      for (const p of host.peers.values()) {
        const ack = body.ack?.[p.id];
        if (positive(ack)) p.inbox = p.inbox.filter(msg => msg.seq > ack);
      }
      if (body.revision === host.revision) await waitForChange(host, res);
      if (!hosts.has(host.token)) fail("restart", 410);
      return {
        revision: host.revision,
        peers: Array.from(host.peers.values(), ({ id, route, nonce, inbox }) => ({ id, route, nonce, inbox }))
      };
    }
    if (!peer || peer.host !== host) fail("ended", 410);
    if (action === "ice") {
      const urls = process.env.SMC_TURN_URL;
      const secret = process.env.SMC_TURN_SECRET;
      if (!host.local || peer.route === host.root || !secret || !/^turns?:[^\s@]+$/i.test(urls || "")) return {};
      const until = Math.min(host.routes.get(peer.route), now() + 120 * minute);
      const username = Math.ceil(until / 1000) + ":" + token().slice(0, 16);
      const credential = createHmac("sha1", secret).update(username).digest("base64");
      return { turn: { urls, username, credential } };
    }
    if (action === "drop") {
      disconnect(peer, reasons.has(body.reason) ? body.reason : "ended");
      return {};
    }
    if (action !== "publish" || !positive(seq) || typeof box !== "string" || box.length > envelopeLimit) fail("invalid");
    if (seq > peer.seq) {
      if (body.allowFiles && host.local && peer.route !== host.root && !peer.files &&
          ![...host.peers.values()].some(other => other.files)) peer.files = [{}, {}];
      peer.seq = seq;
      peer.box = box;
      peer.wake?.();
    }
    return {};
  }

  return { dispatch, prune };
}

// Reuse the HTTP relay's authorization, expiry, ciphertext and replay checks.
// A subscriber gets only the newest snapshot, with no per-frame poll round trip.
function attachSocket(server, relay, sameOrigin) {
  const subscriptions = new Map();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: envelopeLimit + 1024, perMessageDeflate: false });
  server.on("upgrade", (req, socket, head) => {
    if (req.url !== "/api/remote/live" || !req.headers.origin || !sameOrigin(req) ||
        sockets.clients.size >= 128) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, ws => {
      ws.on("error", () => ws.terminate());
      let watching, outstanding = 0, alive = true;
      const ping = setInterval(() => {
        if (!alive) return ws.terminate();
        alive = false;
        ws.ping();
      }, 20000);
      ws.on("pong", () => { alive = true; });
      ws.on("close", () => {
        clearInterval(ping);
        if (subscriptions.get(watching) === ws) subscriptions.delete(watching);
      });
      ws.on("message", async bytes => {
        let n;
        try {
          const { action, body, serial } = JSON.parse(bytes.toString());
          if (!positive(serial) || !body || !["poll","publish","send","sync"].includes(action) ||
              outstanding >= 8 || (action === "poll" && watching)) return ws.terminate();
          if (action !== "publish" && bytes.length > 52024) return ws.terminate();
          n = serial;
          outstanding++;
          if (action === "poll") {
            if (!idOK(body.id) || !Number.isSafeInteger(body.seq) || body.seq < 0) return ws.terminate();
            watching = body.id;
            subscriptions.get(watching)?.terminate();
            subscriptions.set(watching, ws);
          }
          do {
            const result = await relay.dispatch(action, body, ws);
            if (ws.readyState !== 1 || (watching && subscriptions.get(watching) !== ws)) return;
            if (ws.bufferedAmount > envelopeLimit) return ws.terminate();
            ws.send(JSON.stringify({ n, result }));
            if (result.seq) body.seq = result.seq;
            else if (action === "poll") await new Promise(resolve => setTimeout(resolve, 80));
          } while (action === "poll" && ws.readyState === 1);
        } catch (err) {
          if (!n || !err.status) return ws.terminate();
          if (ws.readyState === 1) ws.send(JSON.stringify({ n, error: err.message }));
        } finally {
          if (n) outstanding--;
        }
      });
    });
  });
}

export function remoteHandler({ server, sameOrigin, requirePrivateSession, readBufferBody, privateJson }) {
  const relay = createRelay();
  if (server) attachSocket(server, relay, sameOrigin);
  setInterval(relay.prune, 5000).unref();
  return async function handle(req, res, url) {
    const action = url.pathname.slice("/api/remote/".length);
    if (req.method !== "POST" || !sameOrigin(req) || req.headers["x-smc-remote"] !== "2") {
      return privateJson(res, 403, { error: "invalid" });
    }
    if (action === "pair" || action === "share") {
      if (!req.headers.origin) return privateJson(res, 403, { error: "login" });
      if (!await requirePrivateSession(req, res)) return;
    }
    try {
      const limit = action === "publish" ? envelopeLimit : action === "file" ? chunkEnvelope : 51000;
      const body = JSON.parse(await readBufferBody(req, limit + 1024));
      const result = await relay.dispatch(action, body, res);
      if (!res.destroyed) privateJson(res, 200, result);
    } catch (error) {
      if (!res.destroyed) privateJson(res, error.status || 400, { error: error.status ? error.message : "invalid" });
    }
  };
}
