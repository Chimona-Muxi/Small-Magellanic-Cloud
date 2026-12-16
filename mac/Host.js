// Bundled with the app and evaluated only in a private WKContentWorld.
const notify = body => window.webkit.messageHandlers.room.postMessage({ ...body, epoch });
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
let host, media, latest, currentRequest, closed = false;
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
  latest = image;
}
async function start() {
  if (!latest || host || closed) throw Error("unavailable");
  try { media = canvas.captureStream(30); } catch { /* Snapshot fallback */ }
  const track = media?.getVideoTracks()[0];
  if (track) track.contentHint = "detail";
  host = await startHost({
    api: transport(location.origin), targets: ["Share"],
    state(status) { notify({ state: status }); },
    update({ rooms }) {
      const room = rooms[0];
      if (!room) return notify({ state: "ended" });
      currentRequest = room.request;
      const url = new URL("/remote/", location.origin);
      url.hash = new URLSearchParams({ room: room.name, key: room.key }).toString();
      notify({ state: "room", status: room.status, request: room.request || "", invite: url.href });
    },
    async open(_, signal, control) {
      const request = currentRequest;
      // Refresh a static canvas for receivers which attach after the first frame.
      const timer = setInterval(() => ctx.drawImage(canvas, 0, 0), 500);
      signal.addEventListener("abort", () => clearInterval(timer), { once: true });
      return {
        stream: media, control, files: false,
        input(event) {
          if (!closed && control && !signal.aborted) notify({ state: "input", request, event });
        },
        async frame() {
          const image = latest.length <= 1800000 ? latest : canvas.toDataURL("image/jpeg", .55).split(",")[1];
          if (image.length > 1800000) throw Error("captureFailed");
          return { image, format: "jpeg", domain: control ? "Mac" : "Share" };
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
  decide(type, request) { return host.command({ type, request }); },
  stop() {
    closed = true;
    media?.getTracks().forEach(t => t.stop());
    latest = null;
    return host?.shutdown();
  }
};
