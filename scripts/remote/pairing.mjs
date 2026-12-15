import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { routeFor } from "../../public/remote/channel.mjs";

// A short-lived local popup bridges the signed-in tab and the Mac. No
// credentials in URLs, local storage, the clipboard or command arguments.
export async function pairingBridge(origin, pair, onTimeout, lifetime = 5 * 60000) {
  const proof = randomBytes(32).toString("hex");
  const challenge = await routeFor(proof);
  let used = false;
  const server = createServer(async (req, res) => {
    const reply = (status, data = "") => {
      res.writeHead(status, {
        "Cache-Control": "no-store",
        "Content-Type": req.method === "GET" ? "text/html; charset=utf-8" : "application/json",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; connect-src 'self'; frame-ancestors 'none'; script-src 'nonce-" + proof + "'"
      });
      res.end(data);
    };
    if (used || req.headers.host !== local.host || req.url !== "/smc-pair/" + challenge) return reply(403);
    if (req.method === "GET") {
      return reply(200, `<!doctype html><meta charset="utf-8"><title>Small Magellanic Cloud</title>
        <p>正在连接 Mac…</p>
        <script nonce="${proof}">
          const site = ${JSON.stringify(origin)};
          const owner = window.opener;
          window.addEventListener("message", async function receive(event) {
            if (!owner || event.source !== owner || event.origin !== site || !event.data?.pair) return;
            window.removeEventListener("message", receive);
            try {
              const response = await fetch(location.pathname, {
                method: "POST", headers: {"X-SMC-Proof": "${proof}", "X-SMC-Pair": event.data.pair}
              });
              if (!response.ok) throw Error();
              owner.postMessage(await response.json(), site);
            } catch { owner.postMessage({failed: true}, site); }
          });
          owner?.postMessage({ proof: "${proof}" }, site);
        </script>`);
    }
    const token = req.headers["x-smc-pair"];
    if (req.method !== "POST" || req.headers.origin !== local.origin || req.headers["x-smc-proof"] !== proof ||
        !/^[A-Za-z0-9_-]{43}$/.test(token || "")) return reply(403);
    used = true;
    close();
    try { reply(200, JSON.stringify({ master: await pair(token) })); }
    catch { reply(502); }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const local = new URL("http://127.0.0.1:" + server.address().port);
  const timeout = setTimeout(() => { close(); onTimeout(); }, lifetime);
  function close() {
    clearTimeout(timeout);
    server.close();
  }
  return { url: origin + "/remote/#mac=" + local.port + "." + challenge, close };
}
