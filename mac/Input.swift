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

private func frameOf(_ window: AXUIElement) -> CGRect? {
    guard let origin = attribute(window, kAXPositionAttribute), CFGetTypeID(origin) == AXValueGetTypeID(),
          let extent = attribute(window, kAXSizeAttribute), CFGetTypeID(extent) == AXValueGetTypeID() else { return nil }
    var point = CGPoint.zero
    var size = CGSize.zero
    guard AXValueGetValue(origin as! AXValue, .cgPoint, &point),
        AXValueGetValue(extent as! AXValue, .cgSize, &size) else { return nil }
    return CGRect(origin: point, size: size)
}

private func matches(_ window: AXUIElement, rect: CGRect) -> Bool {
    guard let frame = frameOf(window) else { return false }
    let point = frame.origin, size = frame.size
    return abs(point.x - rect.minX) < 2 && abs(point.y - rect.minY) < 2 &&
        abs(size.width - rect.width) < 2 && abs(size.height - rect.height) < 2
}

// A visitor never selects a PID, supplies a shortcut, or changes the focused window.
enum InputResult: String {
    case picker = "请在操控端选择附件"
    case delivered = "已提交操作"
    case permission = "系统未授权当前版本 · 请检查设备控制和数据访问"
    case background = "已暂停 · 请将共享 App 切到前台"
    case notPinned = "请切回原桌面并点击一次共享画面，重新识别窗口"
    case window = "已暂停 · 无法定位原共享窗口"
    case unavailable = "系统未返回可见窗口列表"
    case otherWindow = "键盘已暂停 · 当前最前窗口与共享窗口不同"
    case noTarget = "未能识别点击位置的控件或所属应用"
    case changed = "操作期间窗口或前台应用已改变"
    case resized = "共享窗口尺寸改变 · 请恢复原尺寸或重新开房"
    case focus = "无法确认窗口焦点 · 请点击共享窗口内部"
    case dialog = "已暂停 · 请先在本机处理弹窗"
    case covered = "点击位置有其他窗口遮挡"
    case field = "请点击可编辑的普通文本框"
    case sendUnavailable = "无法确认发送按钮 · 请在共享画面中点发送"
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

// Dock can report a display-sized tracking surface even over ordinary
// windows. Keep real Dock panels and all other overlays in the hit test.
private func isDockOverlay(_ pid: pid_t, _ frame: CGRect) -> Bool {
    guard NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "com.apple.dock" else { return false }
    return NSScreen.screens.contains { screen in
        guard let number = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { return false }
        return CGDisplayBounds(number.uint32Value) == frame
    }
}

// The first click may establish focus. Verify the actual window under the
// pointer independently of the keyboard focus and reject overlapping windows.
func topWindow(at point: CGPoint, in list: [[String: Any]],
               dockOverlay: (pid_t, CGRect) -> Bool = isDockOverlay) -> CGWindowID? {
    for item in list {
        guard (item[kCGWindowAlpha as String] as? Double ?? 1) > 0,
              let bounds = item[kCGWindowBounds as String] as? NSDictionary,
              let frame = CGRect(dictionaryRepresentation: bounds), frame.contains(point) else { continue }
        if item[kCGWindowLayer as String] as? Int == Int(CGWindowLevelForKey(.dockWindow)),
           let owner = item[kCGWindowOwnerPID as String] as? Int32,
           dockOverlay(owner, frame) { continue }
        return item[kCGWindowNumber as String] as? UInt32
    }
    return nil
}

// Match the exact capture ID and process, even for a window on another Space.
// A sibling panel outside the pointer location does not obscure the target.
func sharedBounds(in list: [[String: Any]], id: CGWindowID, pid: pid_t) -> CGRect? {
    guard let item = list.first(where: { $0[kCGWindowNumber as String] as? UInt32 == id }),
          item[kCGWindowOwnerPID as String] as? Int32 == pid,
          item[kCGWindowLayer as String] as? Int == 0,
          (item[kCGWindowAlpha as String] as? Double ?? 1) > 0,
          let bounds = item[kCGWindowBounds as String] as? NSDictionary else { return nil }
    return CGRect(dictionaryRepresentation: bounds)
}

private func visibleWindows() -> [[String: Any]]? {
    CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0) as? [[String: Any]]
}

