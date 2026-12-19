import AppKit
import ScreenCaptureKit

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let cover = NSWindow(
  contentRect: NSRect(x: 80, y: 80, width: 860, height: 620), styleMask: [.titled, .resizable],
  backing: .buffered, defer: false)
cover.title = "SMC · Browser regression"
cover.collectionBehavior = [.fullScreenPrimary]
if CommandLine.arguments.dropFirst() == ["cover", "test"] {
  cover.makeKeyAndOrderFront(nil)
  app.activate(ignoringOtherApps: true)
  DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) {
    app.activate(ignoringOtherApps: true)
    cover.toggleFullScreen(nil)
  }
  DispatchQueue.main.asyncAfter(deadline: .now() + 1.55) { exit(0) }
  app.run()
}

guard CommandLine.arguments.count == 2,
  CommandLine.arguments[1].range(of: "^SMC-[a-f0-9]{16}$", options: .regularExpression) != nil
else { exit(2) }
let capture = Capture()
setbuf(stdout, nil)
Task { @MainActor in
  do {
    let windows = try await SCShareableContent.excludingDesktopWindows(
      true, onScreenWindowsOnly: false
    ).windows
    let matches = windows.filter {
      $0.owningApplication?.bundleIdentifier == "com.google.chrome.for.testing"
        && $0.title?.hasPrefix(CommandLine.arguments[1]) == true && $0.windowLayer == 0
    }
    guard matches.count == 1, let win = matches.first, let input = WindowInput(win),
      AXIsProcessTrusted()
    else {
      print("missing target", matches.count, "ax", AXIsProcessTrusted())
      exit(3)
    }
    if let owner = win.owningApplication {
      NSRunningApplication(processIdentifier: owner.processID)?.activate(options: [.activateAllWindows])
      try await Task.sleep(nanoseconds: 900_000_000)
    }
    // The WindowServer moves windows during the Space transition.
    for _ in 0..<30 {
      if input.pinWindow() { break }
      try await Task.sleep(nanoseconds: 100_000_000)
    }
    guard input.pinWindow() else { print("Window unavailable", win.isOnScreen, win.frame); exit(7) }
    capture.send = { _, data, done in
      print("FRAME", data)
      done()
    }
    try await capture.begin(SCContentFilter(desktopIndependentWindow: win))
    try await Task.sleep(nanoseconds: 1_800_000_000)
    print("READY", win.frame)
    for try await line in FileHandle.standardInput.bytes.lines {

      if ProcessInfo.processInfo.environment["SMC_SIBLING"] == "1" {
        guard let msg = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
              let kind = msg["type"] as? String,
              NSWorkspace.shared.frontmostApplication?.processIdentifier == input.pid else { exit(9) }
        if kind != "click" && kind != "move" {
          let list = CGWindowListCopyWindowInfo(.optionOnScreenOnly, 0) as? [[String: Any]]
          let first = list?.first { $0[kCGWindowOwnerPID as String] as? Int32 == input.pid &&
            $0[kCGWindowLayer as String] as? Int == 0 && ($0[kCGWindowAlpha as String] as? Double ?? 1) > 0 }
          guard let number = first?[kCGWindowNumber as String] as? UInt32, number != input.id else { exit(10) }
          guard input.apply(["type":"key", "key":"Enter"], background:true) == .otherWindow else { exit(11) }
        }
        let result = input.apply(msg, background: true)
        if kind == "click" { try await Task.sleep(nanoseconds: 120_000_000) }
        let editable = input.acceptsTyping(background: true)
        print("Sibling", kind, result, editable)
        guard editable else { exit(12) }
        guard result == .delivered else { exit(6) }
        continue
      }
      let blocker = Process()
      blocker.executableURL = Bundle.main.executableURL
      blocker.arguments = ["cover", "test"]
      blocker.standardInput = FileHandle.nullDevice
      do { try blocker.run() } catch { exit(4) }
      let start = ProcessInfo.processInfo.systemUptime
      while true {
        try await Task.sleep(nanoseconds: 40_000_000)
        guard ProcessInfo.processInfo.systemUptime - start < 1.5 else {
          print("Space transition failed")
          exit(5)
        }
        guard let list = CGWindowListCopyWindowInfo(.optionOnScreenOnly, 0) as? [[String: Any]],
          sharedBounds(in: list, id: input.id, pid: input.pid) == nil,
          let front = NSWorkspace.shared.frontmostApplication,
          front.processIdentifier != input.pid
        else { continue }
        guard
          let msg = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any],
          let kind = msg["type"] as? String, ["click", "wheel", "text", "key"].contains(kind)
        else { return }
        let result = input.apply(msg, background: true)
        guard result == .delivered else {
          print("Rejected", kind, result)
          exit(6)
        }
        if kind == "text" {
          for char in ["a", "b", "c"] {
            guard input.apply(["type": "text", "text": char], background: true) == .delivered else { print("failed fast input",char); exit(8) }
          }
        }
        print("Background", kind, input.acceptsTyping(background: true))
        break

      }
    }
    exit(0)
  } catch {
    print(error)
    exit(1)
  }
}
app.run()
