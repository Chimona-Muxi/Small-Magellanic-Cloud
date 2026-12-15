import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { pairingBridge } from "./pairing.mjs";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { WebSocket } from "ws";
import { credential, channel, routeFor, salt } from "../../public/remote/channel.mjs";
import { launchBrowser, openRoom, targets } from "./browser.mjs";

const key = prefix => prefix + "-" + randomBytes(32).toString("base64url");
const minute = 60000;

export async function connectHost(address, pair, name, browser, onReady, log = console.log) {
  const url = new URL(address);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw Error("HTTPS required");
  }
  const master = key("M");
  const secret = credential(name, master);
  const root = await routeFor(secret);
  const rooms = new Map();
  const peers = new Map();
  let manager;
  const socket = new WebSocket(url.origin.replace(/^http/, "ws") + "/api/remote/socket",
    { maxPayload: 65536, handshakeTimeout: 15000, perMessageDeflate: false });
  const send = msg => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
  };
  const publish = () => send({ routes: [root, ...rooms.keys()] });
  function report(extra = {}) {
    manager?.write({ rooms: [...rooms.values()].map(({ name, target, until, approval, peer }) =>
      ({ name, target, until, approval, status: peer?.status || "idle", request: peer?.id })), ...extra });
  }

  function drop(peer) {
    if (!peers.delete(peer.id)) return;
    clearTimeout(peer.timer);
    clearTimeout(peer.frameTimer);
    if (peer === manager) manager = null;
    peer.controller?.abort();
    if (peer.room?.peer === peer) {
      peer.room.peer = null;
      log("已断开 · " + peer.room.name);
      report();
    }
    send({ id: peer.id, close: true });
  }

  function revoke(route) {
    const room = rooms.get(route);
    if (!room) return;
    rooms.delete(route);
    if (room.peer) drop(room.peer);
    publish();
    report();
  }

  async function stream(peer) {
    if (!peers.has(peer.id) || !peer.session) return;
    try {
      if (socket.bufferedAmount < 500000 && !peer.awaiting) {
        const { image, domain } = await peer.session.frame();
        if (!peers.has(peer.id)) return;
        if (!peer.last || !image.equals(peer.last) || domain !== peer.domain) {
          peer.last = image;
          peer.domain = domain;
          peer.awaiting = true;
          peer.write({ image: image.toString("base64"), domain });
        }
      }
      peer.frameTimer = setTimeout(() => stream(peer), 160);
    } catch { drop(peer); }
  }

  async function start(peer) {
    clearTimeout(peer.timer);
    peer.status = "starting";
    peer.write({ status: peer.status, target: peer.room.target, until: peer.room.until });
    report();
    try {
      peer.controller = new AbortController();
      const session = await openRoom(browser, peer.room.target, peer.controller.signal);
      if (!peers.has(peer.id)) return await session.close();
      peer.session = session;
      peer.status = "active";
      log("已接入 · " + peer.room.name + " · " + peer.room.target);
      report();
      stream(peer);
    } catch {
      await peer.write({ error: "failed" });
      drop(peer);
    }
  }

  async function manage(msg) {
    if (msg.type === "issue") {
      const name = typeof msg.name === "string" && msg.name.trim().normalize("NFC");
      if (!name || name.length > 40 || /[\p{Cc}\p{Cf}]/u.test(name) || rooms.size >= 8 ||
          [...rooms.values()].some(room => room.name === name) ||
          !targets.includes(msg.target) || ![15, 30, 60, 120].includes(msg.minutes)) {
        return report({ error: "invalid" });
      }
      const child = key("G");
      const secret = credential(name, child);
      const route = await routeFor(secret);
      rooms.set(route, { name, secret, target: msg.target, approval: msg.approval !== false, until: Date.now() + minute * msg.minutes });
      publish();
      report({ child, name });
      return;
    }
    for (const [route, room] of rooms) {
      if (msg.type === "stop" || (msg.type === "revoke" && room.name === msg.name)) revoke(route);
      else if (room.peer?.status === "pending" && room.peer.id === msg.request) {
        if (msg.type === "approve") start(room.peer);
        if (msg.type === "deny") drop(room.peer);
      }
    }
  }

  async function receive(peer, box) {
    if (!peer.cipher) {
      peer.cipher = await channel(peer.secret, peer.salt, box, true);
      return;
    }
    const msg = await peer.cipher.open(box);
    if (!peers.has(peer.id)) return;
    if (!peer.status) {
      if (msg.type !== "join") return drop(peer);
      clearTimeout(peer.timer);
      if (!peer.room) {
        manager = peer;
        peer.status = "manager";
        return report();
      }
      if (peer.room.peer || peer.room.until <= Date.now()) return drop(peer);
      peer.room.peer = peer;
      if (!peer.room.approval) return void start(peer);
      peer.status = "pending";
      peer.timer = setTimeout(() => drop(peer), 2 * minute);
      peer.write({ status: "pending", target: peer.room.target, until: peer.room.until });
      return report();
    }
    if (peer === manager) return manage(msg);
    if (peer.status !== "active" || Date.now() >= peer.room.until) return;
    if (msg.type === "ack") peer.awaiting = false;
    else await peer.session.input(msg);
  }

  function join(id, route) {
    const room = rooms.get(route);
    if (route !== root && !room) return send({ id, close: true });
    const peer = { id, room, secret: room?.secret || secret, salt: salt(), queue: Promise.resolve(), out: Promise.resolve() };
    peer.write = payload => {
      peer.out = peer.out.then(async () => {
        if (peers.has(id)) send({ id, box: await peer.cipher.seal(payload) });
      }).catch(() => drop(peer));
      return peer.out;
    };
    peers.set(id, peer);
    peer.timer = setTimeout(() => drop(peer), 10000);
    send({ id, box: peer.salt });
  }

  let lastPing = Date.now();
  const tick = setInterval(() => {
    if (Date.now() - lastPing > 30000) return socket.terminate();
    for (const [route, room] of rooms) if (room.until <= Date.now()) revoke(route);
  }, 500);
  socket.on("ping", () => { lastPing = Date.now(); });
  socket.on("open", () => send({ pair }));
  socket.on("message", raw => {
    try {
      const { paired, id, route, box, close } = JSON.parse(raw);
      if (paired) { publish(); return onReady(master); }
      if (route) return join(id, route);
      const peer = peers.get(id);
      if (!peer) return;
      if (close) return drop(peer);
      peer.queue = peer.queue.then(() => peers.has(id) && receive(peer, box)).catch(() => drop(peer));
    } catch { socket.terminate(); }
  });
  socket.on("error", () => socket.terminate());
  socket.on("close", () => {
    clearInterval(tick);
    for (const peer of peers.values()) drop(peer);
    rooms.clear();
    browser.close().catch(() => {});
  });
  browser.on("disconnected", () => socket.terminate());
  return socket;
}

