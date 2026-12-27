import AppKit
import WebKit
let app = NSApplication.shared
if CommandLine.arguments.count == 7 {
    let args = CommandLine.arguments
    let rect = CGRect(x: Double(args[2])!, y: Double(args[3])!, width: Double(args[4])!, height: Double(args[5])!)
    let e = windowMouse(NSEvent.EventType(rawValue: UInt(args[6])!)!, id: UInt32(args[1])!, rect: rect, point: CGPoint(x: rect.minX+20,y: rect.minY+80))!
    FileHandle.standardOutput.write(e.data! as Data)
    exit(0)
}
let config = WKWebViewConfiguration()
config.preferences.inactiveSchedulingPolicy = .none
let web = WKWebView(frame: .zero, configuration: config)
let panel = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 680, height: 520),
                     styleMask: [.titled, .resizable], backing: .buffered, defer: false)
let preview = SharePreview()
let bar = NSStackView()
let label = NSTextField(labelWithString: "等待访客 · 复制邀请发给朋友")
let content = panel.contentView!
preview.install(in: content, web: NSView(), status: label, bar: bar)
for titles in [["复制邀请", "停止共享"], ["仅观看", "前台操作", "前台＋附件", "允许后台操作", "拒绝", "停止共享"]] {
    for item in bar.arrangedSubviews { bar.removeArrangedSubview(item); item.removeFromSuperview() }
    for title in titles {
        let button = NSButton(title: title, target: nil, action: nil)
        button.controlSize = .large
        bar.addArrangedSubview(button)
    }
    for (w,h) in [(680,520), (610,350), (1800,1130)] {
        panel.setContentSize(NSSize(width: w, height: h))
        for (iw,ih) in [(2560,1662), (1080,1920), (3840,1080)] {
            preview.image = NSImage(size: NSSize(width: iw, height: ih))
            content.layoutSubtreeIfNeeded()
            let area = preview.imageRect
            precondition(preview.frame == content.bounds.insetBy(dx: 16, dy: 56).offsetBy(dx: 0, dy: 8))
            precondition(preview.bounds.insetBy(dx: -0.01, dy: -0.01).contains(area) && area.width > 0)
            precondition(abs(area.width / area.height - Double(iw) / Double(ih)) < 0.0001)
            precondition(content.bounds.contains(bar.frame) && bar.frame.maxY < preview.frame.minY)
            precondition(bar.arrangedSubviews.allSatisfy { !$0.isHidden && $0.frame.width > 0 })
        }
    }
}
preview.setPointer(CGPoint(x: 275, y: 187.5))
let frame = preview.imageRect
precondition(preview.pointerLocation == CGPoint(x: frame.minX + frame.width / 4, y: frame.maxY - frame.height / 4))
preview.setPointer(nil)
precondition(preview.pointerLocation == nil)
func item(_ id: Int, _ x: Double) -> [String: Any] {
    [kCGWindowNumber as String: NSNumber(value: id),
     kCGWindowOwnerPID as String: NSNumber(value: 42),
     kCGWindowLayer as String: 0,
     kCGWindowBounds as String: CGRect(x: x, y: 0, width: 100, height: 100).dictionaryRepresentation]
}
let stack = [item(1, 50), item(2, 0)]
precondition(sharedBounds(in: stack, id: 2, pid: 42) == CGRect(x: 0, y: 0, width: 100, height: 100))
precondition(sharedBounds(in: stack, id: 2, pid: 43) == nil)
precondition(sharedBounds(in: stack, id: 3, pid: 42) == nil)
precondition(sharedBounds(in: [], id: 2, pid: 42) == nil)
precondition(topWindow(at: CGPoint(x: 60, y: 45), in: stack) == 1)
precondition(topWindow(at: CGPoint(x: 10, y: 45), in: stack) == 2)
precondition(topWindow(at: CGPoint(x: 160, y: 45), in: stack) == nil)
let samplePoint = CGPoint(x: 60, y: 45)
var overlay = item(3, 0)
overlay[kCGWindowLayer as String] = Int(CGWindowLevelForKey(.dockWindow))
overlay[kCGWindowOwnerPID as String] = Int32(99)
let display = CGRect(x: 0, y: 0, width: 1800, height: 1169)
let isTracking: (pid_t, CGRect) -> Bool = { $0 == 99 && $1 == display }
func firstHit(_ windows: [[String: Any]]) -> CGWindowID? {
    topWindow(at: samplePoint, in: windows, dockOverlay: isTracking)
}
precondition(firstHit([overlay] + stack) == 3) // small Dock panel
overlay[kCGWindowBounds as String] = display.dictionaryRepresentation
precondition(firstHit([overlay] + stack) == 1) // sibling still blocks
precondition(firstHit([overlay, stack[1]]) == 2)
overlay[kCGWindowOwnerPID as String] = Int32(98)
precondition(firstHit([overlay] + stack) == 3) // other full-screen overlay
print("18 preview layouts, pointer and overlapping windows passed")
let rect = CGRect(x: -1800, y: 200, width: 1800, height: 1200)
precondition(position(550, 375, in: rect) == CGPoint(x: -900, y: 800))
precondition(position(.nan, 0, in: rect) == nil && position(1100, 20, in: rect) == nil)
let sibling = NSWindow(contentRect: panel.frame, styleMask: [.titled], backing: .buffered, defer: false)
sibling.setContentSize(NSSize(width: 530, height: 370))
sibling.setFrameOrigin(CGPoint(x: 217, y: 57))
for selected in [panel, sibling] {
    selected.orderBack(nil)
    let number = selected.windowNumber
    let frame = selected.frame
    let rect = CGRect(x: frame.minX, y: NSScreen.screens[0].frame.maxY - frame.maxY,
                      width: frame.width, height: frame.height)
    let point = CGPoint(x: rect.minX + 20, y: rect.minY + 80)
    for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp, .mouseMoved] {
        let child = Process()
        child.executableURL = Bundle.main.executableURL!
        child.arguments = [String(number)] + [rect.minX,rect.minY,rect.width,rect.height].map { String(Double($0)) } + [String(kind.rawValue)]
        let pipe = Pipe()
        child.standardOutput = pipe
        try child.run()
        let transferred = CGEvent(withDataAllocator: nil, data: pipe.fileHandleForReading.readDataToEndOfFile() as CFData)!
        child.waitUntilExit()
        let received = NSEvent(cgEvent: transferred)!
        print("cross", received.windowNumber, received.locationInWindow, transferred.location, rect)
        precondition(received.windowNumber == number && received.type == kind)
        precondition(received.locationInWindow == CGPoint(x: point.x - rect.minX, y: rect.maxY - point.y))
    }
    if selected === sibling { selected.orderOut(nil) }
}
let script = try String(contentsOfFile: "mac/build/SMC Share.app/Contents/Resources/Host.js", encoding: .utf8)
    .replacingOccurrences(of: "const iceServers = [{ urls: \"stun:stun.cloudflare.com:3478\" }];", with: "const iceServers = [];")
    .replacingOccurrences(of: "globalThis.macRoom = {", with: "globalThis.loop = {broadcast, describe, canvas}; globalThis.macRoom = {")
