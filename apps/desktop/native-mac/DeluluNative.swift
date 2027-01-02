import AppKit
import ApplicationServices
import Carbon
import CryptoKit
import Foundation
import WebKit

// MARK: - Persistent Settings Model (Contract v2)
struct DesktopSettings: Codable {
  var schemaVersion: Int = 2
  var updatedBy: String = "desktop"
  var clientVersion: String = "2.3.5"
  var installId: String = UUID().uuidString
  var enabled: Bool = false
  var provider: String = "deepseek"
  var baseUrl: String = "https://api.deepseek.com/v1"
  var apiKey: String = ""
  var model: String = "deepseek-chat"
  var anchorRatio: Double = 0.5
  var showTopIsland: Bool = true
  var userProfile: String = ""
  var licenseKey: String = ""
  var licenseTier: String = "free"

  init() {}

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    schemaVersion = (try? c.decode(Int.self, forKey: .schemaVersion)) ?? 1
    updatedBy = (try? c.decode(String.self, forKey: .updatedBy)) ?? "desktop"
    clientVersion = (try? c.decode(String.self, forKey: .clientVersion)) ?? "2.3.5"
    installId = (try? c.decode(String.self, forKey: .installId)) ?? UUID().uuidString
    enabled = (try? c.decode(Bool.self, forKey: .enabled)) ?? false
    provider = (try? c.decode(String.self, forKey: .provider)) ?? "deepseek"
    baseUrl = (try? c.decode(String.self, forKey: .baseUrl)) ?? "https://api.deepseek.com/v1"
    apiKey = (try? c.decode(String.self, forKey: .apiKey)) ?? ""
    model = (try? c.decode(String.self, forKey: .model)) ?? "deepseek-chat"
    anchorRatio = (try? c.decode(Double.self, forKey: .anchorRatio)) ?? 0.5
    showTopIsland = (try? c.decode(Bool.self, forKey: .showTopIsland)) ?? true
    userProfile = (try? c.decode(String.self, forKey: .userProfile)) ?? ""
    licenseKey = (try? c.decode(String.self, forKey: .licenseKey)) ?? ""
    licenseTier = (try? c.decode(String.self, forKey: .licenseTier)) ?? "free"
  }
}

enum IslandPhase: String {
  case dormant
  case peek
  case unfurled

  var size: NSSize {
    switch self {
    case .dormant: return NSSize(width: 176, height: 26)
    case .peek: return NSSize(width: 348, height: 58)
    case .unfurled: return NSSize(width: 580, height: 576)
    }
  }
}

// MARK: - Custom Scheme Handler (serves dist/ from .app/Contents/Resources/web)
final class BundleWebSchemeHandler: NSObject, WKURLSchemeHandler {
  let webRoot: URL

  init(webRoot: URL) {
    self.webRoot = webRoot
  }

  func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
    guard let url = urlSchemeTask.request.url else {
      urlSchemeTask.didFailWithError(NSError(domain: "DeluluScheme", code: 400))
      return
    }
    var relPath = url.path
    if relPath.isEmpty || relPath == "/" {
      relPath = "/index.html"
    }
    let cleanRel = relPath.hasPrefix("/") ? String(relPath.dropFirst()) : relPath
    let fileURL = webRoot.appendingPathComponent(cleanRel)
    let resolved = FileManager.default.fileExists(atPath: fileURL.path)
      ? fileURL
      : webRoot.appendingPathComponent("index.html")

    guard let data = try? Data(contentsOf: resolved) else {
      urlSchemeTask.didFailWithError(NSError(domain: "DeluluScheme", code: 404))
      return
    }

    let mime = Self.mimeType(for: resolved.pathExtension.lowercased())
    let response = HTTPURLResponse(
      url: url,
      statusCode: 200,
      httpVersion: "HTTP/1.1",
      headerFields: [
        "Content-Type": mime,
        "Content-Length": "\(data.count)",
        "Cache-Control": "no-cache",
      ]
    )!
    urlSchemeTask.didReceive(response)
    urlSchemeTask.didReceive(data)
    urlSchemeTask.didFinish()
  }

  func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

  private static func mimeType(for ext: String) -> String {
    switch ext {
    case "html": return "text/html; charset=utf-8"
    case "js", "mjs", "cjs": return "application/javascript; charset=utf-8"
    case "css": return "text/css; charset=utf-8"
    case "svg": return "image/svg+xml"
    case "png": return "image/png"
    case "jpg", "jpeg": return "image/jpeg"
    case "json": return "application/json; charset=utf-8"
    case "woff2": return "font/woff2"
    default: return "application/octet-stream"
    }
  }
}

// MARK: - Keyable Borderless Floating Panel
final class IslandPanel: NSPanel {
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { false }
}

// MARK: - Global Carbon HotKey Callback
private weak var sharedAppController: AppDelegate?

private func carbonHotKeyHandler(
  _ nextHandler: EventHandlerCallRef?,
  _ theEvent: EventRef?,
  _ userData: UnsafeMutableRawPointer?
) -> OSStatus {
  DispatchQueue.main.async {
    sharedAppController?.toggleUnfurledFromHotKey()
  }
  return noErr
}

