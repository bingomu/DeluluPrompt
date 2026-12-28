export interface DesktopLlmSettings {
  enabled: boolean;
  provider: 'deepseek' | 'openai' | 'kimi' | 'gemini' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface BlindspotCard {
  id: string;
  tag: string;
  title: string;
  why: string;
}

export interface DeluluDesktopAPI {
  onCapturedText: (callback: (text: string) => void) => () => void;
  onPanelShown: (
    callback: (payload: { clipboardText: string }) => void
  ) => () => void;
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
  hide: () => void;
}

declare global {
  interface Window {
    deluluDesktop?: DeluluDesktopAPI;
  }
}
