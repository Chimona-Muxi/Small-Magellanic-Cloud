const site = "https://smallmagellaniccloud.cyou";
const target = "https://chatgpt.com";
chrome.action.onClicked.addListener(async tab => {
  if (new URL(tab.url).origin !== target) return;
  const handle = "smc-" + crypto.randomUUID();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, func: activate, args: [handle, site]
  });
  if (result.result === true) {
    await chrome.storage.session.set({ [handle]: { tabId: tab.id, documentId: result.documentId } });
  } else await chrome.storage.session.remove(String(result.result));
  await chrome.action.setBadgeText({ tabId: tab.id, text: result.result === true ? "ON" : "" });
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.origin !== site || sender.frameId !== 0 ||
      !sender.url?.startsWith(site + "/remote/") || message.type !== "smc-input") return;
  const handle = message.handle;
  chrome.storage.session.get(handle).then(entries => {
    const destination = entries[handle];
    if (destination) return chrome.tabs.sendMessage(destination.tabId, message, { documentId: destination.documentId });
  }).catch(() => {});
});

// Runs in Chrome's isolated world on the single document the owner chose.
function activate(handle, site) {
  if (location.origin !== "https://chatgpt.com") return false;
  if (globalThis.stopSMC) {
    return globalThis.stopSMC();
  }
  navigator.mediaDevices.setCaptureHandleConfig({ handle, exposeOrigin: true, permittedOrigins: [site] });
  function receive(message) {
    if (message.handle !== handle || message.type !== "smc-input") return;
    const e = message.event;
    if (!e) return;
    const editor = document.querySelector('#prompt-textarea[contenteditable="true"], textarea#prompt-textarea');
    const button = document.querySelector('button[data-testid="send-button"], button#composer-submit-button[data-testid="send-button"]');
    const visible = element => element && element.getClientRects().length && !element.closest('[inert],[aria-hidden="true"]');
    const send = () => {
      if (visible(editor) && visible(button) && !button.disabled) button.click();
    };
    if (e.type === "click" || e.type === "wheel") {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) return;
      let node = document.elementFromPoint(e.x * innerWidth / 1100, e.y * innerHeight / 750);
      if (e.type === "wheel" && Number.isFinite(e.delta)) {
        while (node && !(node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
        (node || document.scrollingElement)?.scrollBy(0, Math.max(-1200, Math.min(1200, e.delta)));
      } else if (button?.contains(node)) send();
      else if (editor?.contains(node)) editor.focus();
      return;
    }
    if (!visible(editor)) return;
    editor.focus();
    if (document.activeElement !== editor) return;
    if (e.type === "text" && typeof e.text === "string" && e.text.length <= 4096) document.execCommand("insertText", false, e.text);
    if (e.type === "key" && e.key === "Enter") send();
    if (e.type === "key" && e.key === "Backspace") document.execCommand("delete");
    if (e.type === "key" && e.key === "Shift+Enter") document.execCommand("insertLineBreak");
  }
  chrome.runtime.onMessage.addListener(receive);
  globalThis.stopSMC = () => {
    chrome.runtime.onMessage.removeListener(receive);
    navigator.mediaDevices.setCaptureHandleConfig({});
    window.removeEventListener("pagehide", globalThis.stopSMC);
    delete globalThis.stopSMC;
    return handle;
  };
  window.addEventListener("pagehide", globalThis.stopSMC, { once: true });
  return true;
}
