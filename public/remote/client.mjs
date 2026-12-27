import { channel, credential, digest, randomId, retry } from "./channel.mjs";

export function readInvite(text, origin) {
  const lines = text.trim().split(/\r?\n/).map(line => line.trim());
  let name, key;
  if (lines.length === 1) {
    const url = new URL(lines[0]);
    if (url.origin !== origin || url.pathname !== "/remote/") throw Error("badInvite");
    const fields = new URLSearchParams(url.hash.slice(1));
    name = fields.get("room");
    key = fields.get("key");
  } else {
    if ([origin + "/remote/", origin + "/remote/#join"].includes(lines[0])) lines.shift();
    if (lines.length !== 2) throw Error("badInvite");
    [name, key] = lines;
  }
  if (!name || !key?.startsWith("G-")) throw Error("badInvite");
  credential(name, key);
  return { name, key };
}

export function connect(api, name, key, { update, state, end, resuming = false }) {
  const controller = new AbortController();
  const { signal } = controller;
  const id = randomId();
  let cipher, joined = false, pending = 0;
  let queue = Promise.resolve();
  let events = [];
  let painted;
  let timer;

  function close(reason) {
    if (signal.aborted) return;
    controller.abort();
    clearTimeout(timer);
    events = [];
    if (joined) api("leave", { id }, { keepalive: true, timeout: 3000 }).catch(() => {});
    if (reason) end(reason);
  }

  function call(action, data) {
    // A suspended tab can miss its leave request. Wait out the old lease
    // without replacing any active visitor or replaying their input.
    const waitForLease = resuming && action === "join";
    return retry(async () => {
      try { return await api(action, { id, ...data }, { signal }); }
      catch (error) {
        if (waitForLease && error.message === "occupied") throw Error("reconnecting");
        throw error;
      }
    }, signal, () => state("reconnecting"), waitForLease ? 95000 : undefined);
  }

  async function transmit(message) {
    signal.throwIfAborted();
    const packet = await cipher.seal(message);
    await call("send", packet);
  }

  function send(message) {
    if (!cipher || signal.aborted) return;
    // Frame receipts are cumulative. Never queue stale receipts ahead of input.
    if (message.type === "painted" && pending) { painted = message; return; }
    if (pending >= 24) return close("overload");
    pending++;
    queue = queue.then(() => transmit(message)).catch(err => close(err.message)).finally(() => {
      pending--;
      if (!pending && painted) {
        const receipt = painted;
        painted = null;
        send(receipt);
      }
      if (events.length && pending <= 1) flush();
    });
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (events.length) send({ events: events.splice(0) });
  }

  function input(event) {
    if (signal.aborted) return;
    // Only the latest position matters while an encrypted POST is in flight.
    if (events.at(-1)?.type === "move") events.pop();
    if (event.type === "wheel" && events.at(-1)?.type === "wheel") {
      event = { ...event, delta: Math.max(-1200, Math.min(1200, events.pop().delta + event.delta)) };
    }
    events.push(event);
    if (events.length >= 32) return flush();
    if (pending) return;
    if (event.type === "click" || event.type === "wheel" || (event.type === "text" && event.text.length > 1)) return flush();
    timer ??= setTimeout(flush, event.type === "move" ? 65 : 25);
  }

  async function run() {
    const secret = credential(name, key);
    const { nonce } = await call("join", { route: await digest(secret) });
    joined = true;
    cipher = await channel(secret, id, nonce, false);
    await transmit({ type: "join" });
    let seq = 0;
    while (!signal.aborted) {
      const packet = await call("poll", { seq });
      signal.throwIfAborted();
      state("online");
      if (!packet.seq) continue;
      const message = await cipher.open(packet);
      signal.throwIfAborted();
      seq = packet.seq;
      update(message);
    }
  }
  run().catch(err => close(err.message));
  return { send, input, close };
}
