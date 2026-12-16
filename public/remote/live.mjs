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

export function broadcast(stream, signal, turn, input) {
  if (!stream || !globalThis.RTCPeerConnection) return;
  let pc;
  try { pc = connection(turn); } catch { return; }
  let offer, answered = false, playing = false;
  function close() {
    offer = undefined;
    playing = false;
    pc.close();
  }
  signal.addEventListener("abort", close, { once: true });
  pc.onconnectionstatechange = () => {
    if (["disconnected", "failed"].includes(pc.connectionState)) close();
  };
  (async () => {
    if (input) {
      const control = pc.createDataChannel("composer", { ordered: true });
      control.onmessage = ({ data }) => {
        if (signal.aborted || typeof data !== "string" || data.length > 26000) return;
        try { input(JSON.parse(data)); } catch { /* Drop malformed input. */ }
      };
    }
    const [track] = stream.getVideoTracks();
    pc.addTransceiver(track, { direction: "sendonly", streams: [stream] });
    const sdp = await describe(pc, await pc.createOffer());
    if (!signal.aborted) offer = sdp;
  })().catch(close);
  return {
    get offer() { return offer; },
    get live() { return playing && pc.connectionState === "connected"; },
    async receive(message) {
      if (message.type === "fallback") return close();
      if (message.type === "playing" && answered) playing = true;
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
  let pc, attempted = false, timeout, control;
  function close() {
    clearTimeout(timeout);
    const old = pc;
    pc = null;
    control = null;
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
        if (["disconnected", "failed"].includes(current.connectionState)) fallback();
      };
      current.ondatachannel = ({ channel }) => {
        if (pc === current && channel.label === "composer") control = channel;
      };
      current.ontrack = event => {
        if (current !== pc || event.track.kind !== "video") return;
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
    try { control.send(JSON.stringify(event)); return true; }
    catch { return false; }
  }
  return { start, input, reset() { close(); attempted = false; } };
}
