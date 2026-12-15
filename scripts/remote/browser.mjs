import { frameBytes } from "../../public/remote/quality.mjs";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

export const targets = Object.freeze(["Test", "ChatGPT"]);
const viewport = { width: 1100, height: 750 };
const pages = new Set(["chatgpt.com", "auth.openai.com", "auth0.openai.com"]);
const assets = ["chatgpt.com", "openai.com", "oaistatic.com", "oaiusercontent.com", "challenges.cloudflare.com"];
const sockets = ["chatgpt.com", "openai.com"];
const keys = new Set([
  "Enter", "Shift+Enter", "Tab", "Shift+Tab", "Backspace", "Delete", "Escape",
  "Home", "End", "PageUp", "PageDown", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"
]);

export function allowed(target, address, kind) {
  if (target !== "ChatGPT" || typeof address !== "string" || !URL.canParse(address)) return false;
  const url = new URL(address);
  if (url.username || url.password || url.port || url.protocol !== (kind === "socket" ? "wss:" : "https:")) return false;
  if (kind === "page") return pages.has(url.hostname);
  const domains = kind === "asset" ? assets : kind === "socket" ? sockets : [];
  return domains.some(domain => url.hostname === domain || url.hostname.endsWith("." + domain));
}

export function browserPath() {
  if (process.env.SMC_REMOTE_CHROME) return process.env.SMC_REMOTE_CHROME;
  const path = join(homedir(), "Tools/playwright/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
  return existsSync(path) ? path : undefined;
}

export function launchBrowser() {
  return chromium.launch({ executablePath: browserPath(), chromiumSandbox: true, headless: true });
}

// The browser creates a fresh, nonpersistent context for each visit. The
// relay can supply a target name and input events, never a URL or script.
export async function openRoom(browser, target, signal) {
  if (!targets.includes(target)) throw Error("target");
  signal?.throwIfAborted();
  const context = await browser.newContext({
    viewport, deviceScaleFactor: 2, offline: target === "Test",
    acceptDownloads: false, permissions: [], serviceWorkers: "block"
  });
  let closing;
  function close() {
    signal?.removeEventListener("abort", close);
    return closing ??= context.close().catch(() => {});
  }
  signal?.addEventListener("abort", close, { once: true });
  try {
    signal?.throwIfAborted();
    await context.routeWebSocket("**/*", socket => {
      if (allowed(target, socket.url(), "socket")) socket.connectToServer();
      else return socket.close();
    });
    const page = await context.newPage();
    context.on("page", other => {
      if (other !== page) other.close().catch(() => {});
    });
    page.on("crash", close);
    page.on("dialog", dialog => dialog.dismiss().catch(() => {}));
    page.on("filechooser", chooser => chooser.setFiles([]).catch(() => {}));
    if (target === "Test") {
      await page.setContent(testPage, { waitUntil: "domcontentloaded" });
    } else {
      await restrictRequests(context, page, target);
      await page.goto("https://chatgpt.com/", { timeout: 45000, waitUntil: "commit" });
    }

    function currentDomain() {
      if (closing || page.isClosed()) throw Error("closed");
      const address = page.url();
      if (target === "Test" && address === "about:blank") return "Test";
      if (!allowed(target, address, "page")) throw Error("navigation");
      return new URL(address).hostname;
    }
    currentDomain();
    return {
      close,
      async frame() {
        // A page transition can invalidate a screenshot. Retry from the
        // current document and keep a hard limit on the image payload.
        for (const quality of [null, 96, 85, 70]) {
          const before = currentDomain();
          const format = quality ? "jpeg" : "png";
          const image = await page.screenshot({
            type: format, ...(quality ? { quality } : {}), scale: "device", timeout: 3000
          }).catch(() => null);
          if (before === currentDomain() && image?.length && image.length <= frameBytes) {
            return { domain: before, image, format };
          }
        }
        throw Error("frame");
      },
      async input(event) {
        currentDomain();
        await input(page, event);
      }
    };
  } catch (error) {
    await close();
    throw error;
  }
}

async function restrictRequests(context, page, target) {
  // Context-wide checks also cover a popup's first request, which can
  // otherwise start before the page event lets us close the new window.
  await context.route("**/*", route => {
    const request = route.request();
    let kind = "asset";
    if (request.isNavigationRequest()) {
      let frame;
      try { frame = request.frame(); } catch { return route.abort("blockedbyclient"); }
      if (frame.page() !== page) return route.abort("blockedbyclient");
      if (frame === page.mainFrame()) kind = "page";
    }
    return allowed(target, request.url(), kind) ? route.continue() : route.abort("blockedbyclient");
  });

  // Playwright routes alone do not see every redirect hop. Verify each
  // destination again at Chromium's request stage, before it is sent.
  const devtools = await context.newCDPSession(page);
  const { frameTree } = await devtools.send("Page.getFrameTree");
  devtools.on("Fetch.requestPaused", ({ requestId, request, resourceType, frameId }) => {
    const main = resourceType === "Document" && frameId === frameTree.frame.id;
    const result = allowed(target, request.url, main ? "page" : "asset")
      ? devtools.send("Fetch.continueRequest", { requestId })
      : devtools.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
    result.catch(() => {}); // Navigating or closing cancels in-flight requests.
  });
  await devtools.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
}

async function input(page, event) {
  if (!event || typeof event !== "object") return;
  const { type, key, text, x, y, delta } = event;
  if (type === "key" && keys.has(key)) return page.keyboard.press(key);
  if (type === "text" && typeof text === "string" && text.length <= 4096) {
    return page.keyboard.insertText(text);
  }
  if (!Number.isInteger(x) || x < 0 || x >= viewport.width ||
      !Number.isInteger(y) || y < 0 || y >= viewport.height) return;
  if (type === "click") return page.mouse.click(x, y);
  if (type === "wheel" && Number.isFinite(delta)) {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, Math.max(-1200, Math.min(1200, delta)));
  }
}

