import { receiveVideo } from "./live.mjs";
import { t, currentLanguage } from "/preferences.mjs?v=20261215";
import { digest, transport } from "./channel.mjs";
import { connect, readInvite } from "./client.mjs";
import { startHost } from "./host.mjs";
import { chooseSurface } from "./capture.mjs";
import { attachFiles } from "./files.mjs";
import { installFullscreen } from "./fullscreen.mjs";
import { createViewer } from "./viewer.mjs";

const $ = id => document.getElementById(id);
const tr = key => t("remote." + key);
const api = transport(location.origin);
const viewer = createViewer($("viewer"), event => { if (!receiver.input(event)) client?.input(event); }, tr,
  frameId => client?.send({ type: "painted", frameId }));
const receiver = receiveVideo($("viewer"), message => client?.send(message));
const preview = installFullscreen($("preview"), tr);
$("source").ondblclick = preview.toggle;
const time = stamp => new Date(stamp).toLocaleTimeString(currentLanguage(), { hour: "2-digit", minute: "2-digit" });
const targetName = target => target === "Test" ? tr("test") : target === "Share" ? tr("watch") : target;
const sections = ["choices", "host", "setup", "launch", "entry", "manager", "guest"];
let page, notice, client, invitation, surface, local, guest, cancelPopup;
let rooms = [];
let files;
function updateFiles(root, transfer) {
  if (files?.id === transfer?.id) return;
  files?.close();
  files = transfer ? attachFiles(root, api, transfer, tr) : null;
}
let generation = 0;
let adding = false, choosing = false;

function show(key = "") {
  notice = key;
  $("status").hidden = !key;
  $("status").textContent = key ? t("remote." + key, tr("network")) : "";
  if (key === "login") $("login").hidden = false;
}

function view(id) {
  page = id;
  for (const name of sections) $(name).hidden = name !== page;
  $("login").hidden = true;
  $("back").hidden = !["entry", "host", "launch", "setup"].includes(page);
  show();
  window.scrollTo(0, 0);
}

function clearFallback() {
  $("fallback").value = "";
  $("fallback").hidden = true;
}

function reset(reason = "") {
  generation++;
  updateFiles(null, null);
  cancelPopup?.();
  client?.close();
  client = null;
  surface?.close();
  surface = null;
  const previous = local;
  local = null;
  previous?.shutdown();
  invitation = guest = null;
  adding = choosing = false;
  rooms = [];
  receiver.reset();
  viewer.reset();
  $("viewer").hidden = true;
  preview.exit();
  $("source").replaceChildren();
  $("resolution").textContent = $("shareName").value = "";
  $("shareMinutes").value = "30";
  $("rooms").replaceChildren();
  $("invited").textContent = $("session").textContent = "";
  for (const form of document.querySelectorAll(".remote form")) form.reset();
  for (const el of document.querySelectorAll(".remote details")) el.open = false;
  for (const el of document.querySelectorAll(".remote button")) el.disabled = false;
  $("code").value = "";
  $("code").hidden = true;
  clearFallback();
  history.replaceState(null, "", location.pathname);
  view("choices");
  show(reason);
}

function connectionState(status) {
  if (status === "reconnecting") show(status);
  else if (status === "online") {
    if (notice === "reconnecting") show();
  } else reset(status);
}

function renderGuest() {
  $("session").textContent = guest.name;
  $("progress").hidden = guest.status === "active";
  $("progress").textContent = tr(guest.status);
  $("warning").hidden = guest.target !== "ChatGPT";
}

// Keep only the last admitted guest in this tab. Always negotiate a fresh
// channel and let the host decide whether to admit the guest again.
const guestSlot = "smc.remote.guest";
let savedGuest, expiryTimer;
function rememberGuest(value) {
  clearTimeout(expiryTimer);
  const remaining = value?.until - Date.now();
  savedGuest = remaining > 0 && remaining <= 2 * 3600000 + 60000 ? value : null;
  try {
    if (savedGuest) sessionStorage.setItem(guestSlot, JSON.stringify(savedGuest));
    else sessionStorage.removeItem(guestSlot);
  } catch { /* Private browsing may only allow an in-memory shortcut. */ }
  $("returnRoom").hidden = !savedGuest;
  $("returnName").textContent = savedGuest ? savedGuest.name + " · " + time(savedGuest.until) : "";
  if (savedGuest) expiryTimer = setTimeout(() => rememberGuest(null), remaining);
}

