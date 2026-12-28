import { contextBridge, ipcRenderer } from 'electron';

export interface DesktopLlmSettings {
  enabled: boolean;
  provider: 'deepseek' | 'openai' | 'kimi' | 'gemini' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  anchorRatio?: number;
  showTopIsland?: boolean;
  userProfile?: string;
  licenseKey?: string;
  licenseTier?: 'free' | 'pro' | 'geek';
}

export interface BlindspotCard {
  id: string;
  tag: string;
  title: string;
  why: string;
}

export type IslandPhase = 'dormant' | 'peek' | 'unfurled';

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  notes: string;
  downloadUrl: string;
  error?: string;
}

export interface DeluluDesktopAPI {
  onCapturedText: (callback: (text: string) => void) => () => void;
  onPanelShown: (
    callback: (payload: {
      clipboardText: string;
      sourceApp?: string | null;
      windowTitle?: string | null;
    }) => void
  ) => () => void;
  onPhaseChange: (callback: (phase: IslandPhase) => void) => () => void;
  getPhase: () => Promise<IslandPhase>;
  setPhase: (phase: IslandPhase) => Promise<IslandPhase>;
  moveHorizontal: (screenX: number) => void;
  commitHorizontal: () => Promise<number>;
  resetHorizontal: () => Promise<number>;
  openWebsite: (subPath?: string) => Promise<boolean>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  openUpdateDownload: (url: string) => Promise<boolean>;
  onUpdateAvailable: (
    callback: (info: UpdateCheckResult) => void
  ) => () => void;
  getAccessibilityTrusted: () => Promise<boolean>;
  openAccessibilitySettings: () => Promise<boolean>;
  activateLicense: (
    licenseKey: string
  ) => Promise<{ ok: boolean; tier: 'free' | 'pro' | 'geek'; message?: string; error?: string }>;
  readClipboard: () => Promise<string>;
  copyOnly: (text: string) => Promise<boolean>;
  pasteBack: (
    text: string
  ) => Promise<{ ok: boolean; fallbackCopied?: boolean; error?: string }>;
  getSettings: () => Promise<DesktopLlmSettings>;
  saveSettings: (
    patch: Partial<DesktopLlmSettings>
  ) => Promise<DesktopLlmSettings>;
  discoverBlindspots: (params: {
    input: string;
    excludeTitles?: string[];
    batchIndex?: number;
  }) => Promise<{
    ok: boolean;
    source: 'ai' | 'local';
    scopeSummary?: string;
    cards: BlindspotCard[];
  }>;
  llmRewrite: (params: {
    input: string;
    level: 'mild' | 'potato' | 'xqc';
    lang?: string;
    scopeSummary?: string;
    selectedBlindspots?: Array<{ tag?: string; title: string; why: string }>;
    testOnly?: boolean;
  }) => Promise<{
    ok: boolean;
    text?: string;
    engine?: 'personal' | 'cloud' | 'local';
    remainingDaily?: number;
    error?: string;
  }>;
  getPin: () => Promise<boolean>;
  setPin: (pinned: boolean) => Promise<boolean>;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  getShowTopIsland: () => Promise<boolean>;
  setShowTopIsland: (visible: boolean) => Promise<boolean>;
  onShowTopIslandChange: (callback: (visible: boolean) => void) => () => void;
  hide: () => void;
}

const api: DeluluDesktopAPI = {
  onCapturedText: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, text: string) => {
      callback(text);
    };
    ipcRenderer.on('delulu:captured', handler);
    return () => ipcRenderer.removeListener('delulu:captured', handler);
  },
  onPanelShown: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: {
        clipboardText: string;
        sourceApp?: string | null;
        windowTitle?: string | null;
      }
    ) => {
      callback(payload);
    };
    ipcRenderer.on('delulu:panelShown', handler);
    return () => ipcRenderer.removeListener('delulu:panelShown', handler);
  },
  onPhaseChange: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, phase: IslandPhase) => {
      callback(phase);
    };
    ipcRenderer.on('delulu:phase', handler);
    return () => ipcRenderer.removeListener('delulu:phase', handler);
  },
  getPhase: () => ipcRenderer.invoke('delulu:getPhase'),
  setPhase: (phase) => ipcRenderer.invoke('delulu:setPhase', phase),
  moveHorizontal: (screenX) => ipcRenderer.send('delulu:moveHorizontal', screenX),
  commitHorizontal: () => ipcRenderer.invoke('delulu:commitHorizontal'),
  resetHorizontal: () => ipcRenderer.invoke('delulu:resetHorizontal'),
  openWebsite: (subPath) => ipcRenderer.invoke('delulu:openWebsite', subPath),
  checkForUpdates: () => ipcRenderer.invoke('delulu:checkForUpdates'),
  openUpdateDownload: (url) =>
    ipcRenderer.invoke('delulu:openUpdateDownload', url),
  onUpdateAvailable: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      info: UpdateCheckResult
    ) => {
      callback(info);
    };
    ipcRenderer.on('delulu:updateAvailable', handler);
    return () => ipcRenderer.removeListener('delulu:updateAvailable', handler);
  },
  getAccessibilityTrusted: () =>
    ipcRenderer.invoke('delulu:getAccessibilityTrusted'),
  openAccessibilitySettings: () =>
    ipcRenderer.invoke('delulu:openAccessibilitySettings'),
  activateLicense: (licenseKey) =>
    ipcRenderer.invoke('delulu:activateLicense', licenseKey),
  readClipboard: () => ipcRenderer.invoke('delulu:readClipboard'),
  copyOnly: (text) => ipcRenderer.invoke('delulu:copy', text),
  pasteBack: (text) => ipcRenderer.invoke('delulu:pasteBack', text),
  getSettings: () => ipcRenderer.invoke('delulu:getSettings'),
  saveSettings: (patch) => ipcRenderer.invoke('delulu:saveSettings', patch),
  discoverBlindspots: (params) =>
    ipcRenderer.invoke('delulu:discoverBlindspots', params),
  llmRewrite: (params) => ipcRenderer.invoke('delulu:llmRewrite', params),
  getPin: () => ipcRenderer.invoke('delulu:getPin'),
  setPin: (pinned) => ipcRenderer.invoke('delulu:setPin', pinned),
  getAutoLaunch: () => ipcRenderer.invoke('delulu:getAutoLaunch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('delulu:setAutoLaunch', enabled),
  getShowTopIsland: () => ipcRenderer.invoke('delulu:getShowTopIsland'),
  setShowTopIsland: (visible) =>
    ipcRenderer.invoke('delulu:setShowTopIsland', visible),
  onShowTopIslandChange: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, visible: boolean) => {
      callback(visible);
    };
    ipcRenderer.on('delulu:showTopIsland', handler);
    return () => ipcRenderer.removeListener('delulu:showTopIsland', handler);
  },
  hide: () => ipcRenderer.send('delulu:hide'),
};

contextBridge.exposeInMainWorld('deluluDesktop', api);
