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

const targetDraft = "smc-remote-page";
let connecting = false;
function view(id) {
  for (const section of ["choices", "entry", "host", "setup", "manager", "guest"]) {
    $(section).hidden = section !== id;
  }
  $("back").hidden = !["entry", "host"].includes(id);
  if (id === "choices" && location.hash === "#join") history.replaceState(null, "", location.pathname);
  if (id === "host") {
    $("host").querySelector("h2").after($("picker"));
    $("target").onchange();
  }
  if (id === "manager") $("issue").before($("picker"));
  show("");
}
$("openRoom").onclick = () => view("host");
$("joinRoom").onclick = () => { view("entry"); $("invite").focus(); };
$("back").onclick = () => {
  if (connecting || active) return;
  for (const id of ["key", "invite", "master", "code"]) $(id).value = "";
  $("code").hidden = true;
  history.replaceState(null, "", location.pathname);
  view("choices");
};
for (const field of document.querySelectorAll(".secret")) {
  if (!CSS.supports("-webkit-text-security", "disc")) field.type = "password";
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
  if (active && !$("manager").hidden) $("adminName").textContent = tr("host") + " · " + active.name;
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
  if (msg.rooms && $("manager").hidden) view("manager");
  if (msg.status && $("guest").hidden) view("guest");
  $("code").hidden = true;
  $("code").value = "";
  $("leave").hidden = false;
  if (msg.error) {
    conn.failed = msg.error === "failed";
    show(msg.error);
  }
  if (msg.rooms) {
    rooms = msg.rooms;
    if (msg.child) {
      issued = msg.name;
      $("issued").textContent = issued;
      $("child").value = msg.child;
      $("share").hidden = false;
      $("fallback").hidden = true;
      $("fallback").value = "";
      $("shareHint").textContent = tr("share");
      $("room").value = "";
    }
    if (!rooms.some(room => room.name === issued)) {
      $("share").hidden = true;
      $("child").value = $("fallback").value = "";
    }
    if (!msg.error) show("");
    render();
  } else if (msg.status) {
    conn.target = msg.target;
    $("check").hidden = msg.target !== "ChatGPT";
    conn.until = msg.until;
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
  setConnecting(false);
  for (const id of ["manager", "guest", "leave", "screen", "share", "compose"]) $(id).hidden = true;
  for (const id of ["key", "child", "text", "room", "code", "master", "invite", "fallback"]) $(id).value = "";
  for (const id of ["domain", "adminName", "session", "issued", "expires", "rooms"]) $(id).replaceChildren();
  $("screen").onload = null;
  $("screen").removeAttribute("src");
  view(conn.left ? "choices" : conn.manager ? "host" : "entry");
  if (conn.manager && !conn.left) $("resume").open = true;
  show(conn.failed ? "failed" : conn.left ? "" : "closed");
}

$("join").onsubmit = async e => {
  e.preventDefault();
  if (active) return;
  const name = $("name").value.trim();
  const key = $("key").value.trim();
  $("key").value = "";
  if (!key.startsWith("G-")) return show("badInvite");
  connect(name, key);
};

$("rejoin").onsubmit = e => {
  e.preventDefault();
  const key = $("master").value.trim();
  $("master").value = "";
  if (!key.startsWith("M-")) return show("invalid");
  connect($("adminRoom").value.trim(), key);
};

$("inviteForm").onsubmit = e => {
  e.preventDefault();
  const lines = $("invite").value.trim().split(/\r?\n/).map(line => line.trim());
  if ([location.origin + "/remote/", location.origin + "/remote/#join"].includes(lines[0])) lines.shift();
  const [name, key] = lines;
  if (lines.length !== 2 || !name || name.length > 40 || !/^G-[\w-]{43}$/.test(key)) return show("badInvite");
  $("invite").value = "";
  connect(name, key);
};

function setConnecting(state) {
  connecting = state;
  for (const node of document.querySelectorAll("#join button, #inviteForm button, #rejoin button, #back")) {
    node.disabled = state;
  }
}

async function connect(name, key) {
  if (active || connecting) return;
  setConnecting(true);
  show("starting");
  try {
    const secret = credential(name, key);
    const route = await routeFor(secret);
    const ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/api/remote/socket");
    const conn = { name, manager: key.startsWith("M-"), ws, output: Promise.resolve() };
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
    if ($("setup").hidden && $("host").hidden && $("entry").hidden) view("host");
    show("invalid");
    setConnecting(false);
  }
}

$("leave").onclick = () => {
  active.left = true;
  active.ws.close();
  reset(active);
};
window.addEventListener("pagehide", () => { if (active) $("leave").click(); });
$("target").onchange = () => {
  $("notice").hidden = $("target").value !== "ChatGPT";
  // Only the chosen page crosses tabs, never the invitation or keys.
  if (!$("host").hidden) localStorage.setItem(targetDraft, JSON.stringify({ target: $("target").value, until: Date.now() + 300000 }));
};
$("issue").onsubmit = e => {
  e.preventDefault();
  const name = $("room").value.trim() || "Room-" + crypto.randomUUID().slice(0, 6);
  send({ type: "issue", name, target: $("target").value,
    minutes: Number($("minutes").value), approval: $("approval").checked });
};
$("stop").onclick = () => { if (confirm(tr("confirm"))) send({ type: "stop" }); };
$("copy").onclick = async () => {
  const invitation = [location.origin + "/remote/#join", issued, $("child").value].join("\n");
  try {
    await navigator.clipboard.writeText(invitation);
    $("shareHint").textContent = tr("copied");
  } catch {
    $("fallback").value = invitation;
    $("fallback").hidden = false;
    $("fallback").select();
  }
};
function requestPair() {
  return fetch("/api/remote/pair", { method: "POST", headers: { "X-SMC-Pair": "1" } });
}

$("pair").onclick = async () => {
  $("pair").disabled = true;
  $("code").hidden = true;
  try {
    const response = await requestPair();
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

if (location.hash === "#join") view("entry");

const setup = /^#mac=(\d{4,5})\.([a-f0-9]{64})$/.exec(location.hash);
if (setup && +setup[1] >= 1024 && +setup[1] <= 65535) setupMac(setup[1], setup[2]);

function setupMac(port, challenge) {
  const local = "http://127.0.0.1:" + port;
  const button = $("confirmMac");
  view("setup");
  try {
    const draft = JSON.parse(localStorage.getItem(targetDraft));
    if (draft?.until > Date.now() && ["Test", "ChatGPT"].includes(draft.target)) {
      $("target").value = draft.target;
      $("target").onchange();
    }
  } catch { /* An invalid draft should not prevent pairing. */ }
  let popup;
  let timeout;
  let waiting = false;
  let verified = false;

  async function checkLogin() {
    if (waiting) return;
    try {
      const response = await fetch("/api/private/status", { cache: "no-store" });
      const { authenticated } = await response.json();
      $("login").hidden = authenticated;
      button.hidden = !authenticated;
    } catch { finish("closed"); }
  }

  function finish(error) {
    clearTimeout(timeout);
    window.removeEventListener("message", accept);
    popup?.close();
    popup = null;
    waiting = verified = false;
    button.disabled = false;
    if (error) show(error);
    else {
      window.removeEventListener("focus", checkLogin);
      history.replaceState(null, "", location.pathname);
      $("setup").hidden = true;
    }
  }

  async function accept(event) {
    if (!popup || event.origin !== local || event.source !== popup) return;
    const data = event.data;
    if (!waiting && typeof data?.proof === "string") {
      waiting = true;
      try {
        if (await routeFor(data.proof) !== challenge) return finish("retryMac");
        if (event.source !== popup) return;
        const response = await requestPair();
        if (event.source !== popup) return;
        if (response.status === 401) { finish("login"); return checkLogin(); }
        if (response.status === 409) return finish("busy");
        if (!response.ok) throw Error();
        const { key } = await response.json();
        if (event.source !== popup) return;
        verified = true;
        popup.postMessage({ pair: key }, local);
      } catch { finish("retryMac"); }
    } else if (verified && /^M-[\w-]{43}$/.test(data?.master)) {
      localStorage.removeItem(targetDraft);
      finish();
      connect("Mac", data.master);
    } else if (data?.failed) finish("retryMac");
  }

  button.onclick = () => {
    button.disabled = true;
    show("starting");
    window.addEventListener("message", accept);
    popup = window.open(local + "/smc-pair/" + challenge, "_blank", "popup,width=420,height=220");
    if (!popup) return finish("retryMac");
    timeout = setTimeout(() => finish("retryMac"), 25000);
  };
  window.addEventListener("focus", checkLogin);
  checkLogin();
}
