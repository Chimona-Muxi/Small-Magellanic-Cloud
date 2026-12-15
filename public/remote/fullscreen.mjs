// Keep the controls inside the fullscreen element. Browsers without
// element fullscreen use the visible viewport and the same exit button.
export function installFullscreen(root, tr) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "expand";
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>';
  root.append(button);
  const current = () => document.fullscreenElement || document.webkitFullscreenElement;
  const expanded = () => root.classList.contains("expanded");
  let pending = false;
  let native = false;
  let revision = 0;

  function refresh() {
    const full = expanded();
    button.title = tr(full ? "exitFull" : "full");
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(full));
    button.firstChild.firstChild.setAttribute("d", full
      ? "M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"
      : "M9 3H3v6m18 0V3h-6M3 15v6h6m6 0h6v-6");
  }

  function display(active) {
    root.classList.toggle("expanded", active);
    if (!active) native = false;
    refresh();
  }

  function exit() {
    revision++;
    if (current() === root) {
      const leave = document.exitFullscreen || document.webkitExitFullscreen;
      Promise.resolve(leave?.call(document)).catch(() => {});
    }
    display(false);
  }

  async function toggle() {
    if (expanded()) return exit();
    if (pending || root.hidden || current()) return;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    const turn = ++revision;
    pending = true;
    display(true);
    try {
      if (request) await request.call(root);
    } catch { /* The fixed viewport remains available. */ }
    finally {
      pending = false;
      if (turn !== revision) exit();
      else native = current() === root;
    }
  }

  function sync() {
    if (current() === root) native = true;
    else if (native) display(false);
  }
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("webkitfullscreenchange", sync);
  document.addEventListener("keydown", event => {
    if (expanded() && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      exit();
    }
  }, true);
  button.onclick = toggle;
  refresh();
  return { refresh, exit, toggle };
}