function restoreGuest() {
  try {
    const item = JSON.parse(sessionStorage.getItem(guestSlot));
    if (!item) return rememberGuest(null);
    const invite = readInvite(item.name + "\n" + item.key, location.origin);
    rememberGuest({ ...invite, until: Number(item.until) });
  } catch { rememberGuest(savedGuest); }
}
restoreGuest();
window.addEventListener("pageshow", restoreGuest);
$("forgetGuest").onclick = () => rememberGuest(null);
$("returnGuest").onclick = () => {
  if (savedGuest?.until > Date.now()) enter(savedGuest);
  else rememberGuest(null);
};

function enter({ name, key }) {
  const resuming = savedGuest?.key === key && savedGuest.name === name && savedGuest.until > Date.now();
  invitation = null;
  $("invite").value = "";
  view("guest");
  guest = { name, status: "starting" };
  renderGuest();
  client = connect(api, name, key, {
    state: connectionState, resuming,
    end(reason) {
      const same = savedGuest?.key === key && savedGuest.name === name;
      const retryable = ["network", "reconnecting", "interrupted", "occupied"].includes(reason);
      const reconnect = same && guest?.status === "active" && retryable && savedGuest.until > Date.now();
      if (same && !retryable) rememberGuest(null);
      reset(reason === "interrupted" ? "network" : reason);
      if (reconnect) {
        enter(savedGuest);
        show("reconnecting");
      }
    },
    update(message) {
      const { status, target, until } = message;
      if (guest.status !== status) {
        if (status === "active") rememberGuest({ name, key, until });
        guest = { name, status, target, until };
        renderGuest();
      }
      if (message.focus) {
        viewer.focusResult(message.focus);
        files?.feedback?.(message.focus);
      }
      if (message.image) {
        viewer.frame(message);
        if (target === "Share") receiver.start(message.offer);
        if (target === "Share" && message.transfer) {
          const { id, secret } = message.transfer;
          updateFiles($("viewer"), { id, secret, mac: message.domain === "Mac" });
        }
        $("viewer").hidden = false;
      }
    }
  });
}

function entry(invite) {
  view("entry");
  invitation = invite;
  $("invited").textContent = invite?.name || "";
  $("invited").hidden = !invite;
  $("invite").hidden = Boolean(invite);
  if (!invite) $("invite").focus();
}

function submitInvite(event) {
  event.preventDefault();
  const value = $("invite").value;
  try { enter(invitation || readInvite(value, location.origin)); }
  catch { show("badInvite"); }
}
$("inviteForm").onsubmit = submitInvite;
$("joinRoom").onclick = () => entry();
$("leave").onclick = () => {
  rememberGuest(null);
  reset();
};
$("leaveHost").onclick = () => reset();
$("back").onclick = () => {
  const backToHost = page === "launch";
  reset();
  if (backToHost) openHost();
};
window.addEventListener("pagehide", () => reset());
for (const field of document.querySelectorAll(".secret")) {
  if (!CSS.supports("-webkit-text-security", "disc")) field.type = "password";
}

async function copyInvite(room, button) {
  const url = new URL("/remote/", location.origin);
  url.hash = new URLSearchParams({ room: room.name, key: room.key });
  try {
    await navigator.clipboard.writeText(url.href);
    button.textContent = tr("copied");
    setTimeout(() => { button.textContent = tr("copyKey"); }, 3000);
  } catch {
    if (!rooms.includes(room)) return;
    $("fallback").hidden = false;
    $("fallback").value = url.href;
    $("fallback").select();
  }
}

function command(message) {
  show(message.type === "issue" ? "starting" : "");
  if (local) {
    const active = local;
    active.command(message).catch(error => { if (active === local) reset(error.message); });
  } else client?.send(message);
}

function roomCard(room) {
  const card = document.createElement("article");
  card.className = "panel " + room.status;
  const name = document.createElement("strong");
  name.textContent = room.name;
  const subtitle = document.createElement("p");
  subtitle.textContent = [!surface && targetName(room.target), tr(room.status),
    t("transfer.expires") + " " + time(room.until)].filter(Boolean).join(" · ");
  const hint = document.createElement("p");
  const row = document.createElement("div");
  row.className = "row";
  function add(type, primary = false) {
    const button = document.createElement("button");
    button.className = primary ? "button primary" : "button";
    button.textContent = tr(type === "approve" && surface ? "watch" : type);
    button.dataset.action = type;
    button.onclick = () => {
      if (type === "copyKey") return copyInvite(room, button);
      if (type === "interact" && !surface?.controlHandle()) return renderManager();
      button.disabled = true;
      command({ type, name: room.name, request: room.request });
    };
    row.append(button);
  }
  if (room.status === "pending") {
    subtitle.textContent = tr("request");
    if (surface?.controlHandle()) add("interact", true);
    add("approve", !surface?.controlHandle());
    add("deny");
  } else {
    if (room.status === "idle") hint.textContent = tr(room.approval ? "approveHint" : "share");
    if (!surface || room.status === "idle") add("copyKey", room.status === "idle");
  }
  if (!surface) add("revoke");
  card.append(name, subtitle);
  if (hint.textContent) card.append(hint);
  card.append(row);
  return card;
}

