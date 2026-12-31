import AppKit
import WebKit
import AVFoundation

// Return one RMS value per 10 ms. Only the three bundled tracks are readable.
final class ReferenceTrack: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let request = message.body as? [String:Any],
              let song = request["song"] as? String, let file = ["hotel":"hotel","canon":"film","merry":"merry"][song],
              let a = request["start"] as? Double, let duration = request["duration"] as? Double,
              a.isFinite, duration.isFinite, a >= 0, a < 420, duration > 0, duration <= 421,
              let url = Bundle.main.url(forResource:file, withExtension:"mp4", subdirectory:"site") else {
            replyHandler(nil,"无效的原声范围"); return
        }
        Task {
            do {
                let envelope = try await Self.read(url, a, duration)
                replyHandler(envelope,nil)
            } catch { replyHandler(nil,"无法解码原声") }
        }
    }
    static func read(_ url: URL, _ start: Double, _ duration: Double) async throws -> [Double] {
        let asset = AVURLAsset(url:url)
        guard let track = try await asset.loadTracks(withMediaType:.audio).first else { return [] }
        let reader = try AVAssetReader(asset:asset)
        let sink = AVAssetReaderTrackOutput(track:track,outputSettings:[
            AVFormatIDKey:kAudioFormatLinearPCM, AVSampleRateKey:16000, AVNumberOfChannelsKey:1,
            AVLinearPCMIsFloatKey:true, AVLinearPCMBitDepthKey:32, AVLinearPCMIsNonInterleaved:false
        ])
        guard reader.canAdd(sink) else { return [] }
        reader.add(sink)
        reader.timeRange = CMTimeRange(start:CMTime(seconds:start,preferredTimescale:16000),duration:CMTime(seconds:duration,preferredTimescale:16000))
        guard reader.startReading() else {return []}
        var bins = [Double](repeating:0,count:Int(ceil(duration*100)))
        while let sample = sink.copyNextSampleBuffer() {
            guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
            let off = Int(((CMSampleBufferGetPresentationTimeStamp(sample).seconds-start)*16000).rounded())
            let count = CMBlockBufferGetDataLength(block)/4
            var floats = [Float](repeating:0,count:count)
            guard count>0, CMBlockBufferCopyDataBytes(block,atOffset:0,dataLength:count*4,destination:&floats)==kCMBlockBufferNoErr else {continue}
            for (i,v) in floats.enumerated() where off+i>=0 && (off+i)/160<bins.count {
                bins[(off+i)/160] += Double(v*v)
            }
        }
        return bins.map{sqrt($0/160)}
    }
}

// The JS message may request a drag, but only for a real, still active mouse-down.
final class PracticeWindow: NSWindow {
    var headerPress: NSEvent?
    override func sendEvent(_ event: NSEvent) {
        if event.type == .leftMouseDown {
            let distance = frame.height - event.locationInWindow.y
            headerPress = (0...64).contains(distance) ? event : nil
        } else if event.type == .leftMouseUp {
            headerPress = nil
        }
        super.sendEvent(event)
    }

    // A full-width titlebar also draws the window's rounded top border.
    // Leave its geometry to AppKit and only align the three controls inside it.
    func centerTitleButtons() {
        guard !styleMask.contains(.fullScreen),
              let close = standardWindowButton(.closeButton) else { return }
        let center = close.convert(NSPoint(x:close.bounds.midX, y:close.bounds.midY), to:nil)
        let dx = 23 - center.x
        let dy = frame.height - 32 - center.y
        guard abs(dx) > 0.25 || abs(dy) > 0.25 else { return }
        for type in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] {
            guard let button = standardWindowButton(type), let host = button.superview else { continue }
            let target = button.frame.offsetBy(dx:dx, dy:host.isFlipped ? -dy : dy)
            // On systems with a compact titlebar keep the native hit area intact.
            if host.bounds.contains(target) { button.setFrameOrigin(target.origin) }
        }
    }
}

private let bootstrap = """
Object.defineProperty(window, 'nativeHeader', {value: true});
document.addEventListener('mousedown', e => {
  if (!e.isTrusted || e.button !== 0 || e.clientY > 64 || !e.target.closest('header')) return;
  if (e.target.closest('a,button,input,label,select,textarea,summary,[tabindex],[role=button],[role=slider],[contenteditable],[data-no-drag]')) return;
  e.preventDefault();
  window.webkit.messageHandlers.headerDrag.postMessage(1);
});
"""

