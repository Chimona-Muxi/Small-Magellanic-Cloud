import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

const loopback = "127.0.0.1";
const lifetimeMs = 30 * 60 * 1000;

function checkOrigin(address) {
  const url = new URL(address);
  const development = url.protocol === "http:" && [loopback, "localhost"].includes(url.hostname);
  if ((!development && url.protocol !== "https:") || url.origin !== address) {
    throw new Error("Invalid pairing origin");
  }
}

// The signed-in tab checks the proof against the hash in its URL fragment.
// Only the exact opener can send the one-time code or receive the master key.
function popup(origin, nonce, proof) {
  return `<!doctype html>
    <html lang="zh-CN"><head><meta charset="utf-8"><title>连接 Mac</title></head>
    <body><p role="status">正在连接 Mac…</p>
    <script nonce="${nonce}">
      const openerTab = window.opener;
      const site = ${JSON.stringify(origin)};
      const proof = "${proof}";
      function notify(message) {
        if (!openerTab || openerTab.closed) {
          document.querySelector("p").textContent = "请回到开房间页面重新确认配对。";
          return;
        }
        openerTab.postMessage(message, site);
      }
      window.addEventListener("message", async function receive(event) {
        if (!openerTab || event.source !== openerTab || event.origin !== site ||
            typeof event.data?.pair !== "string") return;
        window.removeEventListener("message", receive);
        try {
          const response = await fetch(location.pathname, {
            method: "POST", credentials: "omit", redirect: "error",
            headers: { "X-SMC-Proof": proof, "X-SMC-Pair": event.data.pair }
          });
          if (!response.ok) throw Error();
          notify(await response.json());
        } catch {
          notify({ failed: true });
        }
      });
      notify({ proof });
    </script></body></html>`;
}

export async function pairingBridge(origin, pair, onTimeout, lifetime = lifetimeMs) {
  checkOrigin(origin);
  const proof = randomBytes(32).toString("hex");
  const challenge = createHash("sha256").update(proof).digest("hex");
  const path = "/smc-pair/" + challenge;
  let busy = false;
  let stopped = false;
  const server = createServer({ maxHeaderSize: 8192 }, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Connection", "close");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (stopped || req.headers.host !== local.host || req.url !== path) {
      return res.writeHead(403).end();
    }
    if (req.method === "GET") {
      const nonce = randomBytes(24).toString("base64");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; script-src 'nonce-" + nonce + "'"
      });
      return res.end(popup(origin, nonce, proof));
    }

    const token = req.headers["x-smc-pair"];
    if (req.method !== "POST" || req.headers.origin !== local.origin || req.headers["x-smc-proof"] !== proof ||
        !/^[A-Za-z0-9_-]{43}$/.test(token || "")) return res.writeHead(403).end();
    if (busy) return res.writeHead(409).end();

    busy = true;
    try {
      const master = await pair(token);
      if (stopped) return;
      if (!/^M-[A-Za-z0-9_-]{43}$/.test(master)) throw new Error("Invalid master key");
      // Flush this reply before closing the listener and any speculative
      // browser connections. An idle preconnect can otherwise keep Node alive.
      res.once("close", close);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ master }));
      if (res.destroyed) close();
    } catch {
      busy = false;
      if (!stopped && !res.destroyed) res.writeHead(502).end();
    }
  });

  server.listen(0, loopback);
  await once(server, "listening");
  const local = new URL("http://" + loopback + ":" + server.address().port);
  const expiry = setTimeout(() => {
    close();
    onTimeout();
  }, lifetime);

  function close() {
    if (stopped) return;
    stopped = true;
    clearTimeout(expiry);
    server.close();
    server.closeAllConnections();
  }
  return { url: origin + "/remote/#mac=" + local.port + "." + challenge, close };
}
