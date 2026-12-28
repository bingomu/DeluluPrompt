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

declare global {
  interface Window {
    deluluDesktop?: DeluluDesktopAPI;
  }
}
