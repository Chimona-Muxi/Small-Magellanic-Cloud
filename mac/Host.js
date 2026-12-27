// Bundled with the app and evaluated only in a private WKContentWorld.
const notify = body => window.webkit.messageHandlers.room.postMessage({ ...body, epoch });
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
let onFocus, host, media, latest, currentRequest, closed = false;
const still = document.createElement("canvas");
let cacheSource, cacheImage, cacheLimit, lastChange = 0;
function snapshot(fast, push, congested) {
  // Keep motion frames small while negotiating or relaying. Restore detail
  // as soon as the window settles, even if the source has stopped emitting.
  const limit = !fast ? 1800000 : !push ? 420000 : congested ? 320000 : 960000;
  if (latest.length <= limit) return latest;
  if (cacheSource === latest && cacheLimit === limit) return cacheImage;
  let factor = fast ? Math.min(1, (push && !congested ? 2304 : 1920) / Math.max(canvas.width, canvas.height)) : 1;
  for (const quality of fast ? [.89, .82, .76, .7] : [.94, .87, .8, .72]) {
    still.width = Math.max(1, Math.round(canvas.width * factor));
    still.height = Math.max(1, Math.round(canvas.height * factor));
    const paint = still.getContext("2d", { alpha: false });
    paint.imageSmoothingQuality = "high";
    paint.drawImage(canvas, 0, 0, still.width, still.height);
    const encoded = still.toDataURL("image/jpeg", quality).split(",")[1];
    if (encoded.length <= limit) {
      cacheSource = latest; cacheImage = encoded; cacheLimit = limit;
      return encoded;
    }
    factor *= .74;
  }
  throw Error("captureFailed");
}
async function draw(image) {
  const img = new Image();
  img.src = "data:image/jpeg;base64," + image;
  await img.decode();
  if (closed) return;
  if (canvas.width !== img.width || canvas.height !== img.height) {
    canvas.width = img.width;
    canvas.height = img.height;
  }
  ctx.drawImage(img, 0, 0);
  if (latest !== image) lastChange = performance.now();
  latest = image;
}
let fileRequest, receiveFiles, fileResult;
async function readAttachments(session, request, signal) {
  while (!closed && !signal.aborted) {
    let file;
    try {
      file = await session.wait();
      if (!file) continue;
      const data = new Uint8Array(await (await file.receive(() => {})).arrayBuffer());
      const name = file.name;
      const content = base64(data);
      await file.dismiss();
      file = null;
      if (closed || signal.aborted || currentRequest !== request) return;
      notify({ state: "attachment", request, name, content });
    } catch {
      if (signal.aborted || closed) return;
      await file?.dismiss().catch(() => {});
      fileResult?.(request, false);
      await delay(1500);
    }
  }
}
async function start() {
  if (!latest || host || closed) throw Error("unavailable");
  try { media = canvas.captureStream(30); } catch { /* Snapshot fallback */ }
  const track = media?.getVideoTracks()[0];
  if (track) {
    try { track.contentHint = "detail"; } catch { /* Optional on WebKit. */ }
  }
  host = await startHost({
    api: transport(location.origin), targets: ["Share"],
    state(status) { notify({ state: status }); },
    update({ rooms, transfer }) {
      const room = rooms[0];
      if (!room) return notify({ state: "ended" });
      currentRequest = room.request;
      if (transfer && room.status === "active") receiveFiles?.(transfer);
      const url = new URL("/remote/", location.origin);
      url.hash = new URLSearchParams({ room: room.name, key: room.key }).toString();
      notify({ state: "room", status: room.status, request: room.request || "", invite: url.href });
    },
    async open(_, signal, control, reportFocus) {
      let focus;
      onFocus = (id, clickId, editable, picker) => {
        if (!control || closed || signal.aborted || id !== request || !Number.isSafeInteger(clickId)) return;
        focus = { clickId, editable, picker };
        reportFocus(focus);
      };
      const request = currentRequest;
      const attachments = control && fileRequest === request && Boolean(request);
      let listening = false;
      receiveFiles = transfer => {
        if (!attachments || listening || signal.aborted) return;
        listening = true;
        void readAttachments(fileSession(transport(location.origin), transfer, signal), request, signal);
      };
      fileResult = (id, ok) => {
        if (!attachments || request !== id || signal.aborted || closed) return;
        focus = { attachment: ok, receipt: randomId() };
        reportFocus(focus);
      };
      // Refresh a static canvas for receivers which attach after the first frame.
      const timer = setInterval(() => {
        if (performance.now() - lastChange < 150) return;
        ctx.drawImage(canvas, 0, 0);
        media?.getVideoTracks()[0]?.requestFrame?.();
      }, 200);
      signal.addEventListener("abort", () => clearInterval(timer), { once: true });
      let live = false, lastInfo = "";
      function report(info) {
        if (!signal.aborted && !closed && info !== lastInfo) notify({ state: "video", info });
        lastInfo = info;
      }
      return {
        videoStatus(stats) {
          live = Boolean(stats);
          if (!live) return report("截图传输");
          const size = stats.frameWidth ? " · " + stats.frameWidth + " × " + stats.frameHeight : "";
          const fps = Number.isFinite(stats.framesPerSecond) ? " · " + Math.round(stats.framesPerSecond) + " FPS" : "";
          report("WebRTC" + size + fps);
        },
        stream: media, control, files: attachments,
        input(event) {
          if (!closed && control && !signal.aborted) notify({ state: "input", request, event });
        },
        async frame(fast, push, congested) {
          const motion = fast && performance.now() - lastChange < 500;
          const image = snapshot(motion, push, congested);
          if (!live) report((push ? "加密长连接" : "截图传输") + (motion ? " · 动态" : " · 高清"));
          return { image, focus, format: "jpeg", domain: control ? "Mac" : "Share" };
        }
      };
    }
  });
  if (closed) return host.shutdown();
  await host.command({ type: "issue", target: "Share", approval: true, minutes: 60,
    name: "Mac-" + randomId().slice(0, 6) });
}
globalThis.macRoom = {
  draw, start,
  focus: (...args) => onFocus?.(...args),
  attachment: (...args) => fileResult?.(...args),
  decide(type, request, files = false) {
    fileRequest = files && type === "interact" ? request : null;
    return host.command({ type, request });
  },
  stop() {
    closed = true;
    media?.getTracks().forEach(t => t.stop());
    latest = cacheSource = cacheImage = null;
    return host?.shutdown();
  }
};
