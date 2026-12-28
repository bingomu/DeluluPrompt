import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Palette,
  Pin,
  PinOff,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  assessSlopRisk,
  buildHeroWishPrompt,
  generateRewriteVariants,
  playDeluluSound,
  type DeluluLevel,
} from '@deluluprompt/core';
import type { BlindspotCard, DesktopLlmSettings } from './global';
import {
  DESKTOP_THEMES,
  THEME_ORDER,
  ThemeBackdropOrnament,
  type DesktopThemeId,
} from './themes';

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
const MAX_HISTORY = 8;
const MAX_STARRED = 5;
const MAX_CONSUMED = 30;

const QUICK_STARTERS = [
  { label: '帮我改简历', text: '帮我改一下这份产品经理简历，突出我的业务增长结果' },
  { label: '优化慢查询', text: '帮我优化这段高并发 SQL 慢查询，不要只靠加缓存糊弄' },
  { label: '写爆款文案', text: '帮我写一篇前 3 秒抓眼球的产品发布文案，不要 AI 套话' },
];

/**
 * Security Firewall: never auto-fill API keys, tokens, JWTs, or private keys from clipboard.
 */
function isSensitiveCredential(text: string): boolean {
  const s = text.trim();
  if (!s) return false;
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
  const [showKeyText, setShowKeyText] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [pinned, setPinned] = useState(true);
  const [themeId, setThemeId] = useState<DesktopThemeId>(() => loadStoredTheme());
  const theme = DESKTOP_THEMES[themeId];
  const [history, setHistory] = useState<WishHistoryItem[]>(() =>
    loadStoredHistory()
  );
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

  const switchTheme = (next: DesktopThemeId) => {
    setThemeId(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    playDeluluSound('pop', true);
    flashToast(`已切换皮肤：${DESKTOP_THEMES[next].shortLabel}`);
  };

  const cycleTheme = () => {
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
    setHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      if (!target) return prev;
      const currentStarCount = prev.filter((item) => item.starred).length;
      if (!target.starred && currentStarCount >= MAX_STARRED) {
        flashToast(`最多置顶收藏 ${MAX_STARRED} 条常用咒语`);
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
      flashToast(!target.starred ? '已星标置顶（不会被新历史覆盖）' : '已取消星标');
      return sorted;
    });
  };

  const syncClipboard = (clipText: string, resetIfConsumed: boolean) => {
    const clean = normalizeClip(clipText);
    if (clean && isSensitiveCredential(clean)) {
      markConsumed([clean]);
      flashToast('检测到疑似密钥/凭证，已自动拦截不读取');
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

    if (
      resetIfConsumed &&
      (lastOptimizedRef.current || stageRef.current === 'result')
    ) {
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

    void api.getSettings().then(setLlmCfg);
    void api.getPin().then(setPinned);
    void api.getAutoLaunch().then(setAutoLaunch);

    const unsubPanelShown = api.onPanelShown(({ clipboardText }) => {
      syncClipboard(clipboardText, true);
    });

    const unsubCaptured = api.onCapturedText((text) => {
      syncClipboard(text, true);
    });

    const onWindowFocus = () => {
      void api.readClipboard().then((clip) => {
        if (clip) syncClipboard(clip, false);
      });
    };
    window.addEventListener('focus', onWindowFocus);

    void api.readClipboard().then((initial) => {
      if (initial) syncClipboard(initial, false);
    });

    return () => {
      unsubPanelShown();
      unsubCaptured();
      window.removeEventListener('focus', onWindowFocus);
    };
  }, []);

  const effectiveInput = sourceText.trim();
  const isUrlOnly = useMemo(() => isPureUrlOrPath(effectiveInput), [effectiveInput]);
  const hasActiveKey = llmCfg.enabled && llmCfg.apiKey.trim().length > 0;
  const risk = useMemo(
    () => (isUrlOnly ? { score: 0 } : assessSlopRisk(effectiveInput)),
    [effectiveInput, isUrlOnly]
  );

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
        flashToast('已复制到剪贴板！请按 ⌘V 粘贴');
      }
    } else {
      await navigator.clipboard.writeText(finalPrompt);
      flashToast('已复制到剪贴板');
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
    flashToast('已复制（不会自动发送）');
  };

  const handleSaveAndTest = async () => {
    setTesting(true);
    setTestStatus(null);
    const saved = await window.deluluDesktop?.saveSettings(llmCfg);
    if (saved) setLlmCfg(saved);

    if (!llmCfg.apiKey.trim()) {
      setTesting(false);
      setTestStatus('请先粘贴 API Key');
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
      setTestStatus('连接成功，已自动启用真 AI 引擎');
      playDeluluSound('success', true);
    } else {
      setTestStatus(`连接失败：${res?.error || '请检查地址或密钥'}`);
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
    flashToast('已复制历史终稿');
    window.setTimeout(() => setCopiedHistoryId(null), 1600);
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveStoredHistory([]);
    flashToast('已清空近期历史');
  };

  const togglePin = async () => {
    const next = !pinned;
    setPinned(next);
    await window.deluluDesktop?.setPin(next);
    flashToast(next ? '已钉在桌面最前' : '已取消置顶');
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

  return (
    <div className="flex h-screen w-screen items-center justify-center p-2 font-sans select-none">
      <div
        data-theme={themeId}
        className={`dp-shell relative flex h-full w-full flex-col overflow-hidden rounded-2xl border transition-colors duration-300 ${theme.extraShellClass}`}
      >
        <ThemeBackdropOrnament theme={themeId} />

        {/* Fixed 48px Single-Line Header (Inset divider, zero text wrapping possible) */}
        <header
          className="drag-region relative z-10 mx-5 flex h-12 shrink-0 items-center justify-between gap-3 border-b"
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
            {theme.brandSuffix && (
              <span
                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none"
                style={{
                  border: '1px solid var(--dp-divider)',
                  background: 'var(--dp-surface)',
                  color: 'var(--dp-muted)',
                }}
              >
                {theme.brandSuffix}
              </span>
            )}
          </div>

          {/* Fixed-width 28x28 Icon Dock: mathematically immune to CJK vertical wrapping */}
          <div className="no-drag flex shrink-0 items-center gap-1">
            <IconDockButton
              label={`切换皮肤：当前「${theme.shortLabel}」（极夜 / 星象 / 灵符 / 许愿墙）`}
              onClick={cycleTheme}
            >
              <Palette className="h-3.5 w-3.5" />
            </IconDockButton>

            <IconDockButton
              label={`${theme.historyButtonLabel}（${history.length} 条）`}
              active={stage === 'history'}
              badgeDot={history.length > 0 && stage !== 'history'}
              onClick={() =>
                setStage((s) => (s === 'history' ? 'input' : 'history'))
              }
            >
              <Clock className="h-3.5 w-3.5" />
            </IconDockButton>

            <IconDockButton
              label={pinned ? '已钉在桌面最前（点击取消）' : '钉在桌面最前'}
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
              label={
                hasActiveKey
                  ? `${theme.apiConnectedLabel}（点击打开设置）`
                  : theme.apiSetupLabel
              }
              active={stage === 'settings'}
              statusDot={hasActiveKey}
              onClick={() =>
                setStage((s) => (s === 'settings' ? 'input' : 'settings'))
              }
            >
              <KeyRound className="h-3.5 w-3.5" />
            </IconDockButton>

            <button
              type="button"
              onClick={() => window.deluluDesktop?.hide()}
              aria-label="隐藏窗口 (ESC)"
              title="隐藏窗口 (ESC)"
              className="dp-dock-btn ml-0.5 inline-flex h-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-[10px] font-medium leading-none whitespace-nowrap transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
            >
              ESC
            </button>
          </div>
        </header>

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
                      {theme.inputPromptHint}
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
                          敷衍风险 {risk.score}%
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
                          aria-label="清空输入"
                          title="清空输入"
                          className="dp-dock-btn inline-flex h-5 w-5 items-center justify-center rounded-md transition"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    ref={inputRef}
                    value={sourceText}
                    onChange={(e) => {
                      setSourceText(e.target.value);
                      lastOptimizedRef.current = false;
                    }}
                    placeholder={theme.inputPlaceholder}
                    className="dp-input-box min-h-[140px] w-full flex-1 resize-none break-words rounded-2xl p-4 text-sm leading-relaxed outline-none transition"
                  />

                  {/* Zero-friction Starter Chips when input is empty */}
                  {!effectiveInput && (
                    <div className="mt-2.5 flex shrink-0 flex-wrap items-center gap-1.5">
                      <span
                        className="text-[11px]"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        试试一句：
                      </span>
                      {QUICK_STARTERS.map((chip) => (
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
                          {theme.recentStripLabel}
                        </span>
                        {history.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setStage('history')}
                            className="whitespace-nowrap transition hover:opacity-80"
                            style={{ color: 'var(--dp-muted)' }}
                          >
                            查看全部 {history.length} 条 →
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
                                <span
                                  className="truncate text-xs"
                                  style={{ color: 'var(--dp-muted)' }}
                                >
                                  {item.input}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className="whitespace-nowrap text-[10px]"
                                  style={{ color: 'var(--dp-subtle)' }}
                                >
                                  {formatRelativeTime(item.createdAt)}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    void handleCopyHistoryItem(e, item)
                                  }
                                  className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] transition ${
                                    copied
                                      ? 'opacity-100'
                                      : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                  style={{
                                    color: copied
                                      ? 'var(--dp-status-ok)'
                                      : 'var(--dp-text)',
                                    background: 'var(--dp-surface-hover)',
                                  }}
                                >
                                  {copied ? '已复制' : '复制终稿'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Equal-Height 40px Dual Action Row */}
                <div className="mt-4 grid shrink-0 grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!effectiveInput || generating || discovering}
                    onClick={() => void handleGenerate()}
                    className="dp-btn-secondary inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
                  >
                    {generating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    <span>{generating ? '许愿中…' : '一键许愿'}</span>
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
                    <span>
                      {discovering ? '正在生成引导…' : '引导许愿 ⌘↵'}
                    </span>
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
                      <span>改原话</span>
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
                      <span>换一批（第 {batchIndex + 1} 批）</span>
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
                      ? '正在合成超越人类上限的终极指令…'
                      : `融合已选 ${selectedIds.length} 个盲区 → 生成终极指令 ⌘↵`}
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
                      <span>{blindspots.length > 0 ? '重选盲区' : '改原话'}</span>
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
                          ? '个人 AI'
                          : resultEngine === 'cloud'
                            ? '云端满血'
                            : '本地引擎'}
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
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <textarea
                    value={finalPrompt}
                    onChange={(e) => setFinalPrompt(e.target.value)}
                    className="dp-input-box w-full flex-1 resize-none break-words rounded-2xl p-4 text-xs leading-relaxed outline-none"
                  />
                </div>

                <div className="mt-4 flex shrink-0 items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyOnly()}
                    className="dp-btn-secondary inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-medium transition active:scale-[0.98]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>仅复制</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePasteBack()}
                    className="dp-btn-primary inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-5 text-xs font-bold transition active:scale-[0.98]"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    <span>写入原输入框 ⌘↵</span>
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
                    <span>返回输入</span>
                  </button>
                  <div className="flex items-center gap-3">
                    <span
                      className="whitespace-nowrap text-xs font-medium"
                      style={{ color: 'var(--dp-text)' }}
                    >
                      {theme.recentStripLabel}（{history.length}/{MAX_HISTORY}）
                    </span>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearHistory}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] transition hover:text-red-400"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>清空</span>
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
                    <p>还没有许愿历史</p>
                    <p className="mt-1 text-[11px] opacity-75">
                      完成一次一键许愿或引导许愿后会自动保存在这里
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
                    {history.map((item) => {
                      const copied = copiedHistoryId === item.id;
                      const levelLabel =
                        item.level === 'xqc'
                          ? '狂暴'
                          : item.level === 'mild'
                            ? '克制'
                            : '100×';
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
                              {levelLabel} · {formatRelativeTime(item.createdAt)}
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
                              title={item.starred ? '取消星标置顶' : '星标置顶（永不被覆盖）'}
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
                              <span>{item.starred ? '已置顶' : '置顶'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) =>
                                void handleCopyHistoryItem(e, item)
                              }
                              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] transition ${
                                copied
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100'
                              }`}
                              style={{
                                background: 'var(--dp-surface-hover)',
                                color: copied
                                  ? 'var(--dp-status-ok)'
                                  : 'var(--dp-text)',
                              }}
                            >
                              {copied ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copied ? '已复制' : '复制终稿'}</span>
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
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-sm font-bold"
                      style={{ color: 'var(--dp-text)' }}
                    >
                      外观皮肤与 API 设置
                    </span>
                    <button
                      type="button"
                      onClick={() => setStage('input')}
                      className="whitespace-nowrap text-xs transition hover:opacity-80"
                      style={{ color: 'var(--dp-muted)' }}
                    >
                      返回
                    </button>
                  </div>

                  {/* 4-Theme Visual Picker */}
                  <div>
                    <div
                      className="mb-1.5 text-[11px]"
                      style={{ color: 'var(--dp-subtle)' }}
                    >
                      窗口皮肤（也可点顶栏调色盘一键循环）
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {THEME_ORDER.map((id) => {
                        const cfg = DESKTOP_THEMES[id];
                        const active = themeId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            data-active={active ? 'true' : 'false'}
                            onClick={() => switchTheme(id)}
                            className="dp-card whitespace-nowrap rounded-xl py-2 text-[11px] font-medium transition"
                          >
                            {cfg.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Auto-Launch at Login Toggle */}
                  <div className="dp-card flex items-center justify-between rounded-xl px-3 py-2.5">
                    <div>
                      <div
                        className="text-xs font-medium"
                        style={{ color: 'var(--dp-text)' }}
                      >
                        开机自动启动
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--dp-subtle)' }}
                      >
                        重启电脑后常驻菜单栏，随时按 ⌥⇧Space 唤起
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
                          next ? '已开启开机自动启动' : '已关闭开机自动启动'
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

                  <div
                    className="pt-1 text-[11px]"
                    style={{ color: 'var(--dp-subtle)' }}
                  >
                    个人 API Key（可选 · 不填自动用免费云端额度）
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
                      placeholder="粘贴 API Key (sk-...)"
                      className="dp-input-box w-full rounded-xl px-3 py-2.5 font-mono text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeyText((v) => !v)}
                      aria-label={showKeyText ? '隐藏密钥' : '显示密钥'}
                      className="dp-btn-secondary rounded-xl p-2.5 transition"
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
                    placeholder="模型名称"
                    className="dp-input-box w-full rounded-xl px-3 py-2 font-mono text-xs outline-none"
                  />

                  {testStatus && (
                    <div className="dp-card rounded-xl px-3 py-2 text-[11px]">
                      {testStatus}
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2.5">
                  <button
                    type="button"
                    disabled={testing}
                    onClick={() => void handleSaveAndTest()}
                    className="dp-btn-primary inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-60"
                  >
                    {testing && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{testing ? '测试中…' : '保存并测试连接'}</span>
                  </button>
                  <div
                    className="text-center text-[10px]"
                    style={{ color: 'var(--dp-subtle)' }}
                  >
                    DeluluPrompt Desktop v1.1.0 · 快捷键 ⌥⇧Space
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Floating Pill Toast — never slices corners or bottom frame */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              className="pointer-events-none absolute bottom-[68px] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11px] font-medium shadow-lg backdrop-blur-md"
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
    </div>
  );
};
