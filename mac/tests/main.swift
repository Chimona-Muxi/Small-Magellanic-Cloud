import AppKit
import WebKit
let app = NSApplication.shared
let web = WKWebView()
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
