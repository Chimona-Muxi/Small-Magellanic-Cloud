import { fitSource, frameBytes, maxEdge } from "./quality.mjs";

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

function encode(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("captureFailed"));
    reader.readAsDataURL(blob);
  });
}

// Text and diagrams usually fit losslessly. Preserve the dimensions of
// photos first, and only reduce resolution if even JPEG exceeds the budget.
async function snapshot(video, canvas, context, validate, fast) {
  const { videoWidth, videoHeight } = video;
  if (video.readyState < 2 || !videoWidth || !videoHeight) throw Error("captureFailed");
  const factor = fast ? Math.min(1, 1280 / Math.max(videoWidth, videoHeight)) : 1;
  const [width, height] = fitSource(videoWidth * factor, videoHeight * factor);
  for (const scale of [1, .8, .6, .4, .25]) {
    validate();
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    context.imageSmoothingQuality = "high";
    context.drawImage(video, 0, 0, w, h);
    for (const quality of fast ? [.78] : scale === 1 ? [null, .96, .87, .76] : [.87, .74]) {
      validate();
      const blob = await encode(canvas, quality ? "image/jpeg" : "image/png", quality);
      if (!blob?.size || blob.size > (fast ? 110000 : frameBytes)) continue;
      const image = await base64(blob);
      validate();
      return { image, format: blob.type === "image/png" ? "png" : "jpeg", domain: "Share" };
    }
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
      video: {
        width: { ideal: maxEdge }, height: { ideal: maxEdge },
        frameRate: { ideal: 30, max: 30 }
      },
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
    if ("contentHint" in track) track.contentHint = "detail";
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

    async function frame(fast = false) {
      try {
        validate();
        return await snapshot(preview, canvas, context, validate, fast);
      } catch (error) {
        end();
        throw Error(error.message === "unsafeSurface" ? "unsafeSurface" : "captureFailed");
      }
    }
    function controlHandle() {
      const ref = track.getCaptureHandle?.();
      return kind === "browser" && ref?.origin === "https://chatgpt.com" &&
        /^smc-[a-f0-9-]{36}$/.test(ref.handle) ? ref.handle : null;
    }
    return { preview, kind, frame, close, stream, controlHandle };
  } catch (error) {
    close();
    throw Error(error.message === "unsafeSurface" ? "unsafeSurface" : "captureFailed");
  }
}