const testPage = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>本地测试页 · Small Magellanic Cloud</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: radial-gradient(ellipse at top left, #143637, transparent 65%), #0c171e; color: #f5faf9; font: 26px/1.4 system-ui; }
  main { width: 940px; margin: 50px auto 0; }
  header, section { display: flex; align-items: center; justify-content: space-between; }
  header { height: 42px; color: #a6dcc8; font-weight: 600; }
  header span { color: #dfc68a; font-size: 23px; font-weight: 500; }
  h1 { margin: 40px 0 24px; font-size: 48px; line-height: 58px; }
  label { display: block; line-height: 36px; margin-bottom: 18px; color: #b4c8cb; }
  textarea, button { border-radius: 12px; color: inherit; font: inherit; }
  textarea { display: block; width: 100%; resize: none; height: 150px; background: #101f28; padding: 20px 24px; border: 2px solid #48646b; font-size: 32px; }
  textarea:focus, button:focus-visible { outline: 3px solid #76ddbf; outline-offset: 3px; }
  section { margin-top: 20px; height: 76px; }
  button { height: 70px; width: 246px; background: #8ce4c6; border: 0; color: #0d312c; font-size: 30px; font-weight: 650; }
  section span { font-size: 23px; color: #abc3c9; }
  output { display: block; border-top: 1px solid #344950; margin-top: 34px; padding-top: 22px; color: #b4c8cb; font-size: 30px; white-space: pre-wrap; max-height: 152px; overflow: auto; overflow-wrap: anywhere; }
  output.ready { color: #8ce4c6; }
</style>
<main>
  <header>Small Magellanic Cloud <span>本地测试页</span></header>
  <h1>远程画面已连接</h1>
  <label for="message">在框里输入文字，点「显示」或按 Enter。</label>
  <textarea autofocus id="message" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
  <section><span>内容仅在此临时页面显示</span><button id="send">显示 ↵</button></section>
  <output id="result" for="message">测试结果会出现在这里</output>
</main>
<script>
  const message = document.getElementById("message");
  const result = document.getElementById("result");
  function display() {
    result.textContent = message.value || "已收到点击";
    result.classList.add("ready");
    result.scrollTop = 0;
  }
  document.getElementById("send").onclick = display;
  message.onkeydown = event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      display();
    }
  };
</script>
</html>`;