// MARK: - Main Native App Delegate
final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
  private let appVersion = "2.3.5"
  private let maxSupportedSchemaVersion = 2
  private let webOrigin = ProcessInfo.processInfo.environment["DELULU_WEB_ORIGIN"] ?? "https://delulu.kitseed.app"
  private let licenseSecret = ProcessInfo.processInfo.environment["DELULU_LICENSE_SECRET"] ?? "delulu-sandbox-license-secret-replace-in-prod"

  private var panel: IslandPanel!
  private var webView: WKWebView!
  private var statusItem: NSStatusItem!
  private var hotKeyRef: EventHotKeyRef?

  private var settings = DesktopSettings()
  private var readOnlyDegraded = false
  private var phase: IslandPhase = .dormant
  private var pinned = false
  private var lastFrontApp: NSRunningApplication?

  private var settingsFileURL: URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
    let dir = base.appendingPathComponent("DeluluPrompt", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.appendingPathComponent("settings.json")
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    sharedAppController = self
    NSApp.setActivationPolicy(.accessory)
    setupMainMenu()
    loadSettings()
    setupStatusItem()
    setupPanelAndWebView()
    registerGlobalHotKey()
    observeFrontmostApp()
    observeSystemLifecycle()
    positionPanel(animated: false)
    if settings.showTopIsland {
      panel.orderFrontRegardless()
    } else {
      panel.orderOut(nil)
    }
  }

  private func observeFrontmostApp() {
    captureFrontmostApp()
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.didActivateApplicationNotification,
      object: nil,
      queue: .main
    ) { [weak self] note in
      guard let self = self,
            let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication,
            app.bundleIdentifier != Bundle.main.bundleIdentifier else { return }
      self.lastFrontApp = app
    }
  }

  private func observeSystemLifecycle() {
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.didWakeNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.positionPanel(animated: false)
    }
    NotificationCenter.default.addObserver(
      forName: NSApplication.didChangeScreenParametersNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.positionPanel(animated: false)
    }
  }

  // MARK: - Edit Menu (Required by macOS AppKit for ⌘V / ⌘C / ⌘X / ⌘A / ⌘Z inside WKWebView)
  private func setupMainMenu() {
    let mainMenu = NSMenu()
    let editMenuItem = NSMenuItem()
    let editMenu = NSMenu(title: "Edit")
    editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
    editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
    editMenu.addItem(NSMenuItem.separator())
    editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    editMenuItem.submenu = editMenu
    mainMenu.addItem(editMenuItem)
    NSApp.mainMenu = mainMenu
  }

  // MARK: - Settings Persistence (Route C: Strict Schema Guard)
  private func loadSettings() {
    guard let data = try? Data(contentsOf: settingsFileURL) else { return }
    if let rawObj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
       let fileSchema = rawObj["schemaVersion"] as? Int,
       fileSchema > maxSupportedSchemaVersion {
      // Route C: Unknown future schema version -> degrade to read-only, never overwrite newer config
      readOnlyDegraded = true
      return
    }
    if let decoded = try? JSONDecoder().decode(DesktopSettings.self, from: data) {
      settings = decoded
      if settings.schemaVersion < maxSupportedSchemaVersion {
        settings.schemaVersion = maxSupportedSchemaVersion
        settings.updatedBy = "desktop"
        settings.clientVersion = appVersion
        persistSettings()
      }
    }
  }

  private func persistSettings() {
    if readOnlyDegraded { return }
    settings.schemaVersion = maxSupportedSchemaVersion
    settings.updatedBy = "desktop"
    settings.clientVersion = appVersion
    if let data = try? JSONEncoder().encode(settings) {
      try? data.write(to: settingsFileURL, options: .atomic)
    }
  }

  private func cloudHeaders() -> [String: String] {
    var hdrs: [String: String] = [
      "X-Delulu-Client": "desktop",
      "X-Delulu-Client-Version": appVersion,
      "X-Delulu-Schema-Version": String(maxSupportedSchemaVersion),
      "X-Delulu-Install-Id": settings.installId,
    ]
    if !settings.licenseKey.isEmpty {
      hdrs["X-Delulu-License-Key"] = settings.licenseKey
    }
    return hdrs
  }

  // MARK: - Menu Bar Tray
  private func setupStatusItem() {
    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    if let btn = statusItem.button {
      btn.title = "✦"
      btn.toolTip = "DeluluPrompt (⌥⇧Space)"
    }
    let menu = NSMenu()
    menu.addItem(NSMenuItem(title: "展开许愿卷轴 (⌥⇧Space)", action: #selector(menuUnfurl), keyEquivalent: ""))
    menu.addItem(NSMenuItem(title: "显示 / 隐藏顶部刘海", action: #selector(menuToggleIsland), keyEquivalent: ""))
    menu.addItem(NSMenuItem(title: "打开官网许愿典籍库", action: #selector(menuOpenWeb), keyEquivalent: ""))
    menu.addItem(NSMenuItem.separator())
    menu.addItem(NSMenuItem(title: "退出 DeluluPrompt", action: #selector(menuQuit), keyEquivalent: "q"))
    statusItem.menu = menu
  }

  @objc private func menuUnfurl() {
    toggleUnfurledFromHotKey()
  }

  @objc private func menuToggleIsland() {
    settings.showTopIsland.toggle()
    persistSettings()
    applyTopIslandVisibility()
  }

  @objc private func menuOpenWeb() {
    if let url = URL(string: "\(webOrigin)/library") {
      NSWorkspace.shared.open(url)
    }
  }

  @objc private func menuQuit() {
    NSApp.terminate(nil)
  }

  // MARK: - Panel & WKWebView Setup
  private func setupPanelAndWebView() {
    let config = WKWebViewConfiguration()
    let webRoot = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
    config.setURLSchemeHandler(BundleWebSchemeHandler(webRoot: webRoot), forURLScheme: "delulu")

    let ucc = WKUserContentController()
    ucc.add(self, name: "deluluBridge")
    ucc.addUserScript(WKUserScript(
      source: Self.bridgeBootstrapJS,
      injectionTime: .atDocumentStart,
      forMainFrameOnly: true
    ))
    config.userContentController = ucc

    let initialSize = IslandPhase.dormant.size
    panel = IslandPanel(
      contentRect: NSRect(origin: .zero, size: initialSize),
      styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered,
      defer: false
    )
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.hasShadow = false
    panel.level = .statusBar
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    panel.hidesOnDeactivate = false

    webView = WKWebView(frame: NSRect(origin: .zero, size: initialSize), configuration: config)
    webView.autoresizingMask = [.width, .height]
    webView.setValue(false, forKey: "drawsBackground")
    webView.navigationDelegate = self
    panel.contentView = webView

    webView.load(URLRequest(url: URL(string: "delulu://app/index.html")!))
  }

  // MARK: - Global HotKey (⌥⇧Space)
  private func registerGlobalHotKey() {
    var eventType = EventTypeSpec(
      eventClass: OSType(kEventClassKeyboard),
      eventKind: UInt32(kEventHotKeyPressed)
    )
    InstallEventHandler(GetApplicationEventTarget(), carbonHotKeyHandler, 1, &eventType, nil, nil)
    let hotKeyID = EventHotKeyID(signature: OSType(0x444C5054), id: 1) // 'DLPT'
    let modifiers = UInt32(optionKey | shiftKey)
    let spaceKeyCode = UInt32(kVK_Space)
    RegisterEventHotKey(spaceKeyCode, modifiers, hotKeyID, GetApplicationEventTarget(), 0, &hotKeyRef)
  }

  func toggleUnfurledFromHotKey() {
    if phase == .unfurled {
      setPhase(.dormant)
    } else {
      captureFrontmostApp()
      setPhase(.unfurled)
    }
  }

  private func captureFrontmostApp() {
    if let front = NSWorkspace.shared.frontmostApplication,
       front.bundleIdentifier != Bundle.main.bundleIdentifier {
      lastFrontApp = front
    }
  }

  // MARK: - Island Geometry & Animation
  private func targetScreen() -> NSScreen {
    let mouseLoc = NSEvent.mouseLocation
    if let underMouse = NSScreen.screens.first(where: { NSMouseInRect(mouseLoc, $0.frame, false) }) {
      return underMouse
    }
    return NSScreen.main ?? NSScreen.screens[0]
  }

  private func computeFrame(for targetPhase: IslandPhase, ratio: Double) -> NSRect {
    let screen = targetScreen()
    let visible = screen.visibleFrame
    let size = targetPhase.size
    let clampedRatio = min(0.92, max(0.08, ratio))
    let minX = visible.minX + 12
    let maxX = max(minX, visible.maxX - size.width - 12)
    let x = minX + (maxX - minX) * clampedRatio
    let topY = visible.maxY - (targetPhase == .dormant ? 2 : 6)
    let y = topY - size.height
    return NSRect(x: round(x), y: round(y), width: size.width, height: size.height)
  }

  private func positionPanel(animated: Bool) {
    let frame = computeFrame(for: phase, ratio: settings.anchorRatio)
    if animated {
      NSAnimationContext.runAnimationGroup { ctx in
        ctx.duration = 0.2
        ctx.timingFunction = CAMediaTimingFunction(name: .easeOut)
        panel.animator().setFrame(frame, display: true)
      }
    } else {
      panel.setFrame(frame, display: true)
    }
  }

  private func applyTopIslandVisibility() {
    if phase == .dormant {
      if settings.showTopIsland {
        panel.orderFrontRegardless()
      } else {
        panel.orderOut(nil)
      }
    }
    emitEvent(name: "showTopIsland", payload: settings.showTopIsland)
  }

  private func setPhase(_ next: IslandPhase) {
    if next == .unfurled {
      captureFrontmostApp()
    }
    phase = next
    positionPanel(animated: true)

    if next == .unfurled {
      panel.orderFrontRegardless()
      panel.makeKeyAndOrderFront(nil)
      NSApp.activate(ignoringOtherApps: true)
      let clip = NSPasteboard.general.string(forType: .string) ?? ""
      let payload: [String: Any] = [
        "clipboardText": clip,
        "sourceApp": lastFrontApp?.localizedName ?? "",
        "windowTitle": "",
      ]
      emitEvent(name: "panelShown", payload: payload)
    } else if next == .dormant && !settings.showTopIsland {
      panel.orderOut(nil)
    } else {
      panel.orderFrontRegardless()
    }
    emitEvent(name: "phaseChange", payload: next.rawValue)
  }

  // MARK: - JS Bridge Event Emitter & Reply Helper
  private func emitEvent(name: String, payload: Any) {
    guard let jsonData = try? JSONSerialization.data(withJSONObject: ["name": name, "payload": payload]),
          let jsonStr = String(data: jsonData, encoding: .utf8) else { return }
    DispatchQueue.main.async { [weak self] in
      self?.webView?.evaluateJavaScript("window.__deluluEmit && window.__deluluEmit(\(jsonStr));", completionHandler: nil)
    }
  }

  private func resolveCall(id: Int, result: Any) {
    guard let jsonData = try? JSONSerialization.data(withJSONObject: ["id": id, "result": result]),
          let jsonStr = String(data: jsonData, encoding: .utf8) else { return }
    DispatchQueue.main.async { [weak self] in
      self?.webView?.evaluateJavaScript("window.__deluluResolve && window.__deluluResolve(\(jsonStr));", completionHandler: nil)
    }
  }

  // MARK: - WKScriptMessageHandler (Implements all 25 DeluluDesktopAPI methods)
  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let body = message.body as? [String: Any],
          let id = body["id"] as? Int,
          let method = body["method"] as? String else { return }
    let args = body["args"] as? [Any] ?? []

    switch method {
    case "getPhase":
      resolveCall(id: id, result: phase.rawValue)

    case "setPhase":
      if let raw = args.first as? String, let next = IslandPhase(rawValue: raw) {
        setPhase(next)
      }
      resolveCall(id: id, result: phase.rawValue)

    case "hide":
      setPhase(.dormant)
      resolveCall(id: id, result: true)

    case "moveHorizontal":
      if let screenX = args.first as? Double {
        let screen = targetScreen().visibleFrame
        let ratio = (screenX - Double(screen.minX)) / max(1.0, Double(screen.width))
        settings.anchorRatio = min(0.92, max(0.08, ratio))
        positionPanel(animated: false)
      }
      resolveCall(id: id, result: settings.anchorRatio)

    case "commitHorizontal":
      persistSettings()
      resolveCall(id: id, result: settings.anchorRatio)

    case "resetHorizontal":
      settings.anchorRatio = 0.5
      persistSettings()
      positionPanel(animated: true)
      resolveCall(id: id, result: 0.5)

    case "getSettings":
      resolveCall(id: id, result: settingsDict())

    case "saveSettings":
      if let patch = args.first as? [String: Any] {
        applySettingsPatch(patch)
        persistSettings()
      }
      resolveCall(id: id, result: settingsDict())

    case "getPin":
      resolveCall(id: id, result: pinned)

    case "setPin":
      pinned = (args.first as? Bool) ?? false
      resolveCall(id: id, result: pinned)

    case "getAutoLaunch":
      resolveCall(id: id, result: isAutoLaunchEnabled())

    case "setAutoLaunch":
      let want = (args.first as? Bool) ?? false
      setAutoLaunchEnabled(want)
      resolveCall(id: id, result: isAutoLaunchEnabled())

    case "getShowTopIsland":
      resolveCall(id: id, result: settings.showTopIsland)

    case "setShowTopIsland":
      settings.showTopIsland = (args.first as? Bool) ?? true
      persistSettings()
      applyTopIslandVisibility()
      resolveCall(id: id, result: settings.showTopIsland)

    case "readClipboard":
      resolveCall(id: id, result: NSPasteboard.general.string(forType: .string) ?? "")

    case "copyOnly":
      if let text = args.first as? String {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
      }
      resolveCall(id: id, result: true)

    case "pasteBack":
      let text = (args.first as? String) ?? ""
      NSPasteboard.general.clearContents()
      NSPasteboard.general.setString(text, forType: .string)
      setPhase(.dormant)
      panel.resignKey()
      NSApp.deactivate()

      let trusted = AXIsProcessTrusted()
      if trusted, let prev = lastFrontApp {
        prev.activate(options: [.activateIgnoringOtherApps])
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) {
          Self.sendCmdV()
        }
        resolveCall(id: id, result: ["ok": true])
      } else {
        if !trusted {
          let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
          _ = AXIsProcessTrustedWithOptions(opts)
        } else if let prev = lastFrontApp {
          prev.activate(options: [.activateIgnoringOtherApps])
        }
        resolveCall(id: id, result: ["ok": true, "fallbackCopied": true])
      }

    case "getAccessibilityTrusted":
      resolveCall(id: id, result: AXIsProcessTrusted())

    case "openAccessibilitySettings":
      if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
        NSWorkspace.shared.open(url)
      }
      resolveCall(id: id, result: true)

    case "openWebsite":
      let sub = (args.first as? String) ?? ""
      let full = sub.isEmpty ? webOrigin : "\(webOrigin)\(sub.hasPrefix("/") ? sub : "/\(sub)")"
      if let url = URL(string: full) {
        NSWorkspace.shared.open(url)
      }
      resolveCall(id: id, result: true)

    case "openUpdateDownload":
      if let raw = args.first as? String, let url = URL(string: raw) {
        NSWorkspace.shared.open(url)
      }
      resolveCall(id: id, result: true)

    case "checkForUpdates":
      handleCheckForUpdates(callId: id)

    case "activateLicense":
      let key = (args.first as? String) ?? ""
      handleActivateLicense(callId: id, key: key)

    case "discoverBlindspots":
      let params = (args.first as? [String: Any]) ?? [:]
      handleDiscoverBlindspots(callId: id, params: params)

    case "llmRewrite":
      let params = (args.first as? [String: Any]) ?? [:]
      handleLlmRewrite(callId: id, params: params)

    default:
      resolveCall(id: id, result: NSNull())
    }
  }

  private func settingsDict() -> [String: Any] {
    return [
      "enabled": settings.enabled,
      "provider": settings.provider,
      "baseUrl": settings.baseUrl,
      "apiKey": settings.apiKey,
      "model": settings.model,
      "anchorRatio": settings.anchorRatio,
      "showTopIsland": settings.showTopIsland,
      "userProfile": settings.userProfile,
      "licenseKey": settings.licenseKey,
      "licenseTier": settings.licenseTier,
    ]
  }

  private func applySettingsPatch(_ patch: [String: Any]) {
    if let v = patch["enabled"] as? Bool { settings.enabled = v }
    if let v = patch["provider"] as? String { settings.provider = v }
    if let v = patch["baseUrl"] as? String { settings.baseUrl = v }
    if let v = patch["apiKey"] as? String { settings.apiKey = v }
    if let v = patch["model"] as? String { settings.model = v }
    if let v = patch["anchorRatio"] as? Double { settings.anchorRatio = v }
    if let v = patch["showTopIsland"] as? Bool { settings.showTopIsland = v }
    if let v = patch["userProfile"] as? String { settings.userProfile = v }
    if let v = patch["licenseKey"] as? String { settings.licenseKey = v }
    if let v = patch["licenseTier"] as? String { settings.licenseTier = v }
  }

  private var launchAgentURL: URL {
    let home = FileManager.default.homeDirectoryForCurrentUser
    return home.appendingPathComponent("Library/LaunchAgents/com.genzo.deluluprompt.plist")
  }

  private func isAutoLaunchEnabled() -> Bool {
    return FileManager.default.fileExists(atPath: launchAgentURL.path)
  }

  private func setAutoLaunchEnabled(_ enabled: Bool) {
    let fm = FileManager.default
    if !enabled {
      try? fm.removeItem(at: launchAgentURL)
      return
    }
    let dir = launchAgentURL.deletingLastPathComponent()
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    let exePath = Bundle.main.executablePath ?? "/Applications/DeluluPrompt.app/Contents/MacOS/DeluluPrompt"
    let plist = """
    <?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
    <plist version="1.0">
    <dict>
      <key>Label</key>
      <string>com.genzo.deluluprompt</string>
      <key>ProgramArguments</key>
      <array>
        <string>\(exePath)</string>
      </array>
      <key>RunAtLoad</key>
      <true/>
    </dict>
    </plist>
    """
    try? plist.write(to: launchAgentURL, atomically: true, encoding: .utf8)
  }

  private static func sendCmdV() {
    let src = CGEventSource(stateID: .combinedSessionState)
    let vKey: CGKeyCode = 9
    if let down = CGEvent(keyboardEventSource: src, virtualKey: vKey, keyDown: true),
       let up = CGEvent(keyboardEventSource: src, virtualKey: vKey, keyDown: false) {
      down.flags = .maskCommand
      up.flags = .maskCommand
      down.post(tap: .cgSessionEventTap)
      usleep(25_000)
      up.post(tap: .cgSessionEventTap)
    }
  }

  // MARK: - Native Networking (URLSession)
  private func postJSON(urlStr: String, body: [String: Any], headers: [String: String] = [:], completion: @escaping ([String: Any]?, String?) -> Void) {
    guard let url = URL(string: urlStr),
          let data = try? JSONSerialization.data(withJSONObject: body) else {
      completion(nil, "Invalid URL")
      return
    }
    var req = URLRequest(url: url, timeoutInterval: 90)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    for (k, v) in headers { req.setValue(v, forHTTPHeaderField: k) }
    req.httpBody = data

    URLSession.shared.dataTask(with: req) { respData, resp, err in
      if let err = err {
        completion(nil, err.localizedDescription)
        return
      }
      let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
      guard let respData = respData,
            let obj = try? JSONSerialization.jsonObject(with: respData) as? [String: Any] else {
        completion(nil, "HTTP \(status)")
        return
      }
      if status >= 400 {
        completion(obj, (obj["error"] as? String) ?? "HTTP \(status)")
      } else {
        completion(obj, nil)
      }
    }.resume()
  }

  private static func compareSemver(_ a: String, _ b: String) -> Int {
    let norm: (String) -> [Int] = { raw in
      let cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        .replacingOccurrences(of: "^v", with: "", options: .regularExpression)
        .split(separator: "-").first.map(String.init) ?? "0.0.0"
      return cleaned.split(separator: ".").map { Int($0) ?? 0 }
    }
    let pa = norm(a), pb = norm(b)
    let count = max(pa.count, pb.count, 3)
    for i in 0..<count {
      let va = i < pa.count ? pa[i] : 0
      let vb = i < pb.count ? pb[i] : 0
      if va > vb { return 1 }
      if va < vb { return -1 }
    }
    return 0
  }

  private func handleCheckForUpdates(callId: Int) {
    guard let url = URL(string: "\(webOrigin)/api/desktop/update?current=\(appVersion)&platform=mac") else {
      resolveCall(id: callId, result: ["hasUpdate": false, "currentVersion": appVersion, "latestVersion": appVersion, "notes": "", "downloadUrl": ""])
      return
    }
    URLSession.shared.dataTask(with: url) { data, _, _ in
      if let data = data, var obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
        let latest = (obj["latestVersion"] as? String) ?? (obj["version"] as? String) ?? self.appVersion
        let hasUpdate = (obj["hasUpdate"] as? Bool) ?? (Self.compareSemver(latest, self.appVersion) > 0)
        obj["hasUpdate"] = hasUpdate
        obj["currentVersion"] = self.appVersion
        obj["latestVersion"] = latest
        self.resolveCall(id: callId, result: obj)
      } else {
        self.resolveCall(id: callId, result: ["hasUpdate": false, "currentVersion": self.appVersion, "latestVersion": self.appVersion, "notes": "", "downloadUrl": ""])
      }
    }.resume()
  }

  private func base64UrlEncode(_ data: Data) -> String {
    return data.base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }

  private func base64UrlDecode(_ str: String) -> Data? {
    var b64 = str
      .replacingOccurrences(of: "-", with: "+")
      .replacingOccurrences(of: "_", with: "/")
    let rem = b64.count % 4
    if rem > 0 { b64 += String(repeating: "=", count: 4 - rem) }
    return Data(base64Encoded: b64)
  }

  /// Offline cryptographic HMAC-SHA256 verification matching packages/core/src/monetization.ts.
  /// Allows friends to activate genuine keys immediately even without a cloud server.
  private func verifyLicenseOffline(_ key: String) -> (ok: Bool, tier: String?, error: String?) {
    let trimmed = key.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let dotIdx = trimmed.lastIndex(of: "."), dotIdx > trimmed.startIndex else {
      return (false, nil, "激活码格式无效，请检查是否完整复制")
    }
    let body = String(trimmed[..<dotIdx])
    let providedSig = String(trimmed[trimmed.index(after: dotIdx)...])
    guard body.hasPrefix("DLP-PRO-") || body.hasPrefix("DLP-GEEK-") else {
      return (false, nil, "激活码前缀无效（应以 DLP-PRO- 或 DLP-GEEK- 开头）")
    }

    let symKey = SymmetricKey(data: Data(licenseSecret.utf8))
    let mac = HMAC<SHA256>.authenticationCode(for: Data(body.utf8), using: symKey)
    let expectedSig = base64UrlEncode(Data(mac))
    guard providedSig == expectedSig else {
      return (false, nil, "激活码签名无效，请核对后重试")
    }

    let encodedPayload: String
    if body.hasPrefix("DLP-PRO-") {
      encodedPayload = String(body.dropFirst("DLP-PRO-".count))
    } else {
      encodedPayload = String(body.dropFirst("DLP-GEEK-".count))
    }
    guard let payloadData = base64UrlDecode(encodedPayload),
          let json = try? JSONSerialization.jsonObject(with: payloadData) as? [String: Any],
          let tier = json["tier"] as? String,
          let keyId = json["keyId"] as? String,
          !keyId.isEmpty else {
      return (false, nil, "激活码内容解析失败")
    }
    return (true, tier, nil)
  }

  private func handleActivateLicense(callId: Int, key: String) {
    let trimmed = key.trimmingCharacters(in: .whitespacesAndNewlines)
    postJSON(urlStr: "\(webOrigin)/api/billing/activate", body: ["licenseKey": trimmed, "deviceId": Host.current().localizedName ?? "mac-native"], headers: cloudHeaders()) { obj, err in
      let isOk = (obj?["ok"] as? Bool) == true || (obj?["valid"] as? Bool) == true
      if let obj = obj, isOk {
        let licenseObj = obj["license"] as? [String: Any]
        let tier = (licenseObj?["tier"] as? String)
          ?? (obj["tier"] as? String)
          ?? (obj["plan"] as? String)
          ?? (trimmed.uppercased().hasPrefix("DLP-GEEK-") ? "geek" : "pro")
        self.settings.licenseKey = trimmed
        self.settings.licenseTier = tier
        self.persistSettings()
        self.resolveCall(id: callId, result: ["ok": true, "tier": tier, "message": "已激活 \(tier.uppercased()) 权益"])
        return
      }

      // If server returned an explicit 4xx rejection, honor it; if server is unreachable, verify HMAC locally
      if obj == nil {
        let offline = self.verifyLicenseOffline(trimmed)
        if offline.ok, let tier = offline.tier {
          self.settings.licenseKey = trimmed
          self.settings.licenseTier = tier
          self.persistSettings()
          self.resolveCall(id: callId, result: ["ok": true, "tier": tier, "message": "已离线验签激活 \(tier.uppercased()) 权益 ✓"])
          return
        }
        self.resolveCall(id: callId, result: ["ok": false, "tier": self.settings.licenseTier, "error": offline.error ?? err ?? "激活码无效，请核对后重试"])
        return
      }

      let reason = (obj?["error"] as? String) ?? err ?? "激活码无效，请核对后重试"
      self.resolveCall(id: callId, result: ["ok": false, "tier": self.settings.licenseTier, "error": reason])
    }
  }

  private func handleDiscoverBlindspots(callId: Int, params: [String: Any]) {
    let input = (params["input"] as? String) ?? ""
    let batchIndex = (params["batchIndex"] as? Int) ?? 0
    let excluded = (params["excludeTitles"] as? [String]) ?? []

    // 1. Personal BYOK blindspot discovery (parity with Extension)
    if settings.enabled && !settings.apiKey.isEmpty && !input.isEmpty {
      let base = settings.baseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let lenses = [
        ["掀桌子方向", "核心能力上限", "体验/交互暗角", "防翻车与验收"],
        ["效率数量级跃升", "二次复用自由度", "传播与惊艳钩子", "新手零摩擦上手"],
        ["差异化护城河", "极端场景边界", "长期演进结构", "成本与收益杠杆"],
      ][batchIndex % 3]
      var sysLines = [
        "你是 DeluluPrompt「精准意图理解 + 认知破壁雷达」。",
        "先精准识别否定词（不是A而是B），绝不跑偏到被排除的内容；严格贴合用户自身领域。",
        "按 4 个透镜生成 4 张盲区卡片：1) \(lenses[0]) 2) \(lenses[1]) 3) \(lenses[2]) 4) \(lenses[3])。",
        "严格只返回 JSON：{\"scopeSummary\":\"聚焦：... ｜ 排除：...\",\"cards\":[{\"id\":\"1\",\"tag\":\"...\",\"title\":\"<=18字\",\"why\":\"<=32字\"}]}",
      ]
      if !settings.userProfile.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        sysLines.insert("用户背景：\(settings.userProfile)", at: 2)
      }
      if !excluded.isEmpty {
        sysLines.insert("禁止重复：\(excluded.suffix(12).joined(separator: "；"))", at: 3)
      }

      postJSON(
        urlStr: "\(base)/chat/completions",
        body: [
          "model": settings.model.isEmpty ? "deepseek-chat" : settings.model,
          "temperature": 0.85,
          "max_tokens": 800,
          "messages": [
            ["role": "system", "content": sysLines.joined(separator: "\n")],
            ["role": "user", "content": input],
          ],
        ],
        headers: ["Authorization": "Bearer \(settings.apiKey)"]
      ) { obj, _ in
        if let choices = obj?["choices"] as? [[String: Any]],
           let msg = choices.first?["message"] as? [String: Any],
           let raw = msg["content"] as? String,
           let start = raw.firstIndex(of: "{"),
           let end = raw.lastIndex(of: "}"),
           let jsonData = String(raw[start...end]).data(using: .utf8),
           let parsed = try? JSONSerialization.jsonObject(with: jsonData) as? [String: Any],
           let cards = parsed["cards"] as? [[String: Any]],
           !cards.isEmpty {
          self.resolveCall(id: callId, result: [
            "ok": true,
            "source": "ai",
            "scopeSummary": (parsed["scopeSummary"] as? String) ?? "",
            "cards": cards,
          ])
          return
        }
        self.fallbackCloudBlindspots(callId: callId, params: params)
      }
      return
    }

    fallbackCloudBlindspots(callId: callId, params: params)
  }

  private func fallbackCloudBlindspots(callId: Int, params: [String: Any]) {
    var payload = params
    if !settings.userProfile.isEmpty {
      payload["userProfile"] = settings.userProfile
    }
    postJSON(urlStr: "\(webOrigin)/api/blindspots", body: payload, headers: cloudHeaders()) { obj, _ in
      if let obj = obj, let cards = obj["cards"] as? [[String: Any]], !cards.isEmpty {
        self.resolveCall(id: callId, result: [
          "ok": true,
          "source": "ai",
          "scopeSummary": (obj["scopeSummary"] as? String) ?? "",
          "cards": cards,
        ])
      } else {
        self.resolveCall(id: callId, result: ["ok": false, "source": "local", "cards": []])
      }
    }
  }

  private func handleLlmRewrite(callId: Int, params: [String: Any]) {
    let input = (params["input"] as? String) ?? ""
    let testOnly = (params["testOnly"] as? Bool) ?? false
    let level = (params["level"] as? String) ?? "potato"
    let scopeSummary = (params["scopeSummary"] as? String) ?? ""
    let blindspots = (params["selectedBlindspots"] as? [[String: Any]]) ?? []

    if settings.enabled && !settings.apiKey.isEmpty {
      let base = settings.baseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      let levelRule: String
      switch level {
      case "mild":
        levelRule = "【档位：克制清晰版】语气克制专业、结构紧凑直接，保留用户原意并补齐 1–2 个关键边界与验收标准，不夸张不堆砌。"
      case "xqc":
        levelRule = "【档位：铁血狂暴监工版】语气高压犀利、零容忍任何敷衍套话！强制要求先质疑前提、给出 3 条真正冲突路线、自残式证伪 2 个极端反例，并用冷酷的量化验收红线封死所有偷懒退路。"
      default:
        levelRule = "【档位：100× 顶级专家版】超越人类常规认知上限，强制先质疑局限前提、给出 3 条冲突路线（稳妥/10×激进/反常识破局）、补齐核心盲区、自残式证伪并交付可直接落地的完整成品。"
      }

      var userSections: [String] = []
      if !settings.userProfile.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        userSections.append("用户身份与品味底色（静默贴合，勿机械复读）：\(settings.userProfile)")
      }
      if !scopeSummary.isEmpty {
        userSections.append("聚焦边界：\(scopeSummary)")
      }
      if !blindspots.isEmpty {
        let lines = blindspots.compactMap { b -> String? in
          guard let t = b["title"] as? String else { return nil }
          let w = (b["why"] as? String) ?? ""
          return "- \(t)：\(w)"
        }
        if !lines.isEmpty {
          userSections.append("必须深度揉进指令的盲区维度：\n" + lines.joined(separator: "\n"))
        }
      }
      userSections.append("用户原始需求：\n\(input)")

      let sys = "你是 DeluluPrompt 终极许愿式提示词编译器。\(levelRule) 输出结构清晰的 Markdown 终稿（含分段与编号），把用户真实需求直接融进指令，严禁留任何二次填空占位符。"
      let userPrompt = testOnly ? "Reply OK" : userSections.joined(separator: "\n\n")
      postJSON(
        urlStr: "\(base)/chat/completions",
        body: [
          "model": settings.model.isEmpty ? "deepseek-chat" : settings.model,
          "temperature": level == "mild" ? 0.5 : 0.75,
          "max_tokens": testOnly ? 8 : 6144,
          "messages": [
            ["role": "system", "content": sys],
            ["role": "user", "content": userPrompt],
          ],
        ],
        headers: ["Authorization": "Bearer \(settings.apiKey)"]
      ) { obj, err in
        if let choices = obj?["choices"] as? [[String: Any]],
           let msg = choices.first?["message"] as? [String: Any],
           let content = msg["content"] as? String {
          self.resolveCall(id: callId, result: ["ok": true, "text": content, "engine": "personal"])
        } else {
          self.resolveCall(id: callId, result: ["ok": false, "error": err ?? "LLM request failed"])
        }
      }
      return
    }

    // Fallback to cloud /api/delulu with full contract & license headers
    var cloudBody = params
    if !settings.userProfile.isEmpty {
      cloudBody["userProfile"] = settings.userProfile
    }
    postJSON(urlStr: "\(webOrigin)/api/delulu", body: cloudBody, headers: cloudHeaders()) { obj, err in
      if let text = obj?["rewritten"] as? String {
        let engineName = ((obj?["source"] as? String) == "local") ? "local" : "cloud"
        self.resolveCall(id: callId, result: ["ok": true, "text": text, "engine": engineName])
      } else {
        self.resolveCall(id: callId, result: ["ok": false, "error": err ?? "Offline"])
      }
    }
  }

  // MARK: - Injected window.deluluDesktop Bridge
  private static let bridgeBootstrapJS = """
  (function() {
    let nextId = 1;
    const pending = new Map();
    const listeners = { capturedText: new Set(), panelShown: new Set(), phaseChange: new Set(), updateAvailable: new Set(), showTopIsland: new Set() };

    window.__deluluResolve = function(msg) {
      const fn = pending.get(msg.id);
      if (fn) { pending.delete(msg.id); fn(msg.result); }
    };
    window.__deluluEmit = function(evt) {
      const set = listeners[evt.name];
      if (!set) return;
      for (const cb of set) { try { cb(evt.payload); } catch {} }
    };

    function call(method, ...args) {
      return new Promise((resolve) => {
        const id = nextId++;
        pending.set(id, resolve);
        window.webkit.messageHandlers.deluluBridge.postMessage({ id, method, args });
      });
    }
    function on(name, cb) {
      listeners[name].add(cb);
      return () => listeners[name].delete(cb);
    }

    window.deluluDesktop = {
      onCapturedText: (cb) => on('capturedText', cb),
      onPanelShown: (cb) => on('panelShown', cb),
      onPhaseChange: (cb) => on('phaseChange', cb),
      onUpdateAvailable: (cb) => on('updateAvailable', cb),
      onShowTopIslandChange: (cb) => on('showTopIsland', cb),
      getPhase: () => call('getPhase'),
      setPhase: (p) => call('setPhase', p),
      moveHorizontal: (x) => { void call('moveHorizontal', x); },
      commitHorizontal: () => call('commitHorizontal'),
      resetHorizontal: () => call('resetHorizontal'),
      openWebsite: (sub) => call('openWebsite', sub || ''),
      checkForUpdates: () => call('checkForUpdates'),
      openUpdateDownload: (u) => call('openUpdateDownload', u),
      getAccessibilityTrusted: () => call('getAccessibilityTrusted'),
      openAccessibilitySettings: () => call('openAccessibilitySettings'),
      activateLicense: (k) => call('activateLicense', k),
      readClipboard: () => call('readClipboard'),
      copyOnly: (t) => call('copyOnly', t),
      pasteBack: (t) => call('pasteBack', t),
      getSettings: () => call('getSettings'),
      saveSettings: (p) => call('saveSettings', p),
      discoverBlindspots: (p) => call('discoverBlindspots', p),
      llmRewrite: (p) => call('llmRewrite', p),
      getPin: () => call('getPin'),
      setPin: (b) => call('setPin', b),
      getAutoLaunch: () => call('getAutoLaunch'),
      setAutoLaunch: (b) => call('setAutoLaunch', b),
      getShowTopIsland: () => call('getShowTopIsland'),
      setShowTopIsland: (b) => call('setShowTopIsland', b),
      hide: () => { void call('hide'); },
    };
  })();
  """
}

@main
struct DeluluNativeMain {
  static func main() {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate
    app.run()
  }
}