final class Check: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    var delivered = false
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let action = message.body as? [String: Any], action["type"] as? String == "click",
              let x = action["x"] as? Double, let y = action["y"] as? Double else { return }
        delivered = position(x, y, in: rect) == CGPoint(x: -900, y: 800)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript(script + """
        const c = document.createElement("canvas");
        c.width = 1920; c.height = 1080;
        const ctx = c.getContext("2d");
        ctx.fillRect(0,0,100,100);
        await macRoom.draw(c.toDataURL('image/jpeg').split(',')[1]);
        const stream = loop.canvas.captureStream(30);
        const peer = new RTCPeerConnection();
        const stop = new AbortController();
        let clicked = false;
        const sender = loop.broadcast(stream, stop.signal, null, e => {
          window.webkit.messageHandlers.room.postMessage(e);
          clicked = e.type === "click";
        }, () => {});
        const video = document.createElement("video");
        video.muted = true;
        document.body.append(video);
        peer.ontrack = e => { video.srcObject = e.streams[0]; video.play(); };
        peer.ondatachannel = e => {
          if (e.channel.label !== "composer") return;
          const send = () => e.channel.send(JSON.stringify({type:"click",x:550,y:375}));
          if (e.channel.readyState === "open") send(); else e.channel.onopen = send;
        };
        const samples = Array.from({length: 12}, (_,i) => {
          ctx.fillStyle = "hsl(" + i*30 + ",90%,50%)";
          ctx.fillRect(0,0,200,200);
          return c.toDataURL("image/jpeg").split(",")[1];
        });
        let drawn = 0, index = 0;
        const timer = setInterval(() => {
          macRoom.draw(samples[index++ % samples.length]).then(()=>drawn++);
        },16);
        const wait = ms => new Promise(r=>setTimeout(r,ms));
        for(let n=0; n<40 && !sender.offer; n++) await wait(100);
        await peer.setRemoteDescription({type:"offer",sdp:sender.offer});
        await sender.receive({type:"answer",sdp:await loop.describe(peer,await peer.createAnswer())});
        for(let n=0; n<60 && (!clicked || !video.videoWidth); n++) await wait(100);
        await sender.receive({type:"playing"});
        async function count() {
          let frames = 0;
          (await peer.getStats()).forEach(s => { if (s.type==="inbound-rtp") frames += s.framesDecoded || 0; });
          return frames;
        }
        const baseline = await count();
        const start = performance.now();
        drawn = 0;
        await wait(4000);
        const frames = await count() - baseline;
        const ok = clicked && video.videoWidth>0 && sender.live && frames > 1;
        const result = { clicked, width:video.videoWidth, height:video.videoHeight, frames, drawn,
          state:peer.connectionState, fps:Math.round(1000*frames/(performance.now()-start)) };
        clearInterval(timer);
        stop.abort(); peer.close();
        stream.getTracks().forEach(t=>t.stop());
        if (!ok) throw Error(JSON.stringify(result));
        return JSON.stringify(result);
        """, arguments: ["epoch":"test"], in: nil, in: .world(name: "SMCShare")) { result in
            print(result)
            exit((try? result.get() as? String) != nil && self.delivered ? 0 : 1)
        }
    }
}
let check = Check()
web.configuration.userContentController.add(check, contentWorld: .world(name: "SMCShare"), name: "room")
// Keep the sending WebView behind an opaque preview as in the host.
panel.contentView = web
let cover = SharePreview(frame: web.bounds)
cover.autoresizingMask = [.width, .height]
web.addSubview(cover)
panel.orderFront(nil)
web.navigationDelegate = check
web.loadHTMLString("<!doctype html><title>SMC</title>", baseURL: URL(string: "https://localhost/"))
DispatchQueue.main.asyncAfter(deadline: .now()+20) { exit(2) }
app.run()
