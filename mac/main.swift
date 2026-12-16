import AppKit
import WebKit
import ScreenCaptureKit

let site = "smallmagellaniccloud.cyou"
let world = WKContentWorld.world(name: "SMCShare")

final class Host: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler, SCContentSharingPickerObserver, NSWindowDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 680, height: 520),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    let status = NSTextField(labelWithString: "正在连接私人空间…")
    let preview = NSImageView()
    let bar = NSStackView()
    let picker = SCContentSharingPicker.shared
    let menu = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    var web: WKWebView!
    var capture: Capture?
    var destination: WindowInput?
    var invitation = "", pending = "", approved = ""
    var session = UUID()
    var preparing = false
    var started = false
    var expires = Date.distantPast
    var clipboard = -1
    var picking = false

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
        web = WKWebView(frame: .zero, configuration: config)
        web.configuration.preferences.inactiveSchedulingPolicy = .none
        web.navigationDelegate = self
        preview.imageScaling = .scaleProportionallyUpOrDown
        preview.wantsLayer = true
        preview.layer?.backgroundColor = NSColor.black.cgColor
        status.font = .systemFont(ofSize: 16, weight: .medium)
        status.lineBreakMode = .byTruncatingTail
        bar.spacing = 10
        for view in [web!, preview, status, bar] as [NSView] {
            content.addSubview(view)
            view.translatesAutoresizingMaskIntoConstraints = false
        }
        for panel in [web!, preview] as [NSView] {
            NSLayoutConstraint.activate([
                panel.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 16),
                panel.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -16),
                panel.topAnchor.constraint(equalTo: content.topAnchor, constant: 48),
                panel.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -64)
            ])
        }
        NSLayoutConstraint.activate([
            status.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 20),
            status.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -20),
            status.topAnchor.constraint(equalTo: content.topAnchor, constant: 14),
            bar.centerXAnchor.constraint(equalTo: content.centerXAnchor),
            bar.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -17)
        ])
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
        web.isHidden = true
        preview.isHidden = false
        menu.button?.title = "■ 停止共享"
        status.stringValue = "正在准备本地预览…"
        buttons([("停止共享", #selector(stop))])
        let source = Capture()
        capture = source
        source.ended = { [weak self] in if self?.session == epoch { self?.finish("窗口共享已结束") } }
        source.send = { [weak self] data, done in
            guard let self, self.session == epoch else { return done() }
            self.preview.image = NSImage(data: data)
            self.web.callAsyncJavaScript("await macRoom.draw(image)", arguments: ["image": data.base64EncodedString()], in: nil, in: world) { result in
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
            pending = mode == "pending" ? request : ""
            if approved != request { approved = "" }
            if !pending.isEmpty {
                status.stringValue = "访客申请加入 · 允许操作会开放当前窗口的点击和文字输入"
                buttons([("仅观看", #selector(watch)), ("允许操作", #selector(allow)), ("拒绝", #selector(deny)), ("停止共享", #selector(stop))])
                NSApp.requestUserAttention(.informationalRequest)
                window.makeKeyAndOrderFront(nil)
            } else {
                status.stringValue = mode == "idle" ? "等待访客 · 复制邀请发给朋友" :
                    approved.isEmpty ? "共享中 · 仅观看" : "已授权 · 请将共享窗口置于前台，切换窗口暂停操作"
                buttons([("复制邀请", #selector(copyInvite)), ("停止共享", #selector(stop))])
            }
        case "input":
            guard !approved.isEmpty, approved == request, Date() < expires,
                  let event = body["event"] as? [String: Any] else { return }
            let applied = destination?.apply(event) == true
            status.stringValue = applied ? "共享中 · 已允许操作" : "操作未执行 · 检查窗口焦点、尺寸和辅助功能权限"
        case "online": break
        case "reconnecting": approved = ""; finish("网络中断，已停止共享")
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
    @objc func allow() {
        guard AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary) else {
            status.stringValue = "请在系统设置 → 隐私与安全性 → 辅助功能中授权，再点允许操作"
            return
        }
        decide("interact")
    }
    @objc func watch() { decide("approve") }
    @objc func deny() { decide("deny") }
    func decide(_ type: String) {
        guard !pending.isEmpty else { return }
        let request = pending
        pending = ""
        approved = type == "interact" ? request : ""
        buttons([("停止共享", #selector(stop))])
        invoke("await macRoom.decide(type, request)", ["type": type, "request": request])
    }
    @objc func menuAction() {
        if capture != nil { stop() } else { NSApp.activate(ignoringOtherApps: true); window.makeKeyAndOrderFront(nil) }
    }
    @objc func stop() { finish("共享已停止") }
    func finish(_ text: String) {
        session = UUID()
        approved = ""; pending = ""; invitation = ""
        picking = false; started = false
        capture?.stop()
        capture = nil
        destination = nil
        picker.isActive = false
        if clipboard == NSPasteboard.general.changeCount { NSPasteboard.general.clearContents() }
        clipboard = -1
        web.isHidden = false
        web.evaluateJavaScript("void globalThis.macRoom?.stop()", in: nil, in: world, completionHandler: nil)
        preview.image = nil
        preview.isHidden = true
        menu.button?.title = "SMC"
        status.stringValue = text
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
