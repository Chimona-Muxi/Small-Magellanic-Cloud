import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchBrowser } from "../../../scripts/remote/browser.mjs";

const sibling = process.env.SMC_SIBLING === "1";
test(sibling ? "Chromium pinned editor with another window in front" : "Chromium popup clicks and scrolling from another Space", {
  skip: !process.env.SMC_SPACE_TEST, timeout: 95000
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
  let host, browser;
  t.after(async () => {
    await browser?.close();
    await host?.close();
    service.kill();
    await rm(dir, { recursive: true, force: true });
  });
  await once(service.stdout, "data", { signal: AbortSignal.timeout(5000) });
  browser = await launchBrowser();
  host = await launchBrowser();
  async function visit(url) {
    await guest.goto(origin + "/remote/?new");
    await guest.goto(url);
    await guest.waitForSelector("#entry:visible");
    assert.equal(new URL(guest.url()).hash, "");
    assert.equal(await guest.isVisible("#invite"), false);
    await guest.click("#inviteForm button");
  }
  const admin = await host.newPage();
  const guest = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  await admin.goto(origin + "/remote/");
  const login = await admin.request.post(origin + "/api/private/login", { data: { password }, headers: { origin } });
  assert.equal(login.status(), 200);

  const { chromium } = await import("playwright");
  const { browserPath } = await import("../../../scripts/remote/browser.mjs");
  const gui = await chromium.launch({ headless: false, executablePath: browserPath(), chromiumSandbox: true,
    args: ["--force-renderer-accessibility", "--window-position=50,80"] });
  t.after(() => gui.close());
  const page = await gui.newPage({ viewport: { width: 1230, height: 750 } });
  const tag = "SMC-" + randomBytes(8).toString("hex");
  await page.setContent(`<title>${tag}</title><style>
    body{margin:0}button{position:fixed;left:5%;top:20%;width:30%;height:60%;font:40px system-ui}
    main{position:fixed;inset:0 0 0 40%;overflow:auto}section{font:40px system-ui;height:110px;border-top:2px solid}
    </style><button aria-haspopup="menu" onclick="this.innerText=Number(this.innerText)+1">0</button>
    ${sibling ? '<div role="group" aria-label="Composer" style="position:fixed;left:5%;top:82%;width:34%;height:15%"><div contenteditable="true" aria-multiline="true" style="position:fixed;left:5%;top:82%;width:30%;height:15%"><p><br></p></div><span style="position:fixed;left:5%;top:82%;width:30%;height:15%" onclick="this.previousElementSibling.focus();this.remove()">Placeholder</span><button aria-label="Send message" style="left:35%;top:83%;width:38px;height:38px" onclick="this.innerText=Number(this.innerText)+1">0</button></div>' :
      '<textarea style="position:fixed;left:5%;top:82%;width:30%;height:15%"></textarea>'}
    <main>${Array.from({ length: 90 }, (_, i) => "<section>Test row " + i + "</section>").join("")}</main>`);
  await page.evaluate(() => document.querySelector("main").scrollTop = 2000);
  if (sibling) await page.evaluate(() => {
    // Normalize the empty paragraph and rebuild the selection after an edit,
    // as a controlled rich editor can do after updating its document.
    const editor = document.querySelector("[contenteditable]");
    editor.style.whiteSpace = "pre-wrap";
    new MutationObserver(() => {
      const value = editor.innerText;
      if (value.startsWith("第一段") && !editor.dataset.normalized) {
        editor.dataset.normalized = "yes";
        editor.textContent = value.replace(/\n$/, "");
        getSelection().collapse(editor, 0);
      } else if (value.startsWith("第一段第二段hell\n")) {
        setTimeout(() => getSelection().collapse(editor, 0), 25);
      }
    }).observe(editor, {childList:true, subtree:true, characterData:true});
  });
  await page.waitForTimeout(3000);
  await page.bringToFront();
  const proc = spawn("mac/build/chromium-test", [tag], { stdio: ["pipe", "pipe", "inherit"] });
  proc.on("exit", code => t.diagnostic("Mac helper exit " + code));
  t.after(() => proc.stdin.end());
  let frame, ready = false;
  const { createInterface } = await import("node:readline");
  createInterface({ input: proc.stdout }).on("line", line => {
    if (line.startsWith("FRAME ")) frame = line.slice(6);
    else {
      t.diagnostic(line);
      if (line.startsWith("READY")) ready = true;
    }
  });
  for (let i = 0; i < 80 && !(ready && frame) && proc.exitCode == null; i++) await page.waitForTimeout(100);
  assert.ok(ready && frame);
  const macBridge = await readFile("mac/Host.js", "utf8");
  const modules = await Promise.all(["channel", "live", "host", "file-limits", "files"].map(name => readFile("public/remote/" + name + ".mjs", "utf8")));
  await admin.evaluate(() => {
    window.macEvents = [];
    window.webkit = { messageHandlers: { room: { postMessage: m => window.macEvents.push(m) } } };
  });
  await admin.evaluate("(() => {const epoch='test';" +
    modules.join("\n").replace(/^import .*$/gm, "").replace(/^export /gm, "") + macBridge + "})();");
  const invite = await admin.evaluate(async image => {
    await macRoom.draw(image);
    await macRoom.start();
    return macEvents.find(m => m.invite).invite;
  }, frame);
  await visit(invite);
  await admin.waitForFunction(() => macEvents.some(e => e.status === "pending"));
  await admin.evaluate(() => macRoom.decide("interact", macEvents.find(e => e.status === "pending").request));
  await guest.waitForSelector("#viewer.streaming", { timeout: 15000 });
  const box = await guest.locator("#screen").boundingBox();
  let previous = 2000, clicks = 0;
  for (const action of sibling ? [] : ["click", "up", "down", "click"]) {
    const x = box.x + box.width * (action === "click" ? .2 : .72);
    await admin.evaluate(() => macEvents.length = 0);
    await guest.mouse.move(x, box.y + box.height * .55);
    if (action === "click") {
      await guest.mouse.click(x, box.y + box.height * .55);
      clicks++;
    } else await guest.mouse.wheel(0, action === "up" ? -300 : 300);
    const event = await admin.waitForFunction(() =>
      macEvents.find(m => ["click", "wheel"].includes(m.event?.type))?.event, null, { timeout: 3000 });
    proc.stdin.write(JSON.stringify(await event.jsonValue()) + "\n");
    // Allow the temporary fullscreen window to close before the next transition.
    await guest.waitForTimeout(2000);
    const [count, next] = await page.evaluate(() =>
      [Number(document.querySelector("button").innerText), document.querySelector("main").scrollTop]);
    t.diagnostic(JSON.stringify({ action, count, next }));
    assert.equal(count, clicks);
    if (action === "up") assert.ok(next < previous);
    if (action === "down") assert.ok(next > previous);
    previous = next;
    await admin.evaluate(image => macRoom.draw(image), frame);
  }
  let other;
  for (const kind of ["click", "text", "key"]) {
    await admin.evaluate(() => macEvents.length = 0);
    if (kind === "click") {
      await page.bringToFront();
      await page.waitForFunction(() => document.hasFocus(), null, {timeout: 4000});
      await guest.mouse.click(box.x + box.width * .2, box.y + box.height * .9);
    }
    if (kind === "text" && sibling) {
      await guest.mouse.move(box.x + box.width * .72, box.y + box.height * .4);
      const move = await admin.waitForFunction(() => macEvents.find(m => m.event?.type === "move")?.event, null, { timeout: 3000 });
      proc.stdin.write(JSON.stringify(await move.jsonValue()) + "\n");
      const popup = page.waitForEvent("popup");
      await page.evaluate(() => { window.open("about:blank", "_blank", "popup,width=350,height=250,left=1300,top=100"); });
      other = await popup;
      await other.setContent('<textarea readonly autofocus></textarea>');
      await other.evaluate(() => {
        window.enterCount = 0;
        document.addEventListener("keydown", e => { if (e.key === "Enter") window.enterCount++; });
      });
      await other.bringToFront();
      await other.locator("textarea").focus();
      await other.waitForFunction(() => document.hasFocus());
    }
    if (kind === "text" && sibling) {
      for (const [part, expected] of [["第一段", "第一段"], ["第二段", "第一段第二段"]]) {
        await guest.keyboard.insertText(part);
        const event = await admin.waitForFunction(k => macEvents.find(m => m.event?.text === k)?.event, part, {timeout: 3000});
        proc.stdin.write(JSON.stringify(await event.jsonValue()) + "\n");
        await guest.waitForTimeout(350);
        assert.equal((await page.locator("[contenteditable]").innerText()).trimEnd(), expected);
      }
      await admin.evaluate(() => macEvents.length = 0);
      assert.equal(await page.locator("[contenteditable]").getAttribute("data-normalized"), "yes");
      await guest.keyboard.type("hello");
      await admin.waitForFunction(() => macEvents.filter(m => m.event?.type === "text").length === 5);
      const letters = await admin.evaluate(() => macEvents.filter(m => m.event?.type === "text").map(m => m.event));
      for (const letter of letters) proc.stdin.write(JSON.stringify(letter) + "\n");
      await page.waitForFunction(() => document.querySelector("[contenteditable]").textContent === "第一段第二段hello", null, { timeout: 3000 });
      assert.equal(await other.inputValue("textarea"), "");
      continue;
    }
    if (kind === "text") await guest.keyboard.insertText("中文🙂");
    if (kind === "key") await guest.keyboard.press("Backspace");
    const event = await admin.waitForFunction(k =>
      macEvents.find(m => m.event?.type === k)?.event, kind, { timeout: 3000 });
    proc.stdin.write(JSON.stringify(await event.jsonValue()) + "\n");
    await guest.waitForTimeout(2000);
    if (sibling) {
      assert.equal(await page.locator("[contenteditable]").textContent(), {click:"",text:"第一段第二段hello",key:"第一段第二段hell"}[kind]);
      if (other) assert.equal(await other.inputValue("textarea"), "");
      continue;
    }
    const expected = { click: "", text: "中文🙂abc", key: "中文🙂ab" }[kind];
    await page.waitForFunction(value => document.querySelector("textarea").value === value, expected, { timeout: 3000 });
    assert.equal(await page.inputValue("textarea"), { click: "", text: "中文🙂abc", key: "中文🙂ab" }[kind]);
  }
  if (sibling) {
    await admin.evaluate(() => macEvents.length = 0);
    await guest.keyboard.press("Enter");
    await guest.keyboard.insertText("我");
    await guest.keyboard.insertText("现在");
    await admin.waitForFunction(() => macEvents.filter(m => m.event?.type === "text").length === 3, null, {timeout: 3000});
    const messages = await admin.evaluate(() => macEvents.filter(m => m.event?.type === "text").map(m => m.event));
    assert.deepEqual(messages.map(e => e.text), ["\n","我","现在"]);
    for (const msg of messages) {
      proc.stdin.write(JSON.stringify(msg) + "\n");
      await guest.waitForTimeout(350);
    }
    await guest.waitForTimeout(700);
    assert.equal((await page.locator("[contenteditable]").innerText()).trimEnd(), "第一段第二段hell\n我现在");
    // Type again between the renderer's asynchronous redraw and the next frame.
    await admin.evaluate(() => macEvents.length = 0);
    await guest.keyboard.press("Enter");
    await guest.keyboard.insertText("新一行🙂");
    await admin.waitForFunction(() => macEvents.filter(m => m.event?.type === "text").length === 2, null, {timeout: 3000});
    const fast = await admin.evaluate(() => macEvents.filter(m => m.event?.type === "text").map(m => m.event));
    proc.stdin.write(JSON.stringify(fast[0]) + "\n");
    await guest.waitForTimeout(60);
    proc.stdin.write(JSON.stringify(fast[1]) + "\n");
    await guest.waitForTimeout(350);
    assert.equal((await page.locator("[contenteditable]").innerText()).trimEnd(), "第一段第二段hell\n我现在\n新一行🙂");
    proc.stdin.write(JSON.stringify({type:"key", key:"Enter", submit:true}) + "\n");
    await page.waitForFunction(() => document.querySelector('[aria-label="Send message"]').innerText === "1", null, {timeout:3000});
    assert.equal(await other.inputValue("textarea"), "");
    assert.equal(await other.evaluate(() => window.enterCount), 0);
  }
  await admin.evaluate(() => macRoom.stop());
});
