import AppKit
import WebKit

@MainActor
final class RainWindow: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var page: WKWebView!
    private var titleWatch: NSKeyValueObservation?
    private let entry = Bundle.main.url(forResource: "index", withExtension: "html")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        installMenus()
        let config = WKWebViewConfiguration()
        config.preferences.isElementFullscreenEnabled = true
        config.preferences.inactiveSchedulingPolicy = .throttle
        config.websiteDataStore = .default()
        #if VERIFY
        config.websiteDataStore = .nonPersistent()
        #endif
        let frame = NSRect(x: 0, y: 0, width: 1120, height: 700)
        page = WKWebView(frame: frame, configuration: config)
        page.navigationDelegate = self
        page.underPageBackgroundColor = .black
        window = NSWindow(contentRect: frame, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.appearance = NSAppearance(named: .darkAqua)
        window.title = "雨窗番茄钟"
        window.contentMinSize = NSSize(width: 640, height: 460)
        window.contentView = page
        window.center()
        window.isReleasedWhenClosed = false
        #if VERIFY
        DispatchQueue.main.asyncAfter(deadline: .now() + 50) { print("WebKit timeout"); exit(1) }
        #else
        window.setFrameAutosaveName("RainWindow")
        titleWatch = page.observe(\.title, options: [.new]) { [weak self] _, _ in
            DispatchQueue.main.async { [weak self] in
                if let title = self?.page.title, !title.isEmpty { self?.window.title = title }
            }
        }
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(page)
        NSApp.activate(ignoringOtherApps: true)
        #endif
        load()
    }

    private func load() {
        page.loadFileURL(entry, allowingReadAccessTo: entry)
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.targetFrame?.isMainFrame == true && action.request.url == entry ? .allow : .cancel)
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.evaluateJavaScript("if(typeof saved !== 'undefined' && saved) $('storageHint').textContent='仅统计完成的专注，保存在这台 Mac 上。';void 0")
        #if VERIFY
        verify(view)
        #endif
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { load() }
    func applicationDidBecomeActive(_ notification: Notification) {
        page?.evaluateJavaScript("if(window.tick){tick();cue.update(Date.now());refreshNotice()}")
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func installMenus() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = bar.addItem(withTitle: title, action: nil, keyEquivalent: "")
            let submenu = NSMenu(title: title)
            item.submenu = submenu
            return submenu
        }
        let app = menu("雨窗")
        app.addItem(withTitle: "关于雨窗", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏雨窗", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "退出雨窗", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("编辑")
        for (name, action, key) in [("撤销","undo:","z"), ("重做","redo:","Z"), ("剪切","cut:","x"),
                                    ("拷贝","copy:","c"), ("粘贴","paste:","v"), ("全选","selectAll:","a")] {
            edit.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
        }
        let view = menu("窗口")
        view.addItem(withTitle: "最小化", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        let full = view.addItem(withTitle: "切换全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        full.keyEquivalentModifierMask = [.command, .control]
        view.addItem(withTitle: "关闭", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
        NSApp.windowsMenu = view
    }
}

let app = NSApplication.shared
let delegate = RainWindow()
app.delegate = delegate
#if VERIFY
app.setActivationPolicy(.accessory)
#else
app.setActivationPolicy(.regular)
#endif
app.run()
