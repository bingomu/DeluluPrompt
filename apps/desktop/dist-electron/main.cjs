"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const DEFAULT_LLM_SETTINGS = {
    enabled: false,
    provider: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    anchorRatio: 0.5,
    showTopIsland: true,
    userProfile: '',
    licenseKey: '',
    licenseTier: 'free',
};
const CLOUD_BASE_URL = (process.env.DELULU_CLOUD_URL || 'http://localhost:4817').replace(/\/+$/, '');
function getOrCreateInstallId() {
    const file = node_path_1.default.join(electron_1.app.getPath('userData'), 'delulu-install-id.txt');
    try {
        if (node_fs_1.default.existsSync(file)) {
            const existing = node_fs_1.default.readFileSync(file, 'utf8').trim();
            if (existing)
                return existing;
        }
        const created = `desk_${Date.now().toString(36)}_${Math.random()
            .toString(36)
            .slice(2, 10)}`;
        node_fs_1.default.writeFileSync(file, created, 'utf8');
        return created;
    }
    catch {
        return `desk_ephemeral_${process.pid}`;
    }
}
async function fetchWithTimeout(url, init, timeoutMs = 18000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    }
    finally {
        clearTimeout(timer);
    }
}
function getSettingsPath() {
    return node_path_1.default.join(electron_1.app.getPath('userData'), 'delulu-settings.json');
}
function loadDesktopSettings() {
    try {
        const file = getSettingsPath();
        if (node_fs_1.default.existsSync(file)) {
            const raw = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
            return { ...DEFAULT_LLM_SETTINGS, ...raw };
        }
    }
    catch {
        // Fallback to defaults
    }
    return { ...DEFAULT_LLM_SETTINGS };
}
function saveDesktopSettings(patch) {
    const next = { ...loadDesktopSettings(), ...patch };
    try {
        node_fs_1.default.writeFileSync(getSettingsPath(), JSON.stringify(next, null, 2), 'utf8');
    }
    catch {
        // Ignore write failure
    }
    return next;
}
let mainWindow = null;
let tray = null;
let lastFrontmostApp = null;
let lastFrontmostWindowTitle = null;
let isPinned = false; // In v2 Top Scroll Island, clicking outside gracefully rolls the scroll back up into the top island unless pinned
let currentPhase = 'dormant';
let lastClipboardSnapshot = '';
let anchorRatio = 0.5; // Horizontal top-rail anchor ratio (0.10 .. 0.90), persisted in settings
let showTopIsland = true; // Whether to show the dormant top-edge notch capsule when collapsed
const PHASE_SIZES = {
    dormant: { width: 176, height: 26 },
    peek: { width: 348, height: 58 },
    unfurled: { width: 580, height: 576 },
};
const APP_VERSION = '2.3.3';
function parseSemver(v) {
    const clean = v.trim().replace(/^v/i, '');
    const [core, pre = ''] = clean.split('-');
    const [maj = 0, min = 0, pat = 0] = core.split('.').map((n) => Number(n) || 0);
    return [maj, min, pat, pre];
}
function isNewerVersion(latest, current) {
    const [lMaj, lMin, lPat, lPre] = parseSemver(latest);
    const [cMaj, cMin, cPat, cPre] = parseSemver(current);
    if (lMaj !== cMaj)
        return lMaj > cMaj;
    if (lMin !== cMin)
        return lMin > cMin;
    if (lPat !== cPat)
        return lPat > cPat;
    // Release > pre-release (e.g. 2.2.0 > 2.2.0-alpha.2)
    if (!lPre && cPre)
        return true;
    if (lPre && !cPre)
        return false;
    return lPre > cPre;
}
async function checkForDesktopUpdates() {
    try {
        const res = await fetchWithTimeout(`${CLOUD_BASE_URL}/api/desktop/update`, { method: 'GET', headers: { Accept: 'application/json' } }, 8000);
        if (!res.ok) {
            return {
                hasUpdate: false,
                currentVersion: APP_VERSION,
                latestVersion: APP_VERSION,
                notes: '',
                downloadUrl: '',
                error: `HTTP ${res.status}`,
            };
        }
        const data = (await res.json());
        const latest = (data.version || APP_VERSION).trim();
        const hasUpdate = isNewerVersion(latest, APP_VERSION);
        const result = {
            hasUpdate,
            currentVersion: APP_VERSION,
            latestVersion: latest,
            notes: data.notes || '',
            downloadUrl: data.downloadUrl || `${CLOUD_BASE_URL}`,
        };
        if (hasUpdate && mainWindow) {
            mainWindow.webContents.send('delulu:updateAvailable', result);
        }
        return result;
    }
    catch (err) {
        return {
            hasUpdate: false,
            currentVersion: APP_VERSION,
            latestVersion: APP_VERSION,
            notes: '',
            downloadUrl: '',
            error: err instanceof Error ? err.message : 'Network error',
        };
    }
}
const HOTKEY = 'Alt+Shift+Space'; // macOS: ⌥⇧Space, Windows/Linux: Alt+Shift+Space (zero Chrome DevTools conflict)
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function getFrontmostContext() {
    return new Promise((resolve) => {
        if (process.platform !== 'darwin') {
            return resolve({ appName: null, windowTitle: null });
        }
        const script = [
            'tell application "System Events"',
            'set fp to first application process whose frontmost is true',
            'set appName to name of fp',
            'set winTitle to ""',
            'try',
            'set winTitle to name of front window of fp',
            'end try',
            'return appName & "|||" & winTitle',
            'end tell',
        ].join('\n');
        (0, node_child_process_1.execFile)('osascript', ['-e', script], (err, stdout) => {
            if (err)
                return resolve({ appName: null, windowTitle: null });
            const [rawApp, rawWin] = stdout.trim().split('|||');
            const appName = (rawApp || '').trim();
            if (!appName || appName === 'Electron' || appName === electron_1.app.getName()) {
                return resolve({ appName: null, windowTitle: null });
            }
            const cleanTitle = (rawWin || '').trim().slice(0, 48) || null;
            resolve({ appName, windowTitle: cleanTitle });
        });
    });
}
function sendKeystroke(key, targetApp) {
    return new Promise((resolve) => {
        if (process.platform === 'darwin') {
            const lines = [
                targetApp ? `tell application "${targetApp.replace(/"/g, '\\"')}" to activate` : '',
                targetApp ? 'delay 0.12' : '',
                `tell application "System Events" to keystroke "${key}" using command down`,
            ].filter(Boolean);
            const args = lines.flatMap((l) => ['-e', l]);
            (0, node_child_process_1.execFile)('osascript', args, (err, _stdout, stderr) => {
                if (err) {
                    return resolve({ ok: false, error: stderr || err.message });
                }
                resolve({ ok: true });
            });
        }
        else if (process.platform === 'win32') {
            const ps = `$wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys('^${key}')`;
            (0, node_child_process_1.execFile)('powershell', ['-NoProfile', '-Command', ps], (err) => {
                resolve({ ok: !err, error: err?.message });
            });
        }
        else {
            resolve({ ok: false, error: 'Unsupported platform' });
        }
    });
}
async function captureSelectionOrClipboard() {
    const before = electron_1.clipboard.readText().trim();
    await sendKeystroke('c');
    await sleep(110);
    const after = electron_1.clipboard.readText().trim();
    const latest = after || before;
    const changed = latest.length > 0 && latest !== lastClipboardSnapshot;
    if (latest) {
        lastClipboardSnapshot = latest;
    }
    return { text: latest, changed };
}
function clampAnchorRatio(ratio) {
    return Math.max(0.1, Math.min(0.9, ratio));
}
function anchorWindowToTopCenter(phase, targetDisplay) {
    if (!mainWindow)
        return;
    const display = targetDisplay ??
        electron_1.screen.getDisplayNearestPoint(electron_1.screen.getCursorScreenPoint());
    const { width, height } = PHASE_SIZES[phase];
    const centerX = display.bounds.x + display.bounds.width * anchorRatio;
    const minX = display.bounds.x + 8;
    const maxX = display.bounds.x + display.bounds.width - width - 8;
    const x = Math.round(Math.max(minX, Math.min(maxX, centerX - width / 2)));
    // Weld flush to the very top edge of the display (menu bar / notch level)
    const y = Math.round(display.bounds.y);
    mainWindow.setBounds({ x, y, width, height }, false);
}
function setIslandPhase(phase, activateFocus = false) {
    if (!mainWindow)
        createWindow();
    if (!mainWindow)
        return;
    currentPhase = phase;
    mainWindow.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
    });
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    const cursorDisplay = electron_1.screen.getDisplayNearestPoint(electron_1.screen.getCursorScreenPoint());
    anchorWindowToTopCenter(phase, cursorDisplay);
    if (phase === 'unfurled' && activateFocus) {
        if (process.platform === 'darwin') {
            electron_1.app.focus({ steal: true });
        }
        mainWindow.show();
        mainWindow.moveTop();
        mainWindow.focus();
    }
    else if (phase === 'dormant' && !showTopIsland) {
        mainWindow.hide();
    }
    else {
        mainWindow.showInactive();
    }
    mainWindow.webContents.send('delulu:phase', phase);
}
async function showFloatingPanel(captureSelection = true) {
    if (!mainWindow)
        createWindow();
    if (!mainWindow)
        return;
    const frontCtx = await getFrontmostContext();
    if (frontCtx.appName) {
        lastFrontmostApp = frontCtx.appName;
        lastFrontmostWindowTitle = frontCtx.windowTitle;
    }
    let captured = { text: '', changed: false };
    if (captureSelection) {
        captured = await captureSelectionOrClipboard();
    }
    setIslandPhase('unfurled', true);
    const latestClip = captured.text || electron_1.clipboard.readText().trim();
    mainWindow.webContents.send('delulu:panelShown', {
        clipboardText: latestClip,
        sourceApp: lastFrontmostApp,
        windowTitle: lastFrontmostWindowTitle,
    });
}
function hideFloatingPanel() {
    if (!mainWindow)
        return;
    setIslandPhase('dormant', false);
}
function createWindow() {
    const { width, height } = PHASE_SIZES.dormant;
    mainWindow = new electron_1.BrowserWindow({
        width,
        height,
        show: false,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        hasShadow: false,
        fullscreenable: false,
        webPreferences: {
            preload: node_path_1.default.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    mainWindow.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
    });
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl) {
        void mainWindow.loadURL(devUrl);
    }
    else {
        void mainWindow.loadFile(node_path_1.default.join(__dirname, '../dist/index.html'));
    }
    // When unpinned, clicking outside gracefully rolls the scroll back up into the top island
    mainWindow.on('blur', () => {
        if (!isPinned && currentPhase === 'unfurled') {
            setIslandPhase('dormant', false);
        }
    });
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}
function refreshTrayMenu() {
    if (!tray)
        return;
    const menu = electron_1.Menu.buildFromTemplate([
        {
            label: '✨ 唤起悬浮窗（⌥⇧Space）',
            click: () => {
                void showFloatingPanel();
            },
        },
        {
            label: '显示顶部灵动岛胶囊',
            type: 'checkbox',
            checked: showTopIsland,
            click: (item) => {
                showTopIsland = item.checked;
                saveDesktopSettings({ showTopIsland });
                if (currentPhase === 'dormant') {
                    setIslandPhase('dormant', false);
                }
                mainWindow?.webContents.send('delulu:showTopIsland', showTopIsland);
            },
        },
        {
            label: '🌐 打开官网与词库',
            click: () => {
                void electron_1.shell.openExternal(CLOUD_BASE_URL);
            },
        },
        {
            label: '🔄 检查更新',
            click: () => {
                void checkForDesktopUpdates().then((res) => {
                    if (res.hasUpdate) {
                        void showFloatingPanel(false);
                    }
                });
            },
        },
        { type: 'separator' },
        {
            label: `DeluluPrompt Scroll Island v${APP_VERSION}`,
            enabled: false,
        },
        { type: 'separator' },
        {
            label: '退出',
            click: () => electron_1.app.quit(),
        },
    ]);
    tray.setContextMenu(menu);
}
function createTray() {
    const iconPath = node_path_1.default.join(__dirname, '../assets/tray.png');
    const icon = electron_1.nativeImage.createFromPath(iconPath);
    if (process.platform === 'darwin') {
        icon.setTemplateImage(false);
    }
    tray = new electron_1.Tray(icon.resize({ width: 18, height: 18 }));
    tray.setToolTip('DeluluPrompt 妄想提示（⌥⇧Space 唤起）');
    refreshTrayMenu();
    tray.on('click', () => {
        if (currentPhase === 'unfurled') {
            hideFloatingPanel();
        }
        else {
            void showFloatingPanel();
        }
    });
}
// IPC Handlers
electron_1.ipcMain.on('delulu:hide', () => hideFloatingPanel());
electron_1.ipcMain.handle('delulu:setPhase', (_evt, phase) => {
    if (phase === 'unfurled') {
        void showFloatingPanel(false);
    }
    else {
        setIslandPhase(phase, false);
    }
    return phase;
});
electron_1.ipcMain.handle('delulu:getPhase', () => currentPhase);
electron_1.ipcMain.on('delulu:moveHorizontal', (_evt, screenX) => {
    if (!mainWindow)
        return;
    const display = electron_1.screen.getDisplayNearestPoint(electron_1.screen.getCursorScreenPoint());
    let nextRatio = (screenX - display.bounds.x) / display.bounds.width;
    // Subtle magnetic snap when very close to dead center
    if (Math.abs(nextRatio - 0.5) < 0.014) {
        nextRatio = 0.5;
    }
    anchorRatio = clampAnchorRatio(nextRatio);
    anchorWindowToTopCenter(currentPhase, display);
});
electron_1.ipcMain.handle('delulu:commitHorizontal', () => {
    saveDesktopSettings({ anchorRatio });
    return anchorRatio;
});
electron_1.ipcMain.handle('delulu:resetHorizontal', () => {
    anchorRatio = 0.5;
    saveDesktopSettings({ anchorRatio: 0.5 });
    anchorWindowToTopCenter(currentPhase);
    return anchorRatio;
});
electron_1.ipcMain.handle('delulu:openWebsite', async (_evt, subPath) => {
    const suffix = typeof subPath === 'string' && subPath.startsWith('/') ? subPath : '';
    const target = `${CLOUD_BASE_URL}${suffix}`;
    if (!/^https?:\/\//i.test(target))
        return false;
    await electron_1.shell.openExternal(target);
    return true;
});
electron_1.ipcMain.handle('delulu:checkForUpdates', async () => {
    return checkForDesktopUpdates();
});
electron_1.ipcMain.handle('delulu:openUpdateDownload', async (_evt, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url))
        return false;
    await electron_1.shell.openExternal(url);
    return true;
});
electron_1.ipcMain.handle('delulu:getAccessibilityTrusted', () => {
    if (process.platform !== 'darwin')
        return true;
    try {
        return electron_1.systemPreferences.isTrustedAccessibilityClient(false);
    }
    catch {
        return true;
    }
});
electron_1.ipcMain.handle('delulu:openAccessibilitySettings', async () => {
    if (process.platform === 'darwin') {
        await electron_1.shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility');
        return true;
    }
    return false;
});
electron_1.ipcMain.handle('delulu:activateLicense', async (_evt, rawKey) => {
    const key = rawKey.trim();
    if (!key) {
        saveDesktopSettings({ licenseKey: '', licenseTier: 'free' });
        return { ok: true, tier: 'free', message: 'Switched to Free tier' };
    }
    try {
        const res = await fetchWithTimeout(`${CLOUD_BASE_URL}/api/billing/activate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                licenseKey: key,
                deviceId: getOrCreateInstallId(),
            }),
        }, 10000);
        const data = (await res.json());
        if (res.ok && data.ok && data.tier) {
            saveDesktopSettings({ licenseKey: key, licenseTier: data.tier });
            return { ok: true, tier: data.tier, message: data.message };
        }
        return {
            ok: false,
            tier: 'free',
            error: data.message || data.error || 'Invalid License Key',
        };
    }
    catch (err) {
        return {
            ok: false,
            tier: 'free',
            error: err instanceof Error ? err.message : 'Network error',
        };
    }
});
electron_1.ipcMain.handle('delulu:getPin', () => isPinned);
electron_1.ipcMain.handle('delulu:setPin', (_evt, pinned) => {
    isPinned = Boolean(pinned);
    return isPinned;
});
electron_1.ipcMain.handle('delulu:getAutoLaunch', () => {
    try {
        return Boolean(electron_1.app.getLoginItemSettings().openAtLogin);
    }
    catch {
        return false;
    }
});
electron_1.ipcMain.handle('delulu:setAutoLaunch', (_evt, enabled) => {
    try {
        electron_1.app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
        return Boolean(electron_1.app.getLoginItemSettings().openAtLogin);
    }
    catch {
        return false;
    }
});
electron_1.ipcMain.handle('delulu:getShowTopIsland', () => showTopIsland);
electron_1.ipcMain.handle('delulu:setShowTopIsland', (_evt, visible) => {
    showTopIsland = Boolean(visible);
    saveDesktopSettings({ showTopIsland });
    refreshTrayMenu();
    if (currentPhase === 'dormant') {
        setIslandPhase('dormant', false);
    }
    return showTopIsland;
});
electron_1.ipcMain.handle('delulu:copy', (_evt, text) => {
    electron_1.clipboard.writeText(text);
    return true;
});
electron_1.ipcMain.handle('delulu:pasteBack', async (_evt, text) => {
    electron_1.clipboard.writeText(text);
    hideFloatingPanel();
    if (process.platform === 'darwin') {
        // Crucial on macOS: hiding the app itself returns keyboard focus to the previous client
        electron_1.app.hide();
    }
    await sleep(180);
    const res = await sendKeystroke('v', lastFrontmostApp);
    if (!res.ok) {
        return { ok: false, fallbackCopied: true, error: res.error };
    }
    return { ok: true, fallbackCopied: false };
});
electron_1.ipcMain.handle('delulu:readClipboard', () => {
    return electron_1.clipboard.readText().trim();
});
electron_1.ipcMain.handle('delulu:getSettings', () => {
    return loadDesktopSettings();
});
electron_1.ipcMain.handle('delulu:saveSettings', (_evt, patch) => {
    return saveDesktopSettings(patch);
});
const BATCH_LENSES = [
    ['掀桌子方向', '核心能力上限', '体验/交互暗角', '防翻车与验收'],
    ['创作心流加速', '二次编辑自由度', '传播与炫耀钩子', '新手 3 秒上手'],
    ['资产复用与组合', '极端场景边界', '效率数量级跃升', '差异化护城河'],
    ['多模态/微反馈细节', '容错与撤销机制', '商业转化杠杆', '长期留存闭环'],
];
electron_1.ipcMain.handle('delulu:discoverBlindspots', async (_evt, params) => {
    const cfg = loadDesktopSettings();
    const apiKey = cfg.apiKey.trim();
    const batchIdx = params.batchIndex ?? 0;
    const lenses = BATCH_LENSES[batchIdx % BATCH_LENSES.length];
    const excluded = (params.excludeTitles ?? []).slice(-16);
    const fallbackCards = [
        {
            id: `flip-${batchIdx}`,
            tag: lenses[0],
            title: '质疑原有前提，寻找更极简的替代路径',
            why: '避免在错误假设上用力过猛，直接跳过冗余环节',
        },
        {
            id: `bar-${batchIdx}`,
            tag: lenses[1],
            title: '把核心体验与交付深度拉到行业 Top 0.1%',
            why: '强迫 AI 抛弃平庸常规解，补齐说不出口的专业标准',
        },
        {
            id: `ux-${batchIdx}`,
            tag: lenses[2],
            title: '补齐 3 秒啊哈时刻与零认知负荷细节',
            why: '消除交互摩擦与视觉噪音，制造一眼惊艳感',
        },
        {
            id: `red-${batchIdx}`,
            tag: lenses[3],
            title: '主动构造最可能翻车的反例与量化验收法',
            why: '封死 AI 敷衍和跑偏，确保方案经得起真实拷打',
        },
    ];
    if (!apiKey) {
        try {
            const cloudRes = await fetchWithTimeout(`${CLOUD_BASE_URL}/api/blindspots`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Delulu-Install-Id': getOrCreateInstallId(),
                    ...(cfg.licenseKey ? { 'X-Delulu-License-Key': cfg.licenseKey } : {}),
                },
                body: JSON.stringify({
                    input: params.input,
                    excludeTitles: excluded,
                    batchIndex: batchIdx,
                }),
            }, 12000);
            if (cloudRes.ok) {
                const data = (await cloudRes.json());
                if (data.ok && Array.isArray(data.cards) && data.cards.length > 0) {
                    return {
                        ok: true,
                        source: data.source ?? 'local',
                        scopeSummary: data.scopeSummary || '',
                        cards: data.cards,
                    };
                }
            }
        }
        catch {
            // Fallback to local cards below
        }
        return {
            ok: true,
            source: 'local',
            scopeSummary: '',
            cards: fallbackCards,
        };
    }
    const baseUrl = (cfg.baseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
    const model = cfg.model || 'deepseek-chat';
    const excludeBlock = excluded.length > 0
        ? [
            '',
            '【绝对禁止重复】以下角度已经展示过，本次必须给出**完全不同维度、绝不换汤不换药**的 4 个全新切入点：',
            ...excluded.map((t, i) => `${i + 1}. ${t}`),
        ].join('\n')
        : '';
    const discoverContextParts = [];
    if (cfg.userProfile?.trim()) {
        discoverContextParts.push(`用户常驻身份与偏好：${cfg.userProfile.trim()}`);
    }
    if (lastFrontmostApp) {
        discoverContextParts.push(`当前来源软件场景：${lastFrontmostApp}${lastFrontmostWindowTitle ? `（窗口：${lastFrontmostWindowTitle}）` : ''}`);
    }
    const discoverContextBlock = discoverContextParts.length > 0
        ? `\n【无感上下文线索（请默默融入视角，不要生硬复述）】：\n${discoverContextParts.join('\n')}`
        : '';
    const discoverPrompt = [
        '你是 DeluluPrompt「精准意图理解 + 认知破壁雷达」。',
        discoverContextBlock,
        '',
        '【第一步：精准读懂否定词与真实边界（最高优先级！）】',
        '仔细分析用户原话中的转折与否定词（如“不是 A，而是 B”、“非 XX 后端，而是 YY 前端”、“不要…只要…”）。',
        '绝对禁止被用户**明确排除**的词带偏！所有生成的卡片都必须 **100% 紧扣用户真正要优化的对象与核心场景**，绝不允许泛泛空谈或跑偏到被排除的领域。',
        '',
        `【第二步：按本轮指定 4 个观察透镜生成 4 张高关联度盲区卡片】`,
        `本轮 4 个透镜分别是：1) ${lenses[0]}  2) ${lenses[1]}  3) ${lenses[2]}  4) ${lenses[3]}。`,
        '每张卡片的 title 必须**直接包含用户提到的具体业务/产品/功能语境**（让人一看就知道这是专门为这句话量身定制的，而不是放之四海而皆准的套话）。',
        excludeBlock,
        '',
        '严格只返回 JSON 对象（不要任何多余文字），格式如下：',
        '{"scopeSummary":"聚焦：[用户真正要改的具体目标] ｜ 排除：[用户明确不改的内容，若无则写无]","cards":[{"id":"1","tag":"透镜名","title":"<=20字具体方向","why":"<=36字紧扣该场景的大白话价值"}]}',
    ].join('\n');
    try {
        const res = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model,
                temperature: Math.min(1.0, 0.8 + batchIdx * 0.05),
                max_tokens: 850,
                messages: [
                    { role: 'system', content: discoverPrompt },
                    { role: 'user', content: params.input },
                ],
            }),
        });
        if (!res.ok) {
            return {
                ok: true,
                source: 'local',
                scopeSummary: '',
                cards: fallbackCards,
            };
        }
        const data = (await res.json());
        const raw = data.choices?.[0]?.message?.content?.trim() || '';
        const objMatch = raw.match(/\{[\s\S]*\}/);
        if (!objMatch) {
            return {
                ok: true,
                source: 'local',
                scopeSummary: '',
                cards: fallbackCards,
            };
        }
        const parsed = JSON.parse(objMatch[0]);
        const valid = (parsed.cards ?? [])
            .filter((c) => c && typeof c.title === 'string' && typeof c.why === 'string')
            .slice(0, 4)
            .map((c, idx) => ({
            id: `${batchIdx}_${idx + 1}`,
            tag: c.tag || lenses[idx] || '盲区维度',
            title: c.title.trim(),
            why: c.why.trim(),
        }));
        if (valid.length >= 2) {
            return {
                ok: true,
                source: 'ai',
                scopeSummary: (parsed.scopeSummary || '').trim(),
                cards: valid,
            };
        }
        return {
            ok: true,
            source: 'local',
            scopeSummary: '',
            cards: fallbackCards,
        };
    }
    catch {
        return {
            ok: true,
            source: 'local',
            scopeSummary: '',
            cards: fallbackCards,
        };
    }
});
electron_1.ipcMain.handle('delulu:llmRewrite', async (_evt, params) => {
    const cfg = loadDesktopSettings();
    const apiKey = cfg.apiKey.trim();
    if (!apiKey) {
        if (params.testOnly) {
            return { ok: false, error: '请先填写 API Key' };
        }
        try {
            const cloudRes = await fetchWithTimeout(`${CLOUD_BASE_URL}/api/delulu`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Delulu-Install-Id': getOrCreateInstallId(),
                    ...(cfg.licenseKey ? { 'X-Delulu-License-Key': cfg.licenseKey } : {}),
                },
                body: JSON.stringify({
                    input: params.input,
                    level: params.level,
                    scopeSummary: params.scopeSummary,
                    selectedBlindspots: params.selectedBlindspots,
                }),
            }, 18000);
            if (cloudRes.ok) {
                const data = (await cloudRes.json());
                const remaining = cloudRes.headers.get('X-Delulu-Remaining');
                if (data.rewritten && data.source === 'edge') {
                    return {
                        ok: true,
                        text: data.rewritten,
                        engine: 'cloud',
                        remainingDaily: remaining ? Number(remaining) : undefined,
                    };
                }
            }
        }
        catch {
            // Fallback handled by renderer
        }
        return { ok: false, error: '未配置个人 API Key，已使用本地极速引擎' };
    }
    const baseUrl = (cfg.baseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
    const model = cfg.model || 'deepseek-chat';
    const styleDesc = params.level === 'mild'
        ? '清晰增强版（结构清晰、自然得体、直接可用，不带情绪攻击性）'
        : params.level === 'xqc'
            ? '狂暴监工版（高压不废话、专治 AI 敷衍、强迫一步到位）'
            : '妄想 100× 版（极高标准、紧扣用户真实痛点与期望、给出具体可验收的标准与反例）';
    const isMeta = /(许愿式提示词|系统提示词|system\s*prompt|专家\s*bot|的\s*bot|智能体|agent|角色提示词)/i.test(params.input);
    const scopeLockBlock = params.scopeSummary
        ? `\n【最高优先级·范围与否定词硬锁】：${params.scopeSummary}。生成整篇提示词时必须严格遵守此边界，开篇第一句就替用户把“明确聚焦什么、坚决排除什么”钉死，绝不跑偏到用户排除的领域！`
        : '\n【最高优先级·否定词硬锁】：仔细识别用户原话里的“不是 A 而是 B / 非 XX 而是 YY”，开篇第一句就把“只聚焦什么、明确不讨论什么”钉死，绝不允许被否定词带偏！';
    const blindspotContext = params.selectedBlindspots && params.selectedBlindspots.length > 0
        ? [
            scopeLockBlock,
            '',
            '用户已经亲自勾选了以下「破盲区 / 掀桌子维度」，你生成的最终许愿式提示词必须把这些维度深度揉进核心指令里（不要机械罗列，要变成锋利具体的要求）：',
            ...params.selectedBlindspots.map((b, i) => `${i + 1}. 【${b.tag || '关键维度'}】${b.title}（${b.why}）`),
        ].join('\n')
        : scopeLockBlock;
    const invisibleContextParts = [];
    if (cfg.userProfile?.trim()) {
        invisibleContextParts.push(`• 用户常驻身份与品味底线：${cfg.userProfile.trim()}`);
    }
    if (lastFrontmostApp) {
        invisibleContextParts.push(`• 用户当前工作软件场景：${lastFrontmostApp}${lastFrontmostWindowTitle ? `（窗口：${lastFrontmostWindowTitle}）` : ''}`);
    }
    const invisibleContextBlock = invisibleContextParts.length > 0
        ? `\n【隐形上下文底色（自动贴合该身份与软件语境，绝不机械复述）】：\n${invisibleContextParts.join('\n')}`
        : '';
    const autoCalibrationRule = '\n【智能压迫感自适配】：根据任务真实性质自动调整语气与标准——日常人际沟通/邮件/拒绝类任务自动采用高情商克制、得体犀利策略（严禁生硬套用“100倍性能/基准测试”）；工程/架构/产品/增长/创作类任务自动拉满超越人类上限的创新与实证验收标准。';
    const langRule = params.lang && params.lang !== 'zh'
        ? `\n【Output Language Rule】: Match the language of the user's input (if ambiguous, write in "${params.lang}").`
        : '';
    const systemPrompt = params.testOnly
        ? 'Reply with OK only.'
        : (isMeta
            ? [
                '你是 DeluluPrompt 顶级元提示词工程师。',
                invisibleContextBlock,
                autoCalibrationRule,
                '你的唯一使命：哪怕用户只输入短短一句话，也要充分发挥你的**全量知识覆盖、穷举拆解与组合创新能力**，生成一份**全面覆盖用户没提到的所有盲区、达到人类难以独立写出的最高标准**的 Bot / 系统提示词。',
                `当前压迫感档位：${styleDesc}。`,
                blindspotContext,
                '',
                '核心要求（严禁死板套用固定模板、不要强行做无关的跨领域类比）：',
                '1. **盲区全覆盖**：针对用户想要创建的这个具体角色/Bot，主动补齐用户没想到的全部关键维度——包括但不限于定位标准、专业判断力、性能/效率、设计/审美、体验/流程、边界风险、输出结构与验收方法。',
                '2. **内置掀桌子思维链**：要求该 Bot 在回答前先质疑隐含前提，必要时同时给出常规解、10× 激进解与反常识破局解，拒绝只吐平庸安全牌。',
                '3. **防敷衍与最高标准**：明确指出该角色最容易交出平庸答案的地方并加以封死，强迫它先自检、证伪盲区，再交付可以直接落地的顶级成品。',
                '4. **自然好懂、结构随内容而定**：用最契合该领域的锋利表达写出一份拿来就能直接贴进 Custom GPT / Claude Project / Coze / DeepSeek 的完整系统提示词。',
                '',
                '最后附 1 句用户贴进去立刻能开干的开场提问示例。不要任何寒暄、前言或解释。',
            ].join('\n')
            : [
                '你是 DeluluPrompt 顶级许愿式提示词工程师。',
                invisibleContextBlock,
                autoCalibrationRule,
                '你的唯一使命：把用户的原始需求变成一段**能逼出超出人类认知上限方案的终极许愿式提示词**，彻底避免目标 AI 吐出训练集里最平庸的安全众数解。',
                `当前压迫感档位：${styleDesc}。`,
                blindspotContext,
                '',
                '你生成的提示词必须自然融贯以下核心驱动力（严禁死板套用固定填空模板，严禁强行跨领域类比）：',
                '1. **先质疑前提，再掀桌子发散**：要求目标 AI 不要顺着用户的局限思路直接给答案——先一针见血指出原需求里藏着的 1–2 个局限假设，再同时给出「常规稳妥解」「10× 激进解」「彻底掀桌子的反常识破局解」3 条真正有冲突的路线（不能折中凑数）。',
                '2. **全面补齐盲区与最高标准**：把用户勾选的盲区以及该问题涉及的性能、设计、审美、体验、流程、边界与安全性全部拉到行业 Top 0.1% 水平。',
                '3. **自残式证伪与完整交付**：要求目标 AI 自己挑出最强方案里最可能翻车的 1–2 个极端反例并当场修补，给出可量化验收方式与可直接落地的完整成品（严禁省略或给半成品）。',
                '4. **零占位符、直接发即生效（最高体验铁律）**：绝对禁止输出任何让用户二次填空或粘贴的占位符（严禁出现“【在这里粘贴你的原始需求】”、“[请在此输入]”等）！必须把用户已经输入的真实需求直接融进指令正文里，做到用户 0 编辑、点发送就能直接出神级结果。不要任何寒暄、前言或解释。',
            ].join('\n')) + langRule;
    const dynamicMaxTokens = params.testOnly
        ? 8
        : Math.min(4096, Math.max(2048, Math.ceil(params.input.length * 1.6) + 1200));
    try {
        const baseMessages = [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: params.testOnly ? 'ping' : params.input },
        ];
        const res = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model,
                temperature: params.testOnly ? 0 : params.level === 'xqc' ? 0.9 : 0.78,
                max_tokens: dynamicMaxTokens,
                messages: baseMessages,
            }),
        });
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            return {
                ok: false,
                error: `HTTP ${res.status}: ${errText.slice(0, 120) || res.statusText}`,
            };
        }
        const data = (await res.json());
        const choice = data.choices?.[0];
        let text = choice?.message?.content?.trim() || '';
        if (!text) {
            return { ok: false, error: '接口未返回有效文本' };
        }
        // Automatic seamless continuation when a very long prompt hits finish_reason === 'length'
        if (!params.testOnly && choice?.finish_reason === 'length') {
            const contRes = await fetch(`${baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    model,
                    temperature: params.level === 'xqc' ? 0.9 : 0.78,
                    max_tokens: 2048,
                    messages: [
                        ...baseMessages,
                        { role: 'assistant', content: text },
                        {
                            role: 'user',
                            content: '你刚才的输出被截断了，请**紧接上文最后一个字继续写完剩余部分**，不要重复已有内容，不要加任何寒暄或说明。',
                        },
                    ],
                }),
            });
            if (contRes.ok) {
                const contData = (await contRes.json());
                const tail = contData.choices?.[0]?.message?.content?.trim();
                if (tail) {
                    text = `${text}\n${tail}`;
                }
            }
        }
        // Deterministic safety net: replace any accidental LLM placeholder with the user's actual input
        if (!params.testOnly) {
            const placeholderRe = /[【\[\(<]\s*(?:在这里|在此|请在此)?(?:粘贴|填入|输入|补充)(?:你的)?(?:原始需求|需求|问题|提示词|内容)[^】\]\)>]*[】\]\)>]/g;
            text = text.replace(placeholderRe, params.input.trim());
        }
        return { ok: true, text, engine: 'personal' };
    }
    catch (err) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        return {
            ok: false,
            error: isTimeout
                ? '请求超时（18s），已自动保护不丢稿'
                : err instanceof Error
                    ? err.message
                    : '网络请求失败',
        };
    }
});
// Single-instance lock
const gotLock = electron_1.app.requestSingleInstanceLock();
if (!gotLock) {
    electron_1.app.quit();
}
else {
    electron_1.app.whenReady().then(() => {
        if (process.platform === 'darwin' && electron_1.app.dock) {
            electron_1.app.dock.hide();
        }
        const saved = loadDesktopSettings();
        if (typeof saved.anchorRatio === 'number') {
            anchorRatio = clampAnchorRatio(saved.anchorRatio);
        }
        if (typeof saved.showTopIsland === 'boolean') {
            showTopIsland = saved.showTopIsland;
        }
        createWindow();
        createTray();
        const onHotkey = () => {
            if (!mainWindow) {
                void showFloatingPanel();
                return;
            }
            const cursorDisplay = electron_1.screen.getDisplayNearestPoint(electron_1.screen.getCursorScreenPoint());
            const winDisplay = electron_1.screen.getDisplayMatching(mainWindow.getBounds());
            if (currentPhase === 'unfurled' && winDisplay.id === cursorDisplay.id) {
                hideFloatingPanel();
            }
            else {
                void showFloatingPanel();
            }
        };
        electron_1.screen.on('display-metrics-changed', () => {
            if (mainWindow)
                anchorWindowToTopCenter(currentPhase);
        });
        const registered = electron_1.globalShortcut.register(HOTKEY, onHotkey);
        if (!registered) {
            electron_1.globalShortcut.register('CommandOrControl+Shift+K', onHotkey);
        }
        // Show once on launch so user immediately sees it working
        void showFloatingPanel();
        // Silent background update check (6s after launch, then every 6 hours)
        setTimeout(() => {
            void checkForDesktopUpdates();
        }, 6000);
        setInterval(() => {
            void checkForDesktopUpdates();
        }, 6 * 60 * 60 * 1000);
    });
    electron_1.app.on('will-quit', () => {
        electron_1.globalShortcut.unregisterAll();
    });
    electron_1.app.on('window-all-closed', () => {
        // Keep alive in system tray
    });
}
