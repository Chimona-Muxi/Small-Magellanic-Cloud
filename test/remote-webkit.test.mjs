import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

for (const touch of [false, true]) test("WebKit direct input " + (touch ? "touch" : "desktop"), {
  skip: !process.env.SMC_WEBKIT_TEST, timeout: 25000
}, async t => {
  const { webkit } = await import("playwright");
  const browser = await webkit.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ isMobile: touch, hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><main class="remote"><div id="viewer" class="stage"></div></main>');
  await page.addStyleTag({path:"public/remote/viewer.css"});
  const src = await Promise.all(["fullscreen", "viewer"].map(name => readFile("public/remote/" + name + ".mjs", "utf8")));
  await page.addScriptTag({ content: src.join("\n").replace(/^import .*$/gm, "").replace(/^export /gm, "") });
  await page.evaluate(() => {
    window.received = [];
    window.viewerTest = createViewer(document.querySelector("#viewer"), msg => received.push(msg), key => key);
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 800;
    viewerTest.frame({domain:"Mac", target:"Share", format:"png", image:canvas.toDataURL().split(",")[1]});
    window.trace = [];
    for (const name of ["pointerdown","pointerup","touchend","focus","blur","click"])
      document.addEventListener(name, e => window.trace.push([name,e.target.id, navigator.userActivation?.isActive]),true);
  });
  const screen = page.locator("#screen");
  await screen.waitFor();
  const click = () => touch ? screen.tap() : screen.click();
  await click();
  await page.waitForTimeout(350);
  const trace = await page.evaluate(() => window.trace);
  assert.ok(trace.some(([event, target, active]) => event === "focus" && target === "text" && active));
  if (touch) assert.ok(trace.findIndex(([event]) => event === "touchend") < trace.findIndex(([event]) => event === "focus"));
  assert.equal(await page.evaluate(() => document.activeElement.id), "text");
  assert.equal(await page.locator("#text").getAttribute("enterkeyhint"), touch ? "send" : "enter");
  await page.evaluate(() => {
    const input = document.activeElement;
    input.dispatchEvent(new CompositionEvent("compositionstart"));
    input.dispatchEvent(new KeyboardEvent("keydown", {key:"Enter", isComposing:true}));
    input.dispatchEvent(new CompositionEvent("compositionend"));
  });
  await page.keyboard.type("hello");
  await page.keyboard.insertText("中文");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+Enter");
  await page.evaluate(() => {
    for (const inputType of ["insertLineBreak", "insertParagraph"])
      document.activeElement.dispatchEvent(new InputEvent("beforeinput", {inputType, cancelable:true}));
  });
  await page.keyboard.insertText("第二行");
  await page.keyboard.press("Backspace");
  const input = await page.evaluate(() => received);
  assert.equal(input.filter(e => e.type === "click").length, 1);
  assert.equal(input.filter(e => e.type === "text").map(e => e.text).join(""), touch ? "hello中文\n第二行" : "hello中文\n\n\n\n第二行");
  assert.deepEqual(input.filter(e => e.type === "key").map(e => e.key), touch ? ["Enter","Enter","Enter","Backspace"] : ["Backspace"]);
  assert.ok(input.filter(e => e.key === "Enter").every(e => e.submit === true));
  assert.equal(input.at(-1).key, "Backspace");
  await click();
  await page.evaluate(() => viewerTest.focusResult({ clickId: 1, editable: false }));
  assert.equal(await page.evaluate(() => document.activeElement.id), "text");
  await page.evaluate(() => viewerTest.focusResult({ clickId: 2, editable: false }));
  assert.notEqual(await page.evaluate(() => document.activeElement.id), "text");
});
