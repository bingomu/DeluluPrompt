import type {
  ByokConfig,
  CheatCodeId,
  DeluluLevel,
  PlanTier,
} from '@deluluprompt/core';

export interface StoredLicense {
  key: string;
  tier: PlanTier;
  email: string;
  activatedAt: number | null;
}

export interface ExtensionSettings {
  installId: string;
  level: DeluluLevel;
  cheatCodes: CheatCodeId[];
  soundEnabled: boolean;
  rewriteCount: number;
  edgeEndpoint: string;
  license: StoredLicense;
  byok: ByokConfig;
}

function generateInstallId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `dlp_${Date.now().toString(36)}_${rand}`;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  installId: '',
  level: 'potato',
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

export async function incrementRewriteCount(): Promise<number> {
  const current = await loadSettings();
  const nextCount = current.rewriteCount + 1;
  await saveSettings({ rewriteCount: nextCount });
  return nextCount;
}
