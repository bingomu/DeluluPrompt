import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  Loader2,
  Palette,
  Pin,
  PinOff,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  assessSlopRisk,
  buildHeroWishPrompt,
  detectAiSlop,
  generateRewriteVariants,
  playDeluluSound,
  type DeluluLevel,
} from '@deluluprompt/core';
import type {
  BlindspotCard,
  DesktopLlmSettings,
  IslandPhase,
  UpdateCheckResult,
} from './global';
import {
  DESKTOP_THEMES,
  THEME_ORDER,
  ThemeBackdropOrnament,
  type DesktopThemeId,
} from './themes';
import {
  I18N,
  LOCALE_LABELS,
  LOCALE_ORDER,
  type LocaleId,
} from './i18n';

const SPRING = { type: 'spring' as const, stiffness: 380, damping: 32 };

type Stage = 'input' | 'blindspots' | 'result' | 'history' | 'settings';

interface WishHistoryItem {
  id: string;
  input: string;
  output: string;
  level: DeluluLevel;
  createdAt: number;
  starred?: boolean;
}

const HISTORY_STORAGE_KEY = 'delulu_desktop_history_v1';
const CONSUMED_STORAGE_KEY = 'delulu_desktop_consumed_v1';
const THEME_STORAGE_KEY = 'delulu_desktop_theme_v1';
const LOCALE_STORAGE_KEY = 'delulu_desktop_locale_v1';
const MAX_HISTORY = 8;
const MAX_STARRED = 5;
const MAX_CONSUMED = 30;

function loadStoredLocale(): LocaleId {
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (raw && (LOCALE_ORDER as string[]).includes(raw)) {
      return raw as LocaleId;
    }
  } catch {
    // ignore
  }
  return 'en';
}

/**
 * Security Firewall: never auto-fill API keys, tokens, JWTs, or private keys from clipboard.
 */
function isSensitiveCredential(text: string): boolean {
  const s = text.trim();
  if (!s) return false;
  if (/^DLP-(PRO|GEEK)-[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s)) return true;
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(s)) return true;
  if (/^(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{25,}|AKIA[0-9A-Z]{16})$/.test(s)) {
    return true;
  }
  if (/^Bearer\s+[A-Za-z0-9._-]{20,}$/i.test(s)) return true;
  if (/^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/.test(s)) {
    return true;
  }
  return false;
}

function isPureUrlOrPath(text: string): boolean {
  const s = text.trim();
  if (!s || /\s/.test(s)) return false;
  return /^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(s) || /^(\/|~\/|[A-Za-z]:\\)\S+$/.test(s);
}

function loadStoredTheme(): DesktopThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (
      raw === 'obsidian' ||
      raw === 'arcane' ||
      raw === 'talisman' ||
      raw === 'wishwall'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'obsidian';
}

function normalizeClip(text: string): string {
  return text.trim();
}

function loadStoredHistory(): WishHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WishHistoryItem[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveStoredHistory(items: WishHistoryItem[]) {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY))
    );
  } catch {
    // ignore storage error
  }
}

function loadConsumedList(): string[] {
  try {
    const raw = window.localStorage.getItem(CONSUMED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_CONSUMED) : [];
  } catch {
    return [];
  }
}

function saveConsumedList(list: string[]) {
  try {
    window.localStorage.setItem(
      CONSUMED_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_CONSUMED))
    );
  } catch {
    // ignore storage error
  }
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

const PROVIDER_PRESETS: Record<
  DesktopLlmSettings['provider'],
  { label: string; baseUrl: string; model: string }
> = {
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  kimi: {
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
  },
  gemini: {
    label: 'Gemini 兼容',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
  },
  custom: {
    label: '自定义',
    baseUrl: '',
    model: '',
  },
};

const DEFAULT_CFG: DesktopLlmSettings = {
  enabled: false,
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
};

const INTENSITY_OPTIONS: Array<{ id: DeluluLevel; label: string }> = [
  { id: 'mild', label: '克制' },
  { id: 'potato', label: '100×' },
  { id: 'xqc', label: '狂暴' },
];

interface IconDockButtonProps {
  label: string;
  active?: boolean;
  statusDot?: boolean;
  badgeDot?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

const IconDockButton: React.FC<IconDockButtonProps> = ({
  label,
  active = false,
  statusDot = false,
  badgeDot = false,
  onClick,
  children,
}) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    data-active={active ? 'true' : 'false'}
    onClick={onClick}
    className="dp-dock-btn relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
  >
    {children}
    {statusDot && (
      <span
        className="absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full"
        style={{ background: 'var(--dp-status-ok)' }}
      />
    )}
    {badgeDot && !statusDot && (
      <span
        className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full"
        style={{ background: 'var(--dp-accent)' }}
      />
    )}
  </button>
);

