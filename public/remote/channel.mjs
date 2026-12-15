const utf8 = new TextEncoder();
const decoder = new TextDecoder();

export function base64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let result = "";
  for (let i = 0; i < bytes.length; i += 8192) result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(result);
}

export function fromBase64(value) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(value);
  const binary = atob(value);
  const raw = new Uint8Array(binary.length);
  for (let i = 0; i < raw.length; i++) raw[i] = binary.charCodeAt(i);
  return raw;
}

export function randomId() {
  return base64(crypto.getRandomValues(new Uint8Array(32))).replaceAll("+", "-").replaceAll("/", "_").slice(0, 43);
}

export async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", utf8.encode(value));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

export function credential(name, key) {
  const normalized = name.trim().normalize("NFC");
  if (!normalized || normalized.length > 40 || /[\p{Cc}\p{Cf}]/u.test(normalized) || !/^[MG]-[\w-]{43}$/.test(key)) {
    throw Error("invalidKey");
  }
  return JSON.stringify([normalized, key]);
}

// A new connection generates a fresh client id and relay nonce. Each
// direction has its own IV namespace. Full snapshots may skip frame numbers.
export async function channel(secret, id, nonce, host) {
  const seed = await crypto.subtle.importKey("raw", utf8.encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256", salt: utf8.encode(nonce), info: utf8.encode("smc/2/" + id)
  }, seed, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  function params(fromHost, seq) {
    const iv = new Uint8Array(12);
    iv[0] = Number(fromHost);
    new DataView(iv.buffer).setBigUint64(4, BigInt(seq));
    return { name: "AES-GCM", iv };
  }
  let sent = 0;
  let received = 0;
  return {
    async seal(data) {
      const seq = ++sent;
      const bytes = await crypto.subtle.encrypt(params(host, seq), key, utf8.encode(JSON.stringify(data)));
      return { seq, box: base64(new Uint8Array(bytes)) };
    },
    async open({ seq, box }) {
      if (!Number.isSafeInteger(seq) || seq <= received || (host && seq !== received + 1)) throw Error("invalidKey");
      const raw = fromBase64(box);
      const data = await crypto.subtle.decrypt(params(!host, seq), key, raw);
      if (seq <= received) throw Error("invalidKey");
      received = seq;
      return JSON.parse(decoder.decode(data));
    }
  };
}

export const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export function transport(origin, request = fetch) {
  return async (action, body = {}, { signal, timeout = 18000, keepalive = false } = {}) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.throwIfAborted();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, timeout);
    try {
      const response = await request(origin + "/api/remote/" + action, {
        method: "POST", redirect: "error", cache: "no-store", keepalive,
        credentials: ["pair", "share"].includes(action) ? "same-origin" : "omit",
        signal: controller.signal, body: JSON.stringify(body),
        headers: { "Content-Type": "application/json", "X-SMC-Remote": "2" }
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) throw Error("login");
      if (!result || response.status >= 500 && !result.error) throw Error("network");
      if (!response.ok) throw Error(result.error || "network");
      return result;
    } catch (error) {
      if (error.name === "AbortError" || error instanceof TypeError) throw Error("network");
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  };
}

// Retries resend the same encrypted command and sequence number. A lost
// response must never duplicate a keystroke or create a second room.
export async function retry(task, signal, onRetry = () => {}, budget = 60000) {
  const start = Date.now();
  let pause = 500;
  while (true) {
    signal?.throwIfAborted();
    try { return await task(); }
    catch (error) {
      if (!["network", "reconnecting"].includes(error.message) || Date.now() - start >= budget) throw error;
      signal?.throwIfAborted();
      onRetry();
      await delay(pause);
      pause = Math.min(4000, pause * 2);
    }
  }
}
