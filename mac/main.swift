import AppKit
import WebKit
import ScreenCaptureKit

let site = "smallmagellaniccloud.cyou"
let world = WKContentWorld.world(name: "SMCShare")

final class Host: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler, SCContentSharingPickerObserver, NSWindowDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 680, height: 520),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    let status = NSTextField(labelWithString: "正在连接私人空间…")
    let preview = SharePreview()
    let bar = NSStackView()
    let picker = SCContentSharingPicker.shared
    let menu = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    var web: WKWebView!
    var capture: Capture?
    var destination: WindowInput?
    private var attachmentsAllowed = false
    private var backgroundAllowed = false
    var invitation = "", pending = "", approved = ""
    var session = UUID()
    var preparing = false
    var started = false
    var expires = Date.distantPast
    var clipboard = -1
    var picking = false
    var lastMove = 0.0
    var lastPreview = 0.0
    var feedbackUntil = 0.0
    var actionRevision = 0
    var clickRevision = 0
    var activity: NSObjectProtocol?
    var reconnecting = false
    var lastClick: String?
    var lastAction = "尚未收到点击或键盘操作"
    var video = "等待视频连接"
    var permissionTimer: Timer?

    func applicationDidFinishLaunching(_ note: Notification) {
        window.title = "Small Magellanic Cloud · 窗口共享"
        window.appearance = NSAppearance(named: .darkAqua)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.minSize = NSSize(width: 610, height: 390)
        window.backgroundColor = NSColor(srgbRed: 0.043, green: 0.063, blue: 0.078, alpha: 1)
        let content = window.contentView!
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, contentWorld: world, name: "room")
        config.preferences.inactiveSchedulingPolicy = .none
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        preview.install(in: content, web: web, status: status, bar: bar)
        let main = NSMenu()
        let appMenu = NSMenu()
        main.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = appMenu
        appMenu.addItem(withTitle: "退出共享", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu(title: "编辑")
        main.addItem(withTitle: "", action: nil, keyEquivalent: "").submenu = edit
        edit.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        NSApp.mainMenu = main
        menu.button?.target = self
        menu.button?.action = #selector(menuAction)
        picker.add(self)
        var options = SCContentSharingPickerConfiguration()
        options.allowedPickerModes = [.singleWindow]
        options.allowsChangingSelectedContent = false
        options.excludedBundleIDs = [Bundle.main.bundleIdentifier!]
        picker.defaultConfiguration = options
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        load()
    }

    func buttons(_ items: [(String, Selector)]) {
        for view in bar.arrangedSubviews { bar.removeArrangedSubview(view); view.removeFromSuperview() }
        for (text, action) in items {
            let button = NSButton(title: text, target: self, action: action)
            button.bezelStyle = .rounded
            button.controlSize = .large
            bar.addArrangedSubview(button)
        }
    }
    func load() {
        menu.button?.title = "SMC"
        preview.isHidden = true
        buttons([("重新连接", #selector(reload))])
        web.load(URLRequest(url: URL(string: "https://" + site + "/private/")!))
    }
    @objc func reload() { load() }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        decisionHandler(capture == nil && url?.scheme == "https" && url?.host == site && url?.port == nil && ["/private", "/private/"].contains(url?.path ?? "") ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        status.stringValue = "登录私人空间后选择一个窗口 · 邀请有效期 60 分钟"
        buttons([("选择窗口", #selector(choose))])
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        status.stringValue = "无法加载私人空间，请检查网络后重新连接"
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { finish("连接已结束") }

    @objc func choose() {
        guard !preparing, capture == nil else { return }
        preparing = true
        web.callAsyncJavaScript("return (await (await fetch('/api/private/status',{cache:'no-store'})).json()).authenticated", arguments: [:], in: nil, in: world) { result in
            self.preparing = false
            guard (try? result.get() as? Bool) == true else {
                self.status.stringValue = "请先登录私人空间，再选择窗口"
                return
            }
            self.picking = true
            self.picker.isActive = true
            self.picker.present(using: .window)
        }
    }
    func contentSharingPicker(_ picker: SCContentSharingPicker, didCancelFor stream: SCStream?) {
        DispatchQueue.main.async { self.picking = false; if self.capture == nil { picker.isActive = false } }
    }
    func contentSharingPickerStartDidFailWithError(_ error: Error) {
        DispatchQueue.main.async { self.finish("无法打开选择器，请检查系统权限") }
    }
    func contentSharingPicker(_ picker: SCContentSharingPicker, didUpdateWith filter: SCContentFilter, for stream: SCStream?) {
        DispatchQueue.main.async {
            guard self.picking, self.capture == nil, stream == nil, filter.style == .window,
                  filter.includedWindows.count == 1, let selected = filter.includedWindows.first,
                  let target = WindowInput(selected) else { return self.finish("请重新选择一个普通窗口") }
            self.picking = false
            self.begin(filter, target)
        }
    }

    func begin(_ filter: SCContentFilter, _ target: WindowInput) {
        let epoch = UUID()
        session = epoch
        destination = target
        target.pinWindow()
        // Keep the WebKit compositor active underneath the opaque preview.
        window.makeFirstResponder(nil)
        web.isHidden = false
        preview.isHidden = false
        menu.button?.title = "■ 停止共享"
        status.stringValue = "正在准备本地预览…"
        buttons([("停止共享", #selector(stop))])
        let source = Capture()
        capture = source
        activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "实时窗口共享")
        status.toolTip = nil
        reconnecting = false
        lastClick = nil
        lastAction = "尚未收到点击或键盘操作"
        video = "等待视频连接"
        source.ended = { [weak self] in if self?.session == epoch { self?.finish("窗口共享已结束") } }
        source.send = { [weak self] data, encoded, done in
            guard let self, self.session == epoch else { return done() }
            let now = ProcessInfo.processInfo.systemUptime
            if !self.started || now - self.lastPreview >= 0.1 {
                self.lastPreview = now
                self.preview.image = NSImage(data: data)
            }
            self.web.callAsyncJavaScript("await macRoom.draw(image)", arguments: ["image": encoded], in: nil, in: world) { result in
                done()
                guard self.session == epoch else { return }
                if case .failure = result { return self.finish("画面转换失败") }
                if !self.started {
                    self.started = true
                    self.expires = Date().addingTimeInterval(3600)
                    DispatchQueue.main.asyncAfter(deadline: .now() + 3600) {
                        if self.session == epoch { self.finish("邀请已到期") }
                    }
                    self.invoke("await macRoom.start()")
                }
            }
        }
        Task { @MainActor in
            do {
                let script = try String(contentsOf: Bundle.main.url(forResource: "Host", withExtension: "js")!, encoding: .utf8)
                try await withCheckedThrowingContinuation { (ready: CheckedContinuation<Void, Error>) in
                    web.callAsyncJavaScript(script, arguments: ["epoch": epoch.uuidString], in: nil, in: world) { result in
                        ready.resume(with: result.map { _ in () })
                    }
                }
                guard session == epoch else { return }
                try await source.begin(filter)
                if session != epoch { source.stop() }
            } catch {
                if session == epoch { finish("启动失败，请检查录屏权限和网络") }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 25) {
            if self.session == epoch && self.invitation.isEmpty { self.finish("未收到画面或房间创建超时") }
        }
    }

    func invoke(_ code: String, _ args: [String: Any] = [:]) {
        let epoch = session
        web.callAsyncJavaScript(code, arguments: args, in: nil, in: world) { result in
            if self.session == epoch, case .failure = result { self.finish("连接失败，请重新登录或检查网络") }
        }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard capture != nil, message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == site,
              let body = message.body as? [String: Any], body["epoch"] as? String == session.uuidString, let state = body["state"] as? String else { return }
        let request = body["request"] as? String ?? ""
        switch state {
        case "room":
            invitation = body["invite"] as? String ?? ""
            let mode = body["status"] as? String
            if pending != request || mode != "pending" { permissionTimer?.invalidate() }
            pending = mode == "pending" ? request : ""
            if approved != request || mode == "idle" { destination?.clearEditor(); destination?.clearAttachments(); attachmentsAllowed = false; backgroundAllowed = false; approved = ""; preview.setPointer(nil) }
            if mode == "idle" {
                menu.button?.title = "■ 停止共享"
                menu.button?.toolTip = nil
            }
            if !pending.isEmpty {
                status.stringValue = "访客申请加入 · 后台模式允许点击、滚动和向选中的普通输入框写入文字"
                var options = [("仅观看", #selector(watch)), ("前台操作", #selector(allow)), ("允许后台操作", #selector(allowBackground)), ("拒绝", #selector(deny)), ("停止共享", #selector(stop))]
                if destination?.supportsAttachments == true {
                    status.stringValue = "前台＋附件将允许访客粘贴文件，并覆盖本机剪贴板"
                    options.insert(("前台＋附件", #selector(allowFiles)), at: 2)
                }
                buttons(options)
                NSApp.requestUserAttention(.informationalRequest)
                window.makeKeyAndOrderFront(nil)
            } else {
                status.stringValue = mode == "idle" ? (lastClick.map { "访客已离开 · " + $0 } ?? "等待访客 · 复制邀请发给朋友") :
                    approved.isEmpty ? "共享中 · 仅观看" : (backgroundAllowed ? "已授权 · 后台可点击、滚动和输入文字，手机发送需识别发送按钮" : "已授权 · 切换应用暂停操作")
                buttons([("复制邀请", #selector(copyInvite)), ("停止共享", #selector(stop))])
            }
        case "attachment":
            guard attachmentsAllowed, !approved.isEmpty, approved == request,
                  let name = body["name"] as? String, let content = body["content"] as? String else { return }
            let ok = !reconnecting && Date() < expires && destination?.pasteAttachment(name: name, content: content) == true
            lastAction = ok ? "已请求粘贴 · 请核对附件" : "附件暂停 · 请先点前台共享窗口的输入框"
            status.stringValue = lastAction
            invoke("macRoom.attachment(request, ok)", ["request": request, "ok": ok])
        case "input":
            guard !reconnecting, !approved.isEmpty, approved == request, Date() < expires,
                  let event = body["event"] as? [String: Any] else { return }
            let now = ProcessInfo.processInfo.systemUptime
            let moving = event["type"] as? String == "move"
            if moving {
                guard now - lastMove >= 0.024 else { return }
                lastMove = now
            }
            let click = event["type"] as? String == "click"
            let point = (event["x"] as? Double).flatMap { x in
                (event["y"] as? Double).map { CGPoint(x: x, y: $0) }
            }
            if let point { preview.setPointer(point) }
            let result = destination?.apply(event, background: backgroundAllowed, attachments: attachmentsAllowed) ?? .window
            if !moving { actionRevision &+= 1 }
            if click { clickRevision &+= 1 }
            if click, let clickID = event["clickId"] as? Int {
                let epoch = session, revision = clickRevision, action = actionRevision
                @MainActor func checkFocus(_ retry: Bool) {
                    guard session == epoch, approved == request, clickRevision == revision, !reconnecting else { return }
                    let editable = result == .delivered && destination?.acceptsTyping(background: backgroundAllowed) == true
                    if retry && !editable && result == .delivered {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { checkFocus(false) }
                        return
                    }
                    if actionRevision == action && result == .delivered {
                        lastAction = editable ? "点击 · 已识别输入框" : "点击 · 未识别到可编辑输入框"
                        lastClick = lastAction
                        status.stringValue = lastAction
                    }
                    invoke("macRoom.focus(request, clickID, editable, picker)", ["picker": result == .picker, "request": request, "clickID": clickID, "editable": editable])
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { checkFocus(true) }
            }
            if click, let point { preview.setPointer(point, click: result == .delivered || result == .picker) }
            if !moving {
                feedbackUntil = now + 5
                lastAction = (event["type"] as? String == "click" ? "点击" : "输入") + " · " + result.rawValue
                if click || event["type"] as? String == "text" || event["type"] as? String == "key" { lastClick = lastAction }
                menu.button?.title = result == .delivered || result == .picker ? "■ 停止共享" : "操作暂停 · ■ 停止共享"
                menu.button?.toolTip = lastAction
            }
            if !moving {
                status.stringValue = lastAction
            } else if now >= feedbackUntil {
                status.stringValue = result == .delivered ? (lastClick ?? "共享中 · 允许操作") : result.rawValue
            }
        case "video":
            guard let info = body["info"] as? String else { return }
            video = info
            window.title = "SMC Share · " + info
        case "online":
            if reconnecting {
                reconnecting = false
                status.stringValue = approved.isEmpty ? "网络已恢复" : (backgroundAllowed ? "网络已恢复 · 后台操作已开启" : "网络已恢复 · 请保持共享窗口在前台")
            }
        case "reconnecting":
            preview.setPointer(nil)
            reconnecting = true
            status.stringValue = "正在重连 · 操作已暂停"
        case "restart", "offline": finish("网络中断")
        default: finish("房间已关闭")
        }
    }
    @objc func copyInvite() {
        guard !invitation.isEmpty else { return }
        let board = NSPasteboard.general
        board.clearContents()
        board.setString(invitation, forType: .string)
        clipboard = board.changeCount
        status.stringValue = "已复制邀请 · 仅发给可信访客"
    }
    @objc func allow() { authorize(background: false) }
    @objc func allowBackground() { authorize(background: true) }
    @objc func allowFiles() { authorize(background: false, files: true) }
    private func authorize(background: Bool, files: Bool = false) {
        guard !pending.isEmpty, !reconnecting else { return }
        permissionTimer?.invalidate()
        guard AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary) else {
            status.stringValue = "请在设备控制和数据访问中授权当前版本 · 已开启时请移除旧条目再添加"
            permissionTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] timer in
                guard let self, !self.pending.isEmpty else { timer.invalidate(); return }
                if AXIsProcessTrusted() {
                    timer.invalidate()
                    self.status.stringValue = "权限已生效 · 请重新选择操作方式"
                }
            }
            return
        }
        lastClick = nil
        lastAction = "尚未收到点击或键盘操作"
        if files && destination?.pinWindow() != true {
            status.stringValue = "无法锁定共享窗口，请回到原桌面再授权"
            return
        }
        attachmentsAllowed = files
        backgroundAllowed = background
        if background { destination?.pinWindow() }
        decide("interact")
        if !background { destination?.bringForward() }
    }
    @objc func watch() { decide("approve") }
    @objc func deny() { decide("deny") }
    func decide(_ type: String) {
        guard !pending.isEmpty else { return }
        permissionTimer?.invalidate()
        let request = pending
        pending = ""
        approved = type == "interact" ? request : ""
        buttons([("停止共享", #selector(stop))])
        invoke("await macRoom.decide(type, request, files)", ["files": attachmentsAllowed, "type": type, "request": request])
    }
    @objc func menuAction() {
        if capture != nil { stop() } else { NSApp.activate(ignoringOtherApps: true); window.makeKeyAndOrderFront(nil) }
    }
    @objc func stop() { finish("共享已停止") }
    func finish(_ text: String) {
        permissionTimer?.invalidate()
        if let activity { ProcessInfo.processInfo.endActivity(activity); self.activity = nil }
        let summary = started ? " · " + video + " · " + (lastClick ?? lastAction) : ""
        session = UUID()
        attachmentsAllowed = false
        backgroundAllowed = false
        approved = ""; pending = ""; invitation = ""
        picking = false; started = false
        capture?.stop()
        capture = nil
        destination?.clearAttachments()
        destination = nil
        picker.isActive = false
        if clipboard == NSPasteboard.general.changeCount { NSPasteboard.general.clearContents() }
        clipboard = -1
        web.isHidden = false
        web.evaluateJavaScript("void globalThis.macRoom?.stop()", in: nil, in: world, completionHandler: nil)
        window.title = "Small Magellanic Cloud · 窗口共享"
        preview.setPointer(nil)
        preview.image = nil
        preview.isHidden = true
        menu.button?.title = "SMC"
        menu.button?.toolTip = nil
        status.stringValue = text + summary
        status.toolTip = text + summary
        buttons([("选择窗口", #selector(choose)), ("重新连接", #selector(reload))])
    }
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
    func applicationWillTerminate(_ notification: Notification) { finish("退出") }
}
let app = NSApplication.shared
let host = Host()
app.delegate = host
app.setActivationPolicy(.regular)
app.run()
