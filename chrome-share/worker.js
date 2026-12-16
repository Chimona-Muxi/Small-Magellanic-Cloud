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
  let previous, cursor, idle;
  function dispatch(node, type, x, y, relatedTarget = null) {
    const pointer = type.startsWith("pointer");
    const EventClass = pointer ? PointerEvent : MouseEvent;
    const bubbles = !/enter|leave/.test(type);
    return node.dispatchEvent(new EventClass(type, {
      bubbles, cancelable: bubbles, composed: true, view: window, relatedTarget,
      clientX: x, clientY: y, pointerType: "mouse", pointerId: 1, isPrimary: true,
      buttons: type.endsWith("down") ? 1 : 0, detail: type === "click" ? 1 : 0
    }));
  }
  function hover(node, x, y) {
    if (previous !== node) {
      for (const prefix of ["pointer", "mouse"]) {
        if (previous) {
          dispatch(previous, prefix + "out", x, y, node);
          for (let el = previous; el && !el.contains(node); el = el.parentElement)
            dispatch(el, prefix + "leave", x, y, node);
        }
        if (node) {
          dispatch(node, prefix + "over", x, y, previous);
          for (let el = node; el && !el.contains(previous); el = el.parentElement)
            dispatch(el, prefix + "enter", x, y, previous);
        }
      }
      previous = node;
    }
    if (!node) return;
    dispatch(node, "pointermove", x, y);
    dispatch(node, "mousemove", x, y);
    if (!cursor) {
      cursor = document.createElement("span");
      cursor.style.cssText = "position:fixed;top:0;left:0;pointer-events:none;z-index:2147483647;width:12px;height:12px;border-radius:50%;background:#16ba92;border:2px solid white;box-shadow:0 0 3px black";
    }
    if (!cursor.isConnected) document.documentElement.append(cursor);
    cursor.style.transform = 'translate(' + (x - 6) + 'px,' + (y - 6) + 'px)';
    clearTimeout(idle);
    idle = setTimeout(() => cursor.remove(), 1200);
  }
  function press(node, x, y, editor) {
    // Restrict activation to the conversation. Never follow URLs or open
    // native pickers, account menus, dialogs or external application actions.
    const editing = editor?.contains(node);
    const control = node.closest('button,[role="button"],summary');
    if (!editing && !node.closest("main")) return;
    if (node.closest('a,iframe,dialog,[role="dialog"],[role="menu"],[inert],[disabled],[aria-disabled="true"],label,select,input,nav,aside,header,[aria-haspopup]')) return;
    const conversation = node.closest('[data-message-author-role],article[data-testid^="conversation-turn-"]');
    if (!editing && !conversation && !control?.matches('summary,[data-testid="send-button"],[data-testid="stop-button"],[aria-expanded],[data-testid="conversation-turn-expand-button"],[data-testid^="prompt-starter"]')) return;
    if (control && (control.closest('form') && !control.matches('[data-testid="send-button"],[data-testid="stop-button"]') ||
        control.matches('[download],[formaction],[data-testid*="delete"],[data-testid*="share"],[data-testid*="download"],[data-testid*="report"]'))) return;
    const down = dispatch(node, "pointerdown", x, y) && dispatch(node, "mousedown", x, y);
    if (down && editing) {
      editor.focus();
      const caret = document.caretRangeFromPoint?.(x, y);
      if (caret && editor.contains(caret.startContainer)) getSelection().setBaseAndExtent(
        caret.startContainer, caret.startOffset, caret.startContainer, caret.startOffset);
    } else if (down) control?.focus({ preventScroll: true });
    dispatch(node, "pointerup", x, y);
    dispatch(node, "mouseup", x, y);
    if (node.isConnected && document.elementFromPoint(x, y) === node) dispatch(node, "click", x, y);
  }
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
    if (["move", "click", "wheel"].includes(e.type)) {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) return;
      if (e.x < 0 || e.y < 0 || e.x >= 1100 || e.y >= 750) return;
      const x = e.x * innerWidth / 1100, y = e.y * innerHeight / 750;
      let node = document.elementFromPoint(x, y);
      if (!node || node.closest('iframe,input[type=password]')) return;
      if (e.type !== "wheel") hover(node, x, y);
      if (e.type === "wheel" && Number.isFinite(e.delta)) {
        while (node && !(node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
        (node || document.scrollingElement)?.scrollBy(0, Math.max(-1200, Math.min(1200, e.delta)));
      } else if (e.type === "click") press(node, x, y, editor);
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
    clearTimeout(idle);
    cursor?.remove();
    hover(null, 0, 0);
    navigator.mediaDevices.setCaptureHandleConfig({});
    window.removeEventListener("pagehide", globalThis.stopSMC);
    delete globalThis.stopSMC;
    return handle;
  };
  window.addEventListener("pagehide", globalThis.stopSMC, { once: true });
  return true;
}
