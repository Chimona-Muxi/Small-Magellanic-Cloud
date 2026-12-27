import { base64, channel, fromBase64, randomId, retry, delay } from "./channel.mjs";
import { chunkSize, maxFileSize } from "./file-limits.mjs";

function filename(value) {
  return String(value || "").normalize("NFC").replace(/[/\\:*?"<>|\p{Cc}\p{Cf}]/gu, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 180) || "file";
}

// A new file ID derives a separate key per attachment, independent of
// the video frames. Only this connection knows the random transfer secret.
export function fileSession(api, { id, token, secret }, signal) {
  const request = data => retry(() => api("file", { id, token, ...data }, { signal }), signal);
  const cipher = file => channel(secret, "file/" + file, id, Boolean(token));
  return {
    async send(source, progress) {
      if (!source?.size || source.size > maxFileSize) throw Error("fileLimit");
      const file = randomId();
      const count = Math.ceil(source.size / chunkSize);
      const stream = await cipher(file);
      try {
        for (let index = 0; index <= count; index++) {
          signal.throwIfAborted();
          const data = index === 0 ? { name: filename(source.name), size: source.size }
            : base64(new Uint8Array(await source.slice((index - 1) * chunkSize, index * chunkSize).arrayBuffer()));
          const { box } = await stream.seal(data);
          await request({ op: "put", file, count, index, box });
          progress(Math.floor(index * 100 / count));
        }
      } catch (error) {
        if (!signal.aborted) api("file", { id, token, op: "cancel", file }, { signal }).catch(() => {});
        throw error;
      }
    },
    async wait() {
      const { file, box } = await request({ op: "wait" });
      if (!file) return;
      const decrypt = await cipher(file);
      const head = await decrypt.open({ seq: 1, box });
      const size = head.size;
      if (!Number.isSafeInteger(size) || size <= 0 || size > maxFileSize) throw Error("fileLimit");
      return {
        name: filename(head.name), size,
        dismiss: () => request({ op: "dismiss", file }),
        async receive(progress) {
          const chunks = [];
          let remaining = size;
          for (let index = 1; remaining; index++) {
            const packet = await request({ op: "get", file, index });
            const bytes = fromBase64(await decrypt.open({ seq: index + 1, box: packet.box }));
            if (bytes.length !== Math.min(chunkSize, remaining)) throw Error("fileFailed");
            chunks.push(bytes);
            remaining -= bytes.length;
            progress(Math.floor((size - remaining) * 100 / size));
          }
          return new Blob(chunks, { type: "application/octet-stream" });
        }
      };
    }
  };
}

export function attachFiles(root, api, transfer, tr) {
  const stop = new AbortController();
  const { signal } = stop;
  const session = fileSession(api, transfer, signal);
  const panel = document.createElement("div");
  panel.className = "file-tools";
  panel.innerHTML = '<input type="file" hidden><button class="attach" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20 11-9 9a6 6 0 0 1-8-9l9-9a4 4 0 0 1 6 6L9 17a2 2 0 0 1-3-3l8-8"/></svg></button>' +
    '<span role="status" hidden></span><div class="incoming" hidden><span></span><button type="button"></button><button type="button">×</button></div>';
  root.append(panel);
  const [input, attach, note, incoming] = panel.children;
  const [label, save, dismiss] = incoming.children;
  let timer, status = "", percent, sending = false;

  const folder = document.createElement("input");
  const choices = document.createElement("div");
  const pick = document.createElement("button"), directory = document.createElement("button");
  if (transfer.mac) {
    folder.type = "file";
    folder.hidden = choices.hidden = true;
    directory.hidden = !("webkitdirectory" in folder);
    folder.webkitdirectory = true;
    choices.className = "attachment-options";
    pick.type = directory.type = "button";
    choices.append(pick, directory);
    panel.append(folder, choices);
    pick.onclick = () => { choices.hidden = true; input.click(); };
    directory.onclick = () => { choices.hidden = true; folder.click(); };
    folder.onchange = () => send(Array.from(folder.files), true);
    document.addEventListener("pointerdown", event => {
      if (!panel.contains(event.target)) choices.hidden = true;
    }, { signal });
    attach.textContent = "+";
  }

  function refresh() {
    pick.textContent = tr("pickFile");
    directory.textContent = tr("pickFolder");
    attach.title = tr("fileSend");
    attach.setAttribute("aria-label", attach.title);
    input.setAttribute("aria-label", attach.title);
    save.textContent = tr("fileSave");
    dismiss.title = tr("fileDecline");
    dismiss.setAttribute("aria-label", dismiss.title);
    note.textContent = status ? tr(status) + (percent == null ? "" : " " + percent + "%") : "";
    note.hidden = !status;
  }
  function show(key, value) {
    if (signal.aborted) return;
    status = key;
    percent = value;
    refresh();
    clearTimeout(timer);
    if (key && value == null) timer = setTimeout(() => show(""), 4500);
  }
  async function send(files, archive = false) {
    if (sending || !files.length) return;
    if (!archive && files.length !== 1) return show("fileLimit");
    sending = attach.disabled = true;
    show("fileSending", 0);
    try {
      const source = archive ? await (await import("./folder.mjs")).zipFolder(files) : files[0];
      await session.send(source, n => show("fileSending", n));
      show("fileSent");
    } catch (error) {
      show(error.message === "occupied" ? "fileBusy" : error.message === "fileLimit" ? "fileLimit" : "fileFailed");
    } finally {
      sending = attach.disabled = false;
      input.value = folder.value = "";
    }
  }
  attach.onclick = () => {
    if (transfer.mac) choices.hidden = !choices.hidden;
    else input.click();
  };
  input.onchange = () => send(input.files);
  for (const type of ["dragover", "drop"]) {
    window.addEventListener(type, event => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    }, { signal });
  }
  root.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    root.classList.add("dropping");
  }, { signal });
  root.addEventListener("dragleave", event => {
    if (!root.contains(event.relatedTarget)) root.classList.remove("dropping");
  }, { signal });
  root.addEventListener("drop", event => {
    event.preventDefault();
    root.classList.remove("dropping");
    send(event.dataTransfer.files);
  }, { signal });

  async function chooseDestination(name) {
    if (!window.showSaveFilePicker) return null;
    try {
      return await window.showSaveFilePicker({ suggestedName: name });
    } catch (error) {
      if (error.name === "AbortError") return false;
      return null;
    }
  }
  async function saveFile(file, destination) {
    const blob = await file.receive(n => { label.textContent = file.name + " · " + n + "%"; });
    signal.throwIfAborted();
    if (destination) {
      const output = await destination.createWritable();
      try {
        signal.throwIfAborted();
        await output.write(blob);
        signal.throwIfAborted();
        await output.close();
      } catch (error) {
        await output.abort().catch(() => {});
        throw error;
      }
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
  }

  async function listen() {
    while (!signal.aborted) {
      try {
        const file = await session.wait();
        if (!file || signal.aborted) continue;
        label.textContent = file.name + " · " + Math.ceil(file.size / 1024) + " KB";
        incoming.hidden = save.disabled = dismiss.disabled = false;
        let destination;
        do {
          const accept = await new Promise(resolve => {
            function finish(value) {
              signal.removeEventListener("abort", cancel);
              resolve(value);
            }
            const cancel = () => finish(false);
            signal.addEventListener("abort", cancel, { once: true });
            save.onclick = () => finish(true);
            dismiss.onclick = cancel;
          });
          signal.throwIfAborted();
          if (!accept) break;
          save.disabled = dismiss.disabled = true;
          destination = await chooseDestination(file.name);
          signal.throwIfAborted();
          if (destination !== false) await saveFile(file, destination);
          save.disabled = dismiss.disabled = false;
        } while (destination === false);
        incoming.hidden = true;
        await file.dismiss();
      } catch {
        if (signal.aborted) return;
        incoming.hidden = true;
        show("fileFailed");
        await delay(3000);
      }
    }
  }

  refresh();
  window.addEventListener("smc:languagechange", refresh, { signal });
  if (!transfer.mac) void listen();
  let lastPicker, lastReceipt;
  return {
    id: transfer.id,
    feedback(result) {
      if (!transfer.mac) return;
      if (result.picker && lastPicker !== result.clickId) {
        lastPicker = result.clickId;
        choices.hidden = false;
      }
      if (result.receipt && lastReceipt !== result.receipt) {
        lastReceipt = result.receipt;
        show(result.attachment ? "checkAttachment" : "focusAttachment");
      }
    },
    close() {
      stop.abort();
      clearTimeout(timer);
      panel.remove();
      root.classList.remove("dropping");
    }
  };
}
