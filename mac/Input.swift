import AppKit
import ApplicationServices
import ScreenCaptureKit

func position(_ x: Double, _ y: Double, in rect: CGRect) -> CGPoint? {
    guard x >= 0, y >= 0, x < 1100, y < 750, rect.width > 0, rect.height > 0 else { return nil }
    return CGPoint(x: rect.minX + x * rect.width / 1100, y: rect.minY + y * rect.height / 750)
}

private func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
    var result: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, name as CFString, &result) == .success else { return nil }
    return result
}

private func element(_ node: AXUIElement, _ key: String) -> AXUIElement? {
    guard let value = attribute(node, key), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! AXUIElement)
}

private func matches(_ window: AXUIElement, rect: CGRect) -> Bool {
    guard let origin = attribute(window, kAXPositionAttribute), CFGetTypeID(origin) == AXValueGetTypeID(),
          let extent = attribute(window, kAXSizeAttribute), CFGetTypeID(extent) == AXValueGetTypeID() else { return false }
    var point = CGPoint.zero
    var size = CGSize.zero
    return AXValueGetValue(origin as! AXValue, .cgPoint, &point) &&
        AXValueGetValue(extent as! AXValue, .cgSize, &size) &&
        abs(point.x - rect.minX) < 2 && abs(point.y - rect.minY) < 2 &&
        abs(size.width - rect.width) < 2 && abs(size.height - rect.height) < 2
}

// A visitor never selects a PID, supplies a shortcut, or changes the focused window.
enum InputResult: String {
    case delivered = "已提交操作"
    case permission = "系统未授权当前版本 · 请检查设备控制和数据访问"
    case background = "已暂停 · 请将共享 App 切到前台"
    case window = "已暂停 · 请选回共享窗口并取消最小化"
    case resized = "共享窗口尺寸改变 · 请恢复原尺寸或重新开房"
    case focus = "无法确认窗口焦点 · 请点击共享窗口内部"
    case dialog = "已暂停 · 请先在本机处理弹窗"
    case covered = "目标被遮挡或控件不支持 · 请检查共享窗口"
    case field = "请点击可编辑的普通文本框"
    case unsupported = "此控件不接受该操作"
    case edge = "指针位于窗口边缘或标题栏"
}

// Web views may expose AXParent but omit AXWindow on leaf nodes.
private func belongsToWindow(_ node: AXUIElement, _ window: AXUIElement) -> Bool {
    var current = node
    for _ in 0..<12 {
        if CFEqual(current, window) { return true }
        if attribute(current, kAXSubroleAttribute) as? String == kAXSecureTextFieldSubrole { return false }
        if let owner = element(current, kAXWindowAttribute) { return CFEqual(owner, window) }
        guard let parent = element(current, kAXParentAttribute) else { return false }
        current = parent
    }
    return false
}

private func ordinaryWindow(_ node: AXUIElement) -> Bool {
    attribute(node, kAXSubroleAttribute) as? String == kAXStandardWindowSubrole &&
        (attribute(node, "AXSheets") as? [Any] ?? []).isEmpty
}

// The first click may establish focus. Verify the actual window under the
// pointer independently of the keyboard focus and reject overlapping windows.
func topWindow(at point: CGPoint, in list: [[String: Any]]) -> CGWindowID? {
    for item in list {
        guard (item[kCGWindowAlpha as String] as? Double ?? 1) > 0,
              let bounds = item[kCGWindowBounds as String] as? NSDictionary,
              CGRect(dictionaryRepresentation: bounds)?.contains(point) == true else { continue }
        return item[kCGWindowNumber as String] as? UInt32
    }
    return nil
}

struct WindowInput {
    let id: CGWindowID
    let pid: pid_t
    let size: CGSize
    init?(_ window: SCWindow) {
        guard let owner = window.owningApplication, owner.processID != getpid(),
              window.windowLayer == 0 else { return nil }
        id = window.windowID
        pid = owner.processID
        size = window.frame.size
    }

    // Only called by the owner's local approval button. No incoming event
    // can bring a background app forward or change the selected window.
    func bringForward() {
        guard let app = NSRunningApplication(processIdentifier: pid),
              let rect = selectedBounds() else { return }
        let ax = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(ax, 0.15)
        guard let windows = attribute(ax, kAXWindowsAttribute) as? [AXUIElement] else { return }
        let matching = windows.filter { matches($0, rect: rect) }
        guard matching.count == 1 else { return }
        NSApp.yieldActivation(to: app)
        app.activate(options: [])
        AXUIElementPerformAction(matching[0], kAXRaiseAction as CFString)
    }

