import AppKit
import WebKit

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let args = CommandLine.arguments
if args.count == 6 {
    let target = WindowInput(testID: UInt32(args[1])!, size: CGSize(width: Double(args[2])!, height: Double(args[3])!))
    guard AXIsProcessTrusted() else { print("Missing accessibility permission"); exit(2) }
    target.pinWindow()
    let cover = NSWindow(contentRect: NSRect(x: Double(args[4])!, y: Double(args[5])!, width: 660, height: 450),
                         styleMask: [.titled, .resizable], backing: .buffered, defer: false)
    cover.title = "SMC · Full-screen regression test"
    cover.collectionBehavior = [.fullScreenPrimary]
    cover.makeKeyAndOrderFront(nil)
    app.activate(ignoringOtherApps: true)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { app.activate(ignoringOtherApps:true);cover.toggleFullScreen(nil) }
    let start = ProcessInfo.processInfo.systemUptime
    _ = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { timer in
        let list = CGWindowListCopyWindowInfo(.optionOnScreenOnly, 0) as? [[String: Any]] ?? []

        let front = NSWorkspace.shared.frontmostApplication?.processIdentifier
        guard cover.styleMask.contains(.fullScreen), front != getppid(),
              sharedBounds(in: list, id: target.id, pid: target.pid) == nil else {
            if ProcessInfo.processInfo.systemUptime - start < 4 { return }
            print("Space transition not complete")
            exit(3)
        }
        timer.invalidate()
        guard target.apply(["type": "click", "x": 550.0, "y": 375.0]) == .background,
              target.apply(["type": "key", "key": "Enter"], background: true) == .background else { exit(4) }
        guard target.apply(["type": "click", "x": 150.0, "y": 180.0], background: true) == .delivered,
              target.acceptsTyping(),
              target.apply(["type": "text", "text": "中文🙂"], background: true) == .delivered,
              target.apply(["type": "key", "key": "Backspace"], background: true) == .delivered,
              target.apply(["type": "key", "key": "Enter"], background: true) == .background else { exit(11) }
        for (type,x) in [("click", 850.0), ("wheel", 450.0), ("click", 150.0)] {
            guard let visible = CGWindowListCopyWindowInfo(.optionOnScreenOnly, 0) as? [[String: Any]],
                  sharedBounds(in: visible, id: target.id, pid: target.pid) == nil else { exit(8) }
            let result = target.apply(["type": type, "delta": 300.0, "x": x, "y": 375.0], background: true)
            print(type, x, result)
            guard result == .delivered else { exit(9) }
        }
        guard !target.acceptsTyping(),
              target.apply(["type": "text", "text": "unexpected"], background: true) == .background else { exit(12) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) {
            exit(NSWorkspace.shared.frontmostApplication?.processIdentifier == front ? 0 : 5)
        }
    }
    app.run()
}

final class Counter: NSObject {
    var count = 0
    @objc func increment() { count += 1 }
}
let counter = Counter()
let panel = NSWindow(contentRect: NSRect(x: 100, y: 180, width: 1100, height: 420),
                     styleMask: [.titled, .resizable], backing: .buffered, defer: false)
panel.title = "SMC · Background target"
let button = NSButton(title: "Test", target: counter, action: #selector(Counter.increment))
button.frame = NSRect(x: 50, y: 155, width: 200, height: 80)
let scroll = NSScrollView(frame: NSRect(x: 300, y: 0, width: 300, height: 420))
scroll.hasVerticalScroller = true
scroll.scrollerStyle = .legacy
let doc = NSTextView(frame: NSRect(x: 0, y: 0, width: 260, height: 3000))
doc.string = String(repeating: "Test scroll\n", count: 200)
doc.setSelectedRange(NSRange(location: 0, length: 0))
scroll.documentView = doc
let web = WKWebView(frame: NSRect(x: 640, y: 0, width: 430, height: 420))
web.loadHTMLString("<button style='position:fixed;inset:20%' onclick='window.hits=(window.hits||0)+1'>Click</button>", baseURL: nil)
let editor = NSTextView(frame: NSRect(x: 50, y: 290, width: 200, height: 80))
for view in [button, scroll, web, editor] as [NSView] { panel.contentView!.addSubview(view) }
panel.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps: true)
let child = Process()
DispatchQueue.main.asyncAfter(deadline: .now() + 4.0) {
    scroll.contentView.scroll(to: .zero)
    child.executableURL = Bundle.main.executableURL
    child.arguments = [String(panel.windowNumber), String(Double(panel.frame.width)), String(Double(panel.frame.height)), String(Double(panel.frame.minX)), String(Double(panel.frame.minY))]
    do { try child.run() } catch { exit(6) }

}
DispatchQueue.main.asyncAfter(deadline: .now() + 11) {
    web.evaluateJavaScript("window.hits || 0") { result, _ in
        let clicks = result as? Int ?? -1
        let offset = scroll.contentView.bounds.minY
        print("status",child.isRunning ? -1 : child.terminationStatus,"Native", counter.count, "scroll", offset, "web", clicks, "text", editor.string)
        exit(!child.isRunning && child.terminationStatus == 0 && counter.count == 1 && offset > 0 && clicks == 1 && editor.string == "中文" ? 0 : 1)
    }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 13) { exit(7) }
app.run()
