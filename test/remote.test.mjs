import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { channel, credential, routeFor, salt } from "../public/remote/channel.mjs";
import { launchBrowser, allowed } from "../scripts/remote/browser.mjs";
import { connectHost } from "../scripts/remote/host.mjs";

test("room and key are both required, messages are direction and sequence bound", async () => {
  const key = "G-" + randomBytes(32).toString("base64url");
  const secret = credential("一号", key);
  assert.notEqual(await routeFor(secret), await routeFor(credential("二号", key)));
  assert.throws(() => credential(" ", key));
  const a = salt(), b = salt();
  const left = await channel(secret, a, b, true);
  const right = await channel(secret, a, b, false);
  const box = await left.seal({ text: "hello" });
  assert.deepEqual(await right.open(box), { text: "hello" });
  await assert.rejects(right.open(box));
  await assert.rejects(left.open(box));
  await assert.rejects((await channel(secret, salt(), b, false)).open(box));
});

test("navigation only permits the selected site and its login hosts", () => {
  assert.ok(allowed("ChatGPT", "https://chatgpt.com/", "page"));
  assert.ok(allowed("ChatGPT", "https://auth.openai.com/login", "page"));
  for (const address of ["http://chatgpt.com", "file:///etc/hosts", "https://chatgpt.com.example.org",
    "https://chatgpt.com@localhost", "https://127.0.0.1", "https://example.org", "https://chatgpt.com:444"]) {
    assert.equal(allowed("ChatGPT", address, "page"), false);
  }
  assert.equal(allowed("Test", "https://chatgpt.com", "asset"), false);
});

test("paired Mac, approval, room isolation, Chinese text, disconnection and revocation", {
  skip: !process.env.SMC_BROWSER_TEST, timeout: 60000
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
  let host, browser, socket;
  t.after(async () => {
    socket?.terminate();
    await browser?.close();
    await host?.close();
    service.kill();
    await rm(dir, { recursive: true, force: true });
  });
  await once(service.stdout, "data", { signal: AbortSignal.timeout(5000) });
  browser = await launchBrowser();
  host = await launchBrowser();
  const errors = [];
  async function client(mobile = false) {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 } });
    page.setDefaultTimeout(6000);
    page.on("pageerror", e => errors.push(e.message));
    if (mobile) await page.addInitScript(() => localStorage.setItem("smc-language", "en"));
    await page.goto(origin + "/remote/");
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    return page;
  }
  const admin = await client();
  await admin.locator("summary").click();
  await admin.click("#pair");
  await admin.getByText("请先登录私人空间。").waitFor();
  const login = await admin.request.post(origin + "/api/private/login", { data: { password }, headers: { origin } });
  assert.equal(login.status(), 200);
  await admin.click("#pair");
  await admin.waitForSelector("#code:visible");
  const pair = (await admin.inputValue("#code")).split("|")[1];
  let resolve;
  const promise = new Promise(ready => { resolve = ready; });
  socket = await connectHost(origin, pair, "管理", host, resolve, () => {});
  const master = await promise;
  async function enter(page, name, key) {
    await page.fill("#name", name);
    await page.fill("#key", key);
    await page.click("#join button");
  }
  await enter(admin, "管理", master);
  await admin.waitForSelector("#manager:visible");
  await admin.fill("#room", "星云");
  await admin.click("#issue button");
  await admin.waitForSelector("#child:visible");
  const guest = await admin.inputValue("#child");
  const visitor = await client(true);
  assert.equal(await visitor.title(), "Remote browser");
  assert.equal(await visitor.locator("#text").getAttribute("aria-label"), "Click a remote field, then type or paste here");
  if (process.env.SMC_SCREENSHOTS) await visitor.screenshot({ path: "/private/tmp/smc-mobile.png" });
  await enter(visitor, "wrong", guest);
  await visitor.locator("#status").filter({ hasText: "Disconnected" }).waitFor();
  await enter(visitor, "星云", guest);
  await visitor.getByText("Awaiting approval").waitFor();
  assert.equal(host.contexts().length, 0);
  const second = await client();
  await enter(second, "星云", guest);
  await second.locator("#status").filter({ hasText: "已断开" }).waitFor();
  if (process.env.SMC_SCREENSHOTS) await admin.screenshot({ path: "/private/tmp/smc-admin.png" });
  await admin.getByRole("button", { name: "拒绝", exact: true }).click();
  await visitor.locator("#status").filter({ hasText: "Disconnected" }).waitFor();
  assert.equal(host.contexts().length, 0);
  await enter(visitor, "星云", guest);
  await admin.getByRole("button", { name: "允许", exact: true }).click();
  await visitor.waitForSelector("#screen:visible");
  const remote = host.contexts()[0].pages()[0];
  const bounds = await visitor.locator("#screen").boundingBox();
  await visitor.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.45);
  await visitor.fill("#text", "中文输入");
  await visitor.click("#compose button:first-of-type");
  await remote.waitForFunction(() => document.querySelector("textarea").value === "中文输入");
  await admin.fill("#room", "另一间");
  await admin.uncheck("#approval");
  await admin.click("#issue button");
  await admin.locator("#issued").filter({ hasText: "另一间" }).waitFor();
  await enter(second, "另一间", await admin.inputValue("#child"));
  await second.waitForSelector("#screen:visible");
  assert.equal(host.contexts().length, 2);
  assert.equal(await host.contexts()[1].pages()[0].inputValue("textarea"), "");
  await admin.locator("#rooms li").first().getByText("撤销").click();
  await visitor.locator("#status").filter({ hasText: "Disconnected" }).waitFor();
  await enter(visitor, "星云", guest);
  await visitor.locator("#status").filter({ hasText: "Disconnected" }).waitFor();
  assert.ok(await second.locator("#screen").isVisible());
  await second.click("#leave");
  await admin.locator("#rooms li").filter({ hasText: "等待接入" }).waitFor();
  await admin.goto(origin);
  assert.equal(await admin.locator('a[href="/remote/"]').innerText().then(s => s.includes("远程浏览器")), true);
  assert.deepEqual(errors, []);
});
