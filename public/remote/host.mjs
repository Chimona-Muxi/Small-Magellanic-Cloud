import { broadcast } from "./live.mjs";
import { channel, credential, delay, digest, randomId, retry } from "./channel.mjs";

const minute = 60000;

// The same room lifecycle runs in the Mac helper for isolated control and
// in the owner's tab for view-only sharing. Only the former accepts input.
export async function startHost({ api, code, name = "Mac", targets, open, update, state, log = () => {} }) {
  const sharing = !code;
  const master = "M-" + randomId();
  const secret = credential(name, master);
  const root = await digest(secret);
  const token = randomId();
  const stop = new AbortController();
  const { signal } = stop;
  const rooms = new Map();
  const peers = new Map();
  let version = 0;
  let manager;
  let lastSync = Date.now();
  let online = false;
  let timer;

  function status(next) {
    if (next === online || signal.aborted) return;
    online = next;
    state?.(next ? "online" : "reconnecting");
  }

  const post = (action, data) => retry(
    () => api(action, { token, ...data }, { signal }), signal, () => status(false)
  );
  await retry(() => api(sharing ? "share" : "register", { code, token, root }), signal, undefined, 20000);

  async function publish(peer, payload) {
    if (peer.abort.signal.aborted) return;
    const packet = await peer.cipher.seal(payload);
    await retry(() => api("publish", { token, id: peer.id, allowFiles: Boolean(payload.transfer), ...packet }, { signal: peer.abort.signal, lifetime: signal }),
      peer.abort.signal, () => status(false));
  }

  function report(extra = {}) {
    if (signal.aborted) return;
    const snapshot = {
      rooms: [...rooms.values()].map(r => ({
        name: r.name, key: r.key, target: r.target, until: r.until,
        interactive: Boolean(r.peer?.session?.control), approval: r.approval, status: r.peer?.status || "idle", request: r.peer?.request
      })),
      ...extra
    };
    if (manager) {
      const current = manager;
      publish(current, snapshot).catch(() => drop(current));
    }
    if (sharing) {
      const active = [...peers.values()].find(p => p.status === "active" && p.transfer);
      if (active) snapshot.transfer = { ...active.transfer, token };
    }
    update?.(snapshot);
  }

  function drop(peer, reason) {
    if (!peers.delete(peer.id)) return;
    peer.abort.abort();
    if (manager === peer) manager = null;
    if (peer.room?.peer === peer) {
      peer.room.peer = null;
      log("访客已离开");
      report();
    }
    if (reason && !signal.aborted) {
      post("drop", { id: peer.id, reason }).catch(() => {});
    }
  }

  function shutdown(reason = "ended") {
    if (signal.aborted) return;
    stop.abort();
    clearInterval(timer);
    for (const peer of peers.values()) drop(peer);
    rooms.clear();
    state?.(reason);
    return api("stop", { token }, { keepalive: true, timeout: 3000 }).catch(() => {});
  }

  async function stream(peer, control = false) {
    const { room, abort } = peer;
    try {
      peer.status = "starting";
      report();
      await publish(peer, { status: "starting", target: room.target, until: room.until });
      abort.signal.throwIfAborted();
      peer.session = await open(room.target, abort.signal, control, focus => {
        if (control && peer.status === "active" && !abort.signal.aborted && peer.video?.live) {
          publish(peer, { status: "active", target: room.target, until: room.until, focus }).catch(() => {});
        }
      });
      if (abort.signal.aborted) return peer.session.close?.();
      if (sharing && peer.session.files !== false) peer.transfer = { id: peer.id, secret: randomId() };
      if (peer.session.stream) {
        const { turn } = await api("ice", { id: peer.id, token }, {
          signal: abort.signal, timeout: 3500
        }).catch(() => ({}));
        if (abort.signal.aborted) return;
        const input = peer.session.control ? event => {
          if (peer.status === "active" && room.until > Date.now() && !abort.signal.aborted) peer.session.input(event);
        } : null;
        peer.video = broadcast(peer.session.stream, abort.signal, turn, input, peer.session.videoStatus);
      }
      let last, lastFocus, offered, still = 0, lastDomain, sentAt = 0, reduceUntil = 0;
      peer.frames = peer.painted = 0;
      const sending = new Set();
      while (!abort.signal.aborted && room.until > Date.now()) {
        if (peer.video?.live) {
          if (Date.now() - lastSync > 20000) return drop(peer, "interrupted");
          last = null;
          await delay(150);
          continue;
        }
        const fast = Boolean(peer.session.stream || peer.session.videoStatus);
        // Bound unpainted snapshots, but still allow a lost acknowledgement
        // or a suspended visitor to recover with a fresh frame.
        const push = fast && peer.session.videoStatus && api.live?.(signal);
        if (push && (sending.size >= 3 || peer.frames - peer.painted >= 4)) reduceUntil = Date.now() + 1200;
        if (sending.size >= 4) { await Promise.race(sending); continue; }
        if (fast && peer.frames - peer.painted >= (push ? 5 : 2) && Date.now() - sentAt < 1000) {
          await delay(push ? 10 : 45);
          continue;
        }
        let frame = await peer.session.frame(fast, Boolean(push), Date.now() < reduceUntil);
        const offer = peer.video?.offer;
        const changed = frame.focus !== lastFocus || frame.image !== last || frame.domain !== lastDomain || offer !== offered;
        if (changed) still = 0;
        const refine = fast && !peer.session.videoStatus && !changed && ++still === 16;
        if (changed || refine) {
          lastFocus = frame.focus;
          last = frame.image;
          lastDomain = frame.domain;
          offered = offer;
          if (refine) frame = await peer.session.frame(false);
          if (abort.signal.aborted || room.until <= Date.now()) return;
          if (peer.video?.live) continue;
          sentAt = Date.now();
          const published = publish(peer, { frameId: fast ? ++peer.frames : undefined, status: "active", target: room.target, until: room.until,
            ...frame, offer, transfer: peer.transfer });
          // Full snapshots may skip sequence numbers. Keep the first frame
          // ordered, then overlap uploads while the receiver is painting.
          if (push && peer.status === "active") {
            const task = published.catch(() => {
              if (!abort.signal.aborted) drop(peer, "interrupted");
            }).finally(() => sending.delete(task));
            sending.add(task);
          } else await published;
          if (peer.status !== "active") {
            peer.status = "active";
            log("访客已连接");
            report();
          }
        }
        if (push) { await delay(changed ? Math.max(1, 32 - (Date.now() - sentAt)) : 8); continue; }
        await delay(sharing ? (changed ? Math.max(0, 65 - (Date.now() - sentAt)) : 65) : 120);
      }
    } catch (error) {
      if (!abort.signal.aborted) drop(peer, error.message === "network" ? "interrupted" : "failed");
    }
  }

  async function routes() {
    await post("routes", {
      version: ++version,
      rooms: [...rooms.values()].map(({ route, until }) => ({ route, until }))
    });
  }

  function remove(room) {
    rooms.delete(room.route);
    if (room.peer) drop(room.peer, room.until <= Date.now() ? "expired" : "revoked");
  }

  async function command(message) {
    if (signal.aborted) return;
    const { type, target, minutes } = message;
    if (type === "issue") {
      const label = typeof message.name === "string" && message.name.trim().normalize("NFC");
      if (!label || label.length > 40 || /[\p{Cc}\p{Cf}]/u.test(label) || rooms.size >= 8 ||
          [...rooms.values()].some(room => room.name === label) || !targets.includes(target) ||
          ![15, 30, 60, 120].includes(minutes)) return report({ error: "invalid" });
      const key = "G-" + randomId();
      const guest = credential(label, key);
      const route = await digest(guest);
      const room = {
        name: label, key, route, secret: guest, target, until: Date.now() + minutes * minute,
        approval: sharing || message.approval !== false
      };
      rooms.set(route, room);
      await routes();
      return report({ created: label });
    }
    for (const room of rooms.values()) {
      const peer = room.peer;
      if (type === "stop" || (type === "revoke" && room.name === message.name)) remove(room);
      else if (peer?.status === "pending" && message.request === peer.request && room.until > Date.now()) {
        if (type === "approve" || type === "interact") void stream(peer, type === "interact");
        if (type === "deny") drop(peer, "denied");
      }
    }
    if (type === "revoke" || type === "stop") await routes();
    report();
  }

  async function receive(peer, packet) {
    const msg = await peer.cipher.open(packet);
    if (peer.abort.signal.aborted) return;
    const room = peer.room;
    if (!peer.status) {
      if (msg.type !== "join") throw Error("invalidKey");
      if (!room) {
        if (sharing) throw Error("invalidKey");
        peer.status = "manager";
        manager = peer;
        return report();
      }
      if (room.until <= Date.now() || !rooms.has(room.route)) return drop(peer, "expired");
      room.peer = peer;
      if (!room.approval) return void stream(peer);
      peer.status = "pending";
      peer.deadline = Date.now() + 10 * minute;
      log("收到加入请求，请在网页中确认");
      report();
      return publish(peer, { status: "pending", target: room.target, until: room.until });
    }
    if (manager === peer) return command(msg);
    if (peer.status !== "active" || room.until <= Date.now()) return;
    if (sharing && msg.type === "painted") {
      if (Number.isInteger(msg.frameId) && msg.frameId > peer.painted && msg.frameId <= peer.frames) {
        peer.painted = msg.frameId;
      }
      return;
    }
    if (sharing && msg.type) return peer.video?.receive(msg);
    if (sharing && !peer.session.control) return;
    for (const event of (Array.isArray(msg.events) ? msg.events.slice(0, 48) : [])) {
      if (peer.abort.signal.aborted || room.until <= Date.now()) return;
      await peer.session.input(event);
    }
  }

  async function sync() {
    let revision = 0;
    while (!signal.aborted) {
      const ack = Object.fromEntries([...peers].map(([id, p]) => [id, p.processed]));
      const result = await post("sync", { revision, ack });
      if (signal.aborted) break;
      lastSync = Date.now();
      status(true);
      revision = result.revision;
      for (const peer of peers.values()) {
        if (!result.peers.some(p => p.id === peer.id)) drop(peer);
      }
      for (const { id, route, nonce, inbox } of result.peers) {
        let peer = peers.get(id);
        if (!peer) {
          const room = rooms.get(route);
          if (!room && route !== root) continue;
          const cipher = await channel(room?.secret || secret, id, nonce, true);
          peer = { id, room, cipher, abort: new AbortController(), request: randomId(), received: 0, processed: 0,
            deadline: Date.now() + minute, chain: Promise.resolve() };
          peers.set(id, peer);
        }
        for (const packet of inbox) {
          if (packet.seq <= peer.received) continue;
          peer.received = packet.seq;
          peer.chain = peer.chain.then(async () => {
            if (peer.abort.signal.aborted) return;
            await receive(peer, packet);
            peer.processed = packet.seq;
          }).catch(() => drop(peer, "invalidKey"));
        }
      }
    }
  }

  timer = setInterval(() => {
    const now = Date.now();
    if (now - lastSync >= 90000) return void shutdown("offline");
    if (now - lastSync > 20000) status(false);
    let changed = false;
    for (const room of rooms.values()) {
      if (room.until <= now) { remove(room); changed = true; }
    }
    if (changed) {
      routes().catch(() => shutdown("offline"));
      report();
    }
    for (const peer of peers.values()) {
      if ((!peer.status || peer.status === "pending") && now >= peer.deadline) drop(peer, "noApproval");
    }
  }, 1000);
  status(true);
  sync().catch(error => shutdown(error.message === "restart" ? "restart" : "offline"));
  return { master, command, shutdown, signal };
}