async function quickStart() {
  const origin = "https://smallmagellaniccloud.cyou";
  const browser = await launchBrowser();
  let socket;
  const bridge = await pairingBridge(origin, token => new Promise((resolve, reject) => {
    connectHost(origin, token, "Mac", browser, master => {
      console.log("已连接，网页会自动打开管理面板。保持此窗口运行，按 Ctrl+C 停止。");
      console.log("仅在重新连接时使用，切勿分享。管理房间名 Mac，母密钥 " + master);
      resolve(master);
    }).then(ws => {
      socket = ws;
      ws.on("close", () => {
        console.log("连接已结束。如需重新配对，请再次双击启动远程浏览器。");
        reject(Error("closed"));
      });
    }).catch(error => { browser.close(); reject(error); });
  }), () => {
    console.log("五分钟内未完成配对，请再次双击启动远程浏览器。");
    browser.close();
  });
  process.once("SIGINT", () => {
    bridge.close();
    socket?.terminate();
    browser.close();
  });
  console.log("请在自动打开的网页确认配对。无需在终端输入内容。");
  console.log("网页未打开？请在本机浏览器打开下方地址（五分钟内有效）：\n" + bridge.url);
  execFile("/usr/bin/open", [bridge.url], error => {
    if (error) console.log("请手动打开上方地址。");
  });
}

async function main() {
  if (process.argv.includes("--quick")) return quickStart();
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const name = (await terminal.question("设置管理房间名（1–40 个字符）：")).trim();
  const [origin, pair] = (await terminal.question("粘贴本站「远程浏览器」生成的配对码：")).trim().split("|");
  terminal.close();
  if (!name || name.length > 40 || /[\p{Cc}\p{Cf}]/u.test(name) || !/^[A-Za-z0-9_-]{43}$/.test(pair)) throw Error("invalid");
  console.log("仅连接你自己的站点，请核对地址：" + origin);
  const browser = await launchBrowser();
  try {
    const socket = await connectHost(origin, pair, name, browser, master => {
      console.log("已配对 · " + name + "\n母密钥（仅自己保管）：" + master + "\n保持终端运行。按 Ctrl+C 结束所有会话并注销全部密钥。");
    });
    process.once("SIGINT", () => socket.terminate());
    socket.on("close", () => console.log("连接已结束。如未配对成功，请检查地址和配对码。"));
  } catch (error) { await browser.close(); throw error; }
}

if (pathToFileURL(process.argv[1] || "").href === import.meta.url) {
  main().catch(() => {
    console.error("无法启动。请检查管理名称、配对码、Node 版本及 Chromium 安装。");
    process.exitCode = 1;
  });
}
