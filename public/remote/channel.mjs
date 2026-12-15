// Each connection has fresh entropy from both endpoints. Ordered messages
// allow the AES-GCM nonce to be a direction bit and a strict counter.
const utf8 = new TextEncoder();
const decoder = new TextDecoder();
function encode(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}

function decode(text) {
  return Uint8Array.from(atob(text), c => c.charCodeAt(0));
}

export function salt() {
  return encode(crypto.getRandomValues(new Uint8Array(32)));
}

export async function routeFor(key) {
  const hash = await crypto.subtle.digest("SHA-256", utf8.encode(key));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function channel(key, hostSalt, peerSalt, isHost) {
  if (decode(hostSalt).length !== 32 || decode(peerSalt).length !== 32) throw Error("salt");
  const base = await crypto.subtle.importKey("raw", utf8.encode(key), "HKDF", false, ["deriveKey"]);
  const aes = await crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256", salt: decode(hostSalt), info: decode(peerSalt)
  }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  let incoming = 0;
  let outgoing = 0;
  function nonce(host, index) {
    const iv = new Uint8Array(12);
    iv[0] = Number(host);
    new DataView(iv.buffer).setBigUint64(4, BigInt(index));
    return { name: "AES-GCM", iv };
  }
  return {
    async seal(data) {
      const bytes = utf8.encode(JSON.stringify(data));
      return encode(new Uint8Array(await crypto.subtle.encrypt(nonce(isHost, outgoing++), aes, bytes)));
    },
    async open(box) {
      const bytes = await crypto.subtle.decrypt(nonce(!isHost, incoming++), aes, decode(box));
      return JSON.parse(decoder.decode(bytes));
    }
  };
}

export function credential(room, key) {
  const name = room.trim().normalize("NFC");
  if (!name || name.length > 40 || !/^[MG]-[A-Za-z0-9_-]{43}$/.test(key)) throw Error("invalid");
  return JSON.stringify([name, key]);
}
