// Browser hints differ across platforms. Verify the selected track itself
// before showing a preview and again before sending every frame.
function surfaceKind(stream, track) {
  const kind = track?.getSettings?.().displaySurface;
  if (stream.getTracks().length !== 1 || !["browser", "window"].includes(kind) ||
      track.getCaptureHandle?.()?.origin === location.origin) {
    throw Error("unsafeSurface");
  }
  return kind;
}

function snapshot(video, canvas, context) {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (video.readyState < 2 || !width || !height) throw Error("captureFailed");
  let scale = Math.min(1, 1600 / Math.max(width, height));
  for (const quality of [0.8, 0.72, 0.65, 0.55]) {
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    context.drawImage(video, 0, 0, w, h);
    const url = canvas.toDataURL("image/jpeg", quality);
    if (!url.startsWith("data:image/jpeg;base64,")) throw Error("captureFailed");
    const image = url.slice(url.indexOf(",") + 1);
    // Four base64 characters encode up to three JPEG bytes.
    if (image.length && image.length <= 480000) return image;
    scale *= 0.75;
  }
  throw Error("captureFailed");
}

export async function chooseSurface(onEnded) {
  const devices = navigator.mediaDevices;
  if (!devices?.getDisplayMedia) throw Error("unsupported");
  if (navigator.userActivation?.isActive === false) throw Error("cancelled");
  try {
    devices.setCaptureHandleConfig?.({ exposeOrigin: true, permittedOrigins: [location.origin] });
  } catch { /* Optional same-origin signal. The browser picker stays authoritative. */ }

  let stream;
  try {
    stream = await devices.getDisplayMedia({
      audio: false,
      video: { frameRate: { ideal: 8, max: 12 } },
      selfBrowserSurface: "exclude",
      monitorTypeSurfaces: "exclude",
      surfaceSwitching: "exclude"
    });
  } catch (error) {
    if (error.name === "NotSupportedError") throw Error("unsupported");
    if (["AbortError", "NotAllowedError", "InvalidStateError"].includes(error.name)) throw Error("cancelled");
    throw Error("captureFailed");
  }

  const [track] = stream.getVideoTracks();
  const preview = document.createElement("video");
  const canvas = document.createElement("canvas");
  const events = new AbortController();
  const { signal } = events;
  let ready = false;
  let timeout;

  function close() {
    if (signal.aborted) return;
    events.abort();
    clearTimeout(timeout);
    for (const item of stream.getTracks()) item.stop();
    preview.srcObject = null;
    canvas.width = canvas.height = 0;
  }

  function end() {
    if (signal.aborted) return;
    close();
    if (ready) onEnded();
  }

  try {
    const kind = surfaceKind(stream, track);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw Error("captureFailed");
    function validate() {
      if (signal.aborted || !stream.active || track.readyState !== "live" || track.muted) throw Error("captureFailed");
      if (surfaceKind(stream, track) !== kind) throw Error("unsafeSurface");
    }
    for (const [target, event] of [[track, "ended"], [stream, "inactive"], [preview, "error"], [window, "pagehide"]]) {
      target.addEventListener(event, end, { signal });
    }
    track.addEventListener("mute", () => { if (ready) end(); }, { signal });
    track.addEventListener("capturehandlechange", () => {
      try { validate(); } catch { end(); }
    }, { signal });
    preview.muted = preview.autoplay = preview.playsInline = true;
    preview.disablePictureInPicture = true;
    preview.srcObject = stream;
    timeout = setTimeout(end, 15000);
    await Promise.race([
      preview.play(),
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(Error("captureFailed")), { once: true }))
    ]);
    clearTimeout(timeout);
    validate();
    if (!preview.videoWidth || !preview.videoHeight || preview.readyState < 2) throw Error("captureFailed");
    ready = true;

    async function frame() {
      try {
        validate();
        return { image: snapshot(preview, canvas, context), domain: "Share" };
      } catch (error) {
        end();
        throw Error(error.message === "unsafeSurface" ? "unsafeSurface" : "captureFailed");
      }
    }
    return { preview, kind, frame, close };
  } catch (error) {
    close();
    throw Error(error.message === "unsafeSurface" ? "unsafeSurface" : "captureFailed");
  }
}
