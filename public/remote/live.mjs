// Signal over the existing authenticated room. No media is offered until
// approval. A failed negotiation leaves the snapshot path running.
function connection(turn) {
  const iceServers = [{ urls: "stun:stun.cloudflare.com:3478" }];
  if (turn) iceServers.push(turn);
  return new RTCPeerConnection({ iceServers });
}

async function describe(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== "complete") await new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      pc.onicegatheringstatechange = null;
      resolve();
    };
    const timer = setTimeout(done, 1800);
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === "complete") done();
    };
  });
  return pc.localDescription?.sdp;
}

export function broadcast(stream, signal, turn, input, videoStatus) {
  if (!stream || !globalThis.RTCPeerConnection) return;
  let pc;
  try { pc = connection(turn); } catch { return; }
  let offer, answered = false, playing = false;
  let statsTimer, disconnectTimer;
  function close() {
    clearInterval(statsTimer);
    clearTimeout(disconnectTimer);
    if (!signal.aborted) videoStatus?.(null);
    offer = undefined;
    playing = false;
    pc.close();
  }
  signal.addEventListener("abort", close, { once: true });
  pc.onconnectionstatechange = () => {
    clearTimeout(disconnectTimer);
    if (pc.connectionState === "failed") close();
    if (pc.connectionState === "disconnected") disconnectTimer = setTimeout(close, 4000);
  };
  (async () => {
    if (input) {
      const control = pc.createDataChannel("composer", { ordered: true });
      const moves = pc.createDataChannel("pointer", { ordered: false, maxRetransmits: 0 });
      let last = 0;
      control.onmessage = moves.onmessage = ({ data, target }) => {
        if (signal.aborted || typeof data !== "string" || data.length > 26000) return;
        try {
          const event = JSON.parse(data);
          if (target === moves && event.type !== "move") return;
          if (Number.isSafeInteger(event.serial)) {
            if (event.type === "move" && event.serial <= last) return;
            last = Math.max(last, event.serial);
          }
          input(event);
        } catch { /* Drop malformed input. */ }
      };
    }
    const [track] = stream.getVideoTracks();
    const { sender } = pc.addTransceiver(track, { direction: "sendonly", streams: [stream] });
    const sdp = await describe(pc, await pc.createOffer());
    if (!signal.aborted) offer = sdp;
    try {
      const parameters = sender.getParameters();
      parameters.degradationPreference = videoStatus ? "maintain-resolution" : "maintain-framerate";
      if (videoStatus && parameters.encodings?.length === 1) {
        parameters.encodings[0].maxBitrate = 16000000;
        parameters.encodings[0].maxFramerate = 30;
        parameters.encodings[0].scaleResolutionDownBy = 1;
      }
      await sender.setParameters(parameters);
    } catch { /* Optional encoder preference. */ }
    if (videoStatus && !signal.aborted && pc.connectionState !== "closed") {
      statsTimer = setInterval(async () => {
        if (!playing || signal.aborted) return;
        try {
          const stats = await sender.getStats();
          if (signal.aborted || !playing) return;
          stats.forEach(s => {
            if (s.type === "outbound-rtp" && s.frameWidth) videoStatus(s);
          });
        } catch { /* Some WebKit versions omit sender stats. */ }
      }, 2000);
    }
  })().catch(close);
  return {
    get offer() { return offer; },
    get live() { return playing && pc.connectionState === "connected"; },
    async receive(message) {
      if (message.type === "fallback") return close();
      if (message.type === "playing" && answered) {
        playing = true;
        videoStatus?.({});
      }
      if (message.type !== "answer" || !offer || answered || typeof message.sdp !== "string") return;
      answered = true;
      try { await pc.setRemoteDescription({ type: "answer", sdp: message.sdp }); }
      catch { close(); }
    }
  };
}

export function receiveVideo(root, send) {
  const video = document.createElement("video");
  video.autoplay = video.muted = video.playsInline = true;
  video.hidden = true;
  root.querySelector(".picture").prepend(video);
  let pc, attempted = false, timeout, disconnectTimer, control, moves, serial = 0;
  function close() {
    clearTimeout(timeout);
    clearTimeout(disconnectTimer);
    const old = pc;
    pc = null;
    control = moves = null;
    old?.close();
    video.srcObject = null;
    video.hidden = true;
    root.classList.remove("streaming");
  }
  async function start(sdp) {
    if (!sdp || attempted) return;
    attempted = true;
    let current = null;
    function fallback() {
      if (pc !== current) return;
      close();
      send({ type: "fallback" });
    }
    try {
      current = pc = connection();
      timeout = setTimeout(fallback, 12000);
      current.onconnectionstatechange = () => {
        if (current !== pc) return;
        clearTimeout(disconnectTimer);
        if (current.connectionState === "failed") fallback();
        if (current.connectionState === "disconnected") disconnectTimer = setTimeout(fallback, 4000);
      };
      current.ondatachannel = ({ channel }) => {
        if (pc !== current) return;
        if (channel.label === "composer") control = channel;
        if (channel.label === "pointer") moves = channel;
      };
      current.ontrack = event => {
        if (current !== pc || event.track.kind !== "video") return;
        try {
          if ("jitterBufferTarget" in event.receiver) event.receiver.jitterBufferTarget = 0;
        } catch { /* Browser uses its own playout delay. */ }
        video.srcObject = new MediaStream([event.track]);
        event.track.onended = fallback;
        video.onplaying = () => {
          if (current !== pc) return;
          clearTimeout(timeout);
          video.hidden = false;
          root.classList.add("streaming");
          send({ type: "playing" });
        };
        video.onresize = () => {
          if (!video.videoHeight) return;
          root.style.setProperty("--aspect", video.videoWidth / video.videoHeight);
          root.querySelector("#pixels").textContent = video.videoWidth + " × " + video.videoHeight;
        };
        video.play().catch(fallback);
      };
      await current.setRemoteDescription({ type: "offer", sdp });
      const answer = await describe(current, await current.createAnswer());
      if (pc === current) send({ type: "answer", sdp: answer });
    } catch { fallback(); }
  }
  function input(event) {
    if (control?.readyState !== "open" || video.hidden) return false;
    const channel = event.type === "move" ? moves : control;
    if (channel === moves && (moves?.readyState !== "open" || moves.bufferedAmount > 512)) return true;
    try { channel.send(JSON.stringify({ ...event, serial: ++serial })); return true; }
    catch { return false; }
  }
  return { start, input, reset() { close(); attempted = false; } };
}
