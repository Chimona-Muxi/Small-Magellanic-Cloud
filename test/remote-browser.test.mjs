import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { allowed, launchBrowser, openRoom, targets } from "../scripts/remote/browser.mjs";

test("only the selected service can load its own pages and resources", () => {
  assert.deepEqual(targets, ["Test", "ChatGPT"]);
  assert.ok(allowed("ChatGPT", "https://auth.openai.com/login", "page"));
  assert.ok(allowed("ChatGPT", "https://cdn.oaistatic.com/app.js", "asset"));
  assert.ok(allowed("ChatGPT", "wss://ws.chatgpt.com/", "socket"));
  for (const address of ["https://cdn.oaistatic.com/", "https://openai.com/", "https://chatgpt.com.bad.test/",
    "http://chatgpt.com/", "https://user@chatgpt.com/", "https://localhost/", "https://chatgpt.com:8443/",
    "https://[::1]/", "about:blank", "file:///tmp/", "data:text/plain,test", "bad", null]) {
    assert.equal(allowed("ChatGPT", address, "page"), false);
  }
  for (const target of ["Test", "Other", "__proto__", "constructor"]) {
    assert.equal(allowed(target, "https://chatgpt.com/", "asset"), false);
  }
  assert.equal(allowed("ChatGPT", "wss://chatgpt.com/", "asset"), false);
  assert.equal(allowed("ChatGPT", "https://chatgpt.com/", "socket"), false);
  assert.equal(allowed("ChatGPT", "https://chatgpt.com/", "unknown"), false);
});

test("room bounds input, recovers from transient captures and closes once on abort", async () => {
  const signal = new AbortController();
  const events = [];
  let closed = 0;
  const capture = [new Error("transition"), Buffer.alloc(1500000), Buffer.from("ready")];
  const page = Object.assign(new EventEmitter(), {
    setContent() {},
    url: () => "about:blank",
    isClosed: () => false,
    async screenshot() {
      const next = capture.shift();
      if (next instanceof Error) throw next;
      return next;
    },
    keyboard: { press: key => events.push(key), insertText: text => events.push(text) },
    mouse: {
      click: (x, y) => events.push([x, y]), move() {},
      wheel: (x, y) => events.push([x, y])
    }
  });
  const context = Object.assign(new EventEmitter(), {
    routeWebSocket() {}, newPage: () => page, async close() { closed++; }
  });
  const browser = {
    newContext(options) {
      assert.equal(options.offline, true);
      assert.equal(options.acceptDownloads, false);
      return context;
    }
  };
  await assert.rejects(openRoom(browser, "anything"), /target/);
  const room = await openRoom(browser, "Test", signal.signal);
  assert.deepEqual(await room.frame(), { domain: "Test", image: Buffer.from("ready"), format: "jpeg" });
  await room.input({ type: "key", key: "Meta+V" });
  await room.input({ type: "text", text: "a".repeat(4097) });
  await room.input({ type: "click", x: 1100, y: 42 });
  await room.input({ type: "click", x: 5, y: -1 });
  await room.input({ type: "wheel", x: 2, y: 3, delta: Infinity });
  await room.input({ type: "click", x: 550, y: 338 });
  await room.input({ type: "text", text: "中文" });
  await room.input({ type: "key", key: "Enter" });
  await room.input({ type: "wheel", x: 2, y: 3, delta: 3000 });
  assert.deepEqual(events, [[550, 338], "中文", "Enter", [0, 1200]]);
  signal.abort();
  await room.close();
  assert.equal(closed, 1);
  await assert.rejects(room.frame(), /closed/);
  await assert.rejects(room.input({ type: "text", text: "finished" }), /closed/);
});

test("offline demo accepts Chinese and contains no data from another room", {
  skip: !process.env.SMC_BROWSER_TEST, timeout: 20000
}, async t => {
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const room = await openRoom(browser, "Test");
  const frame = await room.frame();
  assert.equal(frame.domain, "Test");
  assert.equal(frame.format, "png");
  assert.equal(frame.image.readUInt32BE(16), 2200);
  assert.equal(frame.image.readUInt32BE(20), 1500);
  await room.input({ type: "click", x: 550, y: 338 });
  await room.input({ type: "text", text: "测试成功" });
  await room.input({ type: "click", x: 890, y: 480 });
  const first = browser.contexts()[0].pages()[0];
  assert.equal(await first.locator("#result").textContent(), "测试成功");
  const second = await openRoom(browser, "Test");
  assert.equal(await browser.contexts()[1].pages()[0].inputValue("#message"), "");
  await Promise.all([room.close(), second.close()]);
  assert.equal(browser.contexts().length, 0);
});
