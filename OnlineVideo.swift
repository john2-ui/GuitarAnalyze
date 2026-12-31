import AppKit
import WebKit

// Remote content never receives the local editor's configuration, file access
// or script handlers. Only the trusted local document can drive this controller.
private final class PictureView: WKWebView {
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
    override var acceptsFirstResponder: Bool { false }
    override func scrollWheel(with event: NSEvent) {}
}

private enum VideoLink {
    static func parse(_ input:String) -> URL? {
        guard input.utf8.count<=2048,
              let c=URLComponents(string:input),c.scheme?.lowercased()=="https",
              let host=c.host?.lowercased(),["www.bilibili.com","bilibili.com","m.bilibili.com"].contains(host),
              c.user==nil,c.password==nil,c.port==nil,
              c.path.range(of:"^/video/(BV[0-9a-zA-Z]{10}|av[0-9]{1,18})/?$",options:.regularExpression) != nil
        else {return nil}
        let id=c.path.split(separator:"/")[1]
        let part=c.queryItems?.first(where:{$0.name=="p"})?.value ?? "1"
        guard let p=Int(part),(1...10000).contains(p) else {return nil}
        return URL(string:"https://www.bilibili.com/video/\(id)/?p=\(p)")
    }
    static func short(_ input:String) -> URL? {
        guard let c=URLComponents(string:input),c.scheme=="https",c.host?.lowercased()=="b23.tv",
              c.user==nil,c.password==nil,c.port==nil,
              c.path.range(of:"^/[a-zA-Z0-9_-]{3,32}/?$",options:.regularExpression) != nil else {return nil}
        return URL(string:"https://b23.tv"+c.path)
    }
}

private final class ShortLink: NSObject,URLSessionTaskDelegate {
    // Inspect only the redirect target. Never send cookies or follow arbitrary URLs.
    func urlSession(_ session:URLSession, task:URLSessionTask, willPerformHTTPRedirection response:HTTPURLResponse, newRequest request:URLRequest, completionHandler:@escaping (URLRequest?)->Void) {
        completionHandler(nil)
    }
}

