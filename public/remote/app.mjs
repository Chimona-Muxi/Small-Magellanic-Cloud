import { t, currentLanguage } from "/preferences.mjs?v=20261215";
import { credential, channel, routeFor, salt } from "./channel.mjs";

const $ = id => document.getElementById(id);
const tr = key => t("remote." + key);
let active;
let rooms = [];
let status = "";
let issued;
const targetName = target => target === "Test" ? tr("test") : target;
const time = stamp => new Date(stamp).toLocaleTimeString(currentLanguage(), { hour: "2-digit", minute: "2-digit" });

function show(key) {
  status = key;
  $("status").textContent = key ? tr(key) : "";
}

function send(data) {
  const conn = active;
  if (!conn?.cipher) return;
  conn.output = conn.output.then(async () => {
    if (active === conn) conn.ws.send(JSON.stringify({ box: await conn.cipher.seal(data) }));
  }).catch(() => conn.ws.close());
}

function render() {
  show(status);
  $("rooms").replaceChildren();
  $("stop").disabled = !rooms.length;
  for (const room of rooms) {
    const li = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = room.name;
    li.append(name, [targetName(room.target), tr(room.status), t("transfer.expires") + " " + time(room.until)].join(" · "));
    function action(type) {
      const button = document.createElement("button");
      button.className = type === "approve" ? "button primary" : "button";
      button.textContent = tr(type);
      button.onclick = () => send({ type, name: room.name, request: room.request });
      li.append(button);
    }
    if (room.status === "pending") { action("approve"); action("deny"); }
    action("revoke");
    $("rooms").append(li);
  }
  if (active?.target) {
    $("session").textContent = active.name + " · " + targetName(active.target);
    $("expires").textContent = t("transfer.expires") + " " + time(active.until);
  }
}
window.addEventListener("smc:languagechange", render);

function receive(conn, msg) {
  $("entry").hidden = true;
  $("code").hidden = true;
  $("code").value = "";
  $("leave").hidden = false;
  if (msg.error) {
    conn.failed = msg.error === "failed";
    show(msg.error);
  }
  if (msg.rooms) {
    $("manager").hidden = false;
    $("adminName").textContent = conn.name;
    rooms = msg.rooms;
    if (msg.child) {
      issued = msg.name;
      $("issued").textContent = issued;
      $("child").value = msg.child;
      $("share").hidden = false;
      $("room").value = "";
    }
    if (!rooms.some(room => room.name === issued)) {
      $("share").hidden = true;
      $("child").value = "";
    }
    if (!msg.error) show("");
    render();
  } else if (msg.status) {
    conn.target = msg.target;
    $("check").hidden = msg.target !== "ChatGPT";
    conn.until = msg.until;
    $("guest").hidden = false;
    show(msg.status);
    render();
  } else if (msg.image) {
    $("domain").textContent = msg.domain;
    $("screen").onload = () => {
      if (conn !== active) return;
      $("compose").hidden = $("screen").hidden = false;
      show("active");
      send({ type: "ack" });
    };
    $("screen").src = "data:image/jpeg;base64," + msg.image;
  }
}

function reset(conn) {
  if (conn !== active) return;
  active = issued = undefined;
  rooms = [];
  $("join").querySelector("button").disabled = false;
  for (const id of ["manager", "guest", "leave", "screen", "share", "compose"]) $(id).hidden = true;
  for (const id of ["key", "child", "text", "room", "code"]) $(id).value = "";
  for (const id of ["domain", "adminName", "session", "issued", "expires", "rooms"]) $(id).replaceChildren();
  $("screen").onload = null;
  $("screen").removeAttribute("src");
  $("entry").hidden = false;
  show(conn.failed ? "failed" : conn.left ? "" : "closed");
}

$("join").onsubmit = async e => {
  e.preventDefault();
  if (active) return;
  const name = $("name").value.trim();
  const key = $("key").value.trim();
  $("key").value = "";
  const button = $("join").querySelector("button");
  button.disabled = true;
  show("starting");
  try {
    const secret = credential(name, key);
    const route = await routeFor(secret);
    const ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/api/remote/socket");
    const conn = { name, ws, output: Promise.resolve() };
    active = conn;
    let queue = Promise.resolve();
    ws.onopen = () => ws.send(JSON.stringify({ route }));
    ws.onmessage = e => {
      queue = queue.then(async () => {
        if (conn !== active) return;
        const { box } = JSON.parse(e.data);
        if (!conn.cipher) {
          const nonce = salt();
          conn.cipher = await channel(secret, box, nonce, false);
          if (conn !== active) return;
          ws.send(JSON.stringify({ box: nonce }));
          send({ type: "join" });
        } else {
          const msg = await conn.cipher.open(box);
          if (conn === active) receive(conn, msg);
        }
      }).catch(() => ws.close());
    };
    ws.onclose = () => queue.finally(() => reset(conn));
  } catch {
    show("invalid");
    button.disabled = false;
  }
};

$("leave").onclick = () => {
  active.left = true;
  active.ws.close();
  reset(active);
};
window.addEventListener("pagehide", () => { if (active) $("leave").click(); });
$("target").onchange = () => { $("notice").hidden = $("target").value !== "ChatGPT"; };
$("issue").onsubmit = e => {
  e.preventDefault();
  send({ type: "issue", name: $("room").value, target: $("target").value,
    minutes: Number($("minutes").value), approval: $("approval").checked });
};
$("stop").onclick = () => { if (confirm(tr("confirm"))) send({ type: "stop" }); };
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText([location.origin + "/remote/", issued, $("child").value].join("\n"));
    show("copied");
  } catch { $("child").select(); }
};
$("pair").onclick = async () => {
  $("pair").disabled = true;
  $("code").hidden = true;
  try {
    const response = await fetch("/api/remote/pair", { method: "POST", headers: { "X-SMC-Pair": "1" } });
    if (response.status === 401) return show("login");
    if (response.status === 409) return show("busy");
    if (!response.ok) throw Error();
    $("code").value = location.origin + "|" + (await response.json()).key;
    $("code").hidden = false;
    $("code").select();
    show("");
  } catch { show("closed"); }
  finally { $("pair").disabled = false; }
};

const screen = $("screen");
function position(event) {
  const bounds = screen.getBoundingClientRect();
  return { x: Math.floor((event.clientX - bounds.left) * screen.naturalWidth / bounds.width),
    y: Math.floor((event.clientY - bounds.top) * screen.naturalHeight / bounds.height) };
}
screen.onclick = e => {
  screen.focus({ preventScroll: true });
  send({ type: "click", ...position(e) });
};
let scroll = 0;
let timer;
screen.addEventListener("wheel", e => {
  if (e.ctrlKey) return;
  e.preventDefault();
  scroll += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
  if (!timer) timer = setTimeout(() => {
    send({ type: "wheel", delta: scroll, ...position(e) });
    timer = null;
    scroll = 0;
  }, 55);
}, { passive: false });
screen.onkeydown = e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.key === "Tab") return;
  e.preventDefault();
  if (e.key.length === 1) send({ type: "text", text: e.key });
  else send({ type: "key", key: e.shiftKey && e.key === "Enter" ? "Shift+Enter" : e.key });
};
$("compose").onsubmit = e => {
  e.preventDefault();
  if ($("text").value) send({ type: "text", text: $("text").value });
  $("text").value = "";
  screen.focus({ preventScroll: true });
};
for (const button of document.querySelectorAll("[data-key]")) {
  button.onclick = () => send({ type: "key", key: button.dataset.key });
}
