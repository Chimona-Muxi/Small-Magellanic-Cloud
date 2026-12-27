import { installFullscreen } from "./fullscreen.mjs";

const width = 1100;
const height = 750;
const navigationKeys = new Set([
  "Enter", "Backspace", "Delete", "Escape", "Home", "End", "PageUp", "PageDown",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"
]);

export function createViewer(root, send, tr, painted) {
  root.innerHTML = `
    <div class="picture">
      <img id="screen" tabindex="0" draggable="false" alt="" />
      <svg class="guest-pointer" aria-hidden="true" width="22" height="27" viewBox="-2 -2 22 27">
        <path d="M0 0L1 19L6 14L10 22L14 20L10 12L17 12Z" fill="#1486ff" stroke="white" stroke-width="1.6" stroke-linejoin="round"/>
      </svg>
      <div class="readout"><span id="domain" dir="auto"></span><span id="pixels"></span></div>
    </div>
    <textarea id="text" rows="1" tabindex="-1" autocapitalize="off" autocorrect="off"
      spellcheck="false" autocomplete="off" enterkeyhint="enter" hidden></textarea>`;

  const fullscreen = installFullscreen(root, tr);
  const screen = root.querySelector("#screen");
  const pixels = root.querySelector("#pixels");
  const cursor = root.querySelector(".guest-pointer");
  const picture = root.querySelector(".picture");
  let cursorPoint;
  function renderPointer() {
    cursor.classList.toggle("visible", Boolean(cursorPoint));
    if (!cursorPoint) return;
    const box = screen.getBoundingClientRect(), outer = picture.getBoundingClientRect();
    cursor.style.left = box.left - outer.left + box.width * cursorPoint.x / width - 2 + "px";
    cursor.style.top = box.top - outer.top + box.height * cursorPoint.y / height - 2 + "px";
  }
  function pointer(p, click = false) {
    cursorPoint = domain === "Mac" ? p : null;
    renderPointer();
    if (cursorPoint && click) cursor.animate([
      { transform: "scale(.65)" }, { transform: "scale(1)" }
    ], 200);
  }
  let frameId;
  screen.onload = () => {
    if (frameId) painted?.(frameId);
    if (!screen.naturalWidth || root.classList.contains("streaming")) return;
    root.style.setProperty("--aspect", screen.naturalWidth / screen.naturalHeight);
    pixels.textContent = screen.naturalWidth + " × " + screen.naturalHeight;
  };
  root.querySelector(".picture").ondblclick = () => {
    if (!enabled) fullscreen.toggle();
  };
  const domainLabel = root.querySelector("#domain");
  let clickId = 0;
  const text = root.querySelector("#text");
  let domain = "";
  let enabled = false;
  let gesture, interactiveTab = false, pointerTimer, latest;
  function cancelMove() {
    clearTimeout(pointerTimer);
    pointerTimer = latest = null;
  }
  let scroll;
  let timer;
  let composing = false;

  function refresh() {
    fullscreen.refresh();
    screen.alt = tr("title");
    text.setAttribute("aria-label", tr("directInput"));
    domainLabel.textContent = domain === "Share" ? tr("watch") : domain === "Test" ? tr("test") : domain;
  }

  function point(event) {
    const box = screen.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(width - 1, Math.floor((event.clientX - box.left) * width / box.width))),
      y: Math.max(0, Math.min(height - 1, Math.floor((event.clientY - box.top) * height / box.height)))
    };
  }

  function flushScroll() {
    clearTimeout(timer);
    timer = null;
    if (enabled && scroll?.delta) send(scroll);
    scroll = null;
  }

  function move(event, delta) {
    scroll = { type: "wheel", ...point(event), delta: (scroll?.delta || 0) + delta };
    if (!timer) timer = setTimeout(flushScroll, 20);
  }

  function click(event) {
    cancelMove();
    flushScroll();
    const p = point(event);
    pointer(p, true);
    send({ type: "click", ...p, clickId: ++clickId });
    // Mobile browsers need the tap itself to request keyboard focus.
    tapped = event.pointerType === "touch" ? p : null;
    text.enterKeyHint = tapped && domain === "Mac" ? "send" : "enter";
    // Keep the WebKit keyboard request in the native touchend gesture.
    // Pointer-only devices can request focus immediately.
    if (tapped && touching) pendingFocus = clickId;
    else focusInput();
  }

  screen.addEventListener("wheel", event => {
    if (!enabled || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
    move(event, event.deltaY * unit);
  }, { passive: false });

  // Tap and scroll share one gesture. A second finger cancels remote gestures
  // so the browser can zoom locally without clicking the page underneath.
  let touching = false, pendingFocus = null;
  screen.addEventListener("touchstart", event => {
    touching = event.touches.length === 1;
    pendingFocus = null;
  }, { passive: true });
  screen.addEventListener("touchend", event => {
    touching = false;
    if (pendingFocus === clickId && !event.touches.length) {
      if (event.cancelable) event.preventDefault();
      focusInput();
    }
    pendingFocus = null;
  }, { passive: false });
  screen.addEventListener("touchcancel", () => { touching = false; pendingFocus = null; });
  screen.addEventListener("pointerdown", event => {
    if (!enabled || event.button !== 0) return;
    event.preventDefault();
    if (!event.isPrimary) {
      gesture = null;
      return;
    }
    if (event.pointerType !== "mouse") screen.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  });
  screen.addEventListener("pointermove", event => {
    if (enabled && interactiveTab && event.pointerType === "mouse" && !event.buttons) {
      latest = point(event);
      pointer(latest);
      pointerTimer ??= setTimeout(() => {
        pointerTimer = null;
        send({ type: "move", ...latest });
      }, 24);
    }
    if (!gesture || gesture.id !== event.pointerId || gesture.moved && event.pointerType === "mouse") return;
    const distance = gesture.y - event.clientY;
    if (!gesture.moved && Math.hypot(distance, gesture.x - event.clientX) < 6) return;
    gesture.moved = true;
    gesture.y = event.clientY;
    if (event.pointerType !== "mouse") move(event, distance * height / screen.getBoundingClientRect().height);
  });
  screen.addEventListener("pointerup", event => {
    if (!enabled || gesture?.id !== event.pointerId) return;
    const tap = !gesture.moved && event.button === 0;
    gesture = null;
    if (tap && !event.metaKey && !event.ctrlKey && !event.altKey) click(event);
  });
  screen.addEventListener("pointerleave", e => { cancelMove(); gesture = null; if (e.pointerType === "mouse") pointer(null); });
  screen.addEventListener("pointercancel", () => { gesture = null; });

  // Keep one local character so soft keyboards also emit Backspace when
  // there is no pending composition. Never mirror the remote field contents.
  const anchor = "\u200b";
  function clearInput() {
    composing = false;
    text.value = anchor;
    text.setSelectionRange(1, 1);
  }
  function focusInput() {
    if (!enabled) return;
    clearInput();
    text.focus({ preventScroll: true });
    alignInput();
  }
  function typing() {
    return enabled && document.activeElement === text;
  }
  function stopInput() {
    composing = false;
    text.value = "";
    tapped = null;
    alignInput();
  }
  text.addEventListener("blur", stopInput);

  // Safari may pan the visual viewport as well as shrink it. Keep the
  // actual tap visible and move the video, hit surface and cursor together.
  let tapped, shift = 0;
  const viewport = window.visualViewport;
  function alignInput() {
    let next = 0;
    if (tapped && typing() && viewport && viewport.scale === 1) {
      const box = screen.getBoundingClientRect();
      const y = box.top - shift + box.height * tapped.y / height;
      const top = viewport.offsetTop;
      const bottom = top + viewport.height;
      const pad = Math.min(56, viewport.height / 4);
      if (root.classList.contains("expanded")) {
        next = Math.round(Math.max(top + pad - y, Math.min(0, bottom - pad - y)));
      } else if (y > bottom - pad || y < top + pad) {
        window.scrollBy({ top: y - (top + viewport.height / 2), behavior: "instant" });
      }
    }
    if (shift === next) return;
    shift = next;
    picture.style.translate = shift ? "0 " + shift + "px" : "";
  }
  viewport?.addEventListener("resize", alignInput);
  viewport?.addEventListener("scroll", alignInput);
  const layout = new ResizeObserver(() => { renderPointer(); alignInput(); });
  layout.observe(screen);
  layout.observe(picture);
  function commit() {
    if (!typing() || composing) return;
    const value = text.value.startsWith(anchor) ? text.value.slice(1) : text.value;
    clearInput();
    // Keep pasted text within the receiver limit without splitting a surrogate pair.
    let chunk = "";
    for (const char of value) {
      if (chunk.length + char.length > 4096) {
        send({ type: "text", text: chunk });
        chunk = "";
      }
      chunk += char;
    }
    if (chunk) send({ type: "text", text: chunk });
  }
  text.addEventListener("compositionstart", () => { composing = true; });
  text.addEventListener("compositionend", () => {
    composing = false;
    // Safari may deliver a final input after compositionend, Chrome before it.
    queueMicrotask(commit);
  });
  text.addEventListener("input", e => {
    if (!typing() || composing || e.isComposing) return;
    if (e.inputType === "insertLineBreak" || e.inputType === "insertParagraph") {
      clearInput();
      sendKey("Enter");
    } else if (e.inputType === "deleteContentBackward" && !text.value) {
      send({ type: "key", key: "Backspace" });
      clearInput();
    } else commit();
  });
  function sendKey(key) {
    if (key === "Enter" && tapped && domain === "Mac") {
      send({ type: "key", key, submit: true });
      return;
    }
    if (key === "Enter" || key === "Shift+Enter") send({ type: "text", text: "\n" });
    else send({ type: "key", key });
  }
  text.addEventListener("beforeinput", e => {
    if (!typing() || composing || e.isComposing || !e.cancelable) return;
    const key = { deleteContentBackward: "Backspace", deleteContentForward: "Delete",
      insertLineBreak: "Enter", insertParagraph: "Enter" }[e.inputType];
    if (key) {
      e.preventDefault();
      sendKey(key);
    }
  });
  function keydown(event) {
    if (!enabled || document.activeElement !== event.currentTarget || composing ||
        event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
    if (navigationKeys.has(event.key)) {
      event.preventDefault();
      if (event.key === "Enter" && event.repeat) return;
      sendKey(event.shiftKey && event.key === "Enter" ? "Shift+Enter" : event.key);
    } else if (event.currentTarget === screen && [...event.key].length === 1) {
      event.preventDefault();
      send({ type: "text", text: event.key });
    }
  }
  screen.addEventListener("keydown", keydown);
  text.addEventListener("keydown", keydown);
  function focusResult(result) {
    if (domain === "Mac" && result?.clickId === clickId && result.editable === false && typing()) text.blur();
  }

  function reset() {
    pointer(null);
    screen.classList.remove("virtual");
    fullscreen.exit();
    pixels.textContent = "";
    ++clickId;
    touching = false;
    pendingFocus = null;
    text.hidden = true;
    root.style.removeProperty("--aspect");
    cancelMove();
    enabled = composing = interactiveTab = false;
    gesture = null;
    flushScroll();
    screen.blur();
    text.blur();
    text.value = domain = domainLabel.textContent = "";
    frameId = null;
    screen.removeAttribute("src");
  }

  function frame(data) {
    if (domain !== data.domain) {
      const watching = data.domain === "Share";
      if (watching) reset();
      domain = data.domain;
      pointer(null);
      screen.classList.toggle("virtual", domain === "Mac");
      enabled = !watching;
      screen.tabIndex = watching ? -1 : 0;
      text.hidden = watching;
      refresh();
    }
    interactiveTab = data.target === "Share" && ["chatgpt.com", "Mac"].includes(domain);
    frameId = data.frameId;
    screen.src = (data.format === "png" ? "data:image/png;base64," : "data:image/jpeg;base64,") + data.image;
  }

  refresh();
  return { frame, reset, refresh, focusResult };
}