export const App: React.FC = () => {
  const [stage, setStage] = useState<Stage>('input');
  const [sourceText, setSourceText] = useState('');
  const [level, setLevel] = useState<DeluluLevel>('potato');

  // Stage 2: Blind-spot discovery
  const [blindspots, setBlindspots] = useState<BlindspotCard[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scopeSummary, setScopeSummary] = useState('');
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [discovering, setDiscovering] = useState(false);

  // Stage 3: Final editable prompt
  const [finalPrompt, setFinalPrompt] = useState('');
  const [resultEngine, setResultEngine] = useState<'personal' | 'cloud' | 'local'>('local');
  const [generating, setGenerating] = useState(false);

  // Settings
  const [llmCfg, setLlmCfg] = useState<DesktopLlmSettings>(DEFAULT_CFG);
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [showTopIsland, setShowTopIsland] = useState(true);
  const [showKeyText, setShowKeyText] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [accessibilityTrusted, setAccessibilityTrusted] = useState(true);
  const [accessibilityDismissed, setAccessibilityDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('delulu_ax_banner_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [licenseInput, setLicenseInput] = useState('');
  const [showLicenseText, setShowLicenseText] = useState(false);
  const [activatingLicense, setActivatingLicense] = useState(false);
  const [licenseStatus, setLicenseStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [phase, setPhase] = useState<IslandPhase>('unfurled');
  const [sourceContext, setSourceContext] = useState<{
    appName: string | null;
    windowTitle: string | null;
  }>({ appName: null, windowTitle: null });
  const hoverTimerRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const [themeId, setThemeId] = useState<DesktopThemeId>(() => loadStoredTheme());
  const theme = DESKTOP_THEMES[themeId];
  const [locale, setLocale] = useState<LocaleId>(() => loadStoredLocale());
  const t = I18N[locale];
  const [history, setHistory] = useState<WishHistoryItem[]>(() =>
    loadStoredHistory()
  );

  const switchLocale = (next: LocaleId) => {
    setLocale(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    playDeluluSound('pop', true);
    flashToast(`${LOCALE_LABELS[next]}`);
  };

  const formatTime = (ts: number): string => {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return t.timeJustNow;
    if (diffSec < 3600) return t.timeMinutesAgo(Math.floor(diffSec / 60));
    if (diffSec < 86400) return t.timeHoursAgo(Math.floor(diffSec / 3600));
    return t.timeDaysAgo(Math.floor(diffSec / 86400));
  };
  const [hasUnreadHistory, setHasUnreadHistory] = useState(false);
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const consumedRef = useRef<string[]>(loadConsumedList());
  const lastOptimizedRef = useRef<boolean>(false);
  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  const isPaid =
    llmCfg.licenseTier === 'pro' || llmCfg.licenseTier === 'geek';

  const switchTheme = (next: DesktopThemeId) => {
    if (next !== 'obsidian' && !isPaid) {
      flashToast(t.proOnlyTheme);
      setStage('settings');
      return;
    }
    setThemeId(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    playDeluluSound('pop', true);
    flashToast(t.toastThemeSwitched(t.themeNames[next]));
  };

  const cycleTheme = () => {
    if (!isPaid) {
      flashToast(t.proOnlyTheme);
      setStage('settings');
      return;
    }
    const idx = THEME_ORDER.indexOf(themeId);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    switchTheme(next);
  };

  const markConsumed = (texts: string[]) => {
    const next = [...consumedRef.current];
    for (const raw of texts) {
      const norm = normalizeClip(raw);
      if (!norm) continue;
      const idx = next.indexOf(norm);
      if (idx !== -1) next.splice(idx, 1);
      next.unshift(norm);
    }
    consumedRef.current = next.slice(0, MAX_CONSUMED);
    saveConsumedList(consumedRef.current);
  };

  const isConsumed = (text: string): boolean => {
    const norm = normalizeClip(text);
    if (!norm) return true;
    return consumedRef.current.includes(norm);
  };

  const recordHistory = (
    input: string,
    output: string,
    usedLevel: DeluluLevel
  ) => {
    const cleanInput = input.trim();
    const cleanOutput = output.trim();
    if (!cleanInput || !cleanOutput) return;
    markConsumed([cleanInput, cleanOutput]);
    lastOptimizedRef.current = true;
    setHasUnreadHistory(true);
    setHistory((prev) => {
      const starred = prev.filter((item) => item.starred && item.input !== cleanInput);
      const unstarred = prev.filter((item) => !item.starred && item.input !== cleanInput);
      const existingStarred = prev.find((item) => item.input === cleanInput)?.starred ?? false;
      const created: WishHistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        input: cleanInput,
        output: cleanOutput,
        level: usedLevel,
        createdAt: Date.now(),
        starred: existingStarred,
      };
      const nextStarred = existingStarred
        ? [created, ...starred].slice(0, MAX_STARRED)
        : starred.slice(0, MAX_STARRED);
      const nextUnstarred = existingStarred
        ? unstarred.slice(0, MAX_HISTORY)
        : [created, ...unstarred].slice(0, MAX_HISTORY);
      const next = [...nextStarred, ...nextUnstarred];
      saveStoredHistory(next);
      return next;
    });
  };

  const toggleStarHistory = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!isPaid) {
      flashToast(t.proOnlyStar);
      setStage('settings');
      return;
    }
    setHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      if (!target) return prev;
      const currentStarCount = prev.filter((item) => item.starred).length;
      if (!target.starred && currentStarCount >= MAX_STARRED) {
        flashToast(t.toastStarLimit(MAX_STARRED));
        return prev;
      }
      const updated = prev.map((item) =>
        item.id === id ? { ...item, starred: !item.starred } : item
      );
      const sorted = [
        ...updated.filter((i) => i.starred),
        ...updated.filter((i) => !i.starred),
      ];
      saveStoredHistory(sorted);
      flashToast(!target.starred ? t.toastStarred : t.toastUnstarred);
      return sorted;
    });
  };

  const syncClipboard = (clipText: string, resetIfConsumed: boolean) => {
    const clean = normalizeClip(clipText);
    if (clean && isSensitiveCredential(clean)) {
      markConsumed([clean]);
      if (!/^DLP-(PRO|GEEK)-/.test(clean)) {
        flashToast(t.toastSecretBlocked);
      }
      return;
    }
    // Never auto-fill pure URLs or file paths into the prompt input box
    if (clean && isPureUrlOrPath(clean)) {
      return;
    }
    if (clean && !isConsumed(clean)) {
      setSourceText(clean);
      setStage('input');
      setBlindspots([]);
      setSelectedIds([]);
      setScopeSummary('');
      setSeenTitles([]);
      setBatchIndex(0);
      setFinalPrompt('');
      lastOptimizedRef.current = false;
      window.setTimeout(() => inputRef.current?.focus(), 60);
      return;
    }

    // Only clear back to empty input if the user ALREADY finished (copied/pasted) the previous result.
    // Never wipe an active uncopied result screen just because the user briefly clicked another window!
    if (resetIfConsumed && lastOptimizedRef.current) {
      setSourceText('');
      setStage('input');
      setBlindspots([]);
      setSelectedIds([]);
      setScopeSummary('');
      setSeenTitles([]);
      setBatchIndex(0);
      setFinalPrompt('');
      lastOptimizedRef.current = false;
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  };

  useEffect(() => {
    const api = window.deluluDesktop;
    if (!api) return;

    void api.getSettings().then((cfg) => {
      setLlmCfg(cfg);
      if (cfg.licenseKey) setLicenseInput(cfg.licenseKey);
    });
    void api.getPin().then(setPinned);
    void api.getAutoLaunch().then(setAutoLaunch);
    void api.getShowTopIsland().then(setShowTopIsland);
    void api.getPhase().then(setPhase);
    void api.getAccessibilityTrusted().then(setAccessibilityTrusted);

    const unsubPhase = api.onPhaseChange((nextPhase) => {
      setPhase(nextPhase);
    });
    const unsubTopIsland = api.onShowTopIslandChange((visible) => {
      setShowTopIsland(visible);
    });
    const unsubUpdate = api.onUpdateAvailable((info) => {
      setUpdateInfo(info);
      setUpdateDismissed(false);
    });

    const unsubPanelShown = api.onPanelShown(
      ({ clipboardText, sourceApp, windowTitle }) => {
        void api.getAccessibilityTrusted().then(setAccessibilityTrusted);
        if (sourceApp) {
          setSourceContext({
            appName: sourceApp,
            windowTitle: windowTitle ?? null,
          });
        }
        syncClipboard(clipboardText, true);
      }
    );

    const unsubCaptured = api.onCapturedText((text) => {
      syncClipboard(text, true);
    });

    const onWindowFocus = () => {
      void api.getAccessibilityTrusted().then(setAccessibilityTrusted);
      void api.readClipboard().then((clip) => {
        if (clip) syncClipboard(clip, false);
      });
    };
    window.addEventListener('focus', onWindowFocus);

    void api.readClipboard().then((initial) => {
      if (initial) syncClipboard(initial, false);
    });

    return () => {
      unsubPhase();
      unsubTopIsland();
      unsubUpdate();
      unsubPanelShown();
      unsubCaptured();
      window.removeEventListener('focus', onWindowFocus);
    };
  }, []);

  const effectiveInput = sourceText.trim();
  const isUrlOnly = useMemo(() => isPureUrlOrPath(effectiveInput), [effectiveInput]);
  const slopDetection = useMemo(
    () => (effectiveInput.length >= 24 && !isUrlOnly ? detectAiSlop(effectiveInput) : null),
    [effectiveInput, isUrlOnly]
  );
  const hasActiveKey = llmCfg.enabled && llmCfg.apiKey.trim().length > 0;
  const risk = useMemo(
    () => (isUrlOnly ? { score: 0 } : assessSlopRisk(effectiveInput)),
    [effectiveInput, isUrlOnly]
  );

  const handleWhipSlopReply = () => {
    if (!slopDetection?.hasSlop) return;
    setFinalPrompt(slopDetection.whipPrompt);
    setResultEngine('local');
    recordHistory(effectiveInput, slopDetection.whipPrompt, 'xqc');
    setStage('result');
    playDeluluSound('xqc', true);
  };

  // Step 1 -> Step 2: Discover blindspots
  const handleDiscover = async (isNextBatch = false) => {
    if (!effectiveInput) return;
    setDiscovering(true);
    playDeluluSound('inject', true);
    const nextIdx = isNextBatch ? batchIndex + 1 : 0;
    const exclude = isNextBatch ? seenTitles : [];
    try {
      const res = await window.deluluDesktop?.discoverBlindspots({
        input: effectiveInput,
        excludeTitles: exclude,
        batchIndex: nextIdx,
      });
      if (res?.ok && res.cards.length > 0) {
        setBlindspots(res.cards);
        setScopeSummary(res.scopeSummary || '');
        setBatchIndex(nextIdx);
        setSeenTitles((prev) =>
          isNextBatch
            ? [...prev, ...res.cards.map((c) => c.title)]
            : res.cards.map((c) => c.title)
        );
        setSelectedIds(res.cards.slice(0, 2).map((c) => c.id));
        setStage('blindspots');
        playDeluluSound('pop', true);
      }
    } finally {
      setDiscovering(false);
    }
  };

  // Step 2 -> Step 3: Generate final beyond-human prompt
  const handleGenerate = async (levelOverride?: DeluluLevel) => {
    if (!effectiveInput) return;
    const activeLevel = levelOverride ?? level;
    setGenerating(true);
    playDeluluSound(activeLevel === 'xqc' ? 'xqc' : 'inject', true);

    const chosenCards = blindspots.filter((b) => selectedIds.includes(b.id));

    try {
      const res = await window.deluluDesktop?.llmRewrite({
        input: effectiveInput,
        level: activeLevel,
        lang: locale,
        scopeSummary: scopeSummary || undefined,
        selectedBlindspots: chosenCards,
      });
      if (res?.ok && res.text) {
        setFinalPrompt(res.text);
        setResultEngine(res.engine ?? (hasActiveKey ? 'personal' : 'cloud'));
        recordHistory(effectiveInput, res.text, activeLevel);
        setStage('result');
        playDeluluSound('success', true);
        return;
      }
      if (hasActiveKey && res?.error) {
        flashToast(`AI 调用失败：${res.error}`);
      }

      const variants = generateRewriteVariants(effectiveInput);
      const picked =
        activeLevel === 'mild'
          ? variants[0]
          : activeLevel === 'xqc'
            ? variants[2]
            : variants[1];
      const base = buildHeroWishPrompt(picked.result);
      const prefix = scopeSummary ? `【范围锁定】${scopeSummary}\n\n` : '';
      const suffix =
        chosenCards.length > 0
          ? `\n\n【必须突破的盲区维度】\n${chosenCards
              .map((c, i) => `${i + 1}. ${c.title}（${c.why}）`)
              .join('\n')}`
          : '';
      const generated = `${prefix}${base}${suffix}`;
      setFinalPrompt(generated);
      setResultEngine('local');
      recordHistory(effectiveInput, generated, activeLevel);
      setStage('result');
      playDeluluSound('success', true);
    } finally {
      setGenerating(false);
    }
  };

  const handlePasteBack = async () => {
    if (!finalPrompt.trim()) return;
    markConsumed([effectiveInput, finalPrompt]);
    lastOptimizedRef.current = true;
    playDeluluSound('success', true);
    if (window.deluluDesktop) {
      const res = await window.deluluDesktop.pasteBack(finalPrompt);
      if (res && !res.ok) {
        flashToast(t.toastPasteFallback);
      }
    } else {
      await navigator.clipboard.writeText(finalPrompt);
      flashToast(t.toastCopiedNoSend);
    }
  };

  const handleCopyOnly = async () => {
    if (!finalPrompt.trim()) return;
    markConsumed([effectiveInput, finalPrompt]);
    lastOptimizedRef.current = true;
    playDeluluSound('pop', true);
    if (window.deluluDesktop) {
      await window.deluluDesktop.copyOnly(finalPrompt);
    } else {
      await navigator.clipboard.writeText(finalPrompt);
    }
    flashToast(t.toastCopiedNoSend);
  };

  const handleSaveAndTest = async () => {
    if (!isPaid && llmCfg.apiKey.trim()) {
      setTestStatus(t.proOnlyByok);
      flashToast(t.proOnlyByok);
      return;
    }
    setTesting(true);
    setTestStatus(null);
    const saved = await window.deluluDesktop?.saveSettings(llmCfg);
    if (saved) setLlmCfg(saved);

    if (!llmCfg.apiKey.trim()) {
      setTesting(false);
      setTestStatus(t.testNeedKey);
      return;
    }

    const res = await window.deluluDesktop?.llmRewrite({
      input: 'ping',
      level: 'mild',
      testOnly: true,
    });
    setTesting(false);
    if (res?.ok) {
      const enabledCfg = await window.deluluDesktop?.saveSettings({
        ...llmCfg,
        enabled: true,
      });
      if (enabledCfg) setLlmCfg(enabledCfg);
      setTestStatus(t.testSuccess);
      playDeluluSound('success', true);
    } else {
      setTestStatus(t.testFailed(res?.error || 'Check URL / Key'));
    }
  };

  const handleOpenHistoryItem = (item: WishHistoryItem) => {
    setSourceText(item.input);
    setFinalPrompt(item.output);
    setLevel(item.level);
    setBlindspots([]);
    setSelectedIds([]);
    lastOptimizedRef.current = true;
    setStage('result');
    playDeluluSound('pop', true);
  };

  const handleCopyHistoryItem = async (
    e: React.MouseEvent,
    item: WishHistoryItem
  ) => {
    e.stopPropagation();
    markConsumed([item.input, item.output]);
    if (window.deluluDesktop) {
      await window.deluluDesktop.copyOnly(item.output);
    } else {
      await navigator.clipboard.writeText(item.output);
    }
    setCopiedHistoryId(item.id);
    playDeluluSound('pop', true);
    flashToast(t.toastCopiedHistory);
    window.setTimeout(() => setCopiedHistoryId(null), 1600);
  };

  const handleActivateLicense = async () => {
    const trimmed = licenseInput.trim();
    if (!trimmed) {
      const msg =
        locale === 'zh'
          ? '请先粘贴激活码（DLP-...）'
          : 'Please paste a License Key first';
      setLicenseStatus({ ok: false, text: msg });
      flashToast(msg);
      return;
    }
    setActivatingLicense(true);
    setLicenseStatus(null);
    try {
      const res = await window.deluluDesktop?.activateLicense(trimmed);
      if (res?.ok && res.tier !== 'free') {
        setLlmCfg((c) => ({
          ...c,
          licenseKey: trimmed,
          licenseTier: res.tier,
        }));
        const okMsg =
          locale === 'zh'
            ? `🎉 ${res.tier.toUpperCase()} 激活成功！已解锁全部皮肤、星标与个人 AI`
            : `🎉 ${res.tier.toUpperCase()} activated! All themes, stars & BYOK unlocked`;
        setLicenseStatus({ ok: true, text: okMsg });
        flashToast(okMsg);
        playDeluluSound('success', true);
      } else {
        const errMsg =
          locale === 'zh'
            ? `激活失败：${res?.error || '激活码无效或网络未连接'}`
            : `Activation failed: ${res?.error || 'Invalid key or offline'}`;
        setLicenseStatus({ ok: false, text: errMsg });
        flashToast(errMsg);
      }
    } finally {
      setActivatingLicense(false);
    }
  };

  const handleManualCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const res = await window.deluluDesktop?.checkForUpdates();
      if (res?.hasUpdate) {
        setUpdateInfo(res);
        setUpdateDismissed(false);
        flashToast(t.updateAvailable(res.latestVersion));
      } else {
        flashToast(t.upToDate);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveStoredHistory([]);
    flashToast(t.toastClearedHistory);
  };

  const togglePin = async () => {
    const next = !pinned;
    setPinned(next);
    await window.deluluDesktop?.setPin(next);
    flashToast(next ? t.toastPinned : t.toastUnpinned);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (stage === 'settings' || stage === 'history') setStage('input');
        else if (stage === 'result')
          setStage(blindspots.length > 0 ? 'blindspots' : 'input');
        else if (stage === 'blindspots') setStage('input');
        else window.deluluDesktop?.hide();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (stage === 'input' && effectiveInput && !discovering) {
          void handleDiscover(false);
        } else if (stage === 'blindspots' && !generating) {
          void handleGenerate();
        } else if (stage === 'result' && finalPrompt) {
          void handlePasteBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const requestPhase = (next: IslandPhase) => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setPhase(next);
    void window.deluluDesktop?.setPhase(next);
  };

  // Top-edge horizontal rail drag: keeps Y magnetically welded to top edge while letting user slide left/right past Codex Skydive, etc.
  const startHorizontalDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button[data-no-drag="true"]')) return;
    const startX = e.screenX;
    dragMovedRef.current = false;

    const onMove = (ev: PointerEvent) => {
      if (Math.abs(ev.screenX - startX) >= 5) {
        dragMovedRef.current = true;
        if (hoverTimerRef.current) {
          window.clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        window.deluluDesktop?.moveHorizontal(ev.screenX);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragMovedRef.current) {
        void window.deluluDesktop?.commitHorizontal();
        window.setTimeout(() => {
          dragMovedRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Phase 1: Dormant Top-Welded Dynamic Island Capsule (drag left/right along top edge, click to unfurl)
  if (phase === 'dormant') {
    return (
      <div
        data-theme={themeId}
        className="flex h-screen w-screen items-start justify-center bg-transparent px-1 font-sans select-none"
      >
        <button
          type="button"
          onPointerDown={startHorizontalDrag}
          onDoubleClick={() => void window.deluluDesktop?.resetHorizontal()}
          onClick={() => {
            if (dragMovedRef.current) return;
            requestPhase('unfurled');
          }}
          onMouseEnter={() => {
            if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = window.setTimeout(() => {
              requestPhase('peek');
            }, 140);
          }}
          onMouseLeave={() => {
            if (hoverTimerRef.current) {
              window.clearTimeout(hoverTimerRef.current);
              hoverTimerRef.current = null;
            }
          }}
          title={t.dormantTitle}
          aria-label={t.peekExpand}
          className={`dp-shell group flex h-[22px] w-full cursor-grab items-center justify-center gap-1.5 rounded-t-none rounded-b-2xl border border-t-0 px-3 transition-all duration-200 active:cursor-grabbing ${theme.extraShellClass}`}
        >
          <span
            className="h-1.5 w-1.5 rounded-full transition-transform group-hover:scale-125"
            style={{ background: 'var(--dp-accent)' }}
          />
          <span
            className={`text-[10px] font-semibold tracking-wide whitespace-nowrap ${theme.titleFontClass}`}
            style={{ color: 'var(--dp-text)' }}
          >
            DeluluPrompt
          </span>
          <span
            className="text-[9px] whitespace-nowrap opacity-70"
            style={{ color: 'var(--dp-muted)' }}
          >
            ⌥⇧Space
          </span>
        </button>
      </div>
    );
  }

  // Phase 2: Peek Dynamic Island Preview (hover or quick-glance)
  if (phase === 'peek') {
    return (
      <div
        data-theme={themeId}
        onMouseLeave={() => {
          if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = window.setTimeout(() => {
            requestPhase('dormant');
          }, 260);
        }}
        onMouseEnter={() => {
          if (hoverTimerRef.current) {
            window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
          }
        }}
        className="flex h-screen w-screen items-start justify-center bg-transparent px-2 pb-2 font-sans select-none"
      >
        <motion.button
          type="button"
          initial={{ opacity: 0.7, scaleY: 0.75 }}
          animate={{ opacity: 1, scaleY: 1 }}
          transition={SPRING}
          onClick={() => requestPhase('unfurled')}
          style={{ transformOrigin: 'top center' }}
          className={`dp-shell flex h-[48px] w-full items-center justify-between gap-3 rounded-t-none rounded-b-[20px] border border-t-0 px-4 text-left transition ${theme.extraShellClass}`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 animate-pulse rounded-full"
              style={{ background: 'var(--dp-accent)' }}
            />
            <span
              className={`truncate text-xs font-semibold ${theme.titleFontClass}`}
              style={{ color: 'var(--dp-text)' }}
            >
              {effectiveInput
                ? `${t.peekCapturedPrefix}${effectiveInput}`
                : t.peekReady}
            </span>
          </div>
          <span
            className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{
              background: 'var(--dp-surface)',
              border: '1px solid var(--dp-divider)',
              color: 'var(--dp-muted)',
            }}
          >
            {t.peekExpand}
          </span>
        </motion.button>
      </div>
    );
  }

  // Phase 3: Unfurled Top-Anchored Physical Scroll Island
  return (
    <div className="flex h-screen w-screen items-start justify-center bg-transparent px-3 pb-4 font-sans select-none">
      <motion.div
        key="scroll-unfurled"
        data-theme={themeId}
        initial={{
          clipPath: 'inset(0 0 88% 0 round 0 0 22px 22px)',
          opacity: 0.85,
        }}
        animate={{
          clipPath: 'inset(0 0 0% 0 round 0 0 22px 22px)',
          opacity: 1,
        }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className={`dp-shell relative flex h-full w-full flex-col overflow-hidden rounded-t-none rounded-b-[22px] border border-t-0 transition-colors duration-300 ${theme.extraShellClass}`}
      >
        <ThemeBackdropOrnament theme={themeId} />

        {/* Fixed 48px Single-Line Header — drag horizontally to slide along top edge, double-click to center */}
        <header
          onPointerDown={startHorizontalDrag}
          onDoubleClick={() => {
            void window.deluluDesktop?.resetHorizontal();
            flashToast(t.toastCentered);
          }}
          title={t.headerDragTitle}
          className="relative z-10 mx-5 flex h-12 shrink-0 cursor-grab items-center justify-between gap-3 border-b active:cursor-grabbing"
          style={{ borderColor: 'var(--dp-divider)' }}
        >
          <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
            {themeId === 'talisman' ? (
              <span
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] font-talisman text-[11px] font-bold leading-none"
                style={{
                  border: '1.5px solid #C73322',
                  background: 'rgba(199, 51, 34, 0.12)',
                  color: '#B52516',
                }}
              >
                妄
              </span>
            ) : (
              <Sparkles
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--dp-accent)' }}
              />
            )}
            <span
              className={`truncate text-sm font-semibold leading-none ${theme.titleFontClass}`}
              style={{ color: 'var(--dp-text)' }}
            >
              DeluluPrompt
            </span>
            {t.themeSuffixes[themeId] && (
              <span
                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none"
                style={{
                  border: '1px solid var(--dp-divider)',
                  background: 'var(--dp-surface)',
                  color: 'var(--dp-muted)',
                }}
              >
                {t.themeSuffixes[themeId]}
              </span>
            )}
          </div>

          {/* Fixed-width 28x28 Icon Dock: mathematically immune to vertical wrapping */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="no-drag flex shrink-0 items-center gap-1"
          >
            <IconDockButton
              label={t.dockWebsite}
              onClick={() => {
                playDeluluSound('pop', true);
                void window.deluluDesktop?.openWebsite();
              }}
            >
              <Globe className="h-3.5 w-3.5" />
            </IconDockButton>

            <IconDockButton
              label={`${t.dockThemePrefix}: ${t.themeNames[themeId]}`}
              onClick={cycleTheme}
            >
              <Palette className="h-3.5 w-3.5" />
            </IconDockButton>

            <IconDockButton
              label={`${t.dockHistory} (${history.length})`}
              active={stage === 'history'}
              badgeDot={hasUnreadHistory && stage !== 'history'}
              onClick={() => {
                setHasUnreadHistory(false);
                setStage((s) => (s === 'history' ? 'input' : 'history'));
              }}
            >
              <Clock className="h-3.5 w-3.5" />
            </IconDockButton>

            <IconDockButton
              label={pinned ? t.dockPinOn : t.dockPinOff}
              active={pinned}
              onClick={() => void togglePin()}
            >
              {pinned ? (
                <Pin className="h-3.5 w-3.5" />
              ) : (
                <PinOff className="h-3.5 w-3.5" />
              )}
            </IconDockButton>

            <IconDockButton
              label={t.dockSettings}
              active={stage === 'settings'}
              badgeDot={!hasActiveKey && stage !== 'settings'}
              onClick={() =>
                setStage((s) => (s === 'settings' ? 'input' : 'settings'))
              }
            >
              <Settings className="h-3.5 w-3.5" />
            </IconDockButton>

            <button
              type="button"
              onClick={() => window.deluluDesktop?.hide()}
              aria-label={t.dockHide}
              title={t.dockHide}
              className="dp-dock-btn ml-0.5 inline-flex h-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-[10px] font-medium leading-none whitespace-nowrap transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
            >
              ESC
            </button>
          </div>
        </header>

        {/* Silky Shimmer Progress Bar during AI discovery / generation */}
        {(discovering || generating) && (
          <div className="dp-shimmer-bar relative z-20 mx-5 h-[2px] shrink-0 rounded-full" />
        )}

        {/* Orca / Magpie Style Quiet Update Banner — only shown when a newer release is published */}
        {updateInfo?.hasUpdate && !updateDismissed && (
          <div
            className="relative z-10 mx-5 mt-2.5 flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[11px]"
            style={{
              background: 'var(--dp-surface-active)',
              border: '1px solid var(--dp-border-strong)',
              color: 'var(--dp-text)',
            }}
            title={updateInfo.notes || undefined}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium">
              <ArrowDownToLine
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--dp-accent)' }}
              />
              <span className="truncate">
                {t.updateAvailable(updateInfo.latestVersion)}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void window.deluluDesktop?.openUpdateDownload(
                    updateInfo.downloadUrl
                  )
                }
                className="dp-btn-primary whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[10px] font-bold transition"
              >
                {t.updateNow}
              </button>
              <button
                type="button"
                onClick={() => setUpdateDismissed(true)}
                aria-label="Dismiss update"
                className="dp-dock-btn inline-flex h-5 w-5 items-center justify-center rounded-md"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Single Focused Main Stage */}
        <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
          <AnimatePresence mode="wait">
            {/* STAGE 1: CALM SPOTLIGHT INPUT */}
            {stage === 'input' && (
              <motion.div
                key="stage-input"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={SPRING}
                className="flex flex-1 flex-col justify-between p-5"
              >
                <div className="flex flex-1 flex-col overflow-hidden">
                  <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
                    <span
                      className="truncate"
                      style={{ color: 'var(--dp-muted)' }}
                    >
                      {sourceContext.appName
                        ? `${sourceContext.appName}${sourceContext.windowTitle ? ` · ${sourceContext.windowTitle}` : ''}`
                        : t.themeHints[themeId]}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {effectiveInput && risk.score > 0 && (
                        <span
                          className="whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium leading-none"
                          style={{
                            background: 'var(--dp-risk-bg)',
                            border: '1px solid var(--dp-risk-border)',
                            color: 'var(--dp-risk-fg)',
                          }}
                        >
                          {t.riskLabel(risk.score)}
                        </span>
                      )}
                      {effectiveInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setSourceText('');
                            lastOptimizedRef.current = false;
                            inputRef.current?.focus();
                          }}
                          aria-label={t.clearInput}
                          title={t.clearInput}
                          className="dp-dock-btn inline-flex h-5 w-5 items-center justify-center rounded-md transition"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Zero-effort External AI Slop-Reply Detector Banner */}
                  {slopDetection?.hasSlop && (
                    <div
                      className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]"
                      style={{
                        background: 'rgba(220, 38, 38, 0.12)',
                        border: '1px solid rgba(220, 38, 38, 0.35)',
                        color: 'var(--dp-text)',
                      }}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
                        <span className="truncate">
                          {t.slopDetected(slopDetection.count)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleWhipSlopReply}
                        className="shrink-0 whitespace-nowrap rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-red-500"
                      >
                        {t.slopWhipBtn}
                      </button>
                    </div>
                  )}

                  <textarea
                    ref={inputRef}
                    value={sourceText}
                    onChange={(e) => {
                      setSourceText(e.target.value);
                      lastOptimizedRef.current = false;
                    }}
                    placeholder={t.themePlaceholders[themeId]}
                    className="dp-input-box min-h-[140px] w-full flex-1 resize-none break-words rounded-2xl p-4 text-sm leading-relaxed outline-none transition"
                  />

                  {/* Zero-friction Starter Chips when input is empty */}
                  {!effectiveInput && (
                    <div className="mt-2.5 flex shrink-0 flex-wrap items-center gap-1.5">
                      <span
                        className="text-[11px]"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        {t.tryStarterLabel}
                      </span>
                      {t.starters.map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => {
                            setSourceText(chip.text);
                            lastOptimizedRef.current = false;
                            playDeluluSound('pop', true);
                            inputRef.current?.focus();
                          }}
                          className="dp-card whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] transition"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Subtle Recent History Strip (Latest 3 items) */}
                  {history.length > 0 && (
                    <div className="mt-3 shrink-0">
                      <div
                        className="mb-1.5 flex items-center justify-between text-[11px]"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock className="h-3 w-3" />
                          {t.recentWishes}
                        </span>
                        {history.length > 3 && (
                          <button
                            type="button"
                            onClick={() => {
                              setHasUnreadHistory(false);
                              setStage('history');
                            }}
                            className="whitespace-nowrap transition hover:opacity-80"
                            style={{ color: 'var(--dp-muted)' }}
                          >
                            {t.viewAllHistory(history.length)}
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {history.slice(0, 3).map((item) => {
                          const copied = copiedHistoryId === item.id;
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleOpenHistoryItem(item)}
                              className="dp-card group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-1.5 transition"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ background: 'var(--dp-accent)' }}
                                />
                                <span className="dp-history-title truncate text-xs font-medium">
                                  {item.input}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="dp-history-time whitespace-nowrap text-[10px]">
                                  {formatTime(item.createdAt)}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    void handleCopyHistoryItem(e, item)
                                  }
                                  className={`dp-copy-chip whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-medium ${
                                    copied
                                      ? 'opacity-100'
                                      : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                  style={
                                    copied
                                      ? {
                                          color: 'var(--dp-status-ok)',
                                          borderColor: 'var(--dp-status-ok)',
                                        }
                                      : undefined
                                  }
                                >
                                  {copied ? t.copied : t.copyFinal}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Equal-Weight 40px Co-Hero Dual Action Row */}
                <div className="mt-4 grid shrink-0 grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!effectiveInput || generating || discovering}
                    onClick={() => void handleGenerate()}
                    className="dp-btn-wish inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
                  >
                    {generating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    <span>{generating ? t.wishing : t.oneClickWish}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!effectiveInput || discovering || generating}
                    onClick={() => void handleDiscover(false)}
                    className="dp-btn-primary inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
                  >
                    {discovering ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>{discovering ? t.discovering : t.guidedWish}</span>
                  </button>
                </div>
              </motion.div>
            )}

            {/* STAGE 2: CLEAN BLIND-SPOT PICKER */}
            {stage === 'blindspots' && (
              <motion.div
                key="stage-blindspots"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={SPRING}
                className="flex flex-1 flex-col justify-between p-5"
              >
                <div className="flex flex-1 flex-col overflow-hidden">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setStage('input')}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-xs transition hover:opacity-80"
                      style={{ color: 'var(--dp-muted)' }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{t.editOriginal}</span>
                    </button>

                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() => void handleDiscover(true)}
                      className="dp-btn-secondary inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] transition disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${discovering ? 'animate-spin' : ''}`}
                      />
                      <span>{t.nextBatch(batchIndex + 1)}</span>
                    </button>
                  </div>

                  {scopeSummary && (
                    <div
                      className="mt-3 rounded-xl px-3.5 py-2 text-xs leading-relaxed"
                      style={{
                        background: 'var(--dp-scope-bg)',
                        border: '1px solid var(--dp-scope-border)',
                        color: 'var(--dp-scope-fg)',
                      }}
                    >
                      🎯 {scopeSummary}
                    </div>
                  )}

                  <div className="mt-3 grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto">
                    {blindspots.map((card) => {
                      const picked = selectedIds.includes(card.id);
                      return (
                        <button
                          key={card.id}
                          type="button"
                          data-active={picked ? 'true' : 'false'}
                          onClick={() => {
                            setSelectedIds((prev) =>
                              prev.includes(card.id)
                                ? prev.filter((x) => x !== card.id)
                                : [...prev, card.id]
                            );
                            playDeluluSound('pop', true);
                          }}
                          className="dp-card flex flex-col justify-between rounded-2xl p-3.5 text-left transition"
                        >
                          <div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className="font-bold"
                                style={{ color: 'var(--dp-accent)' }}
                              >
                                {card.tag}
                              </span>
                              {picked && (
                                <Check
                                  className="h-3.5 w-3.5"
                                  style={{ color: 'var(--dp-accent)' }}
                                />
                              )}
                            </div>
                            <div
                              className="mt-1.5 text-xs font-bold leading-snug"
                              style={{ color: 'var(--dp-text)' }}
                            >
                              {card.title}
                            </div>
                          </div>
                          <div
                            className="mt-2 text-[11px] leading-relaxed"
                            style={{ color: 'var(--dp-muted)' }}
                          >
                            {card.why}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerate()}
                  className="dp-btn-primary mt-4 inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-50"
                >
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                  <span>
                    {generating
                      ? t.synthesizing
                      : t.synthesizeBtn(selectedIds.length)}
                  </span>
                </button>
              </motion.div>
            )}

            {/* STAGE 3: PURE EDITABLE FINAL PROMPT */}
            {stage === 'result' && (
              <motion.div
                key="stage-result"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={SPRING}
                className="flex flex-1 flex-col justify-between p-5"
              >
                <div className="flex flex-1 flex-col overflow-hidden">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setStage(blindspots.length > 0 ? 'blindspots' : 'input')
                      }
                      className="inline-flex items-center gap-1 whitespace-nowrap text-xs transition hover:opacity-80"
                      style={{ color: 'var(--dp-muted)' }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>
                        {blindspots.length > 0
                          ? t.reselectBlindspots
                          : t.editOriginal}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className="whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          background: 'var(--dp-surface)',
                          border: '1px solid var(--dp-divider)',
                          color: 'var(--dp-subtle)',
                        }}
                      >
                        {resultEngine === 'personal'
                          ? t.enginePersonal
                          : resultEngine === 'cloud'
                            ? t.engineCloud
                            : t.engineLocal}
                      </span>
                      <div
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5 text-[11px]"
                        style={{
                          background: 'var(--dp-surface)',
                          border: '1px solid var(--dp-divider)',
                        }}
                      >
                        {INTENSITY_OPTIONS.map((opt) => {
                          const active = level === opt.id;
                          const optLabel =
                            opt.id === 'mild'
                              ? t.intensityMild
                              : opt.id === 'xqc'
                                ? t.intensityRage
                                : t.intensity100x;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={generating}
                              onClick={() => {
                                setLevel(opt.id);
                                void handleGenerate(opt.id);
                              }}
                              className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium transition ${
                                active && opt.id === 'xqc'
                                  ? 'bg-red-500 text-white'
                                  : active
                                    ? 'dp-btn-primary font-semibold'
                                    : ''
                              }`}
                              style={
                                !active ? { color: 'var(--dp-muted)' } : undefined
                              }
                            >
                              {optLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Zero-effort External AI Slop-Reply Detector Banner */}
                  {slopDetection?.hasSlop && (
                    <div
                      className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]"
                      style={{
                        background: 'rgba(220, 38, 38, 0.12)',
                        border: '1px solid rgba(220, 38, 38, 0.35)',
                        color: 'var(--dp-text)',
                      }}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
                        <span className="truncate">
                          {t.slopDetected(slopDetection.count)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleWhipSlopReply}
                        className="shrink-0 whitespace-nowrap rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-red-500"
                      >
                        {t.slopWhipBtn}
                      </button>
                    </div>
                  )}

                  <div className="relative flex flex-1 flex-col overflow-hidden rounded-2xl">
                    {generating && (
                      <div className="dp-shimmer-track absolute inset-x-0 top-0 z-20 h-1 overflow-hidden">
                        <div className="dp-shimmer-bar h-full w-1/2" />
                      </div>
                    )}
                    <textarea
                      value={finalPrompt}
                      onChange={(e) => setFinalPrompt(e.target.value)}
                      disabled={generating}
                      className={`dp-input-box w-full flex-1 resize-none break-words rounded-2xl p-4 text-xs leading-relaxed outline-none transition-opacity ${
                        generating ? 'opacity-40' : 'opacity-100'
                      }`}
                    />
                    {generating && (
                      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                        <div
                          className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold shadow-xl"
                          style={{
                            borderColor: 'var(--dp-border-strong)',
                            background: 'var(--dp-bg)',
                            color: 'var(--dp-text)',
                          }}
                        >
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            style={{ color: 'var(--dp-accent)' }}
                          />
                          <span>
                            正在切换「
                            {level === 'mild'
                              ? t.intensityMild
                              : level === 'xqc'
                                ? t.intensityRage
                                : t.intensity100x}
                            」档位重炼，请稍候…
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {!accessibilityTrusted && !accessibilityDismissed && (
                    <div
                      className="mt-2 flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[11px]"
                      style={{
                        background: 'var(--dp-surface)',
                        border: '1px solid var(--dp-divider)',
                        color: 'var(--dp-muted)',
                      }}
                    >
                      <span className="truncate">{t.accessibilityHint}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAccessibilityDismissed(true);
                          try {
                            window.localStorage.setItem(
                              'delulu_ax_banner_dismissed_v1',
                              '1'
                            );
                          } catch {
                            // ignore
                          }
                          void window.deluluDesktop?.openAccessibilitySettings();
                        }}
                        className="shrink-0 whitespace-nowrap font-semibold underline-offset-2 hover:underline"
                        style={{ color: 'var(--dp-accent)' }}
                      >
                        {t.openAccessibilityBtn}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex shrink-0 items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyOnly()}
                    className="dp-btn-secondary inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-medium transition active:scale-[0.98]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t.copyOnly}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePasteBack()}
                    className="dp-btn-primary inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-5 text-xs font-bold transition active:scale-[0.98]"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    <span>{t.pasteBack}</span>
                  </button>
                </div>
              </motion.div>
            )}

            {/* STAGE 4: RECENT HISTORY (UP TO 8 ITEMS) */}
            {stage === 'history' && (
              <motion.div
                key="stage-history"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={SPRING}
                className="flex flex-1 flex-col overflow-hidden p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStage('input')}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs transition hover:opacity-80"
                    style={{ color: 'var(--dp-muted)' }}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t.backToInput}</span>
                  </button>
                  <div className="flex items-center gap-3">
                    <span
                      className="whitespace-nowrap text-xs font-medium"
                      style={{ color: 'var(--dp-text)' }}
                    >
                      {t.recentWishes} ({history.length}/{MAX_HISTORY})
                    </span>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearHistory}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] transition hover:text-red-400"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{t.clearAll}</span>
                      </button>
                    )}
                  </div>
                </div>

                {history.length === 0 ? (
                  <div
                    className="flex flex-1 flex-col items-center justify-center text-center text-xs"
                    style={{ color: 'var(--dp-subtle)' }}
                  >
                    <Clock className="mb-2 h-5 w-5 opacity-60" />
                    <p>{t.noHistoryTitle}</p>
                    <p className="mt-1 text-[11px] opacity-75">
                      {t.noHistorySub}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
                    {history.map((item) => {
                      const copied = copiedHistoryId === item.id;
                      const levelLabel =
                        item.level === 'xqc'
                          ? t.intensityRage
                          : item.level === 'mild'
                            ? t.intensityMild
                            : t.intensity100x;
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleOpenHistoryItem(item)}
                          className="dp-card group cursor-pointer rounded-2xl p-3.5 transition"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className="truncate font-medium"
                              style={{ color: 'var(--dp-text)' }}
                            >
                              {item.input}
                            </span>
                            <span
                              className="shrink-0 whitespace-nowrap text-[10px]"
                              style={{ color: 'var(--dp-subtle)' }}
                            >
                              {levelLabel} · {formatTime(item.createdAt)}
                            </span>
                          </div>
                          <p
                            className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed"
                            style={{ color: 'var(--dp-muted)' }}
                          >
                            {item.output}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={(e) => toggleStarHistory(e, item.id)}
                              title={item.starred ? t.pinnedStar : t.pinStar}
                              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] transition ${
                                item.starred
                                  ? 'opacity-100'
                                  : 'opacity-40 hover:opacity-100'
                              }`}
                              style={{
                                color: item.starred
                                  ? 'var(--dp-accent)'
                                  : 'var(--dp-subtle)',
                              }}
                            >
                              <Star
                                className={`h-3 w-3 ${item.starred ? 'fill-current' : ''}`}
                              />
                              <span>
                                {item.starred ? t.pinnedStar : t.pinStar}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) =>
                                void handleCopyHistoryItem(e, item)
                              }
                              className={`dp-copy-chip inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                                copied
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100'
                              }`}
                              style={
                                copied
                                  ? {
                                      color: 'var(--dp-status-ok)',
                                      borderColor: 'var(--dp-status-ok)',
                                    }
                                  : undefined
                              }
                            >
                              {copied ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copied ? t.copied : t.copyFinal}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* STAGE 5: THEME & API SETTINGS */}
            {stage === 'settings' && (
              <motion.div
                key="stage-settings"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={SPRING}
                className="flex flex-1 flex-col justify-between overflow-y-auto p-5 text-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-sm font-bold"
                      style={{ color: 'var(--dp-text)' }}
                    >
                      {t.settingsTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStage('input')}
                      className="whitespace-nowrap text-xs transition hover:opacity-80"
                      style={{ color: 'var(--dp-muted)' }}
                    >
                      {t.back}
                    </button>
                  </div>

                  {/* 7-Language Global Switcher (English default, Chinese 2nd, + JA/KO/ES/FR/DE) */}
                  <div>
                    <div
                      className="mb-1.5 text-[11px]"
                      style={{ color: 'var(--dp-subtle)' }}
                    >
                      {t.languageLabel}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {LOCALE_ORDER.map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          data-active={locale === loc ? 'true' : 'false'}
                          onClick={() => switchLocale(loc)}
                          className="dp-card whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition"
                        >
                          {LOCALE_LABELS[loc]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 1-Line Identity & Taste Baseline (Optional · zero daily friction) */}
                  <div>
                    <div
                      className="mb-1 text-[11px]"
                      style={{ color: 'var(--dp-subtle)' }}
                    >
                      {t.profileLabel}
                    </div>
                    <input
                      type="text"
                      value={llmCfg.userProfile ?? ''}
                      onChange={(e) =>
                        setLlmCfg((c) => ({ ...c, userProfile: e.target.value }))
                      }
                      onBlur={() =>
                        void window.deluluDesktop?.saveSettings({
                          userProfile: llmCfg.userProfile ?? '',
                        })
                      }
                      placeholder={t.profilePlaceholder}
                      className="dp-input-box w-full rounded-xl px-3 py-2 text-xs outline-none"
                    />
                  </div>

                  {/* 4-Theme Visual Picker */}
                  <div>
                    <div
                      className="mb-1.5 text-[11px]"
                      style={{ color: 'var(--dp-subtle)' }}
                    >
                      {t.themeSectionLabel}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {THEME_ORDER.map((id) => {
                        const active = themeId === id;
                        const locked = id !== 'obsidian' && !isPaid;
                        return (
                          <button
                            key={id}
                            type="button"
                            data-active={active ? 'true' : 'false'}
                            onClick={() => switchTheme(id)}
                            className="dp-card inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl py-1.5 text-[11px] font-medium transition"
                          >
                            <span>{t.themeNames[id]}</span>
                            {locked && (
                              <span
                                className="rounded px-1 text-[8px] font-bold"
                                style={{
                                  background: 'var(--dp-surface-active)',
                                  color: 'var(--dp-accent)',
                                }}
                              >
                                PRO
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Plan & License Key Activation (Zero-Account Commercial Loop) */}
                  <div className="dp-card space-y-2 rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs font-medium"
                          style={{ color: 'var(--dp-text)' }}
                        >
                          {t.planLabel}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                          style={{
                            background: 'var(--dp-surface-active)',
                            color: 'var(--dp-accent)',
                          }}
                        >
                          {llmCfg.licenseTier || 'free'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void window.deluluDesktop?.openWebsite()}
                        className="whitespace-nowrap text-[11px] font-semibold transition hover:opacity-80"
                        style={{ color: 'var(--dp-accent)' }}
                      >
                        {t.upgradePro}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type={showLicenseText ? 'text' : 'password'}
                        value={licenseInput}
                        onChange={(e) => setLicenseInput(e.target.value)}
                        placeholder={t.licensePlaceholder}
                        className="dp-input-box w-full rounded-lg px-2.5 py-1.5 font-mono text-[11px] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLicenseText((v) => !v)}
                        aria-label="Toggle License Key visibility"
                        className="dp-btn-secondary shrink-0 rounded-lg p-1.5 transition"
                      >
                        {showLicenseText ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={activatingLicense}
                        onClick={() => void handleActivateLicense()}
                        className="dp-btn-primary inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                      >
                        {activatingLicense && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        <span>{activatingLicense ? '…' : t.activateBtn}</span>
                      </button>
                    </div>
                    {licenseStatus && (
                      <div
                        className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                        style={{
                          background: licenseStatus.ok
                            ? 'var(--dp-scope-bg)'
                            : 'rgba(220, 38, 38, 0.12)',
                          border: `1px solid ${
                            licenseStatus.ok
                              ? 'var(--dp-scope-border)'
                              : 'rgba(220, 38, 38, 0.35)'
                          }`,
                          color: licenseStatus.ok
                            ? 'var(--dp-status-ok)'
                            : '#ef4444',
                        }}
                      >
                        {licenseStatus.text}
                      </div>
                    )}
                  </div>

                  {/* Top Notch / Dynamic Island Capsule Visibility Toggle */}
                  <div className="dp-card flex items-center justify-between gap-3 rounded-xl px-3 py-2">
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium"
                        style={{ color: 'var(--dp-text)' }}
                      >
                        {t.topIslandTitle}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        {t.topIslandSub}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = !showTopIsland;
                        const applied =
                          await window.deluluDesktop?.setShowTopIsland(next);
                        setShowTopIsland(Boolean(applied ?? next));
                        flashToast(
                          next ? t.toastTopIslandOn : t.toastTopIslandOff
                        );
                      }}
                      className="relative h-5 w-9 shrink-0 rounded-full transition"
                      style={{
                        background: showTopIsland
                          ? 'var(--dp-accent)'
                          : 'var(--dp-divider)',
                      }}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          showTopIsland ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Auto-Launch at Login Toggle */}
                  <div className="dp-card flex items-center justify-between gap-3 rounded-xl px-3 py-2">
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium"
                        style={{ color: 'var(--dp-text)' }}
                      >
                        {t.autoLaunchTitle}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        {t.autoLaunchSub}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = !autoLaunch;
                        const applied =
                          await window.deluluDesktop?.setAutoLaunch(next);
                        setAutoLaunch(Boolean(applied ?? next));
                        flashToast(
                          next ? t.toastAutoLaunchOn : t.toastAutoLaunchOff
                        );
                      }}
                      className="relative h-5 w-9 shrink-0 rounded-full transition"
                      style={{
                        background: autoLaunch
                          ? 'var(--dp-accent)'
                          : 'var(--dp-divider)',
                      }}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          autoLaunch ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                    <span style={{ color: 'var(--dp-subtle)' }}>
                      {t.apiSectionLabel}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const url = 'https://platform.deepseek.com/top_up';
                          if (window.deluluDesktop?.openUpdateDownload) {
                            void window.deluluDesktop.openUpdateDownload(url);
                          } else {
                            window.open(url, '_blank');
                          }
                        }}
                        className="inline-flex items-center gap-0.5 font-medium underline-offset-2 hover:underline"
                        style={{ color: 'var(--dp-accent)' }}
                      >
                        <span>DeepSeek 充值</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const url = 'https://platform.deepseek.com/api_keys';
                          if (window.deluluDesktop?.openUpdateDownload) {
                            void window.deluluDesktop.openUpdateDownload(url);
                          } else {
                            window.open(url, '_blank');
                          }
                        }}
                        className="inline-flex items-center gap-0.5 font-medium underline-offset-2 hover:underline"
                        style={{ color: 'var(--dp-accent)' }}
                      >
                        <span>获取 API Key</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {(
                      Object.entries(PROVIDER_PRESETS) as Array<
                        [
                          DesktopLlmSettings['provider'],
                          { label: string; baseUrl: string; model: string },
                        ]
                      >
                    ).map(([id, preset]) => (
                      <button
                        key={id}
                        type="button"
                        data-active={llmCfg.provider === id ? 'true' : 'false'}
                        onClick={() =>
                          setLlmCfg((c) => ({
                            ...c,
                            provider: id,
                            baseUrl: preset.baseUrl || c.baseUrl,
                            model: preset.model || c.model,
                          }))
                        }
                        className="dp-card whitespace-nowrap rounded-lg py-1.5 text-[11px] font-medium transition"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type={showKeyText ? 'text' : 'password'}
                      value={llmCfg.apiKey}
                      onChange={(e) =>
                        setLlmCfg((c) => ({ ...c, apiKey: e.target.value }))
                      }
                      placeholder={t.apiKeyPlaceholder}
                      className="dp-input-box w-full rounded-xl px-3 py-2 font-mono text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeyText((v) => !v)}
                      aria-label="Toggle API Key visibility"
                      className="dp-btn-secondary rounded-xl p-2 transition"
                    >
                      {showKeyText ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={llmCfg.baseUrl}
                    onChange={(e) =>
                      setLlmCfg((c) => ({ ...c, baseUrl: e.target.value }))
                    }
                    placeholder="Base URL"
                    className="dp-input-box w-full rounded-xl px-3 py-2 font-mono text-xs outline-none"
                  />

                  <input
                    type="text"
                    value={llmCfg.model}
                    onChange={(e) =>
                      setLlmCfg((c) => ({ ...c, model: e.target.value }))
                    }
                    placeholder={t.modelPlaceholder}
                    className="dp-input-box w-full rounded-xl px-3 py-2 font-mono text-xs outline-none"
                  />

                  {testStatus && (
                    <div className="dp-card rounded-xl px-3 py-2 text-[11px]">
                      {testStatus}
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    disabled={testing}
                    onClick={() => void handleSaveAndTest()}
                    className="dp-btn-primary inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-60"
                  >
                    {testing && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{testing ? t.testing : t.saveAndTest}</span>
                  </button>
                  <div
                    className="flex items-center justify-between gap-2 pt-0.5 text-[10px]"
                    style={{ color: 'var(--dp-subtle)' }}
                  >
                    <div className="flex items-center gap-2">
                      <span>v2.3.3 · ⌥⇧Space</span>
                      <button
                        type="button"
                        disabled={checkingUpdate}
                        onClick={() => void handleManualCheckUpdate()}
                        className="whitespace-nowrap font-medium underline-offset-2 transition hover:underline disabled:opacity-50"
                        style={{ color: 'var(--dp-muted)' }}
                      >
                        {checkingUpdate ? t.checkingUpdates : t.checkUpdates}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void window.deluluDesktop?.openWebsite('/library')}
                      className="inline-flex items-center gap-1 whitespace-nowrap font-medium transition hover:opacity-80"
                      style={{ color: 'var(--dp-accent)' }}
                    >
                      <span>{t.visitLibrary}</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Floating Pill Toast — mathematically dead-center via flex wrapper (zero Framer transform overwrite) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[68px] z-30 flex justify-center px-4">
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11px] font-medium shadow-lg backdrop-blur-md"
                style={{
                  background: 'var(--dp-toast-bg)',
                  border: '1px solid var(--dp-toast-border)',
                  color: 'var(--dp-toast-fg)',
                }}
              >
                {toast}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {/* Minimal Seamless Bottom Roll-Up Handle — blends natively into all 4 themes */}
        <button
          type="button"
          onClick={() => requestPhase('dormant')}
          title={t.rollUpTitle}
          aria-label={t.rollUpTitle}
          className="group relative z-20 flex h-5 w-full shrink-0 items-center justify-center gap-2 bg-transparent pb-1 transition"
        >
          {themeId === 'arcane' && (
            <span
              className="h-1 w-1 rounded-full opacity-50 transition-opacity group-hover:opacity-90"
              style={{ background: 'var(--dp-handle-hover)' }}
            />
          )}
          <span className="dp-scroll-handle-bar h-[3px] w-9 rounded-full group-hover:w-14" />
          {themeId === 'arcane' && (
            <span
              className="h-1 w-1 rounded-full opacity-50 transition-opacity group-hover:opacity-90"
              style={{ background: 'var(--dp-handle-hover)' }}
            />
          )}
        </button>
      </motion.div>
    </div>
  );
};
