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

    func apply(_ event: [String: Any]) -> Bool {
        guard AXIsProcessTrusted(), NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
              let type = event["type"] as? String,
              let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0) as? [[String: Any]],
              let front = list.first(where: { $0[kCGWindowOwnerPID as String] as? Int32 == pid && $0[kCGWindowLayer as String] as? Int == 0 }),
              front[kCGWindowNumber as String] as? UInt32 == id,
              let bounds = front[kCGWindowBounds as String] as? NSDictionary,
              let rect = CGRect(dictionaryRepresentation: bounds),
              abs(rect.width - size.width) < 2, abs(rect.height - size.height) < 2 else { return false }
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.12)
        guard let focused = element(app, kAXFocusedWindowAttribute), matches(focused, rect: rect),
              attribute(focused, kAXSubroleAttribute) as? String == kAXStandardWindowSubrole,
              (attribute(focused, "AXSheets") as? [Any] ?? []).isEmpty else { return false }

        if type == "text" || type == "key" {
            guard let field = element(app, kAXFocusedUIElementAttribute),
                  let parent = element(field, kAXWindowAttribute), CFEqual(parent, focused),
                  let role = attribute(field, kAXRoleAttribute) as? String,
                  [kAXTextAreaRole, kAXTextFieldRole].contains(role),
                  attribute(field, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else { return false }
            if type == "text", let text = event["text"] as? String, text.utf8.count <= 16384 {
                return AXUIElementSetAttributeValue(field, kAXSelectedTextAttribute as CFString, text as CFString) == .success
            }
            guard type == "key", let key = event["key"] as? String,
                  let code = ["Enter": 36, "Backspace": 51, "Shift+Enter": 36][key] else { return false }
            for down in [true, false] {
                let keyEvent = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: down)
                keyEvent?.flags = key == "Shift+Enter" ? .maskShift : []
                keyEvent?.postToPid(pid)
            }
            return true
        }
        guard let x = event["x"] as? Double, let y = event["y"] as? Double,
              let point = position(x, y, in: rect), point.y > rect.minY + 32 else { return false }
        var target: AXUIElement?
        guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(point.x), Float(point.y), &target) == .success,
              let hit = target, let owner = element(hit, kAXWindowAttribute), CFEqual(owner, focused),
              attribute(hit, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else { return false }
        if type == "wheel", let delta = event["delta"] as? Double, delta.isFinite {
            guard let scroll = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1,
                                       wheel1: Int32(max(-1000, min(1000, -delta))), wheel2: 0, wheel3: 0) else { return false }
            scroll.location = point
            scroll.flags = []
            scroll.postToPid(pid)
            return true
        }
        guard type == "move" || type == "click" else { return false }
        let kinds: [CGEventType] = type == "move" ? [.mouseMoved] : [.leftMouseDown, .leftMouseUp]
        for kind in kinds {
            guard let mouse = CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: point, mouseButton: .left) else { return false }
            mouse.flags = []
            mouse.setIntegerValueField(.mouseEventClickState, value: type == "click" ? 1 : 0)
            mouse.postToPid(pid)
        }
        return true
    }
}