function renderManager() {
  $("device").textContent = surface ? tr(rooms[0]?.interactive ? "controlling" : rooms[0]?.status === "active" ? "live" : "preview") : tr("online");
  $("leaveHost").textContent = tr(surface ? "finish" : "leavePanel");
  $("preview").hidden = !surface;
  $("picker").hidden = Boolean(surface);
  $("approval").disabled = Boolean(surface);
  $("issue").hidden = Boolean(surface) || (rooms.length > 0 && !adding);
  $("additional").hidden = !rooms.length || Boolean(surface);
  $("another").hidden = rooms.length >= 8;
  $("stop").hidden = rooms.length < 2;
  $("another").textContent = tr(adding ? "cancel" : "another");
  $("target").onchange();
  const sorted = [...rooms].reverse().sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  $("rooms").replaceChildren(...sorted.map(roomCard));
}

function updateManager(message) {
  if (surface && rooms.length && !message.rooms.length) return reset("expired");
  if (page !== "manager") view("manager");
  if (surface && message.error) {
    reset();
    openHost();
    return show(message.error);
  }
  if (notice === "starting") show();
  if (surface && message.rooms[0]?.status === "pending") preview.exit();
  if (message.error || message.created || message.rooms.length > rooms.length) {
    $("issue").querySelector("button").disabled = false;
    if (!message.error) {
      adding = false;
      $("label").value = "";
    }
  }
  if (surface) {
    updateFiles($("preview"), message.transfer);

  }
  rooms = message.rooms;
  if (message.error) show(message.error);
  else if (notice === "invalid") show();
  clearFallback();
  renderManager();
}

$("another").onclick = () => {
  adding = !adding;
  renderManager();
  if (adding) $("target").focus();
};
$("target").onchange = () => {
  $("notice").hidden = Boolean(surface) || $("target").value !== "ChatGPT";
};
$("issue").onsubmit = event => {
  event.preventDefault();
  $("issue").querySelector("button").disabled = true;
  command({
    type: "issue", target: $("target").value,
    name: $("label").value.trim() || "Room-" + crypto.randomUUID().slice(0, 6),
    minutes: Number($("minutes").value), approval: $("approval").checked
  });
};
$("stop").onclick = () => {
  if (confirm(tr("confirm"))) command({ type: "stop" });
};

// A browser capture never receives input. The video stays local until the
// owner has created an invitation AND approved the individual visitor.
$("pick").onclick = async () => {
  const attempt = generation;
  choosing = true;
  $("pick").disabled = $("control").disabled = true;
  show();
  try {
    const source = await chooseSurface(() => { if (attempt === generation) reset("ended"); });
    if (attempt !== generation) return source.close();
    surface = source;
    source.stream.getVideoTracks()[0].addEventListener("capturehandlechange", () => {
      if (surface === source && rooms[0]?.status === "pending") renderManager();
    });
    const video = source.preview;
    function dimensions() {
      if (!video.videoHeight) return;
      $("preview").style.setProperty("--aspect", video.videoWidth / video.videoHeight);
      $("resolution").textContent = video.videoWidth + " × " + video.videoHeight;
    }
    video.onresize = dimensions;
    $("source").replaceChildren(video);
    dimensions();
    view("manager");
    renderManager();
    show("starting");
    const host = await startHost({
      api, targets: ["Share"], open: async (_, signal, grant) => {
        const handle = grant && source.controlHandle();
        if (!handle) return { frame: source.frame, stream: source.stream };
        const valid = () => !signal.aborted && source.controlHandle() === handle;
        const check = setInterval(() => {
          if (!valid() && attempt === generation) reset("ended");
        }, 400);
        signal.addEventListener("abort", () => clearInterval(check), { once: true });
        return {
          stream: source.stream, control: true,
          async frame(fast) { return { ...await source.frame(fast), domain: "chatgpt.com" }; },
          input(event) {
            if (valid()) window.postMessage({ type: "smc-input", handle, event }, location.origin);
          }
        };
      },
      update: updateManager, state: status => { if (attempt === generation) connectionState(status); }
    });
    if (generation !== attempt) return host.shutdown();
    local = host;
    command({
      type: "issue", target: "Share", approval: true, minutes: Number($("shareMinutes").value),
      name: $("shareName").value.trim() || "Room-" + crypto.randomUUID().slice(0, 6)
    });
  } catch (error) {
    if (attempt !== generation) return;
    choosing = false;
    if (surface) { reset(); openHost(); }
    $("pick").disabled = $("control").disabled = false;
    show(error.message === "cancelled" ? "" : error.message);
  }
};

