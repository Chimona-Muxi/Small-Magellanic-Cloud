import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readInvite } from "../public/remote/client.mjs";
import { launchBrowser } from "../scripts/remote/browser.mjs";
import { pairingBridge } from "../scripts/remote/pairing.mjs";
import { connectMac } from "../scripts/remote/host.mjs";

test("guest invitations stay on this origin and never accept a master key", () => {
  const origin = "https://example.org";
  const name = "测试 + &";
  const key = "G-" + randomBytes(32).toString("base64url");
  const link = origin + "/remote/#" + new URLSearchParams({ name, room: name, key });
  assert.deepEqual(readInvite(link, origin), { name, key });
  assert.deepEqual(readInvite(origin + "/remote/#join\n" + name + "\n" + key, origin), { name, key });
  assert.throws(() => readInvite(link, "https://example.com"));
  assert.throws(() => readInvite(link.replace("key=G-", "key=M-"), origin));
  assert.throws(() => readInvite(name + "\n" + key + "\nextra", origin));
});

test("Mac approval, mobile invitation, reconnect, revocation, window preview and view-only sharing", {
  skip: !process.env.SMC_BROWSER_TEST, timeout: 95000
}, async t => {
  const dir = await mkdtemp(join(tmpdir(), "smc-remote-"));
  const password = randomBytes(24).toString("hex");
  const port = 20000 + Math.floor(Math.random() * 30000);
  const origin = "http://127.0.0.1:" + port;
  const service = spawn(process.execPath, ["server.mjs"], { env: {
    PATH: process.env.PATH, PORT: port, HOST: "127.0.0.1",
    SMC_PRIVATE_PASSWORD_HASH: "test:" + scryptSync(password, "test", 64).toString("hex"),
    SMC_PRIVATE_DATA_DIR: join(dir, "private"), SMC_TRANSFER_DIR: join(dir, "transfer")
  }, stdio: ["ignore", "pipe", "inherit"] });
  let host, browser, mac;
  const errors = [];
  t.after(async () => {
    await mac?.shutdown();
    await browser?.close();
    await host?.close();
    service.kill();
    await rm(dir, { recursive: true, force: true });
  });
  await once(service.stdout, "data", { signal: AbortSignal.timeout(5000) });
  browser = await launchBrowser();
  host = await launchBrowser();
  async function client(mobile = false) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
      hasTouch: mobile, isMobile: mobile
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", e => errors.push(e.message));
    if (mobile) await page.addInitScript(() => localStorage.setItem("smc-language", "en"));
    else await page.addInitScript(() => {
      window.showSaveFilePicker = undefined;
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.inviteLink = text; } } });
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 2560;
        canvas.height = 1440;
        const context = canvas.getContext("2d");
        const stream = canvas.captureStream(5);
        const [track] = stream.getVideoTracks();
        window.testTrack = track;
        const kind = window.kind;
        track.getSettings = () => ({ displaySurface: kind });
        if (kind === "browser") track.getCaptureHandle = () => window.testHandle;
        const interval = setInterval(() => {
          if (!stream.active) return clearInterval(interval);
          context.fillStyle = window.changeColor ? "#ff0000" : "#123456";
          context.fillRect(0, 0, 2560, 1440);
          context.fillStyle = "#ffffff";
          context.font = "60px system-ui";
          context.fillText("Small Magellanic Cloud", 120, 170);
        }, 80);
        return stream;
      };
    });
    await page.goto(origin + "/remote/");
    await page.waitForSelector("#choices:visible");
    return page;
  }
  async function checkLayout(page, name) {
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), name);
    if (process.env.SMC_SCREENSHOTS) await page.screenshot({ path: join(tmpdir(), "smc-" + name + ".png") });
  }
  const admin = await client();
  await checkLayout(admin, "roles");
  await admin.click("#openRoom");
  await admin.waitForSelector("#login:visible");
  assert.equal(await admin.isDisabled("#pick"), true);
  const headers = { origin, "x-smc-remote": "2" };
  for (const action of ["pair", "share"]) {
    assert.equal((await admin.request.post(origin + "/api/remote/" + action, { headers, data: {} })).status(), 401);
  }
  const bridge = await pairingBridge(origin, async code => {
    mac = await connectMac(origin, code, host);
    return mac.master;
  }, () => {});
  t.after(bridge.close);
  await admin.goto(bridge.url);
  await admin.waitForSelector("#setup:visible");
  await admin.waitForSelector("#login:visible");
  const login = await admin.request.post(origin + "/api/private/login", { data: { password }, headers: { origin } });
  assert.equal(login.status(), 200);
  await admin.evaluate(() => window.dispatchEvent(new Event("focus")));
  await admin.click("#confirmMac");
  await admin.waitForSelector("#manager:visible");
  assert.ok(mac);
  const mobile = await client(true);
  assert.equal(await mobile.textContent("#joinRoom strong"), "Join a room");
  await mobile.click("#joinRoom");
  assert.equal(await mobile.getAttribute("#invite", "aria-label"), "Paste invitation");
  await checkLayout(mobile, "join");
  async function issue(share = false) {
    if (!share) await admin.click("#issue button");
    await admin.click('[data-action="copyKey"]');
    const url = await admin.evaluate(() => window.inviteLink);
    assert.ok(readInvite(url, origin).key.startsWith("G-"));
    return url;
  }
  async function visit(url) {
    await mobile.goto(origin + "/remote/?new");
    await mobile.goto(url);
    await mobile.waitForSelector("#entry:visible");
    assert.equal(new URL(mobile.url()).hash, "");
    assert.equal(await mobile.isVisible("#invite"), false);
    await mobile.click("#inviteForm button");
  }
  await admin.selectOption("#target", "ChatGPT");
  assert.ok(await admin.isVisible("#notice"));
  await admin.selectOption("#target", "Test");
  await admin.fill("#label", "测试 & +");
  const invite = await issue();
  if (process.env.SMC_IDLE_TEST) await new Promise(resolve => setTimeout(resolve, 35000));
  assert.equal(mac.signal.aborted, false);
  await mobile.route("**/api/remote/poll", route => route.abort(), { times: 1 });
  await mobile.fill("#invite", invite);
  await mobile.click("#inviteForm button");
  await admin.waitForSelector(".pending");
  await mobile.getByText("Awaiting approval").waitFor();
  assert.equal(host.contexts().length, 0);
  await admin.click('[data-action="deny"]');
  await mobile.getByText("The host declined your request.").waitFor();
  await visit(invite);
  await admin.click('[data-action="approve"]');
  await mobile.waitForSelector("#screen[src]");
  await checkLayout(mobile, "phone");
  const page = host.contexts()[0].pages()[0];
  await mobile.waitForFunction(() => document.querySelector("#screen").naturalWidth === 2200);
  await mobile.evaluate(() => {
    document.querySelector("#viewer").requestFullscreen = async () => { throw Error("unavailable"); };
  });
  await mobile.tap("#viewer .expand");
  await mobile.waitForSelector("#viewer.expanded");
  await checkLayout(mobile, "fullscreen");
  const box = await mobile.locator("#screen").boundingBox();
  assert.ok(Math.abs(box.width / box.height - 1100 / 750) < .01);
  const tap = (x, y) => mobile.touchscreen.tap(box.x + x * box.width / 1100, box.y + y * box.height / 750);
  await tap(550, 338);
  assert.equal(await mobile.evaluate(() => document.activeElement.id), "text");
  // Simulate a keyboard reducing Safari's visual viewport without changing layout.
  await mobile.evaluate(() => {
    Object.defineProperty(visualViewport, "height", { configurable: true, value: 300 });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  const raised = await mobile.locator("#screen").boundingBox();
  assert.ok(raised.y + raised.height * 338 / 750 < 260 && raised.y < box.y);
  await mobile.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  });
  assert.equal((await mobile.locator("#screen").boundingBox()).y, box.y);
  await mobile.keyboard.insertText("手机中文");
  await mobile.keyboard.type("ab");
  await mobile.keyboard.press("Backspace");
  await page.waitForFunction(() => document.querySelector("#message").value === "手机中文a");
  await mobile.keyboard.press("Backspace");
  await tap(890, 480);
  await page.locator("#result").filter({ hasText: "手机中文" }).waitFor({ timeout: 6000 });
  await mobile.tap("#viewer .expand");
  await mobile.waitForSelector("#viewer:not(.expanded)");
  await mobile.reload();
  await mobile.click("#returnGuest");
  await admin.click('[data-action="approve"]');
  await mobile.waitForSelector("#screen[src]");
  await mobile.click("#leave");
  assert.equal(await mobile.isVisible("#returnGuest"), false);
  await admin.waitForSelector("#rooms .idle");
  await admin.click("#leaveHost");
  await admin.click("#openRoom");
  await admin.click("#control");
  await admin.click("#launch summary");
  await admin.fill("#master", mac.master);
  await admin.click("#rejoin button");
  await admin.waitForSelector("#rooms .idle");
  await visit(invite);
  await admin.click('[data-action="approve"]');
  await mobile.waitForSelector("#screen[src]");
  assert.equal(await host.contexts()[0].pages()[0].inputValue("#message"), "");
  await admin.click('[data-action="revoke"]');
  await mobile.getByText("Invitation revoked.").waitFor();
  assert.equal(await mobile.isVisible("#returnGuest"), false);
  assert.equal(await mobile.getAttribute("#screen", "src"), null);
  await admin.click("#leaveHost");
  await admin.click("#openRoom");
  await admin.waitForSelector("#pick:enabled");
  await checkLayout(admin, "picker");
  await admin.evaluate(() => { window.kind = "monitor"; });
  await admin.click("#pick");
  await admin.getByText("请只选择单个窗口或标签页。").waitFor();
  assert.equal(await admin.evaluate(() => window.testTrack.readyState), "ended");
  await admin.evaluate(() => { window.kind = "window"; });
  await admin.click("#pick");
  await admin.waitForSelector("#preview video");
  assert.ok(await admin.isDisabled("#approval"));
  await checkLayout(admin, "preview");
  assert.ok(await admin.isHidden("#issue"));
  await admin.click("#preview .expand");
  await admin.waitForSelector("#preview.expanded");
  assert.equal(await admin.getAttribute("#preview .expand", "aria-label"), "退出全屏");
  await admin.keyboard.press("Escape");
  await admin.waitForSelector("#preview:not(.expanded)");
  const shared = await issue(true);
  await visit(shared);
  await admin.waitForSelector(".pending");
  assert.equal(await mobile.isVisible("#viewer"), false);
  await admin.click('[data-action="approve"]');
  await mobile.waitForSelector("#screen[src]");
  assert.equal(await mobile.textContent("#domain"), "View only");
  assert.equal(await mobile.isVisible(".keyboard"), false);
  await mobile.waitForFunction(() => document.querySelector("#viewer video").videoWidth > 0 &&
    document.querySelector("#viewer").classList.contains("streaming"), null, { timeout: 15000 });
  const started = Date.now();
  await admin.evaluate(() => { window.changeColor = true; });
  await mobile.waitForFunction(() => {
    const c = document.createElement("canvas").getContext("2d");
    c.drawImage(document.querySelector("#viewer video"), 0, 0, 1, 1);
    return c.getImageData(0, 0, 1, 1).data[0] > 180;
  });
  t.diagnostic("Local synthetic color change to decoded video: " + (Date.now() - started) + " ms");
  await mobile.locator("#viewer").evaluate(root => {
    const data = new DataTransfer();
    data.items.add(new File(["浏览器互传"], "图文.txt"));
    root.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await admin.waitForSelector("#preview .incoming:visible");
  const [download] = await Promise.all([
    admin.waitForEvent("download"), admin.click("#preview .incoming button:first-of-type")
  ]);
  assert.equal(download.suggestedFilename(), "图文.txt");
  assert.equal(await readFile(await download.path(), "utf8"), "浏览器互传");
  await admin.setInputFiles("#preview input[type=file]", {
    name: "sample.txt", mimeType: "text/plain", buffer: Buffer.from("test")
  });
  await mobile.waitForSelector("#viewer .incoming:visible");
  await mobile.evaluate(() => {
    window.showSaveFilePicker = async ({ suggestedName }) => {
      if (!window.saveTried) {
        window.saveTried = true;
        throw new DOMException("cancel", "AbortError");
      }
      return { createWritable: async () => ({
        async write(blob) { window.savedText = await blob.text(); },
        async close() { window.savedName = suggestedName; }
      }) };
    };
  });
  await mobile.click("#viewer .incoming button:first-of-type");
  await mobile.waitForFunction(() => window.saveTried === true);
  await mobile.click("#viewer .incoming button:first-of-type");
  await mobile.waitForFunction(() => window.savedName === "sample.txt" && window.savedText === "test");
  await mobile.waitForSelector("#viewer .incoming", { state: "hidden" });
  await mobile.tap("#viewer .expand");
  await mobile.waitForSelector("#viewer.expanded");
  assert.equal(await mobile.getAttribute("#viewer .expand", "aria-label"), "Exit full screen");
  await mobile.setViewportSize({width: 844, height: 390});
  await mobile.waitForFunction(() => document.querySelector("#screen").clientHeight >= 389);
  await checkLayout(mobile, "landscape");
  await admin.evaluate(() => window.testTrack.dispatchEvent(new Event("ended")));
  await mobile.getByText("Connection ended.").waitFor();
  assert.equal(await mobile.getAttribute("#screen", "src"), null);
  assert.equal(await admin.evaluate(() => window.testTrack.readyState), "ended");
  assert.equal(await mobile.locator(".expanded").count(), 0);
  await admin.click("#openRoom");
  await admin.evaluate(() => {
    window.kind = "browser";
    window.testHandle = { origin: "https://chatgpt.com", handle: "smc-" + crypto.randomUUID() };
    window.received = [];
    window.addEventListener("message", e => {
      if (e.data?.type === "smc-input") window.received.push(e.data.event);
    });
  });
  await admin.click("#pick");
  await visit(await issue(true));
  await admin.click('[data-action="interact"]');
  await mobile.waitForSelector("#viewer.streaming", { timeout: 15000 });
  const videoBox = await mobile.locator("#viewer video").boundingBox();
  const x = videoBox.x + videoBox.width * .25, y = videoBox.y + videoBox.height * .5;
  await mobile.mouse.move(x, y);
  await admin.waitForFunction(() => window.received.some(e => e.type === "move" && e.serial), null, { timeout: 3000 });
  const clickStart = Date.now();
  await mobile.mouse.click(x, y);
  await admin.waitForFunction(() => window.received.some(e => e.type === "click"), null, { timeout: 3000 });
  console.log("WebRTC mouse click to host (ms)", Date.now() - clickStart);
  const click = await admin.evaluate(() => window.received.find(e => e.type === "click"));
  assert.ok(Math.abs(click.x - 275) < 5 && Math.abs(click.y - 375) < 5 && click.serial);
  await mobile.keyboard.insertText("测试授权");
  await admin.waitForFunction(() => window.received.some(e => e.text === "测试授权"));
  await admin.evaluate(() => { window.testHandle = null; });
  await admin.waitForSelector("#choices:visible");
  assert.equal(await admin.evaluate(() => window.testTrack.readyState), "ended");
  await mobile.waitForSelector("#choices:visible");
  // Run the Mac host bridge with generated pixels and a mock native message sink.
  const httpOnly = Boolean(process.env.SMC_HTTP_ONLY);
  if (httpOnly) {
    await admin.evaluate(() => { window.WebSocket = undefined; });
    await mobile.addInitScript(() => { window.WebSocket = undefined; });
    await mobile.evaluate(() => { window.WebSocket = undefined; });
  }
  const macBridge = await readFile("mac/Host.js", "utf8");
  const modules = await Promise.all(["channel", "live", "host", "file-limits", "files"].map(name => readFile("public/remote/" + name + ".mjs", "utf8")));
  await admin.evaluate(() => {
    window.macEvents = [];
    window.webkit = { messageHandlers: { room: { postMessage: m => window.macEvents.push(m) } } };
  });
  await admin.evaluate("(() => {const epoch='test';" +
    modules.join("\n").replace(/^import .*$/gm, "").replace(/^export /gm, "") + macBridge + "})();");
  const macInvite = await admin.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1440;
    canvas.height = 900;
    canvas.getContext("2d").fillRect(0, 0, 1440, 900);
    await macRoom.draw(canvas.toDataURL("image/jpeg").split(",")[1]);
    await macRoom.start();
    return macEvents.find(m => m.invite).invite;
  });
  await visit(macInvite);
  await admin.waitForFunction(() => macEvents.some(e => e.status === "pending"));
  assert.equal(await mobile.isVisible("#viewer"), false);
  await admin.evaluate(() => macRoom.decide("interact", macEvents.find(e => e.status === "pending").request, true));
  await mobile.waitForSelector("#viewer.streaming", { timeout: 15000 });
  assert.equal(await mobile.textContent("#domain"), "Mac");
  await admin.waitForFunction(() => macEvents.some(e => e.state === "video" && e.info.startsWith("WebRTC")));
  assert.ok(await admin.evaluate(() => macEvents.some(e => e.state === "video" && /截图传输|加密长连接/.test(e.info))));
  await mobile.locator("#screen").hover();
  const arrow = await mobile.locator(".guest-pointer.visible").boundingBox();
  const area = await mobile.locator("#screen").boundingBox();
  assert.ok(arrow && Math.abs(arrow.x + 2 - area.x - area.width/2) < 3);
  assert.ok(Math.abs(arrow.y + 2 - area.y - area.height/2) < 3);
  await admin.waitForFunction(() => macEvents.some(e => e.event?.type === "move"));
  await mobile.locator("#screen").click();
  await admin.waitForFunction(() => macEvents.some(e => e.event?.type === "click" && e.epoch === "test" &&
    e.request === macEvents.find(m => m.status === "pending").request));
  const lastClickId = await admin.evaluate(() => macEvents.find(e => e.event?.type === "click").event.clickId);
  await admin.evaluate(id => macRoom.focus(macEvents.find(m => m.status === "pending").request, id, false), lastClickId);
  await mobile.waitForFunction(() => document.activeElement.id !== "text");
  assert.equal(await mobile.locator("#viewer .keyboard").count(), 0);
  await admin.evaluate(id => macRoom.focus(macEvents.find(m => m.status === "pending").request, id, false, true), lastClickId);
  const choose = mobile.locator("#viewer .attachment-options button").first();
  await choose.waitFor({ timeout: 5000 });
  const [picker] = await Promise.all([mobile.waitForEvent("filechooser"), choose.tap()]);
  const sample = Buffer.alloc(250000, 97);
  await picker.setFiles({ name: "附件.txt", mimeType: "text/plain", buffer: sample });
  await admin.waitForFunction(() => macEvents.some(e => e.state === "attachment"));
  const fileEvent = await admin.evaluate(() => macEvents.find(e => e.state === "attachment"));
  assert.equal(fileEvent.name, "附件.txt");
  assert.ok(Buffer.from(fileEvent.content, "base64").equals(sample));
  await admin.evaluate(request => macRoom.attachment(request, true), fileEvent.request);
  await mobile.waitForFunction(() => /核对|Check/.test(document.querySelector("#viewer .file-tools [role=status]").textContent));
  const folderPath = join(dir, "sample");
  await mkdir(folderPath);
  await writeFile(join(folderPath, "note.txt"), "folder contents");
  await mobile.tap("#viewer .attach");
  const [folderPicker] = await Promise.all([mobile.waitForEvent("filechooser"),
    mobile.getByRole("button", { name: "Choose folder (ZIP)" }).tap()]);
  await folderPicker.setFiles(folderPath);
  await admin.waitForFunction(() => macEvents.some(e => e.state === "attachment" && e.name === "sample.zip"));
  const archive = await admin.evaluate(() => macEvents.find(e => e.name === "sample.zip").content);
  assert.ok(Buffer.from(archive, "base64").includes(Buffer.from("sample/note.txt")));
  await admin.evaluate(request => macRoom.attachment(request, false), fileEvent.request);
  await mobile.waitForFunction(() => document.querySelector("#viewer .file-tools [role=status]").textContent.includes("retry"));
  await mobile.tap("#screen");
  await mobile.waitForFunction(() => document.activeElement.id === "text");
  const ime = await mobile.context().newCDPSession(mobile);
  await ime.send("Input.imeSetComposition", { text: "nihao", selectionStart: 5, selectionEnd: 5 });
  await ime.send("Input.insertText", { text: "你好🙂" });
  await mobile.keyboard.press("Enter");
  await admin.waitForFunction(() => macEvents.some(m => m.event?.key === "Enter" && m.event.submit === true));
  assert.deepEqual(await admin.evaluate(() => macEvents.filter(m => m.event?.type === "text").map(m => m.event.text)), ["你好🙂"]);
  // Rejoin without video negotiation to exercise encrypted snapshot input.
  await mobile.click("#leave");
  await admin.waitForFunction(() => macEvents.filter(e => e.state === "room").at(-1)?.status === "idle");
  await admin.evaluate(() => { window.RTCPeerConnection = undefined; macEvents.length = 0; });
  await visit(macInvite);
  await admin.waitForFunction(() => macEvents.some(e => e.status === "pending"));
  await admin.evaluate(() => macRoom.decide("interact", macEvents.find(e => e.status === "pending").request));
  await mobile.waitForSelector("#screen:visible");
  await admin.waitForFunction(label => macEvents.some(e => e.state === "video" && e.info.includes(label)),
    httpOnly ? "截图传输" : "加密长连接");
  assert.equal(await mobile.locator("#viewer .file-tools").count(), 0);
  // Count distinct decoded markers on animation ticks, not sent packets.
  await admin.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 2560;
    c.height = 1600;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#202124";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.font = "26px system-ui";
    ctx.fillStyle = "white";
    for (let y = 80; y < c.height; y += 42) ctx.fillText("Small Magellanic Cloud   ·   共享窗口画面测试   0123456789", 90, y);
    window.samples = Array.from({ length: 24 }, (_, i) => {
      ctx.fillStyle = "rgb(" + (i * 37 % 256) + ",0,0)";
      ctx.fillRect(0, 0, c.width, 40);
      return c.toDataURL("image/jpeg", .91).split(",")[1];
    });
  });
  await mobile.evaluate(() => {
    const screen = document.querySelector("#screen");
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const frames = window.sampleFrames = [];
    function sample() {
      if (screen.complete && screen.naturalWidth > 1440) {
        ctx.drawImage(screen, 0, 0, 32, 32, 0, 0, 1, 1);
        const marker = ctx.getImageData(0, 0, 1, 1).data[0];
        if (marker !== frames.at(-1)?.marker) frames.push({ marker, width: screen.naturalWidth, time: performance.now() });
      }
      if (window.sampleFrames) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const produced = await admin.evaluate(async () => {
    let i = 0;
    const start = performance.now();
    while (performance.now() - start < 3200) {
      await macRoom.draw(samples[i++ % samples.length]);
      await new Promise(r => setTimeout(r, Math.max(0, start + i * 1000 / 30 - performance.now())));
    }
    window.samples = null;
    return i;
  });
  const frames = await mobile.evaluate(() => {
    const frames = window.sampleFrames;
    window.sampleFrames = null;
    return frames;
  });
  assert.ok(frames.length >= 10, "continuous encrypted snapshots must reach the viewer");
  await mobile.waitForFunction(() => document.querySelector("#screen").naturalWidth === 2560);
  t.diagnostic("Relay widths " + [...new Set(frames.map(f => f.width))].join(",") + ": " + frames.length + " distinct frames from " + produced +
    ", " + ((frames.length - 1) * 1000 / (frames.at(-1).time - frames[0].time)).toFixed(1) + " FPS");
  await mobile.locator("#screen").tap();
  assert.equal(await mobile.isVisible(".guest-pointer"), true);
  await admin.waitForFunction(() => macEvents.some(e => e.event?.type === "click" &&
    e.request === macEvents.find(m => m.status === "pending").request));
  assert.equal(await mobile.isVisible("#viewer.streaming"), false);
  await admin.evaluate(() => macRoom.stop());
  await mobile.waitForSelector("#choices:visible");
  await admin.evaluate(() => { window.RTCPeerConnection = undefined; window.kind = "window"; });
  await admin.click("#openRoom");
  await admin.click("#pick");
  await visit(await issue(true));
  await admin.waitForSelector(".pending");
  assert.equal(await admin.locator('[data-action="interact"]').count(), 0);
  await admin.click('[data-action="approve"]');
  await mobile.waitForFunction(() => document.querySelector("#screen").naturalWidth === 2560);
  assert.equal(await mobile.isVisible(".guest-pointer"), false);
  assert.equal(await mobile.isVisible(".keyboard"), false);
  await admin.click("#leaveHost");
  assert.deepEqual(errors, []);
});
