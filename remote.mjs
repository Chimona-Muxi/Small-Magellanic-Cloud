import { randomBytes } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";

const token = () => randomBytes(32).toString("base64url");
const pairingLifetimeMs = 30 * 60 * 1000;
const routePattern = /^[\da-f]{64}$/;

// A single paired Mac owns all routes. The relay never receives a passkey.
export function attachRemote(server, sameOrigin) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024, perMessageDeflate: false });
  let pair;
  let host;
  let routes = new Set();
  const peers = new Map();

  server.on("upgrade", (req, socket, head) => {
    if (req.url !== "/api/remote/socket" || !sameOrigin(req) || sockets.clients.size >= 32) {
      return socket.destroy();
    }
    sockets.handleUpgrade(req, socket, head, ws => sockets.emit("connection", ws, req));
  });

  function send(ws, data) {
    if (ws?.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 2 ** 21) return ws.terminate();
    ws.send(JSON.stringify(data));
  }

  const check = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 10000);
  check.unref();
  server.on("close", () => clearInterval(check));

  sockets.on("connection", (ws, req) => {
    const timer = setTimeout(() => ws.terminate(), 5000);
    ws.alive = true;
    ws.on("pong", () => { ws.alive = true; });
    ws.on("error", () => ws.terminate());
    let id;
    let start = 0;
    let count = 0;
    ws.on("message", raw => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - start >= 1000) { count = 0; start = Date.now(); }
      if (++count > (ws === host ? 500 : 100) || (ws !== host && raw.length > 32768)) return ws.terminate();
      let msg;
      try { msg = JSON.parse(raw); } catch { return ws.terminate(); }
      if (!msg || typeof msg !== "object") return ws.terminate();
      if (ws === host) {
        if (Array.isArray(msg.routes) && msg.routes.length <= 9 &&
            msg.routes.every(route => typeof route === "string" && routePattern.test(route))) {
          routes = new Set(msg.routes);
          for (const peer of peers.values()) if (!routes.has(peer.route)) peer.close(4001);
        } else {
          const peer = peers.get(msg.id);
          if (msg.close) peer?.close(4001);
          else if (typeof msg.box === "string") send(peer, { box: msg.box });
        }
      } else if (id) {
        if (typeof msg.box !== "string") return ws.terminate();
        send(host, { id, box: msg.box });
      } else if (!req.headers.origin && pair && pair.until > Date.now() && msg.pair === pair.key && !host) {
        clearTimeout(timer);
        host = ws;
        pair = null;
        send(ws, { paired: true });
      } else if (req.headers.origin && host && routes.has(msg.route) &&
          ![...peers.values()].some(p => p.route === msg.route)) {
        clearTimeout(timer);
        id = token();
        ws.route = msg.route;
        peers.set(id, ws);
        send(host, { id, route: msg.route });
      } else ws.close(4001);
    });

    ws.on("close", () => {
      clearTimeout(timer);
      if (ws === host) {
        host = null;
        routes.clear();
        for (const peer of peers.values()) peer.terminate();
        peers.clear();
      } else if (id && peers.delete(id)) send(host, { id, close: true });
    });
  });

  return {
    pair() {
      if (host) return null;
      pair = { key: token(), until: Date.now() + pairingLifetimeMs };
      return pair.key;
    }
  };
}
