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
    <form id="compose" autocomplete="off">
      <input id="text" maxlength="4096" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" />
      <button type="submit" class="button primary"></button>
      <button type="button" class="button" data-key="Backspace" aria-label="Backspace">⌫</button>
      <button type="button" class="button" data-key="Enter">Enter ↵</button>
    </form>`;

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
  const resize = new ResizeObserver(renderPointer);
  resize.observe(screen);
  resize.observe(picture);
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
  const form = root.querySelector("#compose");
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
    text.placeholder = tr("text");
    text.setAttribute("aria-label", text.placeholder);
    form.querySelector("[type=submit]").textContent = tr("insert");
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
    screen.focus({ preventScroll: true });
    const p = point(event);
    pointer(p, true);
    send({ type: "click", ...p });
  }

  screen.addEventListener("wheel", event => {
    if (!enabled || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
    move(event, event.deltaY * unit);
  }, { passive: false });

  // Tap and scroll share one gesture. A second finger cancels remote gestures
  // so the browser can zoom locally without clicking the page underneath.
  screen.addEventListener("pointerdown", event => {
    if (!enabled || event.button !== 0) return;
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

  // Only the focused image forwards physical key presses. Tab and all
  // browser shortcuts stay local, as do drafts until explicitly inserted.
  screen.addEventListener("keydown", event => {
    if (!enabled || document.activeElement !== screen || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (navigationKeys.has(key)) {
      event.preventDefault();
      send({ type: "key", key: event.shiftKey && key === "Enter" ? "Shift+Enter" : key });
    } else if ([...key].length === 1) {
      event.preventDefault();
      send({ type: "text", text: key });
    }
  });
  text.addEventListener("compositionstart", () => { composing = true; });
  text.addEventListener("compositionend", () => { composing = false; });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!enabled || composing || !text.value) return;
    send({ type: "text", text: text.value });
    text.value = "";
    screen.focus({ preventScroll: true });
  });
  for (const button of form.querySelectorAll("[data-key]")) {
    button.onclick = () => {
      if (enabled) send({ type: "key", key: button.dataset.key });
    };
  }

  function reset() {
    pointer(null);
    screen.classList.remove("virtual");
    fullscreen.exit();
    pixels.textContent = "";
    form.hidden = true;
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
      form.hidden = watching;
      refresh();
    }
    interactiveTab = data.target === "Share" && ["chatgpt.com", "Mac"].includes(domain);
    frameId = data.frameId;
    screen.src = (data.format === "png" ? "data:image/png;base64," : "data:image/jpeg;base64,") + data.image;
  }

  refresh();
  return { frame, reset, refresh };
}
