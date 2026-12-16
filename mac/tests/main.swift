import AppKit
import WebKit
let app = NSApplication.shared
let web = WKWebView()
let panel = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 680, height: 520),
                     styleMask: [.titled, .resizable], backing: .buffered, defer: false)
let preview = SharePreview()
let bar = NSStackView()
let label = NSTextField(labelWithString: "等待访客 · 复制邀请发给朋友")
let content = panel.contentView!
preview.install(in: content, web: NSView(), status: label, bar: bar)
for titles in [["复制邀请", "停止共享"], ["仅观看", "允许操作", "拒绝", "停止共享"]] {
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
print("18 preview layouts passed")
let rect = CGRect(x: -1800, y: 200, width: 1800, height: 1200)
precondition(position(550, 375, in: rect) == CGPoint(x: -900, y: 800))
precondition(position(.nan, 0, in: rect) == nil && position(1100, 20, in: rect) == nil)
let script = try String(contentsOfFile: "mac/build/SMC Share.app/Contents/Resources/Host.js", encoding: .utf8)
final class Check: NSObject, WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript(script + """
        const c = document.createElement("canvas");
        c.getContext("2d").fillRect(0,0,100,100);
        await macRoom.draw(c.toDataURL('image/jpeg').split(',')[1]);
        const stream = c.captureStream(30);
        const pc = new RTCPeerConnection();
        pc.addTransceiver(stream.getVideoTracks()[0], {direction:"sendonly", streams:[stream]});
        pc.createDataChannel("pointer",{ordered:false,maxRetransmits:0});
        const offer = await pc.createOffer();
        pc.close();
        return offer.sdp.includes("m=video") && typeof crypto.subtle === "object";
        """, arguments: ["epoch":"test"], in: nil, in: .world(name: "SMCShare")) { result in
            print(result)
            exit((try? result.get() as? Bool) == true ? 0 : 1)
        }
    }
}
let check = Check()
web.navigationDelegate = check
web.loadHTMLString("<!doctype html><title>SMC</title>", baseURL: URL(string: "https://localhost/"))
DispatchQueue.main.asyncAfter(deadline: .now()+20) { exit(2) }
app.run()