final class OnlineVideo: NSObject,WKScriptMessageHandlerWithReply,WKNavigationDelegate,WKUIDelegate {
    typealias Reply = (Any?,String?)->Void
    weak var host: WKWebView?
    private let page:URL
    private let store:WKWebsiteDataStore
    private var picture:PictureView?
    private var login:WKWebView?
    private let accountURL=URL(string:"https://api.bilibili.com/x/web-interface/nav")!
    private var probe:WKWebView?
    private var probeReply:Reply?
    private var probeTimer:Timer?
    private var sheet:NSWindow?
    private var finishLogin:Reply?
    private var activeURL:URL?
    private var state="idle"
    private var token=""
    private var lastFrame=CGRect.zero
    private var lastMask:[CGRect]=[]
    private var expires:Timer?
    private var serial=0
    private let source:String
    #if WEB_TEST
    private var testImageCount=0
    private func checkPicture(_ p:PictureView,_ info:[String:Any],_ data:[String:Any]) {
        guard ProcessInfo.processInfo.environment["TEST_SCRIPT"]=="online.js" else{return}
        if ProcessInfo.processInfo.environment["DBG"]=="1" {
            print("picture",info["state"] ?? "-",data["paused"] ?? "-",data["t"] ?? "-",info["time"] ?? "-",info["moving"] ?? "",info["detail"] ?? "",p.alphaValue)
        }
        guard let host,p.alphaValue>0.99,testImageCount<2,let time=info["time"] as? Double,
              (data["paused"] as? Bool)==true,time>4,(testImageCount==0 || time>100) else {return}
        testImageCount+=1
        let region=host.convert(p.bounds,from:p)
        let local=WKSnapshotConfiguration(),remote=WKSnapshotConfiguration()
        local.rect=region;local.snapshotWidth=96;remote.snapshotWidth=96
        // Compare rendered images only inside the opt-in test; never persist pixels.
        DispatchQueue.main.asyncAfter(deadline:.now()+0.08) {
            p.takeSnapshot(with:remote){ picture,_ in
                host.takeSnapshot(with:local){ reference,_ in
                    guard let bytes=picture?.tiffRepresentation,let base=reference?.tiffRepresentation,
                          let a=NSBitmapImageRep(data:bytes),let b=NSBitmapImageRep(data:base) else{return}
                    var diff=0.0, n=0.0
                    for x in stride(from:8,to:min(a.pixelsWide,b.pixelsWide)-8,by:3) {
                        for y in stride(from:8,to:min(a.pixelsHigh,b.pixelsHigh)-8,by:3) {
                            if let c=a.colorAt(x:x,y:y)?.usingColorSpace(.deviceRGB),
                               let d=b.colorAt(x:x,y:y)?.usingColorSpace(.deviceRGB){
                                diff+=abs(c.redComponent-d.redComponent)+abs(c.greenComponent-d.greenComponent)+abs(c.blueComponent-d.blueComponent)
                                n+=3
                            }
                        }
                    }
                    print("Frame",time,"mean difference",diff/max(n,1))
                    if n==0 || diff/n>0.09 {print("Unexpected frame");exit(1)}
                }
            }
        }
    }
    #endif
    init(home:URL) {
        page=home
        #if WEB_TEST
        store = .nonPersistent()
        #else
        if #available(macOS 14,*) {
            store = WKWebsiteDataStore(forIdentifier:UUID(uuidString:"8FA3F746-12B3-4E24-8D5F-AB53C89F171A")!)
        } else {store = .nonPersistent()}
        #endif
        source=(try? String(contentsOf:home.deletingLastPathComponent().appendingPathComponent("bili-player.js"),encoding:.utf8)) ?? ""
        super.init()
    }
    func stop() {
        serial+=1
        expires?.invalidate();expires=nil
        if let p=picture {
            p.pauseAllMediaPlayback(completionHandler:nil)
            p.stopLoading()
            p.navigationDelegate=nil
            p.removeFromSuperview()
        }
        picture=nil;activeURL=nil;state="idle";token=""
        lastFrame = .zero;lastMask=[]
    }
    private func configuration()->WKWebViewConfiguration {
        let c=WKWebViewConfiguration()
        c.websiteDataStore=store
        c.mediaTypesRequiringUserActionForPlayback=[.audio]
        c.allowsAirPlayForMediaPlayback=false
        c.preferences.javaScriptCanOpenWindowsAutomatically=false
        if #available(macOS 14,*) {c.preferences.inactiveSchedulingPolicy = .none}
        return c
    }
    private func start(_ url:URL, _ id:String) {
        stop()
        guard let host,let parent=host.superview,!source.isEmpty else {state="failed";return}
        activeURL=url;token=id;state="loading"
        let c=configuration()
        c.mediaTypesRequiringUserActionForPlayback=[]
        c.userContentController.addUserScript(WKUserScript(source:source,injectionTime:.atDocumentStart,forMainFrameOnly:true,in:.defaultClient))
        let p=PictureView(frame:NSRect(x:0,y:0,width:560,height:315),configuration:c)
        p.alphaValue=0;p.wantsLayer=true
        p.navigationDelegate=self;p.uiDelegate=self
        parent.addSubview(p,positioned:.above,relativeTo:host)
        picture=p
        p.load(URLRequest(url:url))
    }
    // Use the same WebKit session as the official page. Only the three possible
    // outcomes leave WebKit. No profile data or login tokens enter the editor.
    private func finishProbe(_ status:String="unknown") {
        probeTimer?.invalidate();probeTimer=nil
        probe?.navigationDelegate=nil
        probe?.stopLoading();probe=nil
        let done=probeReply;probeReply=nil
        done?(status,nil)
    }
    private func checkAccount(_ reply:@escaping Reply) {
        guard sheet==nil else {reply("unknown",nil);return}
        finishProbe()
        let view=WKWebView(frame:.zero,configuration:configuration())
        probe=view;probeReply=reply
        view.navigationDelegate=self
        probeTimer=Timer.scheduledTimer(withTimeInterval:9,repeats:false){ [weak self] _ in self?.finishProbe() }
        view.load(URLRequest(url:accountURL,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:7))
    }
    func webView(_ webView:WKWebView,decidePolicyFor response:WKNavigationResponse,decisionHandler:@escaping (WKNavigationResponsePolicy)->Void) {
        if webView===probe {
            guard let http=response.response as? HTTPURLResponse,http.url==accountURL,
                  http.statusCode==200,http.mimeType=="application/json" else {
                decisionHandler(.cancel);finishProbe();return
            }
        }
        decisionHandler(.allow)
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!) {
        guard webView===probe,webView.url==accountURL else{return}
        webView.callAsyncJavaScript("""
        const info=JSON.parse(document.body.innerText);
        if(info.code===0 && info.data?.isLogin===true)return 'signed';
        if(info.code===-101 && info.data?.isLogin===false)return 'guest';
        return 'unknown';
        """,arguments:[:],in:nil,in:.defaultClient){ [weak self,weak webView] result in
            guard let self,let webView,self.probe===webView else{return}
            if case .success(let value)=result,let status=value as? String {self.finishProbe(status)}
            else {self.finishProbe()}
        }
    }
    private func loginPanel(_ reply:@escaping Reply) {
        guard let parent=host?.window,sheet==nil else {reply(false,nil);return}
        finishProbe();stop()
        let size=parent.screen?.visibleFrame.size ?? NSSize(width:1024,height:760)
        let w=NSWindow(contentRect:NSRect(x:0,y:0,width:min(940,size.width-32),height:min(620,size.height-76)),styleMask:[.titled,.resizable],backing:.buffered,defer:false)
        w.isReleasedWhenClosed=false
        w.title="哔哩哔哩 · 官网验证"
        let browser=WKWebView(frame:.zero,configuration:configuration())
        browser.navigationDelegate=self;browser.uiDelegate=self
        let title=NSTextField(labelWithString:"passport.bilibili.com  ·  请用哔哩哔哩 App 扫码。登录成功后点完成。")
        title.font = .systemFont(ofSize:13)
        let done=NSButton(title:"完成并重试",target:self,action:#selector(signedIn))
        let cancel=NSButton(title:"取消",target:self,action:#selector(cancelLogin))
        cancel.keyEquivalent="\u{1b}"
        let row=NSStackView(views:[title,NSView(),cancel,done])
        row.orientation = .horizontal;row.spacing=10
        let content=w.contentView!
        for v in [row,browser] {v.translatesAutoresizingMaskIntoConstraints=false;content.addSubview(v)}
        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo:content.leadingAnchor,constant:14),
            row.trailingAnchor.constraint(equalTo:content.trailingAnchor,constant:-14),
            row.topAnchor.constraint(equalTo:content.topAnchor),row.heightAnchor.constraint(equalToConstant:48),
            browser.topAnchor.constraint(equalTo:row.bottomAnchor),
            browser.leadingAnchor.constraint(equalTo:content.leadingAnchor),
            browser.trailingAnchor.constraint(equalTo:content.trailingAnchor),
            browser.bottomAnchor.constraint(equalTo:content.bottomAnchor)])
        sheet=w;login=browser;finishLogin=reply
        parent.beginSheet(w)
        #if WEB_TEST
        if ProcessInfo.processInfo.environment["TEST_SCRIPT"]=="source-login.js" {
            // Temporary session. Check the official QR UI, then cancel without signing in.
            w.ignoresMouseEvents=true
            DispatchQueue.main.asyncAfter(deadline:.now()+7) { [weak self] in
                guard let self,let login=self.login else {exit(1)}
                login.callAsyncJavaScript("""
                return location.host==='passport.bilibili.com' && document.body.innerText.includes('扫码') &&
                  !!document.querySelector('canvas,[class*=qrcode] img,[class*=qr-code] img') &&
                  !window.webkit?.messageHandlers?.videoSource;
                """,arguments:[:],in:nil,in:.defaultClient){ result in
                    guard case .success(let ok)=result,ok as? Bool==true else {print("Login unavailable");exit(1)}
                    print("Official login ready, no local bridge")
                    self.cancelLogin()
                }
            }
        }
        #endif
        browser.load(URLRequest(url:URL(string:"https://passport.bilibili.com/login")!))
    }
    @objc private func signedIn(){closeLogin(true)}
    @objc private func cancelLogin(){closeLogin(false)}
    private func closeLogin(_ ok:Bool) {
        if let sheet {sheet.sheetParent?.endSheet(sheet)}
        login?.stopLoading();login?.navigationDelegate=nil
        login=nil;sheet=nil
        let callback=finishLogin;finishLogin=nil
        callback?(ok,nil)
    }
    func webView(_ webView:WKWebView,requestMediaCapturePermissionFor origin:WKSecurityOrigin,initiatedByFrame frame:WKFrameInfo,type:WKMediaCaptureType,decisionHandler:@escaping(WKPermissionDecision)->Void) {
        decisionHandler(.deny)
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        guard let frame=action.targetFrame, let url=action.request.url else {decisionHandler(.cancel);return}
        if webView===probe {
            decisionHandler(frame.isMainFrame && url==accountURL ? .allow:.cancel);return
        }
        if !frame.isMainFrame {
            decisionHandler(url.scheme=="https" || url.absoluteString=="about:blank" ? .allow:.cancel);return
        }
        let isLogin=webView===login && url.scheme=="https" && url.port==nil && url.user==nil && url.password==nil &&
            ["passport.bilibili.com","www.bilibili.com"].contains(url.host?.lowercased() ?? "")
        let isVideo=webView===picture && activeURL != nil && VideoLink.parse(url.absoluteString)==activeURL
        decisionHandler(isLogin || isVideo ? .allow : .cancel)
    }
    func webView(_ webView:WKWebView,didCommit navigation:WKNavigation!) {
        if webView===picture {state="ready"}
    }
    private func failed(_ view:WKWebView) {
        if view===probe {finishProbe()}
        if view===picture {state="failed";view.alphaValue=0}
        if view===login {sheet?.title="登录页加载失败，请检查网络后重试"}
    }
    func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error){failed(webView)}
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){failed(webView)}
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){failed(webView)}
    private func position(_ p:PictureView,_ rect:[Double],_ cutouts:[[Double]],_ radius:Double)->Bool{
        guard let host,rect.count==4,rect.allSatisfy({$0.isFinite}),rect[2]>20,rect[3]>15 else {return false}
        func toRect(_ a:[Double])->CGRect{
            CGRect(x:a[0],y:host.isFlipped ? a[1] : host.bounds.height-a[1]-a[3],width:a[2],height:a[3])
        }
        let area=toRect(rect)
        guard host.bounds.insetBy(dx:-1,dy:-1).contains(area),area.minX>=0 else{return false}
        let frame=host.convert(area,to:host.superview)
        let holes=cutouts.prefix(6).filter{$0.count==4 && $0.allSatisfy{$0.isFinite}}.map(toRect)
        if frame != lastFrame || holes != lastMask {
            lastFrame=frame;lastMask=holes
            p.frame=frame
            let path=CGMutablePath()
            path.addRoundedRect(in:p.bounds,cornerWidth:radius,cornerHeight:radius)
            for hole in holes {
                let r=host.convert(hole,to:p).insetBy(dx:-1,dy:-1)
                path.addRoundedRect(in:r,cornerWidth:6,cornerHeight:6)
            }
            let mask=CAShapeLayer()
            mask.frame=p.bounds;mask.path=path;mask.fillRule = .evenOdd
            p.layer?.mask=mask
        }
        return true
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage,replyHandler reply:@escaping Reply) {
        guard message.webView===host,message.frameInfo.isMainFrame,
              let origin=host?.url,origin.isFileURL,origin.standardizedFileURL.path==page.standardizedFileURL.path,
              let m=message.body as? [String:Any],let action=m["action"] as? String else {reply(nil,"origin");return}
        let id=m["id"] as? String ?? ""
        switch action {
        case "resolve":
            let input=m["url"] as? String ?? ""
            if let clean=VideoLink.parse(input){reply(clean.absoluteString,nil);return}
            guard let short=VideoLink.short(input) else {reply(nil,"链接无效");return}
            let c=URLSessionConfiguration.ephemeral
            c.timeoutIntervalForResource=9;c.httpShouldSetCookies=false
            let session=URLSession(configuration:c,delegate:ShortLink(),delegateQueue:.main)
            var req=URLRequest(url:short);req.httpMethod="HEAD"
            session.dataTask(with:req){_,response,_ in
                let link=(response as? HTTPURLResponse)?.value(forHTTPHeaderField:"Location")
                let result=link.flatMap(VideoLink.parse)
                DispatchQueue.main.async {reply(result?.absoluteString,result==nil ? "请粘贴展开后的 BV 链接" : nil)}
            }.resume()
            session.finishTasksAndInvalidate()
        case "account":checkAccount(reply)
        case "login":loginPanel(reply)
        case "logout":
            finishProbe();stop()
            store.removeData(ofTypes:WKWebsiteDataStore.allWebsiteDataTypes(),modifiedSince:.distantPast){reply(true,nil)}
        case "start":
            guard sheet==nil,!id.isEmpty,let str=m["url"] as? String,let url=VideoLink.parse(str) else {reply(nil,"url");return}
            start(url,id);reply(true,nil)
        case "stop":if id==token {stop()};reply(true,nil)
        case "hide":
            if id==token {picture?.alphaValue=0;serial+=1}
            reply(true,nil)
        case "sync":
            guard let p=picture,token==id,state=="ready" else {reply(["state":state],nil);return}
            guard let body=m["data"] as? [String:Any],let rect=m["rect"] as? [Double] else{reply(nil,"payload");return}
            let visible=position(p,rect,m["holes"] as? [[Double]] ?? [],m["radius"] as? Double ?? 0)
            if !visible || (m["jump"] as? Bool)==true {p.alphaValue=0}
            let current=serial
            expires?.invalidate()
            expires=Timer.scheduledTimer(withTimeInterval:2.5,repeats:false){ [weak p] _ in p?.alphaValue=0 }
            p.callAsyncJavaScript("return globalThis.syncPracticePicture?.(s) || {state:'loading'}",arguments:["s":body],in:nil,in:.defaultClient){[weak self,weak p] result in
                guard let self,let p,p===self.picture,current==self.serial else {reply(["state":"stale"],nil);return}
                guard case .success(let value)=result, let info=value as? [String:Any] else {
                    p.alphaValue=0;reply(["state":"failed"],nil);return
                }
                p.alphaValue=(visible && (info["state"] as? String)=="playing") ? 1 : 0
                #if WEB_TEST
                self.checkPicture(p,info,body)
                #endif
                reply(info,nil)
            }
        default:reply(nil,"action")
        }
    }
}
