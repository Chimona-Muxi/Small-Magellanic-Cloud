import { execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import { transport } from "../../public/remote/channel.mjs";
import { startHost } from "../../public/remote/host.mjs";
import { launchBrowser, openRoom, targets } from "./browser.mjs";
import { pairingBridge } from "./pairing.mjs";

const site = "https://smallmagellaniccloud.cyou";

export async function connectMac(origin, code, browser, { state, log } = {}) {
  const url = URL.canParse(origin) && new URL(origin);
  const local = url && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (!url || origin !== url.origin || (!local && origin !== site)) throw Error("invalidSite");
  if (typeof code !== "string" || !/^[\w-]{43}$/.test(code)) throw Error("pairExpired");

  return startHost({
    api: transport(origin), code, name: "Mac", targets, state, log,
    async open(target, signal) {
      const session = await openRoom(browser, target, signal);
      return {
        ...session,
        async frame() {
          const { domain, image, format } = await session.frame();
          return { domain, format, image: image.toString("base64") };
        }
      };
    }
  });
}

const errors = {
  invalidSite: "站点地址不匹配，请从本站复制完整的配对码。",
  pairExpired: "配对码已失效，请重新生成。",
  busy: "在线主机已满，请停止不再使用的主机，稍后再试。",
  network: "暂时无法连接网站，请检查 Mac 的网络。",
  restart: "网站服务已重启。",
  offline: "未能恢复与网站的连接。",
  browser: "独立浏览器已退出。",
  timeout: "30 分钟内未完成配对。"
};

async function main(quick) {
  const browser = await launchBrowser();
  // Disable echo and history so pasting a manual pairing code never leaves
  // a copy on the terminal screen or in readline's in-memory history.
  const terminal = createInterface({
    input: process.stdin, terminal: Boolean(process.stdin.isTTY), historySize: 0,
    output: new Writable({ write(_chunk, _encoding, done) { done(); } })
  });
  let bridge;
  let host;
  let connecting = false;
  let stopped = false;

  async function stop(reason = "ended") {
    if (stopped) return;
    stopped = true;
    bridge?.close();
    terminal.close();
    if (reason === "ended") console.log("远程浏览器已停止。");
    else console.error((errors[reason] || "连接已结束。") + "请重新双击「启动远程浏览器.command」。");
    await Promise.allSettled([host?.shutdown(), browser.close()]);
  }

  const quit = () => stop();
  process.once("SIGINT", quit);
  process.once("SIGTERM", quit);
  process.once("SIGHUP", quit);
  terminal.once("SIGINT", quit);
  if (process.stdin.isTTY) terminal.once("close", quit);
  browser.once("disconnected", () => stop("browser"));

  function state(status) {
    if (stopped) return;
    if (status === "reconnecting") console.log("连接暂时中断，正在自动重连，请保持此窗口打开。");
    else if (status === "online") {
      if (host) console.log("连接已恢复。");
    } else void stop(status);
  }

  async function pair(origin, code) {
    if (connecting || stopped || host) throw Error("busy");
    connecting = true;
    try {
      const session = await connectMac(origin, code, browser, { state, log: console.log });
      if (stopped) {
        await session.shutdown();
        throw Error("ended");
      }
      host = session;
      console.log("Mac 已在线。保持此窗口运行，按 Ctrl+C 停止。");
      if (quick) console.log("请在网页中创建房间。需要恢复管理时，输入 m 并回车查看母密钥。");
      else console.log("输入 m 并回车查看母密钥，在网页用管理房间名 Mac 恢复管理。");
      return session.master;
    } catch (error) {
      if (!stopped) console.error((errors[error.message] || "配对失败。") +
        (quick ? "请在网页重试确认配对。" : "请重新粘贴配对码并回车。"));
      throw error;
    } finally {
      connecting = false;
    }
  }

  function openPage() {
    execFile("/usr/bin/open", [bridge.url], error => {
      if (error && !stopped) console.error("无法自动打开网页。请检查默认浏览器，再输入 r 并回车重试。");
    });
  }

  terminal.on("line", raw => {
    if (stopped || connecting) return;
    const line = raw.trim();
    if (host) {
      if (line === "m") console.log("母密钥仅自己使用，请勿分享或截图。\n" + host.master);
    } else if (quick) {
      if (bridge && line === "r") openPage();
    } else {
      const [origin, code, ...extra] = line.split("|");
      if (extra.length || !origin || !code) return console.error("请粘贴完整配对码并回车。");
      pair(origin, code).catch(() => {}); // The terminal stays open for another attempt.
    }
  });

  if (!quick) {
    console.log("粘贴网页生成的完整配对码并回车。输入内容会隐藏。");
    return;
  }
  try {
    bridge = await pairingBridge(site, code => pair(site, code), () => stop("timeout"));
    if (stopped) return bridge.close();
    console.log("请在网页确认配对，30 分钟内有效。要重新打开网页，输入 r 并回车。");
    openPage();
  } catch {
    await stop("pairing");
  }
}

if (pathToFileURL(process.argv[1] || "").href === import.meta.url) {
  main(process.argv.includes("--quick")).catch(() => {
    console.error("无法启动独立浏览器，请检查 Node.js、Playwright 和 Chromium 安装。");
    process.exitCode = 1;
  });
}