    private func selectedBounds() -> CGRect? {
        guard let list = CGWindowListCopyWindowInfo(.optionIncludingWindow, id) as? [[String: Any]],
              let item = list.first, item[kCGWindowNumber as String] as? UInt32 == id,
              item[kCGWindowOwnerPID as String] as? Int32 == pid,
              item[kCGWindowIsOnscreen as String] as? Bool == true,
              let bounds = item[kCGWindowBounds as String] as? NSDictionary else { return nil }
        return CGRect(dictionaryRepresentation: bounds)
    }

    func apply(_ event: [String: Any]) -> InputResult {
        guard AXIsProcessTrusted() else { return .permission }
        guard NSWorkspace.shared.frontmostApplication?.processIdentifier == pid else { return .background }
        guard let type = event["type"] as? String, let rect = selectedBounds() else { return .window }
        guard abs(rect.width - size.width) < 2, abs(rect.height - size.height) < 2 else { return .resized }
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.12)
        // Two windows can have identical bounds. Keep the ID check independent
        // of accessibility geometry. Ignore non-interactive transparent overlays.
        guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0) as? [[String: Any]],
              let front = list.first(where: { $0[kCGWindowOwnerPID as String] as? Int32 == pid &&
                  $0[kCGWindowLayer as String] as? Int == 0 && ($0[kCGWindowAlpha as String] as? Double ?? 1) > 0 }),
              front[kCGWindowNumber as String] as? UInt32 == id else { return .window }

        if type == "text" || type == "key" {
            guard let focused = element(app, kAXFocusedWindowAttribute), matches(focused, rect: rect) else { return .focus }
            guard ordinaryWindow(focused) else { return .dialog }
            guard let field = element(app, kAXFocusedUIElementAttribute),
                  belongsToWindow(field, focused),
                  let role = attribute(field, kAXRoleAttribute) as? String,
                  [kAXTextAreaRole, kAXTextFieldRole].contains(role),
                  attribute(field, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else { return .field }
            if type == "text", let text = event["text"] as? String, text.utf8.count <= 16384 {
                return AXUIElementSetAttributeValue(field, kAXSelectedTextAttribute as CFString, text as CFString) == .success ? .delivered : .unsupported
            }
            guard type == "key", let key = event["key"] as? String,
                  let code = ["Enter": 36, "Backspace": 51, "Shift+Enter": 36][key] else { return .unsupported }
            for down in [true, false] {
                let keyEvent = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: down)
                keyEvent?.flags = key == "Shift+Enter" ? .maskShift : []
                keyEvent?.postToPid(pid)
            }
            return .delivered
        }
        guard let x = event["x"] as? Double, let y = event["y"] as? Double,
              let point = position(x, y, in: rect), point.y > rect.minY + 32 else { return .edge }
        guard topWindow(at: point, in: list) == id else { return .covered }
        var target: AXUIElement?
        var owner: pid_t = 0
        guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(point.x), Float(point.y), &target) == .success,
              let hit = target, AXUIElementGetPid(hit, &owner) == .success, owner == pid,
              attribute(hit, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else { return .covered }
        let window = (attribute(hit, kAXRoleAttribute) as? String == kAXWindowRole)
            ? hit : (element(hit, kAXWindowAttribute) ?? element(hit, kAXTopLevelUIElementAttribute))
        guard let window, ordinaryWindow(window), belongsToWindow(hit, window) else { return .dialog }
        guard NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
              selectedBounds() == rect,
              let current = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0) as? [[String: Any]],
              topWindow(at: point, in: current) == id else { return .covered }
        if type == "click", let role = attribute(hit, kAXRoleAttribute) as? String,
           [kAXButtonRole, kAXCheckBoxRole, kAXRadioButtonRole].contains(role) {
            // Do not retry a timed-out action as a second click.
            let result = AXUIElementPerformAction(hit, kAXPressAction as CFString)
            if result == .success { return .delivered }
            if result != .actionUnsupported { return .unsupported }
        }
        if type == "wheel", let delta = event["delta"] as? Double, delta.isFinite {
            guard let scroll = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1,
                                       wheel1: Int32(max(-1000, min(1000, -delta))), wheel2: 0, wheel3: 0) else { return .unsupported }
            scroll.location = point
            scroll.flags = []
            scroll.postToPid(pid)
            return .delivered
        }
        guard type == "move" || type == "click" else { return .unsupported }
        let kinds: [CGEventType] = type == "move" ? [.mouseMoved] : [.leftMouseDown, .leftMouseUp]
        for kind in kinds {
            guard let mouse = CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: point, mouseButton: .left) else { return .unsupported }
            mouse.flags = []
            mouse.setIntegerValueField(.mouseEventWindowUnderMousePointer, value: Int64(id))
            mouse.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent, value: Int64(id))
            mouse.setIntegerValueField(.mouseEventClickState, value: type == "click" ? 1 : 0)
            mouse.postToPid(pid)
        }
        return .delivered
    }
}