// The selected window belongs to another process. AppKit cannot look up
// its frame here, so encode the offset from its top left using the primary
// screen's flipped axis. Setting CGEvent.location later erases that offset.
func windowMouse(_ kind: NSEvent.EventType, id: CGWindowID, rect: CGRect, point: CGPoint) -> CGEvent? {
    guard let screen = NSScreen.screens.first, rect.contains(point) else { return nil }
    let local = CGPoint(x: point.x - rect.minX, y: screen.frame.maxY - (point.y - rect.minY))
    guard let event = NSEvent.mouseEvent(with: kind, location: local, modifierFlags: [],
        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: Int(id), context: nil,
        eventNumber: 0, clickCount: kind == .mouseMoved ? 0 : 1,
        pressure: kind == .leftMouseDown ? 1 : 0), let mouse = event.cgEvent?.copy() else { return nil }
    mouse.setIntegerValueField(.mouseEventWindowUnderMousePointer, value: Int64(id))
    mouse.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent, value: Int64(id))
    return mouse
}

// AXWindows and point hit testing can both omit an entire inactive Space.
// Keep the original window object, never search other apps by title or position.
final class WindowInput {
    private var pinned: AXUIElement?
    private var editor: AXUIElement?

    private var pendingHit: (window: AXUIElement, point: CGPoint, rect: CGRect, until: TimeInterval)?

    private var editRevision = 0
    private var recentCaret: (field: AXUIElement, offset: Int, until: TimeInterval, matches: () -> Bool)?

    func clearEditor() {
        editRevision &+= 1
        recentCaret = nil
        editor = nil
        pendingHit = nil
    }

