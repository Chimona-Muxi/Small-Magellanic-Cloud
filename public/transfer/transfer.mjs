import { currentLanguage, t } from "/preferences.mjs?v=20261215";

const api = "/api/transfers";
const $ = id => document.getElementById(id);
const text = key => t("transfer." + key);
const panel = document.querySelector(".space");
const selected = [];
let info;
let secret;
let source;
const ownerKey = id => "smc-transfer-" + id;
for (const key of Object.keys(localStorage)) {
  if (key.startsWith("smc-transfer-") && Number(localStorage.getItem(key)?.split(".")[0]) <= Date.now()) {
    localStorage.removeItem(key);
  }
}
let request;
let expiryTimer;
let statusKey = "loading";

function size(bytes) {
  if (bytes < 1024) return bytes + " B";
  const unit = bytes >= 1048576 ? "MiB" : "KiB";
  return (bytes / (unit === "MiB" ? 1048576 : 1024)).toLocaleString(currentLanguage(), {
    maximumFractionDigits: 2
  }) + " " + unit;
}

function message(key, error = false) {
  statusKey = key;
  $("message").classList.toggle("error", error);
  $("message").textContent = key ? text(key) : "";
}

function showFiles(list, files, mode) {
  list.replaceChildren();
  files.forEach((file, index) => {
    const row = document.createElement("li");
    const name = document.createElement("bdi");
    name.textContent = file.name;
    const amount = document.createElement("small");
    amount.textContent = size(file.size);
    const action = document.createElement(mode === "download" ? "a" : "button");
    action.textContent = text(mode);
    action.setAttribute("aria-label", action.textContent + " " + file.name);
    if (mode === "download") {
      action.href = api + "/" + info.id + "/" + index;
      action.download = file.name;
    } else if (mode === "importFile") {
      action.disabled = Boolean(request);
      action.onclick = () => publish(source.id + "/" + index);
    } else {
      action.disabled = Boolean(request);
      action.onclick = () => {
        selected.splice(index, 1);
        message("");
        render();
        (list.children[index]?.lastChild || $("drop")).focus();
      };
    }
    row.append(name, amount, action);
    list.append(row);
  });
}

function summary(files) {
  const used = files.reduce((total, file) => total + file.size, 0);
  return text("count").replace("{n}", files.length) + "  ·  " + size(used);
}

function render() {
  $("message").textContent = statusKey ? text(statusKey) : "";
  const shared = Boolean(info?.id);
  const owner = shared && Boolean(secret);
  $("heading").textContent = text(shared ? (owner ? "space" : "receive") : "title");
  $("intro").hidden = !info;
  $("intro").textContent = text(shared ? (owner ? "owner" : "trust") : "copy");
  panel.hidden = $("details").hidden = !info;
  $("another").hidden = !shared && !location.hash;
  $("revoke").hidden = !owner;
  $("retry").hidden = Boolean(info) || statusKey !== "unavailable";
  if (!info) return;
  $("notice").hidden = shared;
  $("warning").hidden = !info.ephemeral;
  const expiry = new Date(info.expiresAt);
  $("expiry").dateTime = expiry.toISOString();
  $("expiry").textContent = expiry.toLocaleString(currentLanguage(), {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Shanghai"
  }) + " (UTC+8)";
  $("share").hidden = !shared;
  $("editor").hidden = shared && !owner;
  $("add").hidden = !owner;
  $("composer").hidden = false;
  $("upload").textContent = text(shared ? "append" : "upload");
  $("revoke").disabled = Boolean(request);
  $("import").hidden = selected.length > 0 || Boolean(request);
  $("drop").disabled = Boolean(request);
  $("upload").disabled = !selected.length;
  $("upload").hidden = Boolean(request);
  $("progress").hidden = $("cancel").hidden = !request;
  $("stored").hidden = !shared;
  if (shared) {
    $("link").value = location.href;
    $("stored").textContent = summary(info.files);
    showFiles($("files"), info.files, "download");
  }
  $("limits").textContent = text("limits").replace("{n}", info.maxFiles).replace("{size}", size(info.maxBytes));
  $("summary").textContent = summary(selected);
  showFiles($("selection"), selected, "remove");
  showFiles($("source-files"), source?.files || [], "importFile");
}

function expire(key) {
  clearTimeout(expiryTimer);
  if (info?.id && key !== "unavailable") localStorage.removeItem(ownerKey(info.id));
  info = secret = null;
  message(key, key !== "deleted");
  render();
}

function scheduleExpiry() {
  clearTimeout(expiryTimer);
  expiryTimer = setTimeout(() => {
    if (!request) load();
  }, Math.max(1000, info.expiresAt - info.serverTime));
}

