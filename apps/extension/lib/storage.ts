import type {
  ByokConfig,
  CheatCodeId,
  DeluluLevel,
  PlanTier,
} from '@deluluprompt/core';
import type { ExtensionSceneMode } from './sceneDetector';
import type { PageSenseSnapshot } from './pageSense';

export interface StoredLicense {
  key: string;
  tier: PlanTier;
  email: string;
  activatedAt: number | null;
}

export interface ExtensionHistoryItem {
  id: string;
  input: string;
  output: string;
  level: DeluluLevel;
  engine: 'personal' | 'cloud' | 'local';
  createdAt: number;
}

export interface ExtensionSettings {
  schemaVersion: number;
  updatedBy: 'extension';
  clientVersion: string;
  installId: string;
  level: DeluluLevel;
  sceneMode: ExtensionSceneMode;
  optimizedUI: boolean;
  manualLockedKeys: string[];
  userProfile: string;
  pageSenseEnabled: boolean;
  disabledSenseHosts: string[];
  sensedPages: PageSenseSnapshot[];
  cheatCodes: CheatCodeId[];
  soundEnabled: boolean;
  rewriteCount: number;
  edgeEndpoint: string;
  license: StoredLicense;
  byok: ByokConfig;
  history: ExtensionHistoryItem[];
}

function generateInstallId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `dlp_${Date.now().toString(36)}_${rand}`;
}

const SENSE_TTL_MS = 24 * 60 * 60 * 1000;

function pruneSensedPages(pages: PageSenseSnapshot[]): PageSenseSnapshot[] {
  const now = Date.now();
  return pages
    .filter((p) => p && p.url && now - p.capturedAt < SENSE_TTL_MS)
    .slice(0, 5);
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  schemaVersion: 2,
  updatedBy: 'extension',
  clientVersion: '1.1.0',
  installId: '',
  level: 'potato',
  sceneMode: 'auto',
  optimizedUI: true,
  manualLockedKeys: [],
  userProfile: '',
  pageSenseEnabled: true,
  disabledSenseHosts: [],
  sensedPages: [],
  cheatCodes: ['empirical', 'lockBaseline'],
  soundEnabled: true,
  rewriteCount: 0,
  edgeEndpoint: '',
  license: {
    key: '',
    tier: 'free',
    email: '',
    activatedAt: null,
  },
  byok: {
    enabled: false,
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
  },
  history: [],
};

const STORAGE_KEY = 'deluluprompt_settings_v1';

export async function loadSettings(): Promise<ExtensionSettings> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      const saved = data?.[STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
      const merged: ExtensionSettings = {
        ...DEFAULT_SETTINGS,
        ...(saved ?? {}),
        installId: saved?.installId || generateInstallId(),
        userProfile: typeof saved?.userProfile === 'string' ? saved.userProfile : '',
        pageSenseEnabled: saved?.pageSenseEnabled !== false,
        disabledSenseHosts: Array.isArray(saved?.disabledSenseHosts)
          ? saved.disabledSenseHosts
          : [],
        sensedPages: Array.isArray(saved?.sensedPages)
          ? pruneSensedPages(saved.sensedPages)
          : [],
        history: Array.isArray(saved?.history) ? saved.history.slice(0, 12) : [],
        license: {
          ...DEFAULT_SETTINGS.license,
          ...(saved?.license ?? {}),
        },
        byok: {
          ...DEFAULT_SETTINGS.byok,
          ...(saved?.byok ?? {}),
        },
      };
      if (!saved?.installId) {
        await chrome.storage.local.set({ [STORAGE_KEY]: merged });
      }
      return merged;
    }
  } catch {
    // Fallback to default settings
  }
  return { ...DEFAULT_SETTINGS, installId: generateInstallId() };
}

export async function saveSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next: ExtensionSettings = {
    ...current,
    ...patch,
    license: {
      ...current.license,
      ...(patch.license ?? {}),
    },
    byok: {
      ...current.byok,
      ...(patch.byok ?? {}),
    },
    sensedPages: Array.isArray(patch.sensedPages)
      ? pruneSensedPages(patch.sensedPages)
      : current.sensedPages,
    history: Array.isArray(patch.history)
      ? patch.history.slice(0, 12)
      : current.history,
  };
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: next });
    }
  } catch {
    // Ignore storage quota / context errors
  }
  return next;
}

export async function saveSensedPage(
  snapshot: PageSenseSnapshot
): Promise<PageSenseSnapshot[]> {
  const current = await loadSettings();
  const deduped = current.sensedPages.filter((p) => p.url !== snapshot.url);
  const nextPages = pruneSensedPages([snapshot, ...deduped]);
  await saveSettings({ sensedPages: nextPages });
  return nextPages;
}

export async function removeSensedPage(id: string): Promise<PageSenseSnapshot[]> {
  const current = await loadSettings();
  const nextPages = current.sensedPages.filter((p) => p.id !== id);
  await saveSettings({ sensedPages: nextPages });
  return nextPages;
}

export async function toggleSenseHost(host: string): Promise<string[]> {
  const current = await loadSettings();
  const exists = current.disabledSenseHosts.includes(host);
  const nextHosts = exists
    ? current.disabledSenseHosts.filter((h) => h !== host)
    : [...current.disabledSenseHosts, host];
  await saveSettings({ disabledSenseHosts: nextHosts });
  return nextHosts;
}

export async function pushExtensionHistory(
  item: Omit<ExtensionHistoryItem, 'id' | 'createdAt'>
): Promise<ExtensionHistoryItem[]> {
  const current = await loadSettings();
  const entry: ExtensionHistoryItem = {
    ...item,
    id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  const deduped = current.history.filter(
    (h) => !(h.input === item.input && h.level === item.level)
  );
  const nextHistory = [entry, ...deduped].slice(0, 12);
  await saveSettings({ history: nextHistory });
  return nextHistory;
}

export async function clearExtensionHistory(): Promise<void> {
  await saveSettings({ history: [] });
}

export async function incrementRewriteCount(): Promise<number> {
  const current = await loadSettings();
  const nextCount = current.rewriteCount + 1;
  await saveSettings({ rewriteCount: nextCount });
  return nextCount;
}
