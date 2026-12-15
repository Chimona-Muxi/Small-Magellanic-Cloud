import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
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
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.inviteLink = text; } } });
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 360;
        const context = canvas.getContext("2d");
        const stream = canvas.captureStream(5);
        const [track] = stream.getVideoTracks();
        window.testTrack = track;
        const kind = window.kind;
        track.getSettings = () => ({ displaySurface: kind });
        const interval = setInterval(() => {
          if (!stream.active) return clearInterval(interval);
          context.fillStyle = "#123456";
          context.fillRect(0, 0, 640, 360);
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
  async function issue() {
    await admin.click("#issue button");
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
  const box = await mobile.locator("#screen").boundingBox();
  const tap = (x, y) => mobile.touchscreen.tap(box.x + x * box.width / 1100, box.y + y * box.height / 750);
  await tap(550, 338);
  await mobile.fill("#text", "手机中文");
  await mobile.tap("#compose button[type=submit]");
  await tap(890, 480);
  await page.locator("#result").filter({ hasText: "手机中文" }).waitFor({ timeout: 6000 });
  await mobile.click("#leave");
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
  const shared = await issue();
  await visit(shared);
  await admin.waitForSelector(".pending");
  assert.equal(await mobile.isVisible("#viewer"), false);
  await admin.click('[data-action="approve"]');
  await mobile.waitForSelector("#screen[src]");
  assert.equal(await mobile.textContent("#domain"), "View only");
  assert.equal(await mobile.isVisible("#compose"), false);
  await admin.evaluate(() => window.testTrack.dispatchEvent(new Event("ended")));
  await mobile.getByText("Connection ended.").waitFor();
  assert.equal(await mobile.getAttribute("#screen", "src"), null);
  assert.equal(await admin.evaluate(() => window.testTrack.readyState), "ended");
  assert.deepEqual(errors, []);
});