async function load() {
  const id = location.hash.slice(1);
  if (id && !/^[\w-]{43}$/.test(id)) return expire("gone");
  try {
    const response = await fetch(api + (id ? "/" + id : ""));
    if (response.status === 404) return expire("gone");
    if (!response.ok) throw new Error();
    info = await response.json();
    secret = id && localStorage.getItem(ownerKey(id))?.split(".")[1];
    $("editor").open = !id || selected.length > 0;
    message("");
    scheduleExpiry();
    render();
  } catch {
    expire("unavailable");
  }
}

function add(files) {
  if (request || !info || (info.id && !secret)) return;
  $("editor").open = true;
  const all = [...(info.files || []), ...selected, ...files];
  if (all.length > info.maxFiles || all.reduce((sum, file) => sum + file.size, 0) > info.maxBytes) {
    return message("limit", true);
  }
  selected.push(...files);
  message("");
  render();
}

$("drop").onclick = () => $("picker").click();
$("picker").onchange = event => {
  add(event.target.files);
  event.target.value = "";
};
window.addEventListener("dragover", event => {
  event.preventDefault();
  if ((!info?.id || secret) && !request) $("drop").classList.add("dragging");
});
window.addEventListener("dragleave", event => {
  if (!event.relatedTarget) $("drop").classList.remove("dragging");
});
window.addEventListener("drop", event => {
  event.preventDefault();
  $("drop").classList.remove("dragging");
  add(event.dataTransfer.files);
});

$("source").oninput = () => {
  source = null;
  $("source-files").replaceChildren();
};
$("source-form").onsubmit = async event => {
  event.preventDefault();
  const value = $("source").value;
  try {
    const url = new URL(value);
    const id = url.hash.slice(1);
    if (url.origin !== location.origin || url.pathname !== "/transfer/" ||
        id === info.id || !/^[\w-]{43}$/.test(id)) throw new Error();
    const response = await fetch(api + "/" + id);
    if (!response.ok) throw new Error();
    const other = await response.json();
    if ($("source").value !== value || !info) return;
    source = other;
    message("");
    render();
  } catch {
    source = null;
    $("source-files").replaceChildren();
    message("invalidSource", true);
  }
};

$("upload").onclick = () => publish();
function publish(copyFrom) {
  if (request || (!selected.length && !copyFrom) || (info.id && !secret)) return;
  const manifest = selected.map(({ name, size }) => ({ name, size }));
  const body = copyFrom ? null : new Blob([JSON.stringify(manifest) + "\n", ...selected], {
    type: "application/octet-stream"
  });
  const xhr = new XMLHttpRequest();
  request = xhr;
  $("progress").value = 0;
  message("sending");
  render();
  xhr.open("POST", api + (info.id ? "/" + info.id : ""));
  if (secret) xhr.setRequestHeader("Authorization", "Bearer " + secret);
  if (copyFrom) xhr.setRequestHeader("X-Transfer-Source", copyFrom);
  xhr.responseType = "json";
  xhr.timeout = 300000;
  xhr.upload.onprogress = event => {
    if (event.lengthComputable) $("progress").value = 100 * event.loaded / event.total;
  };
  xhr.onloadend = () => {
    request = null;
    if (xhr.status === 201 && xhr.response?.id) {
      const first = !info.id;
      info = xhr.response;
      if (first) {
        secret = info.secret;
        history.replaceState(null, "", "#" + info.id);
        localStorage.setItem(ownerKey(info.id), info.expiresAt + "." + secret);
      }
      $("editor").open = false;
      $("import").open = false;
      selected.length = 0;
      source = null;
      $("source").value = "";
      message(first ? "ready" : "saved");
      scheduleExpiry();
    } else if (xhr.response?.error === "gone") {
      return expire("gone");
    } else if (xhr.cancelled) {
      message("");
    } else {
      message(xhr.response?.error || "unavailable", true);
    }
    render();
    if (xhr.status === 201) $("copy").focus();
    else if (info.expiresAt <= Date.now()) load();
  };
  xhr.send(body);
}
$("cancel").onclick = () => {
  request.cancelled = true;
  request.abort();
};
$("link").onclick = () => $("link").select();
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("link").value);
    message("copied");
  } catch {
    $("link").select();
    message("manual");
  }
};
$("revoke").onclick = async () => {
  if (!confirm(text("confirm"))) return;
  $("revoke").disabled = true;
  try {
    const response = await fetch(api + "/" + info.id, {
      method: "DELETE", headers: { Authorization: "Bearer " + secret }
    });
    if (response.status === 404) return expire("gone");
    if (!response.ok) throw new Error();
    expire("deleted");
  } catch {
    message("unavailable", true);
  } finally {
    $("revoke").disabled = false;
  }
};
$("retry").onclick = () => location.reload();
window.addEventListener("hashchange", () => location.reload());
window.addEventListener("smc:languagechange", render);
load();
