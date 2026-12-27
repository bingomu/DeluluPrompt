import { contextBridge, ipcRenderer } from 'electron';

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
  }) => Promise<{ ok: boolean; text?: string; error?: string }>;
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
  readClipboard: () => ipcRenderer.invoke('delulu:readClipboard'),
  copyOnly: (text) => ipcRenderer.invoke('delulu:copy', text),
  pasteBack: (text) => ipcRenderer.invoke('delulu:pasteBack', text),
  getSettings: () => ipcRenderer.invoke('delulu:getSettings'),
  saveSettings: (patch) => ipcRenderer.invoke('delulu:saveSettings', patch),
  discoverBlindspots: (params) =>
    ipcRenderer.invoke('delulu:discoverBlindspots', params),
  llmRewrite: (params) => ipcRenderer.invoke('delulu:llmRewrite', params),
  hide: () => ipcRenderer.send('delulu:hide'),
};

contextBridge.exposeInMainWorld('deluluDesktop', api);