    // A placeholder may disappear and focus the underlying rich editor only
    // after mouseUp. Never adopt an arbitrary focused field or another window.
    private func resolveEditor() {
        guard editor == nil, let hit = pendingHit else { return }
        guard ProcessInfo.processInfo.systemUptime <= hit.until,
              let pinned, CFEqual(hit.window, pinned), ordinaryWindow(pinned),
              matches(pinned, rect: hit.rect) else { pendingHit = nil; return }
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.1)
        guard let focused = element(app, kAXFocusedUIElementAttribute),
              let field = editorAt(focused, window: pinned),
              let box = frameOf(field), box.contains(hit.point) else { return }
        editor = field
        pendingHit = nil
    }

    private func editable(_ field: AXUIElement, in window: AXUIElement) -> Bool {
        var owner: pid_t = 0
        var writable = DarwinBoolean(false)
        return AXUIElementGetPid(field, &owner) == .success && owner == pid &&
            [kAXTextFieldRole, kAXTextAreaRole].contains(attribute(field, kAXRoleAttribute) as? String ?? "") &&
            attribute(field, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole &&
            attribute(field, kAXEnabledAttribute) as? Bool != false && belongsToWindow(field, window) &&
            AXUIElementIsAttributeSettable(field, kAXSelectedTextAttribute as CFString, &writable) == .success &&
            writable.boolValue
    }

    private func editorAt(_ hit: AXUIElement, window: AXUIElement) -> AXUIElement? {
        var current = hit
        for _ in 0..<16 {
            if CFEqual(current, window) || attribute(current, kAXSubroleAttribute) as? String == kAXSecureTextFieldSubrole { break }
            if editable(current, in: window) { return current }
            guard let parent = element(current, kAXParentAttribute) else { break }
            current = parent
        }
        return nil
    }

    // A delayed reply may dismiss the guest keyboard, but cannot change focus.
    func acceptsTyping(background: Bool = false) -> Bool {
        resolveEditor()
        guard let editor else { return false }
        if background, let pinned, editable(editor, in: pinned) { return true }
        guard NSWorkspace.shared.frontmostApplication?.processIdentifier == pid else { return false }
        let app = AXUIElementCreateApplication(pid)
        guard let focused = element(app, kAXFocusedUIElementAttribute) else { return false }
        return CFEqual(editor, focused)
    }

    // Chromium acknowledges AXSelectedText but may leave the DOM unchanged.
    // Replace only the current selection in the clicked editor.
    private func replaceSelection(_ text: String, in field: AXUIElement, backward: Bool = false) -> InputResult {
        guard let value = attribute(field, kAXValueAttribute) as? NSString, value.length <= 262144,
              let selected = attribute(field, kAXSelectedTextRangeAttribute),
              CFGetTypeID(selected) == AXValueGetTypeID() else { return .unsupported }
        var range = CFRange()
        guard AXValueGetValue(selected as! AXValue, .cfRange, &range),
              range.location >= 0, range.location <= value.length,
              range.length >= 0, range.length <= value.length - range.location else { return .unsupported }
        // A second packet can arrive before the delayed caret check. Reuse
        // only the last acknowledged insertion point on the unchanged draft.
        if let recent = recentCaret, range.location == 0, range.length == 0,
           ProcessInfo.processInfo.systemUptime < recent.until,
           CFEqual(recent.field, field), recent.offset <= value.length, recent.matches() {
            range.location = recent.offset
        }
        recentCaret = nil
        if backward && range.length == 0 {
            if range.location == 0 { return .delivered }
            let last = value.rangeOfComposedCharacterSequence(at: range.location - 1)
            guard NSMaxRange(last) == range.location else { return .unsupported }
            range = CFRange(location: last.location, length: last.length)
        }
        let replacement = value.replacingCharacters(in: NSRange(location: range.location, length: range.length), with: text)
        var caret = CFRange(location: range.location + text.utf16.count, length: 0)
        guard let position = AXValueCreate(.cfRange, &caret),
              AXUIElementSetAttributeValue(field, kAXValueAttribute as CFString, replacement as CFString) == .success else { return .unsupported }
        // Empty rich paragraphs may report <br> as an extra LF. After a
        // redraw that marker can disappear or reappear. Never strip a line
        // break inside the draft or one required to reach the new caret.
        editRevision &+= 1
        let revision = editRevision
        let offset = caret.location
        let suffix = replacement.utf16.count - offset
        let withoutMarker = suffix == 1 && replacement.hasSuffix("\n") ? String(replacement.dropLast()) : nil
        // Do not mistake the pre-edit value for a normalized readback when
        // deleting the final line break.
        let withMarker = suffix == 0 && !backward ? replacement + "\n" : nil
        func matchesDraft() -> Bool {
            guard let current = attribute(field, kAXValueAttribute) as? String else { return false }
            if current == replacement { return true }
            guard current != (value as String) else { return false }
            return current == withoutMarker || current == withMarker
        }
        func selection() -> CFRange? {
            var current = CFRange()
            guard let selected = attribute(field, kAXSelectedTextRangeAttribute),
                  CFGetTypeID(selected) == AXValueGetTypeID(),
                  AXValueGetValue(selected as! AXValue, .cfRange, &current) else { return nil }
            return current
        }
        func placeCaret() {
            _ = AXUIElementSetAttributeValue(field, kAXSelectedTextRangeAttribute as CFString, position)
        }

        // Set the value only once. Wait for the renderer, then retry only
        // caret placement if it reset to zero while rebuilding the paragraph.
        let deadline = ProcessInfo.processInfo.systemUptime + 0.18
        var nextAttempt = 0.0
        repeat {
            let now = ProcessInfo.processInfo.systemUptime
            if matchesDraft(), let current = selection() {
                if current.location == offset && current.length == 0 {
                    // Some editors replace the DOM after acknowledging the
                    // selection. A new click, edit or revoked grant cancels this.
                    if offset > 0 {
                        recentCaret = (field, offset, now + 0.18, matchesDraft)
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { [weak self] in
                            guard let self, self.editRevision == revision else { return }
                            defer { self.recentCaret = nil }
                            guard ProcessInfo.processInfo.systemUptime < now + 0.18,
                                  let editor = self.editor, CFEqual(editor, field),
                                  let window = self.pinned, ordinaryWindow(window),
                                  self.editable(editor, in: window), matchesDraft(),
                                  let moved = selection(), moved.location == 0, moved.length == 0 else { return }
                            placeCaret()
                        }
                    }
                    return .delivered
                }
                if now >= nextAttempt && (nextAttempt == 0 || (current.location == 0 && current.length == 0)) {
                    placeCaret()
                    nextAttempt = now + 0.025
                }
            }
            Thread.sleep(forTimeInterval: 0.002)
        } while ProcessInfo.processInfo.systemUptime < deadline
        clearEditor()
        return .unsupported
    }

    private func insert(_ text: String, into field: AXUIElement) -> InputResult {
        guard !text.isEmpty, text.utf8.count <= 16384 else { return .unsupported }
        if attribute(field, "ChromeAXNodeId") != nil { return replaceSelection(text, in: field) }
        return AXUIElementSetAttributeValue(field, kAXSelectedTextAttribute as CFString, text as CFString) == .success ? .delivered : .unsupported
    }

    // Only search a compact composer containing this editor. Never synthesize
    // a Return for a background application or retry a possibly delivered press.
    private func submitDraft(_ field: AXUIElement, window: AXUIElement, box: CGRect) -> InputResult {
        guard let draft = attribute(field, kAXValueAttribute) as? String,
              !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return .sendUnavailable }
        let labels = ["send", "send message", "send prompt", "发送", "发送消息", "发送提示", "傳送", "傳送訊息"]
        let deadline = ProcessInfo.processInfo.systemUptime + 0.25
        var group = field
        var candidate: AXUIElement?
        var remaining = 96
        for _ in 0..<8 {
            guard let parent = element(group, kAXParentAttribute), !CFEqual(parent, window),
                  let bounds = frameOf(parent), bounds.intersects(box),
                  bounds.height <= box.height + 170, bounds.width <= box.width + 320,
                  let children = attribute(parent, kAXChildrenAttribute) as? [AXUIElement] else { break }
            var stack = children.filter { !CFEqual($0, group) }
            group = parent
            while let node = stack.popLast() {
                remaining -= 1
                guard remaining >= 0, ProcessInfo.processInfo.systemUptime < deadline else { return .sendUnavailable }
                let role = attribute(node, kAXRoleAttribute) as? String
                if role == kAXTextAreaRole || role == kAXTextFieldRole { return .sendUnavailable }
                if role == kAXButtonRole {
                    let matchesLabel = [kAXTitleAttribute, kAXDescriptionAttribute, kAXHelpAttribute].contains {
                        guard let name = attribute(node, $0) as? String else { return false }
                        return labels.contains(name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())
                    }
                    if matchesLabel {
                        guard candidate == nil else { return .sendUnavailable }
                        candidate = node
                    }
                } else if let nested = attribute(node, kAXChildrenAttribute) as? [AXUIElement] {
                    stack.append(contentsOf: nested)
                }
            }
            if candidate != nil { break }
        }
        guard let button = candidate, belongsToWindow(button, window),
              let frame = frameOf(button), !frame.isEmpty, box.insetBy(dx: -145, dy: -100).intersects(frame),
              attribute(button, kAXEnabledAttribute) as? Bool == true,
              ordinaryWindow(window), editable(field, in: window),
              attribute(field, kAXValueAttribute) as? String == draft else { return .sendUnavailable }
        editRevision &+= 1
        recentCaret = nil
        return AXUIElementPerformAction(button, kAXPressAction as CFString) == .success ? .delivered : .unsupported
    }

    // Background input is field-specific. Never send a keyboard event to the
    // process or change the system clipboard when another app is in front.
    private func backgroundText(_ event: [String: Any], rect: CGRect) -> InputResult {
        guard let window = pinned, let editor, matches(window, rect: rect),
              ordinaryWindow(window), attribute(window, kAXMinimizedAttribute) as? Bool == false,
              NSRunningApplication(processIdentifier: pid)?.isHidden == false,
              editable(editor, in: window), let box = frameOf(editor), box.intersects(rect) else { return .field }
        if event["type"] as? String == "text", let text = event["text"] as? String {
            return insert(text, into: editor)
        }
        if event["type"] as? String == "key", event["key"] as? String == "Enter", event["submit"] as? Bool == true {
            return submitDraft(editor, window: window, box: box)
        }
        guard event["key"] as? String == "Backspace" else { return .background }
        if attribute(editor, "ChromeAXNodeId") != nil { return replaceSelection("", in: editor, backward: true) }
        guard let selection = attribute(editor, kAXSelectedTextRangeAttribute),
              CFGetTypeID(selection) == AXValueGetTypeID() else { return .unsupported }
        var range = CFRange()
        guard AXValueGetValue(selection as! AXValue, .cfRange, &range) else { return .unsupported }
        if range.length == 0 {
            guard range.location > 0, let value = attribute(editor, kAXValueAttribute) as? NSString,
                  range.location <= value.length else { return .unsupported }
            let cluster = value.rangeOfComposedCharacterSequence(at: range.location - 1)
            guard NSMaxRange(cluster) == range.location else { return .unsupported }
            range = CFRange(location: cluster.location, length: cluster.length)
            guard let target = AXValueCreate(.cfRange, &range),
                  AXUIElementSetAttributeValue(editor, kAXSelectedTextRangeAttribute as CFString, target) == .success else { return .unsupported }
        }
        return AXUIElementSetAttributeValue(editor, kAXSelectedTextAttribute as CFString, "" as CFString) == .success ? .delivered : .unsupported
    }

    #if SPACE_TEST
    init(testID: CGWindowID, size: CGSize) {
        id = testID
        pid = getppid()
        self.size = size
    }
    #endif

    @discardableResult func pinWindow() -> Bool {
        guard AXIsProcessTrusted(), let list = visibleWindows(),
              let rect = sharedBounds(in: list, id: id, pid: pid) else { return false }
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.12)
        guard let windows = attribute(app, kAXWindowsAttribute) as? [AXUIElement] else { return false }
        let matching = windows.filter { matches($0, rect: rect) }
        guard matching.count == 1, ordinaryWindow(matching[0]) else { return false }
        pinned = matching[0]
        // WebKit creates the accessibility subtree lazily on first access.
        let children = attribute(matching[0], kAXChildrenAttribute) as? [AXUIElement] ?? []
        for child in children.prefix(16) where attribute(child, kAXRoleAttribute) as? String == kAXGroupRole {
            _ = attribute(child, kAXChildrenAttribute)
        }
        return true
    }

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
              let list = visibleWindows(), let rect = sharedBounds(in: list, id: id, pid: pid) else { return }
        let ax = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(ax, 0.15)
        guard let windows = attribute(ax, kAXWindowsAttribute) as? [AXUIElement] else { return }
        let matching = windows.filter { matches($0, rect: rect) }
        guard matching.count == 1 else { return }
        NSApp.yieldActivation(to: app)
        app.activate(options: [])
        AXUIElementPerformAction(matching[0], kAXRaiseAction as CFString)
    }

    // Keep the current Space's z-order separate from a direct window lookup.
    private func locate(_ list: [[String: Any]], allowOtherSpace: Bool) -> (CGRect, Bool)? {
        if let rect = sharedBounds(in: list, id: id, pid: pid) { return (rect, false) }
        guard allowOtherSpace, NSRunningApplication(processIdentifier: pid)?.isHidden == false,
              let exact = CGWindowListCopyWindowInfo(.optionIncludingWindow, id) as? [[String: Any]],
              let rect = sharedBounds(in: exact, id: id, pid: pid) else { return nil }
        return (rect, true)
    }

    // Chromium clips offscreen rows to one point at the viewport boundary.
    // Reveal the nearest clipped sibling without sending a global wheel event.
    private func scrollWebContent(_ hit: AXUIElement, in window: AXUIElement,
                                  at point: CGPoint, delta: Double) -> InputResult {
        guard delta != 0 else { return .unsupported }
        var child = hit
        let deadline = ProcessInfo.processInfo.systemUptime + 0.18
        for _ in 0..<48 {
            guard let parent = element(child, kAXParentAttribute), !CFEqual(parent, window),
                  ProcessInfo.processInfo.systemUptime < deadline else { break }
            defer { child = parent }
            guard let frame = frameOf(parent), frame.height > 80, frame.contains(point),
                  attribute(parent, "ChromeAXNodeId") != nil,
                  let rows = attribute(parent, kAXChildrenAttribute) as? [AXUIElement],
                  let index = rows.firstIndex(where: { CFEqual($0, child) }) else { continue }
            let step = delta > 0 ? 1 : -1
            for i in stride(from: index + step, to: step > 0 ? rows.count : -1, by: step).prefix(128) {
                guard ProcessInfo.processInfo.systemUptime < deadline else { return .unsupported }
                guard let box = frameOf(rows[i]), box.width > 1, box.height <= 1,
                      step > 0 ? box.minY >= frame.maxY - 2 : box.maxY <= frame.minY + 2,
                      belongsToWindow(rows[i], window) else { continue }
                return AXUIElementPerformAction(rows[i], "AXScrollToVisible" as CFString) == .success ? .delivered : .unsupported
            }
        }
        return .unsupported
    }

    private var attachmentFolders = Set<URL>()
    private var pasteRevision: Int?

    func clearAttachments() {
        if let pasteRevision, NSPasteboard.general.changeCount == pasteRevision {
            NSPasteboard.general.clearContents()
        }
        pasteRevision = nil
        for folder in attachmentFolders { try? FileManager.default.removeItem(at: folder) }
        attachmentFolders.removeAll()
    }

    var supportsAttachments: Bool {
        guard let bundle = NSRunningApplication(processIdentifier: pid)?.bundleIdentifier else { return false }
        return ["com.openai.chat", "com.openai.codex"].contains(bundle.lowercased())
    }

    private func attachmentButton(_ hit: AXUIElement) -> Bool {
        var node = hit
        for _ in 0..<5 {
            let role = attribute(node, kAXRoleAttribute) as? String ?? ""
            if [kAXButtonRole, kAXPopUpButtonRole, kAXMenuItemRole].contains(role) {
                for key in [kAXTitleAttribute, kAXDescriptionAttribute, kAXHelpAttribute] {
                    let label = (attribute(node, key) as? String ?? "").lowercased()
                        .trimmingCharacters(in: .whitespacesAndNewlines.union(CharacterSet(charactersIn: "….")))
                    if ["+", "添加文件", "文件和文件夹", "添加文件和文件夹", "添加照片和文件", "添加照片与文件",
                        "添加附件", "上传文件", "添加文件和工具", "add files", "files and folders",
                        "add files and folders", "add photos and files", "attach files", "add attachments",
                        "add files and tools", "upload file"].contains(label) { return true }
                }
            }
            guard let parent = element(node, kAXParentAttribute) else { break }
            node = parent
        }
        return false
    }

    // Only the native receiver can request this fixed action. Never accept a
    // path, key combination or destination from an input event.
    func pasteAttachment(name: String, content: String) -> Bool {
        guard attachmentFolders.count < 10, supportsAttachments, AXIsProcessTrusted(), !name.isEmpty, !name.hasPrefix("."),
              name.utf8.count <= 255, !name.contains("/"), !name.contains("\\"), !name.contains(":"),
              content.utf8.count <= 13981016, let bytes = Data(base64Encoded: content),
              (1...10485760).contains(bytes.count), let pinned else { return false }
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.12)
        func composer() -> AXUIElement? {
            guard NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
                  let list = visibleWindows(), let rect = sharedBounds(in: list, id: id, pid: pid),
                  let window = element(app, kAXFocusedWindowAttribute), CFEqual(window, pinned),
                  ordinaryWindow(window), matches(window, rect: rect),
                  let field = element(app, kAXFocusedUIElementAttribute), editable(field, in: window),
                  attribute(field, kAXSubroleAttribute) as? String != "AXSearchField",
                  let box = frameOf(field), topWindow(at: CGPoint(x: box.midX, y: box.midY), in: list) == id
            else { return nil }
            return field
        }
        guard let field = composer(), let down = CGEvent(keyboardEventSource: nil, virtualKey: 9, keyDown: true),
              let up = CGEvent(keyboardEventSource: nil, virtualKey: 9, keyDown: false) else { return false }
        let manager = FileManager.default
        let folder = manager.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let file = folder.appendingPathComponent(name)
        do {
            try manager.createDirectory(at: folder, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
            try bytes.write(to: file, options: .withoutOverwriting)
        } catch { try? manager.removeItem(at: folder); return false }
        attachmentFolders.insert(folder)
        DispatchQueue.main.asyncAfter(deadline: .now() + 300) { [weak self] in
            if self?.attachmentFolders.remove(folder) != nil { try? manager.removeItem(at: folder) }
        }
        guard let current = composer(), CFEqual(current, field) else { return false }
        let board = NSPasteboard.general
        board.clearContents()
        guard board.writeObjects([file as NSURL]) else { return false }
        let revision = board.changeCount
        pasteRevision = revision
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            if board.changeCount == revision { board.clearContents() }
        }
        guard let final = composer(), CFEqual(final, field), board.changeCount == revision else { return false }
        for key in [down, up] {
            key.flags = .maskCommand
            key.postToPid(pid)
        }
        return true
    }

    func apply(_ event: [String: Any], background: Bool = false, attachments: Bool = false) -> InputResult {
        if event["type"] as? String == "click" { clearEditor() }
        guard AXIsProcessTrusted() else { return .permission }
        let active = NSWorkspace.shared.frontmostApplication?.processIdentifier == pid
        guard active || background else { return .background }
        guard let type = event["type"] as? String else { return .unsupported }
        let keyboard = type == "text" || type == "key"
        if keyboard { resolveEditor() }
        if keyboard && !active && (!background || editor == nil) { return .background }
        guard let list = visibleWindows() else { return .unavailable }
        let direct = type == "text" || (type == "key" && event["key"] as? String == "Backspace")
        let submit = type == "key" && event["key"] as? String == "Enter" && event["submit"] as? Bool == true
        let crossSpace = background && (!keyboard || !active || direct || submit)
        guard let (rect, elsewhere) = locate(list, allowOtherSpace: crossSpace) else { return .window }
        guard abs(rect.width - size.width) < 2, abs(rect.height - size.height) < 2 else { return .resized }
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.12)
        if keyboard {
            // An approved pinned field can receive an AX edit even while a sibling
            // window of the same app is in front. Never send process keys here.
            if !active || (background && direct && pinned != nil) {
                return backgroundText(event, rect: rect)
            }
            // Keyboard input has no hit point, so require the front window too.
            let front = list.first { $0[kCGWindowOwnerPID as String] as? Int32 == pid &&
                $0[kCGWindowLayer as String] as? Int == 0 && ($0[kCGWindowAlpha as String] as? Double ?? 1) > 0 }
            let isFront = front?[kCGWindowNumber as String] as? UInt32 == id
            if background && submit && (!isFront || elsewhere) {
                return backgroundText(event, rect: rect)
            }
            guard isFront || (direct && pinned != nil) else { return .otherWindow }
            guard let focused = element(app, kAXFocusedWindowAttribute), matches(focused, rect: rect) else { return .focus }
            if !isFront {
                guard let pinned, CFEqual(pinned, focused) else { return .otherWindow }
                guard let field = element(app, kAXFocusedUIElementAttribute),
                      let editor, CFEqual(editor, field) else { return .field }
                return backgroundText(event, rect: rect)
            }
            guard ordinaryWindow(focused) else { return .dialog }
            guard let field = element(app, kAXFocusedUIElementAttribute),
                  let editor, CFEqual(editor, field), editable(field, in: focused) else { return .field }
            if type == "text", let text = event["text"] as? String {
                return insert(text, into: field)
            }
            guard type == "key", let key = event["key"] as? String,
                  let code = ["Enter": 36, "Backspace": 51, "Shift+Enter": 36, "Delete": 117, "ArrowLeft": 123, "ArrowRight": 124, "ArrowUp": 126, "ArrowDown": 125][key] else { return .unsupported }
            editRevision &+= 1
            recentCaret = nil
            for down in [true, false] {
                let keyEvent = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: down)
                keyEvent?.flags = key == "Shift+Enter" ? .maskShift : []
                keyEvent?.postToPid(pid)
            }
            return .delivered
        }
        guard let x = event["x"] as? Double, let y = event["y"] as? Double,
              let point = position(x, y, in: rect), point.y > rect.minY + 32 else { return .edge }
        let behind = elsewhere || !active || topWindow(at: point, in: list) != id
        guard !behind || background else { return .covered }
        if background && !elsewhere && pinned == nil && type == "click" { pinWindow() }
        if behind && type == "move" { return .delivered } // preview cursor only
        func unobstructed(_ windows: [[String: Any]]) -> Bool {
            if !behind { return topWindow(at: point, in: windows) == id }
            // An unrelated app may cover the shared window. A sheet or sibling
            // of the same process must never receive a click intended for it.
            let own = windows.filter { $0[kCGWindowOwnerPID as String] as? Int32 == pid }
            let top = topWindow(at: point, in: own)
            return elsewhere ? top == nil : top == id
        }
        guard unobstructed(list) else { return .covered }
        var target: AXUIElement?
        var owner: pid_t = 0
        let window: AXUIElement
        if elsewhere || (behind && pinned != nil) {
            guard let pinned else { return .notPinned }
            window = pinned
            guard matches(window, rect: rect), ordinaryWindow(window),
                  attribute(window, kAXMinimizedAttribute) as? Bool == false else { return .window }
            var node = window
            let deadline = ProcessInfo.processInfo.systemUptime + 0.18
            for _ in 0..<48 {
                guard ProcessInfo.processInfo.systemUptime < deadline else { return .noTarget }
                guard let children = attribute(node, kAXChildrenAttribute) as? [AXUIElement] else { break }
                var next: AXUIElement?
                for child in children.prefix(128) {
                    guard ProcessInfo.processInfo.systemUptime < deadline else { return .noTarget }
                    if frameOf(child)?.contains(point) == true { next = child; break }
                }
                guard let next else { break }
                node = next
                if attribute(node, kAXSubroleAttribute) as? String == kAXSecureTextFieldSubrole { return .field }
                if let role = attribute(node, kAXRoleAttribute) as? String,
                   [kAXButtonRole, kAXCheckBoxRole, kAXRadioButtonRole, kAXPopUpButtonRole, "AXLink"].contains(role) { break }
            }
            guard belongsToWindow(node, window) else { return .otherWindow }
            target = node
        } else {
            guard AXUIElementCopyElementAtPosition(behind ? app : AXUIElementCreateSystemWide(),
                      Float(point.x), Float(point.y), &target) == .success, let hit = target else { return .noTarget }
            let container = (attribute(hit, kAXRoleAttribute) as? String == kAXWindowRole)
                ? hit : (element(hit, kAXWindowAttribute) ?? element(hit, kAXTopLevelUIElementAttribute))
            guard let container, ordinaryWindow(container), belongsToWindow(hit, container) else { return .dialog }
            window = container
            if behind {
                guard matches(window, rect: rect),
                      let windows = attribute(app, kAXWindowsAttribute) as? [AXUIElement],
                      windows.filter({ matches($0, rect: rect) }).count == 1 else { return .otherWindow }
            }
        }
        guard let hit = target, AXUIElementGetPid(hit, &owner) == .success, owner == pid,
              attribute(hit, kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole else { return .noTarget }
        guard let current = visibleWindows() else { return .unavailable }
        guard (NSWorkspace.shared.frontmostApplication?.processIdentifier == pid) == active,
              let (latest, otherSpace) = locate(current, allowOtherSpace: crossSpace),
              latest == rect, otherSpace == elsewhere else { return .changed }
        guard unobstructed(current) else { return .covered }
        if type == "click" {
            if attachments && !behind && supportsAttachments && attachmentButton(hit) { return .picker }
            editor = editorAt(hit, window: window)
            if behind, let editor {
                if attribute(editor, "ChromeAXNodeId") != nil {
                    _ = AXUIElementPerformAction(editor, kAXPressAction as CFString)
                }
                return .delivered
            }
        }
        if type == "click", let role = attribute(hit, kAXRoleAttribute) as? String,
           ([kAXButtonRole, kAXCheckBoxRole, kAXRadioButtonRole].contains(role) || (behind && ["AXLink", kAXPopUpButtonRole].contains(role))) {
            // Do not retry a timed-out action as a second click.
            let result = AXUIElementPerformAction(hit, kAXPressAction as CFString)
            if result == .success { return .delivered }
            if result != .actionUnsupported { return .unsupported }
            if role == kAXPopUpButtonRole {
                return AXUIElementPerformAction(hit, kAXShowMenuAction as CFString) == .success ? .delivered : .unsupported
            }
        }
        if type == "wheel", let delta = event["delta"] as? Double, delta.isFinite {
            if behind {
                // Only move the selected control's own scroll bar in background.
                var node = hit
                for _ in 0..<48 {
                    if CFEqual(node, window) { break }
                    if let bar = element(node, kAXVerticalScrollBarAttribute),
                       belongsToWindow(bar, window),
                       let value = attribute(bar, kAXValueAttribute) as? Double,
                       attribute(bar, kAXRoleAttribute) as? String == kAXScrollBarRole {
                        let minValue = attribute(bar, kAXMinValueAttribute) as? Double ?? 0
                        let maxValue = attribute(bar, kAXMaxValueAttribute) as? Double ?? 1
                        guard maxValue > minValue, value >= minValue, value <= maxValue else { return .unsupported }
                        let step = max(-0.1, min(0.1, delta / 5000))
                        let next = max(minValue, min(maxValue, value + step * (maxValue - minValue)))
                        return AXUIElementSetAttributeValue(bar, kAXValueAttribute as CFString, NSNumber(value: next)) == .success ? .delivered : .unsupported
                    }
                    guard let parent = element(node, kAXParentAttribute) else { break }
                    node = parent
                }
                return scrollWebContent(hit, in: window, at: point, delta: delta)
            }
            guard let scroll = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1,
                                       wheel1: Int32(max(-1000, min(1000, -delta))), wheel2: 0, wheel3: 0) else { return .unsupported }
            scroll.location = point
            scroll.flags = []
            scroll.postToPid(pid)
            return .delivered
        }
        guard type == "move" || type == "click" else { return .unsupported }
        let kinds: [NSEvent.EventType] = type == "move" ? [.mouseMoved] : [.leftMouseDown, .leftMouseUp]
        let events = kinds.compactMap { windowMouse($0, id: id, rect: rect, point: point) }
        guard events.count == kinds.count else { return .unsupported }
        if type == "click", editor == nil {
            pendingHit = (window, point, rect, ProcessInfo.processInfo.systemUptime + 0.8)
        }
        for mouse in events { mouse.postToPid(pid) }
        return .delivered
    }
}
