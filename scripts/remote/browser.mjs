import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const testingChrome = join(homedir(), "Tools/playwright/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
const sites = {
  ChatGPT: {
    home: "https://chatgpt.com/",
    pages: ["chatgpt.com", "auth.openai.com", "auth0.openai.com"],
    assets: ["oaistatic.com", "oaiusercontent.com", "openai.com", "chatgpt.com"]
  }
};
export const targets = [...Object.keys(sites), "Test"];
const keys = new Set(["Enter", "Shift+Enter", "Backspace", "Delete", "Tab", "Shift+Tab",
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape", "Home", "End", "PageUp", "PageDown"]);
const width = 1100;
const height = 750;

export function allowed(target, address, kind) {
  const site = sites[target];
  if (!site || target === "Test") return false;
  const url = new URL(address);
  if (url.protocol !== (kind === "socket" ? "wss:" : "https:") || url.username || url.password || url.port) return false;
  if (kind === "page") return site.pages.includes(url.hostname);
  return url.hostname === "challenges.cloudflare.com" || url.hostname.endsWith(".challenges.cloudflare.com") ||
    site.assets.some(domain => url.hostname === domain || url.hostname.endsWith("." + domain));
}

export async function launchBrowser() {
  return chromium.launch({
    executablePath: process.env.SMC_REMOTE_CHROME || (existsSync(testingChrome) ? testingChrome : undefined),
    chromiumSandbox: true, headless: true
  });
}

export async function openRoom(browser, target, signal) {
  if (!targets.includes(target)) throw Error("target");
  const context = await browser.newContext({
    viewport: { width, height }, acceptDownloads: false, serviceWorkers: "block", permissions: []
  });
  try {
    signal?.throwIfAborted();
    signal?.addEventListener("abort", () => context.close().catch(() => {}), { once: true });
    const page = await context.newPage();
    context.on("page", other => { if (other !== page) other.close().catch(() => {}); });
    page.on("filechooser", chooser => chooser.setFiles([]).catch(() => {}));
    page.on("dialog", dialog => dialog.dismiss().catch(() => {}));
    await context.routeWebSocket("**/*", socket => {
      if (allowed(target, socket.url(), "socket")) socket.connectToServer();
      else socket.close();
    });
    // Chromium pauses each request, including each hop of a redirect.
    const cdp = await context.newCDPSession(page);
    const { frameTree } = await cdp.send("Page.getFrameTree");
    cdp.on("Fetch.requestPaused", async ({ requestId, request, resourceType, frameId }) => {
      const top = resourceType === "Document" && frameId === frameTree.frame.id;
      try {
        if (allowed(target, request.url, top ? "page" : "asset")) {
          await cdp.send("Fetch.continueRequest", { requestId });
        } else {
          await cdp.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
        }
      } catch { /* The page closed while a request was paused. */ }
    });
    await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    if (target === "Test") {
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>
        body{font:24px system-ui;color:#18403e;background:#edf5f2;margin:100px}
        textarea,button{display:block;padding:18px;border:1px solid #618987;border-radius:10px;font:inherit}
        textarea{box-sizing:border-box;width:100%;height:170px}button{background:#165755;color:white;margin-top:20px}
        output{display:block;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:25px}
        </style><h1>Small Magellanic Cloud</h1><p>输入测试 · Keyboard test</p>
        <textarea autofocus></textarea><button onclick="document.querySelector('output').textContent=document.querySelector('textarea').value">显示 · Show</button><output></output>`);
    } else {
      await page.goto(sites[target].home, { waitUntil: "commit", timeout: 30000 });
    }
    return {
      close: () => context.close(),
      async frame() {
        const url = page.url();
        if (target !== "Test" && !allowed(target, url, "page")) throw Error("navigation");
        const image = await page.screenshot({ type: "jpeg", quality: 72, timeout: 5000 });
        if (image.length > 520000) throw Error("frame");
        return { image, domain: new URL(url).hostname || "Test" };
      },
      async input(event) {
        const { type, x, y, text, key, delta } = event;
        if (type === "key" && keys.has(key)) return page.keyboard.press(key);
        if (type === "text" && typeof text === "string" && text.length <= 4096) return page.keyboard.insertText(text);
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= width || y < 0 || y >= height) return;
        if (type === "click") return page.mouse.click(x, y);
        if (type === "wheel" && Number.isFinite(delta)) {
          await page.mouse.move(x, y);
          await page.mouse.wheel(0, Math.min(1200, Math.max(-1200, delta)));
        }
      }
    };
  } catch (error) {
    await context.close();
    throw error;
  }
}
