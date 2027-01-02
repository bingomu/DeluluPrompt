using System.Diagnostics;
using System.Drawing;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace DeluluPrompt;

internal sealed class DesktopSettings
{
    public int schemaVersion { get; set; } = 2;
    public string updatedBy { get; set; } = "desktop-win";
    public string clientVersion { get; set; } = "2.3.5";
    public string installId { get; set; } = Guid.NewGuid().ToString();
    public bool enabled { get; set; } = false;
    public string provider { get; set; } = "deepseek";
    public string baseUrl { get; set; } = "https://api.deepseek.com/v1";
    public string apiKey { get; set; } = "";
    public string model { get; set; } = "deepseek-chat";
    public double anchorRatio { get; set; } = 0.5;
    public bool showTopIsland { get; set; } = true;
    public string userProfile { get; set; } = "";
    public string licenseKey { get; set; } = "";
    public string licenseTier { get; set; } = "free";
}

internal sealed class DeluluForm : Form
{
    private const string AppVersion = "2.3.5";
    private const int MaxSupportedSchemaVersion = 2;
    private const int WmHotkey = 0x0312;
    private const int HotkeyId = 0x444C;
    private const uint ModAlt = 0x0001;
    private const uint ModShift = 0x0004;
    private const uint VkSpace = 0x20;

    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(90) };
    private readonly string _webOrigin = Environment.GetEnvironmentVariable("DELULU_WEB_ORIGIN") ?? "https://delulu.kitseed.app";
    private readonly string _licenseSecret = Environment.GetEnvironmentVariable("DELULU_LICENSE_SECRET") ?? "delulu-sandbox-license-secret-replace-in-prod";
    private readonly string _settingsPath;

    private readonly WebView2 _webView = new() { Dock = DockStyle.Fill };
    private readonly NotifyIcon _tray = new();
    private DesktopSettings _settings = new();
    private bool _readOnlyDegraded = false;
    private string _phase = "dormant";
    private bool _pinned = false;
    private IntPtr _lastForegroundHwnd = IntPtr.Zero;
    private readonly System.Windows.Forms.Timer _frontTracker = new() { Interval = 250 };

    [DllImport("user32.dll")]
    private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

    [DllImport("user32.dll")]
    private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    public DeluluForm()
    {
        var appData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "DeluluPrompt"
        );
        Directory.CreateDirectory(appData);
        _settingsPath = Path.Combine(appData, "settings.json");

        LoadSettings();

        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(11, 11, 14);
        Controls.Add(_webView);

        SetupTray();
        PositionPanel();

        _frontTracker.Tick += (_, _) => CaptureForegroundWindow();
        _frontTracker.Start();

        SystemEvents.DisplaySettingsChanged += (_, _) => BeginInvoke(PositionPanel);
        SystemEvents.PowerModeChanged += (_, e) =>
        {
            if (e.Mode == PowerModes.Resume) BeginInvoke(PositionPanel);
        };

        Load += async (_, _) => await InitWebViewAsync();
        FormClosed += (_, _) =>
        {
            UnregisterHotKey(Handle, HotkeyId);
            _tray.Visible = false;
            _tray.Dispose();
        };
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        RegisterHotKey(Handle, HotkeyId, ModAlt | ModShift, VkSpace);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WmHotkey && m.WParam.ToInt32() == HotkeyId)
        {
            ToggleUnfurled();
            return;
        }
        base.WndProc(ref m);
    }

    private void SetupTray()
    {
        _tray.Text = "DeluluPrompt (Alt+Shift+Space)";
        _tray.Icon = SystemIcons.Application;
        var menu = new ContextMenuStrip();
        menu.Items.Add("展开许愿卷轴 (Alt+Shift+Space)", null, (_, _) => ToggleUnfurled());
        menu.Items.Add("显示 / 隐藏顶部刘海", null, (_, _) =>
        {
            _settings.showTopIsland = !_settings.showTopIsland;
            PersistSettings();
            ApplyTopIslandVisibility();
        });
        menu.Items.Add("打开官网许愿典籍库", null, (_, _) => OpenUrl($"{_webOrigin}/library"));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出 DeluluPrompt", null, (_, _) => Application.Exit());
        _tray.ContextMenuStrip = menu;
        _tray.DoubleClick += (_, _) => ToggleUnfurled();
        _tray.Visible = true;
    }

    private async Task InitWebViewAsync()
    {
        var userDataDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "DeluluPrompt",
            "WebView2"
        );
        var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
        await _webView.EnsureCoreWebView2Async(env);

        var webRoot = Path.Combine(AppContext.BaseDirectory, "web");
        if (!Directory.Exists(webRoot))
        {
            webRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "dist"));
        }

        _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
            "delulu.app",
            webRoot,
            CoreWebView2HostResourceAccessKind.Allow
        );
        _webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
        await _webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(BridgeBootstrapJs);
        _webView.CoreWebView2.Navigate("https://delulu.app/index.html");

        ApplyTopIslandVisibility();
    }

    private void LoadSettings()
    {
        if (!File.Exists(_settingsPath)) return;
        try
        {
            var raw = File.ReadAllText(_settingsPath);
            var node = JsonNode.Parse(raw);
            var fileSchema = node?["schemaVersion"]?.GetValue<int>() ?? 1;
            if (fileSchema > MaxSupportedSchemaVersion)
            {
                _readOnlyDegraded = true;
                return;
            }
            var decoded = JsonSerializer.Deserialize<DesktopSettings>(raw);
            if (decoded != null)
            {
                _settings = decoded;
                if (_settings.schemaVersion < MaxSupportedSchemaVersion)
                {
                    _settings.schemaVersion = MaxSupportedSchemaVersion;
                    PersistSettings();
                }
            }
        }
        catch
        {
            // Keep default settings
        }
    }

    private void PersistSettings()
    {
        if (_readOnlyDegraded) return;
        _settings.schemaVersion = MaxSupportedSchemaVersion;
        _settings.updatedBy = "desktop-win";
        _settings.clientVersion = AppVersion;
        try
        {
            File.WriteAllText(_settingsPath, JsonSerializer.Serialize(_settings));
        }
        catch
        {
            // Ignore write errors
        }
    }

    private void CaptureForegroundWindow()
    {
        var fg = GetForegroundWindow();
        if (fg != IntPtr.Zero && fg != Handle)
        {
            _lastForegroundHwnd = fg;
        }
    }

    private Size SizeForPhase(string p) => p switch
    {
        "peek" => new Size(348, 58),
        "unfurled" => new Size(580, 576),
        _ => new Size(176, 26),
    };

    private void PositionPanel()
    {
        var screen = Screen.FromPoint(Cursor.Position).WorkingArea;
        var sz = SizeForPhase(_phase);
        var ratio = Math.Clamp(_settings.anchorRatio, 0.08, 0.92);
        var minX = screen.Left + 12;
        var maxX = Math.Max(minX, screen.Right - sz.Width - 12);
        var x = (int)Math.Round(minX + (maxX - minX) * ratio);
        var y = screen.Top + (_phase == "dormant" ? 2 : 6);
        Bounds = new Rectangle(x, y, sz.Width, sz.Height);
    }

    private void ApplyTopIslandVisibility()
    {
        if (_phase == "dormant")
        {
            Visible = _settings.showTopIsland;
        }
        EmitEvent("showTopIsland", _settings.showTopIsland);
    }

    private void ToggleUnfurled()
    {
        SetPhase(_phase == "unfurled" ? "dormant" : "unfurled");
    }

    private void SetPhase(string next)
    {
        if (next == "unfurled") CaptureForegroundWindow();
        _phase = next;
        PositionPanel();
        if (next == "unfurled")
        {
            Visible = true;
            Activate();
            var clip = "";
            try { if (Clipboard.ContainsText()) clip = Clipboard.GetText(); } catch { }
            EmitEvent("panelShown", new { clipboardText = clip, sourceApp = "", windowTitle = "" });
        }
        else if (next == "dormant" && !_settings.showTopIsland)
        {
            Visible = false;
        }
        EmitEvent("phaseChange", _phase);
    }

    private void EmitEvent(string name, object? payload)
    {
        if (_webView.CoreWebView2 == null) return;
        var json = JsonSerializer.Serialize(new { name, payload });
        BeginInvoke(() => _webView.CoreWebView2?.ExecuteScriptAsync($"window.__deluluEmit && window.__deluluEmit({json});"));
    }

    private void ResolveCall(int id, object? result)
    {
        if (_webView.CoreWebView2 == null) return;
        var json = JsonSerializer.Serialize(new { id, result });
        BeginInvoke(() => _webView.CoreWebView2?.ExecuteScriptAsync($"window.__deluluResolve && window.__deluluResolve({json});"));
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            var doc = JsonNode.Parse(e.WebMessageAsJson);
            var id = doc?["id"]?.GetValue<int>() ?? 0;
            var method = doc?["method"]?.GetValue<string>() ?? "";
            var args = doc?["args"]?.AsArray();

            switch (method)
            {
                case "getPhase":
                    ResolveCall(id, _phase);
                    break;
                case "setPhase":
                    SetPhase(args?[0]?.GetValue<string>() ?? "dormant");
                    ResolveCall(id, _phase);
                    break;
                case "hide":
                    SetPhase("dormant");
                    ResolveCall(id, true);
                    break;
                case "moveHorizontal":
                    var sx = args?[0]?.GetValue<double>() ?? 0;
                    var wa = Screen.FromPoint(Cursor.Position).WorkingArea;
                    _settings.anchorRatio = Math.Clamp((sx - wa.Left) / Math.Max(1.0, wa.Width), 0.08, 0.92);
                    PositionPanel();
                    ResolveCall(id, _settings.anchorRatio);
                    break;
                case "commitHorizontal":
                    PersistSettings();
                    ResolveCall(id, _settings.anchorRatio);
                    break;
                case "resetHorizontal":
                    _settings.anchorRatio = 0.5;
                    PersistSettings();
                    PositionPanel();
                    ResolveCall(id, 0.5);
                    break;
                case "getSettings":
                    ResolveCall(id, _settings);
                    break;
                case "saveSettings":
                    if (args?[0] is JsonObject patch)
                    {
                        ApplySettingsPatch(patch);
                        PersistSettings();
                    }
                    ResolveCall(id, _settings);
                    break;
                case "getPin":
                    ResolveCall(id, _pinned);
                    break;
                case "setPin":
                    _pinned = args?[0]?.GetValue<bool>() ?? false;
                    ResolveCall(id, _pinned);
                    break;
                case "getAutoLaunch":
                    ResolveCall(id, IsAutoLaunchEnabled());
                    break;
                case "setAutoLaunch":
                    SetAutoLaunch(args?[0]?.GetValue<bool>() ?? false);
                    ResolveCall(id, IsAutoLaunchEnabled());
                    break;
                case "getShowTopIsland":
                    ResolveCall(id, _settings.showTopIsland);
                    break;
                case "setShowTopIsland":
                    _settings.showTopIsland = args?[0]?.GetValue<bool>() ?? true;
                    PersistSettings();
                    ApplyTopIslandVisibility();
                    ResolveCall(id, _settings.showTopIsland);
                    break;
                case "readClipboard":
                    var txt = "";
                    try { if (Clipboard.ContainsText()) txt = Clipboard.GetText(); } catch { }
                    ResolveCall(id, txt);
                    break;
                case "copyOnly":
                    var copyText = args?[0]?.GetValue<string>() ?? "";
                    if (!string.IsNullOrEmpty(copyText)) Clipboard.SetText(copyText);
                    ResolveCall(id, true);
                    break;
                case "pasteBack":
                    var pasteText = args?[0]?.GetValue<string>() ?? "";
                    if (!string.IsNullOrEmpty(pasteText)) Clipboard.SetText(pasteText);
                    SetPhase("dormant");
                    if (_lastForegroundHwnd != IntPtr.Zero)
                    {
                        SetForegroundWindow(_lastForegroundHwnd);
                        await Task.Delay(180);
                        SendKeys.SendWait("^v");
                    }
                    ResolveCall(id, new { ok = true });
                    break;
                case "getAccessibilityTrusted":
                    // Windows does not require macOS-style Accessibility permissions for SendKeys
                    ResolveCall(id, true);
                    break;
                case "openAccessibilitySettings":
                    ResolveCall(id, true);
                    break;
                case "openWebsite":
                    var sub = args?[0]?.GetValue<string>() ?? "";
                    var full = string.IsNullOrEmpty(sub) ? _webOrigin : $"{_webOrigin}{(sub.StartsWith('/') ? sub : "/" + sub)}";
                    OpenUrl(full);
                    ResolveCall(id, true);
                    break;
                case "openUpdateDownload":
                    OpenUrl(args?[0]?.GetValue<string>() ?? "");
                    ResolveCall(id, true);
                    break;
                case "checkForUpdates":
                    ResolveCall(id, await CheckUpdatesAsync());
                    break;
                case "activateLicense":
                    ResolveCall(id, await ActivateLicenseAsync(args?[0]?.GetValue<string>() ?? ""));
                    break;
                case "discoverBlindspots":
                    ResolveCall(id, await DiscoverBlindspotsAsync(args?[0] as JsonObject ?? new JsonObject()));
                    break;
                case "llmRewrite":
                    ResolveCall(id, await LlmRewriteAsync(args?[0] as JsonObject ?? new JsonObject()));
                    break;
                default:
                    ResolveCall(id, null);
                    break;
            }
        }
        catch
        {
            // Never crash UI loop
        }
    }

    private void ApplySettingsPatch(JsonObject patch)
    {
        if (patch["enabled"] != null) _settings.enabled = patch["enabled"]!.GetValue<bool>();
        if (patch["provider"] != null) _settings.provider = patch["provider"]!.GetValue<string>();
        if (patch["baseUrl"] != null) _settings.baseUrl = patch["baseUrl"]!.GetValue<string>();
        if (patch["apiKey"] != null) _settings.apiKey = patch["apiKey"]!.GetValue<string>();
        if (patch["model"] != null) _settings.model = patch["model"]!.GetValue<string>();
        if (patch["anchorRatio"] != null) _settings.anchorRatio = patch["anchorRatio"]!.GetValue<double>();
        if (patch["showTopIsland"] != null) _settings.showTopIsland = patch["showTopIsland"]!.GetValue<bool>();
        if (patch["userProfile"] != null) _settings.userProfile = patch["userProfile"]!.GetValue<string>();
        if (patch["licenseKey"] != null) _settings.licenseKey = patch["licenseKey"]!.GetValue<string>();
        if (patch["licenseTier"] != null) _settings.licenseTier = patch["licenseTier"]!.GetValue<string>();
    }

    private static bool IsAutoLaunchEnabled()
    {
        using var key = Registry.CurrentUser.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Run", false);
        return key?.GetValue("DeluluPrompt") != null;
    }

    private static void SetAutoLaunch(bool enabled)
    {
        using var key = Registry.CurrentUser.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Run", true);
        if (key == null) return;
        if (enabled) key.SetValue("DeluluPrompt", $"\"{Environment.ProcessPath}\"");
        else key.DeleteValue("DeluluPrompt", false);
    }

    private static void OpenUrl(string url)
    {
        if (string.IsNullOrWhiteSpace(url)) return;
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    private static byte[]? Base64UrlDecode(string s)
    {
        var padded = s.Replace('-', '+').Replace('_', '/');
        var rem = padded.Length % 4;
        if (rem > 0) padded += new string('=', 4 - rem);
        try { return Convert.FromBase64String(padded); } catch { return null; }
    }

    private (bool ok, string? tier, string? error) VerifyLicenseOffline(string key)
    {
        var trimmed = key.Trim();
        var dot = trimmed.LastIndexOf('.');
        if (dot <= 0) return (false, null, "激活码格式无效，请检查是否完整复制");
        var body = trimmed[..dot];
        var sig = trimmed[(dot + 1)..];
        if (!body.StartsWith("DLP-PRO-") && !body.StartsWith("DLP-GEEK-"))
            return (false, null, "激活码前缀无效（应以 DLP-PRO- 或 DLP-GEEK- 开头）");

        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_licenseSecret));
        var expected = Base64UrlEncode(hmac.ComputeHash(Encoding.UTF8.GetBytes(body)));
        if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(sig), Encoding.UTF8.GetBytes(expected)))
            return (false, null, "激活码签名无效，请核对后重试");

        var encoded = body.StartsWith("DLP-PRO-") ? body[8..] : body[9..];
        var payloadBytes = Base64UrlDecode(encoded);
        if (payloadBytes == null) return (false, null, "激活码内容解析失败");
        try
        {
            var obj = JsonNode.Parse(Encoding.UTF8.GetString(payloadBytes));
            var tier = obj?["tier"]?.GetValue<string>();
            var keyId = obj?["keyId"]?.GetValue<string>();
            if (string.IsNullOrEmpty(tier) || string.IsNullOrEmpty(keyId))
                return (false, null, "激活码字段不完整");
            return (true, tier, null);
        }
        catch
        {
            return (false, null, "激活码内容解析失败");
        }
    }

    private HttpRequestMessage BuildCloudPost(string url, object payload)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Add("X-Delulu-Client", "desktop");
        req.Headers.Add("X-Delulu-Client-Version", AppVersion);
        req.Headers.Add("X-Delulu-Schema-Version", MaxSupportedSchemaVersion.ToString());
        req.Headers.Add("X-Delulu-Install-Id", _settings.installId);
        if (!string.IsNullOrWhiteSpace(_settings.licenseKey))
            req.Headers.Add("X-Delulu-License-Key", _settings.licenseKey);
        return req;
    }

    private static int CompareSemver(string aRaw, string bRaw)
    {
        static int[] Parse(string raw)
        {
            var clean = raw.Trim().TrimStart('v', 'V').Split('-')[0];
            return clean.Split('.').Select(s => int.TryParse(s, out var n) ? n : 0).ToArray();
        }
        var a = Parse(aRaw);
        var b = Parse(bRaw);
        var len = Math.Max(Math.Max(a.Length, b.Length), 3);
        for (var i = 0; i < len; i++)
        {
            var av = i < a.Length ? a[i] : 0;
            var bv = i < b.Length ? b[i] : 0;
            if (av > bv) return 1;
            if (av < bv) return -1;
        }
        return 0;
    }

    private async Task<object> CheckUpdatesAsync()
    {
        try
        {
            var raw = await Http.GetStringAsync($"{_webOrigin}/api/desktop/update?current={AppVersion}&platform=win");
            if (JsonNode.Parse(raw) is JsonObject parsed)
            {
                var latest = parsed["latestVersion"]?.GetValue<string>()
                    ?? parsed["version"]?.GetValue<string>()
                    ?? AppVersion;
                var hasUpdate = parsed["hasUpdate"]?.GetValue<bool>()
                    ?? (CompareSemver(latest, AppVersion) > 0);
                parsed["hasUpdate"] = hasUpdate;
                parsed["currentVersion"] = AppVersion;
                parsed["latestVersion"] = latest;
                return parsed;
            }
            return new { hasUpdate = false, currentVersion = AppVersion, latestVersion = AppVersion, notes = "", downloadUrl = "" };
        }
        catch
        {
            return new { hasUpdate = false, currentVersion = AppVersion, latestVersion = AppVersion, notes = "", downloadUrl = "" };
        }
    }

    private async Task<object> ActivateLicenseAsync(string key)
    {
        var trimmed = key.Trim();
        try
        {
            using var req = BuildCloudPost($"{_webOrigin}/api/billing/activate", new { licenseKey = trimmed, deviceId = Environment.MachineName });
            using var res = await Http.SendAsync(req);
            var raw = await res.Content.ReadAsStringAsync();
            var obj = JsonNode.Parse(raw);
            var isOk = (obj?["ok"]?.GetValue<bool>() ?? false) || (obj?["valid"]?.GetValue<bool>() ?? false);
            if (res.IsSuccessStatusCode && isOk)
            {
                var tier = obj?["license"]?["tier"]?.GetValue<string>()
                    ?? obj?["tier"]?.GetValue<string>()
                    ?? (trimmed.StartsWith("DLP-GEEK-", StringComparison.OrdinalIgnoreCase) ? "geek" : "pro");
                _settings.licenseKey = trimmed;
                _settings.licenseTier = tier;
                PersistSettings();
                return new { ok = true, tier, message = $"已激活 {tier.ToUpperInvariant()} 权益" };
            }
            return new { ok = false, tier = _settings.licenseTier, error = obj?["error"]?.GetValue<string>() ?? "激活码无效" };
        }
        catch
        {
            var offline = VerifyLicenseOffline(trimmed);
            if (offline.ok && offline.tier != null)
            {
                _settings.licenseKey = trimmed;
                _settings.licenseTier = offline.tier;
                PersistSettings();
                return new { ok = true, tier = offline.tier, message = $"已离线验签激活 {offline.tier.ToUpperInvariant()} 权益 ✓" };
            }
            return new { ok = false, tier = _settings.licenseTier, error = offline.error ?? "激活码无效，请核对后重试" };
        }
    }

    private async Task<object> DiscoverBlindspotsAsync(JsonObject p)
    {
        var input = p["input"]?.GetValue<string>() ?? "";
        var batchIndex = p["batchIndex"]?.GetValue<int>() ?? 0;
        var excludeTitles = p["excludeTitles"] is JsonArray exArr
            ? exArr.Select(x => x?.GetValue<string>() ?? "").Where(s => !string.IsNullOrWhiteSpace(s)).TakeLast(12).ToList()
            : new List<string>();

        if (_settings.enabled && !string.IsNullOrWhiteSpace(_settings.apiKey) && !string.IsNullOrWhiteSpace(input))
        {
            try
            {
                var lensSets = new[]
                {
                    new[] { "掀桌子方向", "核心能力上限", "体验/交互暗角", "防翻车与验收" },
                    new[] { "效率数量级跃升", "二次复用自由度", "传播与惊艳钩子", "新手零摩擦上手" },
                    new[] { "差异化护城河", "极端场景边界", "长期演进结构", "成本与收益杠杆" },
                };
                var lenses = lensSets[Math.Abs(batchIndex) % lensSets.Length];
                var sysLines = new List<string>
                {
                    "你是 DeluluPrompt「精准意图理解 + 认知破壁雷达」。",
                    "先精准识别否定词（不是A而是B），绝不跑偏到被排除的内容；严格贴合用户自身领域。",
                };
                if (!string.IsNullOrWhiteSpace(_settings.userProfile))
                {
                    sysLines.Add($"用户背景：{_settings.userProfile.Trim()}");
                }
                if (excludeTitles.Count > 0)
                {
                    sysLines.Add($"禁止重复：{string.Join("；", excludeTitles)}");
                }
                sysLines.Add($"按 4 个透镜生成 4 张盲区卡片：1) {lenses[0]} 2) {lenses[1]} 3) {lenses[2]} 4) {lenses[3]}。");
                sysLines.Add("严格只返回 JSON：{\"scopeSummary\":\"聚焦：... ｜ 排除：...\",\"cards\":[{\"id\":\"1\",\"tag\":\"...\",\"title\":\"<=18字\",\"why\":\"<=32字\"}]}");

                var baseUrl = _settings.baseUrl.TrimEnd('/');
                using var req = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/chat/completions");
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _settings.apiKey.Trim());
                req.Content = new StringContent(JsonSerializer.Serialize(new
                {
                    model = string.IsNullOrWhiteSpace(_settings.model) ? "deepseek-chat" : _settings.model,
                    temperature = 0.85,
                    max_tokens = 800,
                    messages = new[] { new { role = "system", content = string.Join("\n", sysLines) }, new { role = "user", content = input } }
                }), Encoding.UTF8, "application/json");
                using var res = await Http.SendAsync(req);
                if (res.IsSuccessStatusCode)
                {
                    var raw = await res.Content.ReadAsStringAsync();
                    var content = JsonNode.Parse(raw)?["choices"]?[0]?["message"]?["content"]?.GetValue<string>() ?? "";
                    var s = content.IndexOf('{');
                    var e = content.LastIndexOf('}');
                    if (s >= 0 && e > s)
                    {
                        var parsed = JsonNode.Parse(content[s..(e + 1)]);
                        if (parsed?["cards"] is JsonArray arr && arr.Count > 0)
                        {
                            return new { ok = true, source = "ai", scopeSummary = parsed["scopeSummary"]?.GetValue<string>() ?? "", cards = arr };
                        }
                    }
                }
            }
            catch { }
        }

        try
        {
            p["userProfile"] = _settings.userProfile;
            using var req = BuildCloudPost($"{_webOrigin}/api/blindspots", p);
            using var res = await Http.SendAsync(req);
            if (res.IsSuccessStatusCode)
            {
                var obj = JsonNode.Parse(await res.Content.ReadAsStringAsync());
                if (obj?["cards"] is JsonArray arr && arr.Count > 0)
                {
                    return new { ok = true, source = "ai", scopeSummary = obj["scopeSummary"]?.GetValue<string>() ?? "", cards = arr };
                }
            }
        }
        catch { }

        return new { ok = false, source = "local", cards = Array.Empty<object>() };
    }

    private async Task<object> LlmRewriteAsync(JsonObject p)
    {
        var input = p["input"]?.GetValue<string>() ?? "";
        var testOnly = p["testOnly"]?.GetValue<bool>() ?? false;
        var level = p["level"]?.GetValue<string>() ?? "potato";
        var scopeSummary = p["scopeSummary"]?.GetValue<string>() ?? "";
        var boostLevel = p["boostLevel"]?.GetValue<int>() ?? 0;

        if (_settings.enabled && !string.IsNullOrWhiteSpace(_settings.apiKey))
        {
            try
            {
                var levelRule = level switch
                {
                    "mild" => "【档位：克制清晰版】语气克制专业、结构紧凑直接，保留用户原意并补齐 1–2 个关键边界与验收标准，不夸张不堆砌。",
                    "xqc" => "【档位：铁血狂暴监工版】语气高压犀利、零容忍任何敷衍套话！强制要求先质疑前提、给出 3 条真正冲突路线、自残式证伪 2 个极端反例，并用冷酷的量化验收红线封死所有偷懒退路。",
                    _ => "【档位：100× 顶级专家版】超越人类常规认知上限，强制先质疑局限前提、给出 3 条冲突路线（稳妥/10×激进/反常识破局）、补齐核心盲区、自残式证伪并交付可直接落地的完整成品。",
                };
                var boostRule = boostLevel > 0
                    ? $"【额外加压 ×{boostLevel}】比常规版本更尖锐、更苛刻，严禁常规平庸解与任何占位符。"
                    : "";

                var userSections = new List<string>();
                if (!string.IsNullOrWhiteSpace(_settings.userProfile))
                {
                    userSections.Add($"用户身份与品味底色（静默贴合，勿机械复读）：{_settings.userProfile.Trim()}");
                }
                if (!string.IsNullOrWhiteSpace(scopeSummary))
                {
                    userSections.Add($"聚焦边界：{scopeSummary}");
                }
                if (p["selectedBlindspots"] is JsonArray blindspots && blindspots.Count > 0)
                {
                    var lines = blindspots
                        .OfType<JsonObject>()
                        .Select(b =>
                        {
                            var t = b["title"]?.GetValue<string>() ?? "";
                            var w = b["why"]?.GetValue<string>() ?? "";
                            return string.IsNullOrWhiteSpace(t) ? null : $"- {t}：{w}";
                        })
                        .Where(line => line != null)
                        .ToList();
                    if (lines.Count > 0)
                    {
                        userSections.Add("必须深度揉进指令的盲区维度：\n" + string.Join("\n", lines));
                    }
                }
                userSections.Add($"用户原始需求：\n{input}");

                var baseUrl = _settings.baseUrl.TrimEnd('/');
                using var req = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/chat/completions");
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _settings.apiKey.Trim());
                var sys = $"你是 DeluluPrompt 终极许愿式提示词编译器。{levelRule}{boostRule} 输出结构清晰的 Markdown 终稿（含分段与编号），把用户真实需求直接融进指令，严禁留任何二次填空占位符。";
                var userMsg = testOnly ? "Reply OK" : string.Join("\n\n", userSections);
                req.Content = new StringContent(JsonSerializer.Serialize(new
                {
                    model = string.IsNullOrWhiteSpace(_settings.model) ? "deepseek-chat" : _settings.model,
                    temperature = level == "mild" ? 0.5 : 0.75,
                    max_tokens = testOnly ? 8 : 6144,
                    messages = new[] { new { role = "system", content = sys }, new { role = "user", content = userMsg } }
                }), Encoding.UTF8, "application/json");
                using var res = await Http.SendAsync(req);
                if (res.IsSuccessStatusCode)
                {
                    var content = JsonNode.Parse(await res.Content.ReadAsStringAsync())?["choices"]?[0]?["message"]?["content"]?.GetValue<string>();
                    if (!string.IsNullOrWhiteSpace(content))
                        return new { ok = true, text = content, engine = "personal" };
                }
            }
            catch (Exception ex)
            {
                return new { ok = false, error = ex.Message };
            }
        }

        try
        {
            p["userProfile"] = _settings.userProfile;
            using var req = BuildCloudPost($"{_webOrigin}/api/delulu", p);
            using var res = await Http.SendAsync(req);
            if (res.IsSuccessStatusCode)
            {
                var obj = JsonNode.Parse(await res.Content.ReadAsStringAsync());
                var rewritten = obj?["rewritten"]?.GetValue<string>();
                if (!string.IsNullOrWhiteSpace(rewritten))
                {
                    var engine = obj?["source"]?.GetValue<string>() == "local" ? "local" : "cloud";
                    return new { ok = true, text = rewritten, engine };
                }
            }
        }
        catch { }

        return new { ok = false, error = "Offline" };
    }

    private const string BridgeBootstrapJs = """
    (function() {
      let nextId = 1;
      const pending = new Map();
      const listeners = { capturedText: new Set(), panelShown: new Set(), phaseChange: new Set(), updateAvailable: new Set(), showTopIsland: new Set() };
      window.__deluluResolve = function(msg) { const fn = pending.get(msg.id); if (fn) { pending.delete(msg.id); fn(msg.result); } };
      window.__deluluEmit = function(evt) { const set = listeners[evt.name]; if (!set) return; for (const cb of set) { try { cb(evt.payload); } catch {} } };
      function call(method, ...args) {
        return new Promise((resolve) => {
          const id = nextId++;
          pending.set(id, resolve);
          window.chrome.webview.postMessage({ id, method, args });
        });
      }
      function on(name, cb) { listeners[name].add(cb); return () => listeners[name].delete(cb); }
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
    """;
}

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new DeluluForm());
    }
}