private enum AppearanceMode: String {
    case system, light, dark

    static let key = "xianpai.appearance"

    static func load() -> AppearanceMode {
        let defaults = UserDefaults.standard
        if let name = defaults.string(forKey:key), let mode = AppearanceMode(rawValue:name) {
            return mode
        }
        let legacyKey = "xianpai.night"
        guard defaults.object(forKey:legacyKey) != nil else { return .light }
        let mode: AppearanceMode = defaults.bool(forKey:legacyKey) ? .dark : .light
        defaults.set(mode.rawValue, forKey:key)
        defaults.removeObject(forKey:legacyKey)
        return mode
    }
}

final class Player: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var window: PracticeWindow!
    private var web: WKWebView!
    private var awake: NSObjectProtocol?
    private func displayAwake(_ value: Bool) {
        if value && awake == nil {
            awake = ProcessInfo.processInfo.beginActivity(options: [.idleDisplaySleepDisabled], reason: "弦拍正在练习")
        } else if !value, let token = awake {
            ProcessInfo.processInfo.endActivity(token)
            awake = nil
        }
    }
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        guard frame.isMainFrame, webView.url?.standardizedFileURL.path == home.standardizedFileURL.path, webView.url?.isFileURL == true else { decisionHandler(.deny); return }
        decisionHandler(.prompt)
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard frame.isMainFrame, webView.url?.standardizedFileURL.path == home.standardizedFileURL.path, webView.url?.isFileURL == true else { completionHandler(nil);return }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for:window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }
    private var mode = AppearanceMode.load()
    private var systemDark = false
    private var appearanceObservation: NSKeyValueObservation?
    private var macOSDark: Bool {
        NSApp.effectiveAppearance.bestMatch(from:[.aqua, .darkAqua]) == .darkAqua
    }
    private var night: Bool { mode == .system ? systemDark : mode == .dark }
    private var appearanceScript: String {
        switch (mode,systemDark) {
        case (.light,false): return "window.nativeAppearance='light';window.nativeSystemDark=false;window.nativeNight=false"
        case (.light,true): return "window.nativeAppearance='light';window.nativeSystemDark=true;window.nativeNight=false"
        case (.dark,false): return "window.nativeAppearance='dark';window.nativeSystemDark=false;window.nativeNight=true"
        case (.dark,true): return "window.nativeAppearance='dark';window.nativeSystemDark=true;window.nativeNight=true"
        case (.system,true): return "window.nativeAppearance='system';window.nativeSystemDark=true;window.nativeNight=true"
        case (.system,false): return "window.nativeAppearance='system';window.nativeSystemDark=false;window.nativeNight=false"
        }
    }
    private let site = Bundle.main.resourceURL!.appendingPathComponent("site", isDirectory:true)
    private var home: URL { site.appendingPathComponent("index.html") }

    private func applyAppearance() {
        // Keep NSApp unpinned so effectiveAppearance tracks macOS even in a fixed mode.
        let appearance = mode == .system ? nil : NSAppearance(named:night ? .darkAqua : .aqua)
        let background = night ? NSColor(srgbRed:20/255.0, green:27/255.0, blue:39/255.0, alpha:1) : NSColor.white
        window.appearance = appearance
        window.backgroundColor = background
        web.appearance = appearance
        web.underPageBackgroundColor = background
    }

    private func publishAppearance() {
        web.callAsyncJavaScript("""
        const changed = window.nativeSystemDark !== dark;
        window.nativeAppearance = choice;
        window.nativeSystemDark = dark;
        window.nativeNight = night;
        if (changed) window.dispatchEvent(new Event('xianpai-system-appearance'));
        """, arguments:["dark":systemDark,"choice":mode.rawValue,"night":night],in:nil,in:.page,completionHandler:nil)
    }

    private func updateAppearance(mode newMode: AppearanceMode? = nil) {
        if let newMode {
            UserDefaults.standard.set(newMode.rawValue, forKey:AppearanceMode.key)
        }
        let dark = macOSDark
        let choice = newMode ?? mode
        guard choice != mode || dark != systemDark else { return }
        mode = choice
        systemDark = dark
        applyAppearance()
        installScripts(in:web.configuration.userContentController)
        publishAppearance()
        window.centerTitleButtons()
    }

    // Refresh document-start values for song changes and WebKit process recovery.
    private func installScripts(in controller: WKUserContentController) {
        controller.removeAllUserScripts()
        for source in [appearanceScript,bootstrap] {
            controller.addUserScript(WKUserScript(source:source, injectionTime:.atDocumentStart, forMainFrameOnly:true))
        }
        #if WEB_TEST
        if ProcessInfo.processInfo.environment["TEST_RESET"] == "1" {
            controller.addUserScript(WKUserScript(source:"for(const k of Object.keys(localStorage)) if(k.startsWith('xianpai.')) localStorage.removeItem(k);",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        let choices = ["canon":"localStorage.setItem('xianpai.lastSong','canon')","hotel":"localStorage.setItem('xianpai.lastSong','hotel')","merry":"localStorage.setItem('xianpai.lastSong','merry')"]
        if let id = ProcessInfo.processInfo.environment["TEST_SONG"], let code=choices[id],
           !["triple.js","switch.js"].contains(URL(fileURLWithPath:ProcessInfo.processInfo.environment["TEST_SCRIPT"] ?? "").lastPathComponent) {
            controller.addUserScript(WKUserScript(source:code, injectionTime:.atDocumentStart, forMainFrameOnly:true))
        }
        let logErrors = """
        window.__webErrors = [];
        window.addEventListener('error',e => __webErrors.push([e.message || '资源加载失败',e.filename || e.target?.src || '',e.lineno || ''].join(' ')),true);
        window.addEventListener('unhandledrejection',e => __webErrors.push(String(e.reason)));
        """
        controller.addUserScript(WKUserScript(source:logErrors, injectionTime:.atDocumentStart, forMainFrameOnly:true))
        #endif
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        systemDark = macOSDark
        installMenus()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        #if WEB_TEST
        if ProcessInfo.processInfo.environment["TEST_FRESH"] == "1" {
            configuration.websiteDataStore = .nonPersistent()
        }
        #endif
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.allowsAirPlayForMediaPlayback = false
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        configuration.preferences.isElementFullscreenEnabled = true
        if #available(macOS 14, *) { configuration.preferences.inactiveSchedulingPolicy = .none }
        installScripts(in:configuration.userContentController)
        configuration.userContentController.add(self, name:"headerDrag")
        configuration.userContentController.add(self, name:"appearance")
        configuration.userContentController.add(self, name:"nightMode")
        configuration.userContentController.add(self, name:"screenAwake")
        configuration.userContentController.addScriptMessageHandler(ReferenceTrack(), contentWorld:.page, name:"referenceWave")
        #if WEB_TEST
        configuration.userContentController.add(self, name:"simulateSystemDark")
        #endif
        let area = NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1440,height:900)
        var width = min(1440, area.width)
        var height = min(900, area.height)
        #if WEB_TEST
        let env = ProcessInfo.processInfo.environment
        width = Double(env["TEST_WIDTH"] ?? "") ?? 1440
        height = Double(env["TEST_HEIGHT"] ?? "") ?? 900
        #endif
        let rect = NSRect(x:round(area.midX-width/2), y:round(area.midY-height/2), width:width, height:height)
        window = PracticeWindow(contentRect:rect, styleMask:[.titled,.closable,.resizable,.miniaturizable,.fullSizeContentView], backing:.buffered, defer:false)
        window.title = "弦拍"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.titlebarSeparatorStyle = .none
        // Reserve a native, transparent toolbar tall enough for the 64 pt web header.
        window.toolbarStyle = .unified
        let header = NSToolbar(identifier:"PracticeHeader")
        header.showsBaselineSeparator = false
        header.allowsUserCustomization = false
        window.toolbar = header
        // AppKit can grow a titled window when attaching a toolbar.
        window.setFrame(rect, display:false)
        window.minSize = NSSize(width:980,height:680)
        window.collectionBehavior = [.fullScreenPrimary]
        window.isReleasedWhenClosed = false
        let content = window.contentView!
        web = WKWebView(frame:content.bounds, configuration:configuration)
        applyAppearance()
        appearanceObservation = NSApplication.shared.observe(\.effectiveAppearance, options:[.new]) { [weak self] _, _ in
            DispatchQueue.main.async { [weak self] in self?.updateAppearance() }
        }
        web.translatesAutoresizingMaskIntoConstraints = false
        web.allowsBackForwardNavigationGestures = false
        web.allowsMagnification = false
        web.navigationDelegate = self
        web.uiDelegate = self
        // Fill the entire window, including the transparent titlebar, even
        // when AppKit recalculates the layout during launch or a resize.
        content.addSubview(web)
        NSLayoutConstraint.activate([
            web.leadingAnchor.constraint(equalTo:content.leadingAnchor),
            web.trailingAnchor.constraint(equalTo:content.trailingAnchor),
            web.topAnchor.constraint(equalTo:content.topAnchor),
            web.bottomAnchor.constraint(equalTo:content.bottomAnchor)
        ])
        window.delegate = self
        #if WEB_TEST
        window.ignoresMouseEvents = true
        window.alphaValue = 0
        window.orderBack(nil)
        window.setFrame(rect, display:true)
        DispatchQueue.main.asyncAfter(deadline:.now()+75) { self.fail("测试超时") }
        #else
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        NSApp.activate(ignoringOtherApps:true)
        #endif
        window.centerTitleButtons()
        DispatchQueue.main.async { self.window.centerTitleButtons() }

        // Restrict external subresource requests as well as top-level navigation.
        let rules = #"[{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^ftp://"},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier:"AppOffline", encodedContentRuleList:rules) { [weak self] list,error in
            guard let self else { return }
            guard let list else { self.fail(error?.localizedDescription ?? "无法应用离线规则"); return }
            self.web.configuration.userContentController.add(list)
            self.web.loadFileURL(self.home, allowingReadAccessTo:self.site)
        }
    }
    func windowDidResize(_ notification: Notification) { window.centerTitleButtons() }
    func windowDidBecomeKey(_ notification: Notification) { window.centerTitleButtons() }
    func windowDidEndLiveResize(_ notification: Notification) { window.centerTitleButtons() }
    func windowDidExitFullScreen(_ notification: Notification) { window.centerTitleButtons() }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        if message.name == "screenAwake" { displayAwake(message.body as? Bool == true); return }
        if message.name == "appearance" {
            guard let name = message.body as? String, let choice = AppearanceMode(rawValue:name) else { return }
            updateAppearance(mode:choice)
            return
        }
        #if WEB_TEST
        if message.name == "simulateSystemDark" {
            guard let value = message.body as? NSNumber, CFGetTypeID(value) == CFBooleanGetTypeID() else { return }
            NSApp.appearance = NSAppearance(named:value.boolValue ? .darkAqua : .aqua)
            return
        }
        #endif
        if message.name == "nightMode" {
            guard let value = message.body as? NSNumber, CFGetTypeID(value) == CFBooleanGetTypeID() else { return }
            updateAppearance(mode:value.boolValue ? .dark : .light)
            return
        }
        guard message.name == "headerDrag",
              let event = window.headerPress, NSEvent.pressedMouseButtons & 1 != 0 else { return }
        window.headerPress = nil
        if event.clickCount == 2 { window.performZoom(nil) }
        else if !window.styleMask.contains(.fullScreen) { window.performDrag(with:event) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard navigationAction.targetFrame?.isMainFrame == true, let url = navigationAction.request.url,
              url.isFileURL, url.standardizedFileURL.path == home.standardizedFileURL.path else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        displayAwake(false)
        // A system change can race a new document after its start scripts were selected.
        publishAppearance()
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        displayAwake(false)
        webView.loadFileURL(home, allowingReadAccessTo:site)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }
    func fail(_ message:String) {
        #if WEB_TEST
        FileHandle.standardError.write(Data((message+"\n").utf8))
        exit(1)
        #else
        let alert = NSAlert()
        alert.messageText = "未能打开本地曲谱"
        alert.informativeText = message
        alert.addButton(withTitle:"重试")
        alert.addButton(withTitle:"退出")
        if alert.runModal() == .alertFirstButtonReturn { web.loadFileURL(home, allowingReadAccessTo:site) }
        else { NSApp.terminate(nil) }
        #endif
    }

    @objc private func historyAction(_ item: NSMenuItem) {
        web.callAsyncJavaScript("""
        if (document.activeElement.matches('textarea,input:not([type=range]),[contenteditable]'))
          document.execCommand(redo ? 'redo' : 'undo');
        else window.dispatchEvent(new CustomEvent('practice-history',{detail:redo}));
        """,arguments:["redo":item.tag == 1],in:nil,in:.page,completionHandler:nil)
    }
    private func installMenus() {
        let main = NSMenu()
        func menu(_ name:String) -> NSMenu {
            let item = main.addItem(withTitle:name, action:nil, keyEquivalent:"")
            let m = NSMenu(title:name)
            item.submenu = m
            return m
        }
        let app = menu("弦拍")
        app.addItem(withTitle:"关于弦拍", action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent:"")
        app.addItem(.separator())
        app.addItem(withTitle:"隐藏弦拍", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        app.addItem(withTitle:"隐藏其他", action:#selector(NSApplication.hideOtherApplications(_:)), keyEquivalent:"h").keyEquivalentModifierMask = [.command,.option]
        app.addItem(withTitle:"显示全部", action:#selector(NSApplication.unhideAllApplications(_:)), keyEquivalent:"")
        app.addItem(.separator())
        app.addItem(withTitle:"退出弦拍", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        let edit = menu("编辑")
        edit.addItem(withTitle:"撤销", action:#selector(historyAction(_:)), keyEquivalent:"z").target = self
        let redo = edit.addItem(withTitle:"重做", action:#selector(historyAction(_:)), keyEquivalent:"z")
        redo.target = self; redo.tag = 1; redo.keyEquivalentModifierMask = [.shift,.command]
        edit.addItem(.separator())
        edit.addItem(withTitle:"剪切", action:#selector(NSText.cut(_:)), keyEquivalent:"x")
        edit.addItem(withTitle:"复制", action:#selector(NSText.copy(_:)), keyEquivalent:"c")
        edit.addItem(withTitle:"粘贴", action:#selector(NSText.paste(_:)), keyEquivalent:"v")
        edit.addItem(withTitle:"全选", action:#selector(NSText.selectAll(_:)), keyEquivalent:"a")
        let view = menu("显示")
        view.addItem(withTitle:"进入全屏幕", action:#selector(NSWindow.toggleFullScreen(_:)), keyEquivalent:"f").keyEquivalentModifierMask = [.command,.control]
        let windows = menu("窗口")
        windows.addItem(withTitle:"最小化", action:#selector(NSWindow.performMiniaturize(_:)), keyEquivalent:"m")
        windows.addItem(withTitle:"缩放", action:#selector(NSWindow.performZoom(_:)), keyEquivalent:"")
        windows.addItem(withTitle:"关闭", action:#selector(NSWindow.performClose(_:)), keyEquivalent:"w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = main
    }
    #if WEB_TEST
    // WebKit snapshots omit the window decorations. Check the actual window too.
    private func verifyTitlebar() {
        guard let root = window.contentView?.superview else { fail("窗口缺少内容视图"); return }
        guard web.frame.equalTo(window.contentView!.bounds) else {
            fail("网页未贴合窗口 \(web.frame) / \(window.contentView!.bounds)"); return
        }
        for type in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] {
            guard let button = window.standardWindowButton(type) else { fail("缺少系统按钮"); return }
            var group: NSView = button
            while let parent = group.superview, parent !== root { group = parent }
            let top = window.frame.height - group.convert(group.bounds, to:nil).maxY
            guard abs(top) < 0.5 else { fail("标题栏顶部偏移 \(top) pt"); return }
            let frame = button.convert(button.bounds, to:nil)
            for y in [frame.midY - 4, frame.midY, frame.midY + 4] {
                let point = NSPoint(x:frame.midX,y:y)
                guard let hit = root.hitTest(point), hit === button || hit.isDescendant(of:button) else {
                    fail("系统按钮点击范围错位 \(type.rawValue)"); return
                }
            }
            print("button \(type.rawValue) at x=\(frame.midX), y=\(window.frame.height-frame.midY), top=\(top)")
        }
        for x in [230.0,window.frame.width-40] {
            let point = NSPoint(x:x, y:window.frame.height-32)
            guard let hit = root.hitTest(point), hit === web || hit.isDescendant(of:web) else {
                fail("标题栏遮挡网页按钮"); return
            }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let env = ProcessInfo.processInfo.environment
        let folder = URL(fileURLWithPath:#filePath).deletingLastPathComponent().appendingPathComponent("test").resolvingSymlinksInPath()
        let allowed = ["smoke.js","storage.js","system.js","study.js","switch.js","theme.js","triple.js","verify.js","canon-review.js","chords.js","grip-board.js","hands.js","hotel-positions.js","hotel-review.js","hotel-tone.js","loop-resize.js","merry-functions.js","merry-positions.js","positions.js","rehearsal.js","lessons.js","practice.js","resume.js","visual.js","workbench.js","training.js","takes.js","import.js","feedback.js"]
        guard let script = env["TEST_SCRIPT"], allowed.contains(URL(fileURLWithPath:script).lastPathComponent),
              let source = try? String(contentsOf:folder.appendingPathComponent(URL(fileURLWithPath:script).lastPathComponent), encoding:.utf8) else { fail("找不到测试程序"); return }
        DispatchQueue.main.asyncAfter(deadline:.now()+0.35) {
            self.verifyTitlebar()
            let w = self.window!
            if env["DBG"] == "1" {
                for x in [23,46,69,210,1350] {
                    for y in [10,32,40] {
                        let p = NSPoint(x:Double(x),y:w.frame.height-Double(y))
                        let hit = w.contentView!.superview!.hitTest(p)
                        print("hit",x,y,hit.map{ String(describing:type(of:$0)) } ?? "-")
                    }
                }
            }
            var testArgs: [String:Any] = [:]
            if script == "import.js", let path = env["TEST_GP"], path.hasSuffix(".gp"),
               let data = try? Data(contentsOf:URL(fileURLWithPath:path)), data.count < 16000000 {
                testArgs["gpData"] = data.base64EncodedString()
                if let movie = Bundle.main.url(forResource:"merry", withExtension:"mp4", subdirectory:"site"),
                   let bytes = try? Data(contentsOf:movie) { testArgs["videoData"] = bytes.base64EncodedString() }
            }
            if script == "feedback.js", env["TEST_SOURCE"] == "1",
               let key = env["TEST_SONG"], let file = ["merry":"merry","canon":"film","hotel":"hotel"][key],
               let movie = Bundle.main.url(forResource:file, withExtension:"mp4", subdirectory:"site"),
               let bytes = try? Data(contentsOf:movie) { testArgs["originalData"] = bytes.base64EncodedString() }
            webView.callAsyncJavaScript(source, arguments:testArgs, in:nil, in:.page) { result in
                self.verifyTitlebar()
                switch result {
                case .failure(let error): self.fail("\(error as NSError)")
                case .success(let value):
                    if let next = value as? String, ["switch:canon","switch:hotel","switch:merry"].contains(next) {
                        let id = String(next.dropFirst(7))
                        print("switching to",id)
                        webView.callAsyncJavaScript("document.getElementById('library').click();document.getElementById('play-'+song).click()",arguments:["song":id],in:nil,in:.page,completionHandler:nil)
                        return
                    }
                    print(value)
                    guard let path = env["TEST_SNAPSHOT"] else { exit(0) }
                    let config = WKSnapshotConfiguration()
                    config.snapshotWidth = NSNumber(value:Double(webView.bounds.width))
                    webView.takeSnapshot(with:config) { image, error in
                        guard let bitmap = image?.tiffRepresentation,
                              let png = NSBitmapImageRep(data:bitmap)?.representation(using:.png, properties:[:]) else {
                            self.fail(error?.localizedDescription ?? "截图失败"); return
                        }
                        do { try png.write(to: URL(fileURLWithPath:path)); exit(0) }
                        catch { self.fail(error.localizedDescription) }
                    }
                }
            }
        }
    }
    #endif
}
let application = NSApplication.shared
let player = Player()
application.delegate = player
#if WEB_TEST
application.setActivationPolicy(.prohibited)
#else
application.setActivationPolicy(.regular)
#endif
application.run()
