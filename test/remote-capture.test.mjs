import test from "node:test";
import assert from "node:assert/strict";
import { fitSource, frameBytes } from "../public/remote/quality.mjs";
import { chooseSurface } from "../public/remote/capture.mjs";

// No camera, display picker or real screen is used in these tests.
function setup(t, kind = "browser") {
  const track = Object.assign(new EventTarget(), {
    readyState: "live",
    getSettings: () => ({ displaySurface: kind }),
    stop() { this.readyState = "ended"; }
  });
  const stream = Object.assign(new EventTarget(), {
    active: true,
    getTracks: () => [track],
    getVideoTracks: () => [track]
  });
  const video = Object.assign(new EventTarget(), {
    videoWidth: 1920, videoHeight: 1080, readyState: 3, play: async () => {}
  });
  const canvas = {
    getContext: () => ({ drawImage() {} }),
    toBlob(done, type) { done({ size: 2048, type }); }
  };
  const devices = {
    async getDisplayMedia(options) {
      assert.equal(options.audio, false);
      assert.equal(options.monitorTypeSurfaces, "exclude");
      assert.equal(options.selfBrowserSurface, "exclude");
      return stream;
    }
  };
  const mocks = {
    FileReader: class {
      readAsDataURL(blob) {
        this.result = "data:" + blob.type + ";base64,AAAA";
        this.onload();
      }
    },
    navigator: { mediaDevices: devices, userActivation: { isActive: true } },
    location: { origin: "https://example.org" },
    window: new EventTarget(),
    document: { createElement: tag => tag === "video" ? video : canvas }
  };
  for (const [name, value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  return { track, stream, video, canvas, devices };
}

test("window capture keeps aspect ratio, limits size and stops without notifying on explicit close", async t => {
  const { track, video, canvas } = setup(t, "window");
  const session = await chooseSurface(() => assert.fail("unexpected notification"));
  assert.equal(session.kind, "window");
  assert.equal(session.preview, video);
  assert.ok(video.playsInline && video.autoplay && video.muted);
  const { image, domain, format } = await session.frame();
  assert.equal(format, "png");
  assert.equal(canvas.width, 1920);
  assert.equal(domain, "Share");
  assert.ok(Buffer.from(image, "base64").length <= 360000);
  assert.equal(canvas.width / canvas.height, 16 / 9);
  session.close();
  track.dispatchEvent(new Event("ended"));
  assert.equal(track.readyState, "ended");
  assert.equal(video.srcObject, null);
  await assert.rejects(session.frame(), /captureFailed/);
});

test("cancellation, no activation and unsupported browsers return predictable errors", async t => {
  const { devices } = setup(t);
  devices.getDisplayMedia = async () => { throw new DOMException("", "NotAllowedError"); };
  await assert.rejects(chooseSurface(), /cancelled/);
  navigator.userActivation.isActive = false;
  devices.getDisplayMedia = async () => assert.fail("picker should not open");
  await assert.rejects(chooseSurface(), /cancelled/);
  delete devices.getDisplayMedia;
  await assert.rejects(chooseSurface(), /unsupported/);
});

test("monitor, missing surface type, and detectable same-origin captures fail closed", async t => {
  const { track } = setup(t);
  for (const type of ["monitor", undefined, "browser"]) {
    track.readyState = "live";
    track.getSettings = () => ({ displaySurface: type });
    if (type === "browser") track.getCaptureHandle = () => ({ origin: location.origin });
    await assert.rejects(chooseSurface(), /unsafeSurface/);
    assert.equal(track.readyState, "ended");
  }
});

test("ending or switching to an unsafe surface stops all frame delivery", async t => {
  const { track } = setup(t);
  let ended = 0;
  const session = await chooseSurface(() => ended++);
  track.getSettings = () => ({ displaySurface: "monitor" });
  await assert.rejects(session.frame(), /unsafeSurface/);
  assert.equal(ended, 1);
  track.dispatchEvent(new Event("ended"));
  assert.equal(ended, 1);
  await assert.rejects(session.frame(), /captureFailed/);
});

test("4K sources keep native pixels, oversized frames fall back to JPEG then scale", async t => {
  const { canvas, video } = setup(t);
  video.videoWidth = 3840;
  video.videoHeight = 2160;
  assert.deepEqual(fitSource(3840, 2160), [3840, 2160]);
  assert.deepEqual(fitSource(7680, 4320), [4096, 2304]);
  assert.deepEqual(fitSource(600, 900), [600, 900]);
  const session = await chooseSurface();
  assert.equal((await session.frame()).format, "png");
  assert.equal(canvas.width, 3840);
  canvas.toBlob = (done, type) => done({ type, size: type === "image/png" ? frameBytes + 1 : 1024 });
  assert.equal((await session.frame()).format, "jpeg");
  assert.equal(canvas.width, 3840);
  canvas.toBlob = (done, type) => done({ type, size: canvas.width > 3200 ? frameBytes + 1 : 1024 });
  assert.equal((await session.frame()).format, "jpeg");
  assert.equal(canvas.width, 3072);
  session.close();
});

test("ending a share during encoding never returns the last frame", async t => {
  const { canvas, track } = setup(t);
  const session = await chooseSurface(() => {});
  canvas.toBlob = (done, type) => {
    track.dispatchEvent(new Event("ended"));
    done({ type, size: 1024 });
  };
  await assert.rejects(session.frame(), /captureFailed/);
});