async function checkLogin() {
  if (!["setup", "host", "launch"].includes(page) || choosing || client || cancelPopup) return;
  const attempt = generation;
  try {
    const response = await fetch("/api/private/status", { cache: "no-store" });
    const { authenticated } = await response.json();
    if (generation !== attempt || !["setup", "host", "launch"].includes(page) || cancelPopup || choosing || client) return;
    $("login").hidden = Boolean(authenticated);
    $("confirmMac").disabled = $("pick").disabled = $("pair").disabled = !authenticated;
    if (authenticated && notice === "login") show();
  } catch { if (generation === attempt) show("network"); }
}
function openHost() {
  view("host");
  $("pick").disabled = true;
  checkLogin();
}
$("openRoom").onclick = openHost;
$("control").onclick = () => { view("launch"); checkLogin(); };
window.addEventListener("focus", checkLogin);

function manage(master) {
  show("starting");
  $("master").value = $("code").value = "";
  $("code").hidden = true;
  for (const button of document.querySelectorAll("#launch button,#confirmMac")) button.disabled = true;
  client = connect(api, "Mac", master, { update: updateManager, state: connectionState, end: reset });
}
$("rejoin").onsubmit = event => {
  event.preventDefault();
  const key = $("master").value.trim();
  if (!/^M-[\w-]{43}$/.test(key)) return show("invalidKey");
  manage(key);
};
$("pair").onclick = async () => {
  const attempt = generation;
  $("pair").disabled = true;
  try {
    const { key } = await api("pair");
    if (generation !== attempt || client) return;
    $("code").value = location.origin + "|" + key;
    $("code").hidden = false;
    $("code").select();
    show();
  } catch (error) { if (generation === attempt) show(error.message); }
  finally { $("pair").disabled = false; }
};

function setupMac(port, challenge) {
  view("setup");
  checkLogin();
  const localOrigin = "http://127.0.0.1:" + port;
  $("confirmMac").onclick = () => {
    const popup = window.open(localOrigin + "/smc-pair/" + challenge, "_blank", "popup,width=420,height=220");
    if (!popup) return show("retryMac");
    $("confirmMac").disabled = true;
    show("starting");
    let verified = false, waiting = false;
    const timeout = setTimeout(() => finish("retryMac"), 90000);
    function finish(reason) {
      clearTimeout(timeout);
      window.removeEventListener("message", accept);
      popup.close();
      cancelPopup = null;
      $("confirmMac").disabled = false;
      show(reason);
    }
    cancelPopup = finish;
    async function accept(event) {
      if (event.origin !== localOrigin || event.source !== popup) return;
      const data = event.data;
      if (!waiting && typeof data?.proof === "string") {
        waiting = true;
        try {
          if (await digest(data.proof) !== challenge) return finish("retryMac");
          if (cancelPopup !== finish) return;
          const { key } = await api("pair");
          if (cancelPopup !== finish) return;
          verified = true;
          popup.postMessage({ pair: key }, localOrigin);
        } catch (error) { if (cancelPopup === finish) finish(error.message); }
      } else if (verified && /^M-[\w-]{43}$/.test(data?.master)) {
        finish();
        history.replaceState(null, "", location.pathname);
        manage(data.master);
      } else if (data?.failed) finish("retryMac");
    }
    window.addEventListener("message", accept);
  };
}

window.addEventListener("smc:languagechange", () => {
  show(notice);
  viewer.refresh();
  preview.refresh();
  if (guest) renderGuest();
  if (page === "manager") renderManager();

});

function openLink() {
  if (choosing || client || cancelPopup) {
    history.replaceState(null, "", location.pathname);
    return;
  }
  const setup = /^#mac=(\d{4,5})\.([a-f0-9]{64})$/.exec(location.hash);
  if (setup && +setup[1] >= 1024 && +setup[1] <= 65535) setupMac(setup[1], setup[2]);
  else if (location.hash === "#join") entry();
  else if (location.hash) {
    const value = location.href;
    history.replaceState(null, "", location.pathname);
    try { entry(readInvite(value, location.origin)); }
    catch { entry(); show("badInvite"); }
  }
}
window.addEventListener("hashchange", openLink);
openLink();
