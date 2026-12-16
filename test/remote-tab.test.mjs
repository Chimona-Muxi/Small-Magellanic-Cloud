import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { launchBrowser } from "../scripts/remote/browser.mjs";

test("opt-in tab limits input to the composer, ignores other targets and can disconnect", {
  skip: !process.env.SMC_BROWSER_TEST
}, async t => {
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  // Fulfilled entirely in memory. No account, cookies or actual ChatGPT calls.
  await page.route("**/*", route => route.fulfill({ contentType: "text/html", body:
    '<div id="prompt-textarea" contenteditable="true"></div><button data-testid="send-button">Send</button><button id="other">Other</button>' }));
  await page.goto("https://chatgpt.com/");
  await page.evaluate(() => {
    window.chrome = window.chrome || {};
    window.chrome.runtime = { onMessage: {
      addListener(listener) { window.receive = listener; },
      removeListener() { window.receive = null; }
    } };
    window.clicks = [];
    document.addEventListener("click", e => window.clicks.push(e.target.textContent));
  });
  const code = await readFile("chrome-share/worker.js", "utf8");
  await page.addScriptTag({ content: code.slice(code.indexOf("function activate(")) });
  const result = await page.evaluate(() => {
    const handle = "smc-" + crypto.randomUUID();
    const site = "https://smallmagellaniccloud.cyou";
    const send = event => window.receive({ handle, type: "smc-input", event });
    window.activate(handle, site);
    window.receive({ handle: "stale", type: "smc-input", event: { type: "text", text: "forbidden" } });
    send({ type: "text", text: "你好" });
    send({ type: "key", key: "Enter" });
    const rect = document.querySelector("#other").getBoundingClientRect();
    send({ type: "click", x: (rect.x + 5) * 1100 / innerWidth, y: (rect.y + 5) * 750 / innerHeight });
    window.stopSMC();
    return [document.querySelector("#prompt-textarea").textContent, window.clicks, window.receive];
  });
  assert.deepEqual(result, ["你好", ["Send"], null]);
});
