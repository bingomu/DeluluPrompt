import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Dices,
  Eye,
  EyeOff,
  Flame,
  Globe,
  GripVertical,
  Loader2,
  Radar,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Zap,
} from 'lucide-react';
import {
  assessSlopRisk,
  detectAiSlop,
  playDeluluSound,
  sniffVaguePrompt,
  type DeluluLevel,
  type RiskAssessment,
  type SlopDetectionResult,
} from '@deluluprompt/core';
import type { SiteAdapter } from '../lib/adapters';
import {
  WEB_ORIGIN,
  discoverBlindspotsForExtension,
  generateWishPromptForExtension,
  type ExtensionBlindspotCard,
} from '../lib/rewriter';
import {
  DEFAULT_SETTINGS,
  clearExtensionHistory,
  incrementRewriteCount,
  loadSettings,
  pushExtensionHistory,
  saveSettings,
  toggleSenseHost,
  type ExtensionHistoryItem,
  type ExtensionSettings,
} from '../lib/storage';
import {
  captureCurrentPageSense,
  formatPageSenseForCompiler,
  type PageSenseSnapshot,
} from '../lib/pageSense';
import {
  detectSceneMode,
  type ExtensionSceneMode,
} from '../lib/sceneDetector';

const SPRING = { type: 'spring' as const, stiffness: 420, damping: 32 };

type PanelStage = 'input' | 'blindspots' | 'result' | 'history' | 'settings';

const TIER_OPTIONS: Array<{ id: DeluluLevel; label: string }> = [
  { id: 'mild', label: '克制' },
  { id: 'potato', label: '100×' },
  { id: 'xqc', label: '狂暴' },
];

const MODE_OPTIONS: Array<{ id: ExtensionSceneMode; label: string }> = [
  { id: 'auto', label: '自动' },
  { id: 'minimal', label: '极简' },
  { id: 'standard', label: '标准' },
  { id: 'expert', label: '深度' },
];

const ENGINE_LABELS: Record<'personal' | 'cloud' | 'local', string> = {
  personal: '个人 AI',
  cloud: '云端 AI',
  local: '本地引擎',
};

interface SlopAnchorAlert {
  detection: SlopDetectionResult;
  top: number;
  right: number;
  visible: boolean;
}

interface Props {
  adapter: SiteAdapter;
}

export const DeluluOverlay: React.FC<Props> = ({ adapter }) => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [isDark, setIsDark] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState<PanelStage>('input');
  const [prevStage, setPrevStage] = useState<PanelStage>('input');

  // Stage 1: Raw wish input (synced with host AI input box)
  const [sourceText, setSourceText] = useState('');
  const [hasLiveInput, setHasLiveInput] = useState(false);

  // Stage 2: AI Blindspot Discovery
  const [blindspots, setBlindspots] = useState<ExtensionBlindspotCard[]>([]);
  const [selectedBlindspotIds, setSelectedBlindspotIds] = useState<string[]>([]);
  const [scopeSummary, setScopeSummary] = useState('');
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [discovering, setDiscovering] = useState(false);

  // Stage 3: Result Compilation
  const [activeLevel, setActiveLevel] = useState<DeluluLevel>('potato');
  const [boostCount, setBoostCount] = useState(0);
  const [resultText, setResultText] = useState('');
  const [resultEngine, setResultEngine] = useState<'personal' | 'cloud' | 'local'>('local');
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // Inline Settings state
  const [profileDraft, setProfileDraft] = useState('');

  // Page Sense (C: Intent + B: Semantic Skeleton + A: Privacy/Inspector)
  const [liveSnapshot, setLiveSnapshot] = useState<PageSenseSnapshot | null>(null);
  const [selectedCrossTabId, setSelectedCrossTabId] = useState<string | null>(null);
  const [attachSense, setAttachSense] = useState(true);
  const [showSenseInspector, setShowSenseInspector] = useState(false);

  // Floating Nudge Bubble (SHA-256 locked copy from sniffVaguePrompt) & Toast
  const [sniffBubble, setSniffBubble] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Draggable bottom-right dock + edge collapse
  const [dockPos, setDockPos] = useState<{ right: number; bottom: number }>({
    right: 16,
    bottom: 96,
  });
  const [collapsedToEdge, setCollapsedToEdge] = useState(false);
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origRight: number;
    origBottom: number;
  } | null>(null);

  // Live Slop Risk Thermometer & External AI Slop-Reply Whipper
  const [risk, setRisk] = useState<RiskAssessment>({
    score: 0,
    level: 'safe',
    label: '等待输入',
    reasons: [],
  });
  const [slopAlert, setSlopAlert] = useState<SlopAnchorAlert | null>(null);
  const dismissedSlopSigRef = useRef<string>('');
  const sniffTimerRef = useRef<number | null>(null);
  const slopTimerRef = useRef<number | null>(null);
  const lastInputRef = useRef<string>('');
  const compileReqIdRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2100);
  }, []);

  // Load saved settings & sync on storage changes from popup
  useEffect(() => {
    void loadSettings().then((s) => {
      setSettings(s);
      setProfileDraft(s.userProfile || '');
      setActiveLevel(s.level);
    });

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        area: string
      ) => {
        if (area !== 'local' || !changes.deluluprompt_settings_v1?.newValue) return;
        const next = changes.deluluprompt_settings_v1
          .newValue as ExtensionSettings;
        setSettings(next);
        setProfileDraft(next.userProfile || '');
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
  }, []);

  // Restore saved dock position
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('delulu_dock_pos_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as {
          right?: number;
          bottom?: number;
          collapsed?: boolean;
        };
        if (typeof parsed.right === 'number' && typeof parsed.bottom === 'number') {
          setDockPos({
            right: Math.max(8, Math.min(window.innerWidth - 120, parsed.right)),
            bottom: Math.max(16, Math.min(window.innerHeight - 64, parsed.bottom)),
          });
        }
        if (typeof parsed.collapsed === 'boolean') {
          setCollapsedToEdge(parsed.collapsed);
        }
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const persistDock = useCallback(
    (nextPos: { right: number; bottom: number }, nextCollapsed: boolean) => {
      try {
        window.localStorage.setItem(
          'delulu_dock_pos_v1',
          JSON.stringify({ ...nextPos, collapsed: nextCollapsed })
        );
      } catch {
        // Ignore storage error
      }
    },
    []
  );

  const handleDockPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origRight: dockPos.right,
      origBottom: dockPos.bottom,
    };

    const onMove = (ev: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st || !st.dragging) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      if (Math.hypot(dx, dy) > 4) st.moved = true;
      const nextRight = Math.max(
        8,
        Math.min(window.innerWidth - 110, st.origRight - dx)
      );
      const nextBottom = Math.max(
        16,
        Math.min(window.innerHeight - 56, st.origBottom - dy)
      );
      setDockPos({ right: nextRight, bottom: nextBottom });
    };

    const onUp = () => {
      const st = dragStateRef.current;
      if (st) {
        st.dragging = false;
        setDockPos((cur) => {
          persistDock(cur, collapsedToEdge);
          return cur;
        });
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Sync host dark/light theme
  useEffect(() => {
    const syncTheme = () => setIsDark(adapter.isDarkMode());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-color-scheme'],
    });
    return () => observer.disconnect();
  }, [adapter]);

  // Unified low-CPU live input monitor + SHA-256 locked vague-prompt sniffer
  useEffect(() => {
    const pollInput = () => {
      const text = adapter.getInputText().trim();
      if (text === lastInputRef.current) return;
      lastInputRef.current = text;

      if (!text) {
        setHasLiveInput(false);
        setSniffBubble(null);
        setRisk({ score: 0, level: 'safe', label: '等待输入', reasons: [] });
        return;
      }

      setHasLiveInput(true);
      setRisk(assessSlopRisk(text));

      if (isOpen) return;

      if (sniffTimerRef.current) {
        window.clearTimeout(sniffTimerRef.current);
      }
      sniffTimerRef.current = window.setTimeout(() => {
        const sniff = sniffVaguePrompt(text);
        if (sniff.isVague && sniff.suggestedBubble) {
          setSniffBubble(sniff.suggestedBubble);
        } else {
          setSniffBubble(null);
        }
      }, 1500);
    };

    const interval = window.setInterval(pollInput, 320);
    return () => {
      window.clearInterval(interval);
      if (sniffTimerRef.current) window.clearTimeout(sniffTimerRef.current);
    };
  }, [adapter, isOpen]);

  // Debounced MutationObserver for AI Slop-Reply Whipper
  useEffect(() => {
    const scanLatestReplies = () => {
      const messages = adapter.findAssistantMessages();
      if (messages.length === 0) return;

      const latest = messages[messages.length - 1];
      const text = (latest.innerText || latest.textContent || '').trim();
      if (text.length < 24) return;

      const detection = detectAiSlop(text);
      if (!detection.hasSlop) {
        setSlopAlert(null);
        return;
      }

      const sig = `${text.slice(0, 48)}::${detection.count}`;
      if (dismissedSlopSigRef.current === sig) return;

      const rect = latest.getBoundingClientRect();
      const inViewport = rect.bottom > 80 && rect.top < window.innerHeight - 60;
      const top = Math.max(72, Math.min(window.innerHeight - 180, rect.top + 8));
      const right = Math.max(20, window.innerWidth - rect.right + 8);

      setSlopAlert({
        detection,
        top,
        right,
        visible: inViewport,
      });
    };

    const scheduleScan = () => {
      if (slopTimerRef.current) window.clearTimeout(slopTimerRef.current);
      slopTimerRef.current = window.setTimeout(scanLatestReplies, 220);
    };

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    scheduleScan();

    return () => {
      observer.disconnect();
      if (slopTimerRef.current) window.clearTimeout(slopTimerRef.current);
    };
  }, [adapter]);

  const effectiveInput = sourceText.trim();
  const inputRisk = useMemo(() => assessSlopRisk(effectiveInput), [effectiveInput]);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const isHostSenseDisabled =
    !settings.pageSenseEnabled ||
    settings.disabledSenseHosts.includes(currentHost);

  const activeSenseSnapshot = useMemo<PageSenseSnapshot | null>(() => {
    if (selectedCrossTabId) {
      return (
        settings.sensedPages.find((p) => p.id === selectedCrossTabId) ??
        liveSnapshot
      );
    }
    if (isHostSenseDisabled) return null;
    return liveSnapshot;
  }, [
    isHostSenseDisabled,
    liveSnapshot,
    selectedCrossTabId,
    settings.sensedPages,
  ]);

  const activePageContext = useMemo(() => {
    if (!attachSense || !activeSenseSnapshot || activeSenseSnapshot.blockedReason) {
      return '';
    }
    return formatPageSenseForCompiler(activeSenseSnapshot);
  }, [activeSenseSnapshot, attachSense]);

  const refreshLiveSense = useCallback(() => {
    const snap = captureCurrentPageSense({
      assistantMessages: adapter.findAssistantMessages(),
    });
    setLiveSnapshot(snap);
  }, [adapter]);

  // Core wish compilation runner
  const runCompile = useCallback(
    async (opts?: {
      inputOverride?: string;
      levelOverride?: DeluluLevel;
      boostOverride?: number;
      useSelectedBlindspots?: boolean;
    }) => {
      const raw = (opts?.inputOverride ?? effectiveInput).trim();
      if (!raw) {
        showToast('先输入你想让 AI 做的事');
        return;
      }

      const decision = detectSceneMode({
        selectedMode: settings.sceneMode || 'auto',
        inputText: raw,
        rewriteCount: settings.rewriteCount,
        manualLevel: settings.level,
        isLevelManuallyLocked: (settings.manualLockedKeys || []).includes('level'),
      });
      const level = opts?.levelOverride ?? decision.level;
      const boost = opts?.boostOverride ?? 0;
      const chosenCards = opts?.useSelectedBlindspots
        ? blindspots.filter((b) => selectedBlindspotIds.includes(b.id))
        : [];

      const reqId = ++compileReqIdRef.current;
      setActiveLevel(level);
      setBoostCount(boost);
      setStage('result');
      setGenerating(true);
      playDeluluSound(level === 'xqc' ? 'xqc' : 'inject', settings.soundEnabled);

      try {
        const res = await generateWishPromptForExtension({
          input: raw,
          level,
          settings,
          userProfile: settings.userProfile,
          scopeSummary: opts?.useSelectedBlindspots ? scopeSummary : '',
          selectedBlindspots: chosenCards,
          boostLevel: boost,
          pageContext: activePageContext,
        });
        if (reqId !== compileReqIdRef.current) return;
        setResultText(res.text);
        setResultEngine(res.engine);
        playDeluluSound('pop', settings.soundEnabled);

        const nextHistory = await pushExtensionHistory({
          input: raw,
          output: res.text,
          level,
          engine: res.engine,
        });
        setSettings((prev) => ({ ...prev, history: nextHistory }));
      } finally {
        if (reqId === compileReqIdRef.current) {
          setGenerating(false);
        }
      }
    },
    [
      activePageContext,
      blindspots,
      effectiveInput,
      scopeSummary,
      selectedBlindspotIds,
      settings,
      showToast,
    ]
  );

  // Stage 2: Discover universal AI blindspots
  const handleDiscoverBlindspots = useCallback(
    async (isNextBatch = false) => {
      if (!effectiveInput) {
        showToast('先输入你想让 AI 做的事');
        return;
      }
      setStage('blindspots');
      setDiscovering(true);
      playDeluluSound('inject', settings.soundEnabled);

      const nextIdx = isNextBatch ? batchIndex + 1 : 0;
      const exclude = isNextBatch ? seenTitles : [];
      try {
        const res = await discoverBlindspotsForExtension({
          input: effectiveInput,
          settings,
          excludeTitles: exclude,
          batchIndex: nextIdx,
          pageContext: activePageContext,
        });
        setBlindspots(res.cards);
        setScopeSummary(res.scopeSummary);
        setBatchIndex(nextIdx);
        setSeenTitles((prev) =>
          isNextBatch
            ? [...prev, ...res.cards.map((c) => c.title)]
            : res.cards.map((c) => c.title)
        );
        setSelectedBlindspotIds(res.cards.slice(0, 2).map((c) => c.id));
        playDeluluSound('pop', settings.soundEnabled);
      } finally {
        setDiscovering(false);
      }
    },
    [activePageContext, batchIndex, effectiveInput, seenTitles, settings, showToast]
  );

  const openPanel = useCallback(
    (autoCompile = false) => {
      const liveText = adapter.getInputText().trim();
      setSourceText(liveText);
      setHasLiveInput(liveText.length > 0);
      setSniffBubble(null);
      setBoostCount(0);
      setShowSenseInspector(false);
      refreshLiveSense();
      setIsOpen(true);
      if (autoCompile && liveText) {
        void runCompile({ inputOverride: liveText });
      } else {
        setStage('input');
        playDeluluSound('inject', settings.soundEnabled);
      }
    },
    [adapter, refreshLiveSense, runCompile, settings.soundEnabled]
  );

  // Global keyboard shortcuts: Cmd/Ctrl + K to toggle, Esc to close, Cmd/Ctrl + Enter for primary CTA
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) {
          setIsOpen(false);
        } else {
          openPanel(false);
        }
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, openPanel]);

  const handleReplaceIntoInput = async () => {
    const text = resultText.trim();
    if (!text) return;
    const written = adapter.setInputText(text);
    if (written) {
      playDeluluSound('success', settings.soundEnabled);
      lastInputRef.current = text;
      setRisk(assessSlopRisk(text));
      const nextCount = await incrementRewriteCount();
      setSettings((s) => ({ ...s, rewriteCount: nextCount }));
      showToast('已写入输入框，确认后自行发送');
      window.setTimeout(() => setIsOpen(false), 550);
    } else {
      await handleCopyResult();
      showToast('已复制到剪贴板，请直接 ⌘V 粘贴');
    }
  };

  const handleCopyResult = async () => {
    const text = resultText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      playDeluluSound('success', settings.soundEnabled);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      showToast('复制失败，请手动选中');
    }
  };

  const handleWhipSlop = () => {
    if (!slopAlert) return;
    const prompt = slopAlert.detection.whipPrompt;
    const written = adapter.setInputText(prompt);
    if (written) {
      playDeluluSound('xqc', settings.soundEnabled);
      lastInputRef.current = prompt;
      setRisk(assessSlopRisk(prompt));
      setSlopAlert(null);
      showToast('已填入重写指令，确认后自行发送');
    }
  };

  const handleSaveInlineSettings = async (
    patch: Partial<ExtensionSettings>,
    toastMsg?: string
  ) => {
    const next = await saveSettings(patch);
    setSettings(next);
    if (toastMsg) showToast(toastMsg);
  };

  const toggleSubView = (target: 'history' | 'settings') => {
    if (stage === target) {
      setStage(prevStage);
    } else {
      setPrevStage(stage === 'history' || stage === 'settings' ? 'input' : stage);
      setStage(target);
    }
  };

  const restoreHistoryItem = (item: ExtensionHistoryItem) => {
    setSourceText(item.input);
    setResultText(item.output);
    setActiveLevel(item.level);
    setResultEngine(item.engine);
    setBoostCount(0);
    setStage('result');
    playDeluluSound('pop', settings.soundEnabled);
  };

  // High-contrast semantic theme tokens (WCAG 2.1 compliant in both Dark & Light host pages)
  const panelSurface = isDark
    ? 'bg-[#0B0B0E] text-zinc-100 border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.82)]'
    : 'bg-white text-zinc-900 border-zinc-300 shadow-[0_24px_80px_rgba(15,23,42,0.22)]';
  const dividerClass = isDark ? 'border-white/10' : 'border-zinc-200';
  const subtleText = isDark ? 'text-zinc-400' : 'text-zinc-600';
  const cardSurface = isDark
    ? 'bg-[#141419] border-white/10 text-zinc-100'
    : 'bg-zinc-50 border-zinc-200 text-zinc-900';
  const secondaryBtn = isDark
    ? 'border-white/15 bg-white/[0.05] text-zinc-100 hover:bg-white/[0.12]'
    : 'border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-200';
  const primaryBtn =
    'bg-amber-400 text-zinc-950 font-bold hover:bg-amber-300 active:bg-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.28)]';
  const iconBtn = (active = false) =>
    active
      ? isDark
        ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
        : 'border-amber-500 bg-amber-100 text-amber-900'
      : isDark
        ? 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.10] hover:text-white'
        : 'border-zinc-200 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-950';

  const riskColor =
    risk.score >= 75
      ? isDark
        ? 'border-red-500/60 bg-[#09090B] text-red-300 shadow-lg'
        : 'border-red-400 bg-white text-red-700 shadow-lg'
      : risk.score >= 40
        ? isDark
          ? 'border-amber-400/60 bg-[#09090B] text-amber-300 shadow-lg'
          : 'border-amber-500 bg-white text-amber-800 shadow-lg'
        : isDark
          ? 'border-emerald-400/60 bg-[#09090B] text-emerald-300 shadow-lg'
          : 'border-emerald-500 bg-white text-emerald-800 shadow-lg';

  const riskBarColor =
    risk.score >= 75
      ? 'bg-red-500'
      : risk.score >= 40
        ? 'bg-amber-400'
        : 'bg-emerald-500';

  return (
    <div className="font-sans antialiased selection:bg-amber-400 selection:text-zinc-950">
      {/* External AI Slop-Reply Whipper */}
      <AnimatePresence>
        {slopAlert && slopAlert.visible && !isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={SPRING}
            style={{ top: slopAlert.top, right: slopAlert.right }}
            className="fixed z-[2147483635] flex items-center gap-2 rounded-2xl border border-red-500/50 bg-[#140B0E] px-3 py-2 text-xs text-red-100 shadow-2xl"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
            <span className="max-w-[200px] truncate font-medium">
              抓到 AI 敷衍（{slopAlert.detection.matches[0]?.phrase ?? '偷懒敷衍'}）
            </span>
            <button
              type="button"
              onClick={handleWhipSlop}
              className="whitespace-nowrap rounded-lg bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-red-400"
            >
              重写它
            </button>
            <button
              type="button"
              onClick={() => {
                dismissedSlopSigRef.current = `${slopAlert.detection.matches.map((m) => m.phrase).join(',')}::${slopAlert.detection.count}`;
                setSlopAlert(null);
              }}
              className="px-1 text-red-300/80 hover:text-white"
              aria-label="忽略"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-Right Floating Dock (SHA-256 Locked Nudge Bubble + Thermometer + Draggable Trigger) */}
      <div
        style={{ right: dockPos.right, bottom: dockPos.bottom }}
        className="fixed z-[2147483640] flex flex-col items-end gap-2 select-none"
      >
        <AnimatePresence>
          {sniffBubble && !isOpen && !collapsedToEdge && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={SPRING}
              onClick={() => openPanel(true)}
              className={`max-w-[288px] cursor-pointer rounded-2xl border px-3.5 py-2 text-left text-xs font-medium shadow-xl transition hover:-translate-y-0.5 ${
                isDark
                  ? 'border-amber-400/50 bg-[#0B0B0E] text-amber-200 hover:border-amber-300'
                  : 'border-amber-500 bg-white text-amber-950 hover:bg-amber-50'
              }`}
            >
              {sniffBubble}
            </motion.button>
          )}
        </AnimatePresence>

        {collapsedToEdge ? (
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setCollapsedToEdge(false);
              persistDock(dockPos, false);
            }}
            title="展开 DeluluPrompt"
            className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-xl ${
              isDark
                ? 'border-amber-400/50 bg-[#0B0B0E] text-amber-300'
                : 'border-amber-500 bg-white text-amber-700'
            }`}
          >
            <Sparkles className="h-4 w-4" />
          </motion.button>
        ) : (
          <div className="flex items-center gap-2">
            {hasLiveInput && !isOpen && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => openPanel(false)}
                className={`flex flex-col gap-1 rounded-2xl border px-3 py-1.5 text-[11px] font-semibold transition ${riskColor}`}
              >
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  <span>敷衍风险：{risk.score}%</span>
                </div>
                <div
                  className={`h-1 w-24 overflow-hidden rounded-full ${
                    isDark ? 'bg-white/15' : 'bg-zinc-200'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${riskBarColor}`}
                    style={{ width: `${Math.max(8, risk.score)}%` }}
                  />
                </div>
              </motion.button>
            )}

            <div
              onPointerDown={handleDockPointerDown}
              className={`delulu-breathe flex items-center rounded-full border shadow-xl transition ${
                isDark
                  ? 'border-amber-400/45 bg-[#0B0B0E] text-amber-200'
                  : 'border-amber-500 bg-white text-zinc-900'
              }`}
            >
              <span
                title="按住拖动位置"
                className="flex cursor-grab items-center pl-2.5 pr-1 py-2 opacity-60 hover:opacity-100 active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>
              <button
                type="button"
                onClick={() => {
                  if (dragStateRef.current?.moved) return;
                  if (isOpen) setIsOpen(false);
                  else openPanel(false);
                }}
                className="flex items-center gap-1.5 py-2 pr-2 text-xs font-bold whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>妄想一下</span>
                <kbd
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    isDark
                      ? 'bg-white/10 text-zinc-300'
                      : 'bg-zinc-100 text-zinc-700'
                  }`}
                >
                  ⌘K
                </kbd>
              </button>
              <button
                type="button"
                title="收起到侧边"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedToEdge(true);
                  persistDock(dockPos, true);
                }}
                className={`border-l py-2 pl-1.5 pr-2.5 opacity-60 transition hover:opacity-100 ${
                  isDark ? 'border-white/15' : 'border-zinc-200'
                }`}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Universal 3-Stage Modal Panel */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[2147483645] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setIsOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={SPRING}
              className={`relative z-10 flex w-full max-w-[600px] flex-col overflow-hidden rounded-3xl border ${panelSurface}`}
            >
              {/* Header */}
              <div
                className={`flex items-center justify-between border-b px-5 py-3.5 ${dividerClass}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                  <span className="text-sm font-bold tracking-tight whitespace-nowrap">
                    DeluluPrompt
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                      isDark
                        ? 'bg-white/10 text-zinc-300'
                        : 'bg-zinc-100 text-zinc-700'
                    }`}
                  >
                    {adapter.name}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <a
                    href={`${WEB_ORIGIN}/library`}
                    target="_blank"
                    rel="noreferrer"
                    title="打开许愿典籍库"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${iconBtn(
                      false
                    )}`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>典籍库</span>
                  </a>
                  <button
                    type="button"
                    title="最近许愿记录"
                    onClick={() => toggleSubView('history')}
                    className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition ${iconBtn(
                      stage === 'history'
                    )}`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="身份底色与模式"
                    onClick={() => toggleSubView('settings')}
                    className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition ${iconBtn(
                      stage === 'settings'
                    )}`}
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${subtleText} hover:opacity-100`}
                  >
                    ESC
                  </button>
                </div>
              </div>

              {/* STAGE 1: UNIVERSAL INPUT */}
              {stage === 'input' && (
                <div className="space-y-4 p-5">
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${subtleText}`}>
                        说人话就行，写下你真正想让 AI 搞定的事
                      </span>
                      {effectiveInput && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            inputRisk.score >= 70
                              ? isDark
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-red-100 text-red-800'
                              : inputRisk.score >= 40
                                ? isDark
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-amber-100 text-amber-900'
                                : isDark
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          原话敷衍风险 {inputRisk.score}%
                        </span>
                      )}
                    </div>
                    <textarea
                      autoFocus
                      rows={4}
                      value={sourceText}
                      onChange={(e) => setSourceText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void runCompile();
                        }
                      }}
                      placeholder="例如：帮我设计一个 SEO/GEO 增长方案 / 把这份周报改成老板一眼拍板的版本 / 写一个自动化 Agent Skill..."
                      className={`w-full resize-none rounded-2xl border p-3.5 text-sm leading-relaxed outline-none transition ${
                        isDark
                          ? 'border-white/15 bg-[#141419] text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/70'
                          : 'border-zinc-300 bg-zinc-50 text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500'
                      }`}
                    />
                  </div>

                  {/* Page Sense Status Bar + Transparent Inspector (C: Intent + B: Skeleton + A: Trust) */}
                  <div className={`rounded-2xl border p-2.5 text-xs ${cardSurface}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {activeSenseSnapshot && !activeSenseSnapshot.blockedReason ? (
                          <>
                            <Eye className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            <span className="truncate font-semibold">
                              已感知：{activeSenseSnapshot.host} · {activeSenseSnapshot.intentLabel}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isDark
                                  ? 'bg-white/10 text-zinc-300'
                                  : 'bg-zinc-200 text-zinc-700'
                              }`}
                            >
                              ~{activeSenseSnapshot.estimatedTokens} tok
                            </span>
                            {activeSenseSnapshot.redactedCount > 0 && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                                <ShieldCheck className="h-3 w-3" />
                                已脱敏 {activeSenseSnapshot.redactedCount}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5 shrink-0 opacity-60" />
                            <span className={`truncate ${subtleText}`}>
                              {liveSnapshot?.blockedReason || '已停止感知本页'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {activeSenseSnapshot && !activeSenseSnapshot.blockedReason ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowSenseInspector((v) => !v)}
                              className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition ${secondaryBtn}`}
                            >
                              {showSenseInspector ? '收起预览' : '读了什么'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setAttachSense((v) => !v)}
                              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold whitespace-nowrap transition ${
                                attachSense
                                  ? 'bg-amber-400 text-zinc-950'
                                  : secondaryBtn
                              }`}
                            >
                              {attachSense ? '附带现场 ✓' : '不附带'}
                            </button>
                          </>
                        ) : (
                          isHostSenseDisabled && (
                            <button
                              type="button"
                              onClick={async () => {
                                const nextHosts = await toggleSenseHost(currentHost);
                                setSettings((s) => ({
                                  ...s,
                                  pageSenseEnabled: true,
                                  disabledSenseHosts: nextHosts,
                                }));
                                refreshLiveSense();
                                showToast('已恢复感知本页');
                              }}
                              className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${secondaryBtn}`}
                            >
                              恢复感知
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Opt-in Cross-Tab Sensed Pages (captured via Popup activeTab) */}
                    {settings.sensedPages.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
                        <span className={`text-[10px] font-medium ${subtleText}`}>
                          跨页引用：
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedCrossTabId(null)}
                          className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition ${
                            selectedCrossTabId === null
                              ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                              : secondaryBtn
                          }`}
                        >
                          当前页
                        </button>
                        {settings.sensedPages.slice(0, 3).map((page) => {
                          const picked = selectedCrossTabId === page.id;
                          return (
                            <button
                              key={page.id}
                              type="button"
                              onClick={() => {
                                setSelectedCrossTabId(picked ? null : page.id);
                                setAttachSense(true);
                              }}
                              className={`inline-flex max-w-[160px] items-center gap-1 truncate rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition ${
                                picked
                                  ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                                  : secondaryBtn
                              }`}
                            >
                              <Globe className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">
                                {page.host} · {page.intentLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Expandable Transparent Context Inspector */}
                    {showSenseInspector &&
                      activeSenseSnapshot &&
                      !activeSenseSnapshot.blockedReason && (
                        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5 text-[11px]">
                          <div className={subtleText}>
                            {activeSenseSnapshot.l0Meta}
                          </div>
                          {activeSenseSnapshot.l3Focus && (
                            <div
                              className={`rounded-xl border px-2.5 py-1.5 ${
                                isDark
                                  ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                                  : 'border-amber-500/40 bg-amber-50 text-amber-950'
                              }`}
                            >
                              {activeSenseSnapshot.l3Focus}
                            </div>
                          )}
                          <pre
                            className={`max-h-[120px] overflow-y-auto whitespace-pre-wrap rounded-xl border p-2.5 font-sans text-[11px] leading-relaxed ${
                              isDark
                                ? 'border-white/10 bg-black/40 text-zinc-300'
                                : 'border-zinc-200 bg-white text-zinc-700'
                            }`}
                          >
                            {activeSenseSnapshot.l1Skeleton || '（无额外骨架文本）'}
                          </pre>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[10px] ${subtleText}`}>
                              {activeSenseSnapshot.omittedCount > 0
                                ? `为控成本已自动折叠 ${activeSenseSnapshot.omittedCount} 段低信号内容`
                                : '已按意图提取高信号骨架'}
                            </span>
                            {selectedCrossTabId === null && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextHosts = await toggleSenseHost(currentHost);
                                  setSettings((s) => ({
                                    ...s,
                                    disabledSenseHosts: nextHosts,
                                  }));
                                  setShowSenseInspector(false);
                                  showToast(`已停止感知 ${currentHost}`);
                                }}
                                className="text-[11px] font-semibold text-red-400 hover:text-red-300 whitespace-nowrap"
                              >
                                停止感知此站点
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Subtle 1-line Personal Identity Pill */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleSubView('settings')}
                      className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-3 py-1 transition ${
                        settings.userProfile
                          ? isDark
                            ? 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/15'
                            : 'border-amber-500/50 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : isDark
                            ? 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                            : 'border-zinc-200 bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <User className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {settings.userProfile
                          ? `身份底色：${settings.userProfile}`
                          : '设定你的身份与品味底色（一次填写，每次静默注入）'}
                      </span>
                    </button>
                  </div>

                  {/* Recent 3 Wishes Quick-Restore */}
                  {settings.history.length > 0 && (
                    <div className="space-y-1.5">
                      <div className={`text-[11px] font-medium ${subtleText}`}>
                        最近许愿
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {settings.history.slice(0, 3).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => restoreHistoryItem(item)}
                            className={`max-w-[180px] truncate rounded-xl border px-2.5 py-1 text-[11px] transition ${secondaryBtn}`}
                          >
                            {item.input}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Footer Actions: 1 Secondary + 1 Single Primary CTA */}
                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={!effectiveInput}
                      onClick={() => void handleDiscoverBlindspots(false)}
                      className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-45 ${secondaryBtn}`}
                    >
                      <Radar className="h-3.5 w-3.5" />
                      <span>引导许愿</span>
                    </button>
                    <button
                      type="button"
                      disabled={!effectiveInput}
                      onClick={() => void runCompile()}
                      className={`inline-flex items-center gap-1.5 rounded-2xl px-5 py-2.5 text-xs whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-45 ${primaryBtn}`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>一键许愿</span>
                      <kbd className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                        ⌘↵
                      </kbd>
                    </button>
                  </div>
                </div>
              )}

              {/* STAGE 2: UNIVERSAL AI BLINDSPOT DISCOVERY */}
              {stage === 'blindspots' && (
                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setStage('input')}
                      className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${subtleText} hover:opacity-100`}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>改原话</span>
                    </button>
                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() => void handleDiscoverBlindspots(true)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition disabled:opacity-50 ${secondaryBtn}`}
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${discovering ? 'animate-spin' : ''}`}
                      />
                      <span>换一批视角</span>
                    </button>
                  </div>

                  {scopeSummary && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        isDark
                          ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                          : 'border-amber-500/40 bg-amber-50 text-amber-950'
                      }`}
                    >
                      {scopeSummary}
                    </div>
                  )}

                  {discovering ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {[0, 1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className={`h-[96px] animate-pulse rounded-2xl border p-3.5 ${cardSurface}`}
                        >
                          <div
                            className={`h-3 w-20 rounded ${
                              isDark ? 'bg-white/10' : 'bg-zinc-200'
                            }`}
                          />
                          <div
                            className={`mt-2.5 h-3.5 w-5/6 rounded ${
                              isDark ? 'bg-white/15' : 'bg-zinc-300'
                            }`}
                          />
                          <div
                            className={`mt-2 h-3 w-2/3 rounded ${
                              isDark ? 'bg-white/10' : 'bg-zinc-200'
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {blindspots.map((card) => {
                        const selected = selectedBlindspotIds.includes(card.id);
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => {
                              setSelectedBlindspotIds((prev) =>
                                prev.includes(card.id)
                                  ? prev.filter((id) => id !== card.id)
                                  : [...prev, card.id]
                              );
                              playDeluluSound('pop', settings.soundEnabled);
                            }}
                            className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                              selected
                                ? isDark
                                  ? 'border-amber-400 bg-amber-400/12 text-zinc-50'
                                  : 'border-amber-600 bg-amber-50 text-zinc-950'
                                : `${cardSurface} hover:border-amber-400/50`
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                  selected
                                    ? isDark
                                      ? 'bg-amber-400 text-zinc-950'
                                      : 'bg-amber-600 text-white'
                                    : isDark
                                      ? 'bg-white/10 text-zinc-300'
                                      : 'bg-zinc-200 text-zinc-700'
                                }`}
                              >
                                {card.tag}
                              </span>
                              {selected && (
                                <Check className="h-3.5 w-3.5 text-amber-500" />
                              )}
                            </div>
                            <div className="mt-2 text-xs font-bold leading-snug">
                              {card.title}
                            </div>
                            <div
                              className={`mt-1 text-[11px] leading-relaxed ${subtleText}`}
                            >
                              {card.why}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() =>
                        void runCompile({ useSelectedBlindspots: false })
                      }
                      className={`rounded-2xl border px-3.5 py-2.5 text-xs font-medium whitespace-nowrap transition ${secondaryBtn}`}
                    >
                      跳过直出
                    </button>
                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() =>
                        void runCompile({ useSelectedBlindspots: true })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-2xl px-5 py-2.5 text-xs whitespace-nowrap transition disabled:opacity-50 ${primaryBtn}`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        融合生成终稿（已选 {selectedBlindspotIds.length}）
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* STAGE 3: RESULT EDITOR WITH SHIMMER TIER SWITCHING */}
              {stage === 'result' && (
                <div className="space-y-3.5 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setStage('input')}
                      className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${subtleText} hover:opacity-100`}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>改原话</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                          isDark
                            ? 'border-white/15 bg-white/[0.05] text-zinc-300'
                            : 'border-zinc-300 bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        {ENGINE_LABELS[resultEngine]}
                      </span>

                      <div
                        className={`flex items-center rounded-xl p-0.5 ${
                          isDark ? 'bg-white/[0.07]' : 'bg-zinc-200'
                        }`}
                      >
                        {TIER_OPTIONS.map((tier) => {
                          const active = activeLevel === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              disabled={generating}
                              onClick={() =>
                                void runCompile({
                                  levelOverride: tier.id,
                                  boostOverride: 0,
                                  useSelectedBlindspots:
                                    selectedBlindspotIds.length > 0,
                                })
                              }
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition ${
                                active
                                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                                  : isDark
                                    ? 'text-zinc-300 hover:text-white'
                                    : 'text-zinc-700 hover:text-zinc-950'
                              }`}
                            >
                              {tier.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Editable Result Area with Non-Destructive Shimmer Overlay */}
                  <div className="relative">
                    <textarea
                      rows={11}
                      value={resultText}
                      onChange={(e) => setResultText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void handleReplaceIntoInput();
                        }
                      }}
                      className={`w-full resize-y rounded-2xl border p-4 text-[13px] leading-relaxed outline-none transition ${
                        isDark
                          ? 'border-white/15 bg-[#141419] text-zinc-100 focus:border-amber-400/70'
                          : 'border-zinc-300 bg-zinc-50 text-zinc-900 focus:border-amber-500'
                      } ${generating ? 'opacity-35' : 'opacity-100'}`}
                    />

                    {generating && (
                      <div
                        className={`absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-2xl border backdrop-blur-[1px] ${
                          isDark
                            ? 'border-amber-400/40 bg-[#0B0B0E]/75 text-amber-200'
                            : 'border-amber-500/50 bg-white/85 text-amber-900'
                        }`}
                      >
                        <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                        <span className="text-xs font-semibold">
                          正在以【
                          {activeLevel === 'mild'
                            ? '克制'
                            : activeLevel === 'xqc'
                              ? '狂暴'
                              : '100×'}
                          】强度编译完整提示词...
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Result Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={generating || !resultText.trim()}
                        onClick={() => void handleCopyResult()}
                        className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition disabled:opacity-45 ${secondaryBtn}`}
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copied ? '已复制' : '仅复制'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={generating || !effectiveInput}
                        onClick={() =>
                          void runCompile({
                            levelOverride: activeLevel,
                            boostOverride: boostCount + 1,
                            useSelectedBlindspots:
                              selectedBlindspotIds.length > 0,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition disabled:opacity-45 ${secondaryBtn}`}
                      >
                        <Dices className="h-3.5 w-3.5" />
                        <span>
                          再狠一点{boostCount > 0 ? ` ×${boostCount}` : ''}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={generating || !resultText.trim()}
                      onClick={() => void handleReplaceIntoInput()}
                      className={`inline-flex items-center gap-1.5 rounded-2xl px-5 py-2.5 text-xs whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-45 ${primaryBtn}`}
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>替换到输入框</span>
                      <kbd className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                        ⌘↵
                      </kbd>
                    </button>
                  </div>
                </div>
              )}

              {/* SUB-VIEW: RECENT HISTORY */}
              {stage === 'history' && (
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStage(prevStage)}
                      className={`inline-flex items-center gap-1 text-xs font-medium ${subtleText} hover:opacity-100`}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>返回</span>
                    </button>
                    {settings.history.length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await clearExtensionHistory();
                          setSettings((s) => ({ ...s, history: [] }));
                          showToast('已清空记录');
                        }}
                        className={`inline-flex items-center gap-1 text-xs ${subtleText} hover:text-red-400`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>清空</span>
                      </button>
                    )}
                  </div>

                  {settings.history.length === 0 ? (
                    <div
                      className={`rounded-2xl border py-10 text-center text-xs ${cardSurface} ${subtleText}`}
                    >
                      暂无许愿记录
                    </div>
                  ) : (
                    <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                      {settings.history.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => restoreHistoryItem(item)}
                          className={`flex w-full flex-col gap-1 rounded-2xl border p-3 text-left transition hover:border-amber-400/60 ${cardSurface}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-bold">
                              {item.input}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isDark
                                  ? 'bg-white/10 text-zinc-300'
                                  : 'bg-zinc-200 text-zinc-700'
                              }`}
                            >
                              {item.level === 'mild'
                                ? '克制'
                                : item.level === 'xqc'
                                  ? '狂暴'
                                  : '100×'}
                            </span>
                          </div>
                          <div
                            className={`line-clamp-2 text-[11px] leading-relaxed ${subtleText}`}
                          >
                            {item.output}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-VIEW: INLINE QUICK SETTINGS */}
              {stage === 'settings' && (
                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStage(prevStage)}
                      className={`inline-flex items-center gap-1 text-xs font-medium ${subtleText} hover:opacity-100`}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>返回</span>
                    </button>
                    <span className={`text-xs font-semibold ${subtleText}`}>
                      快速设置
                    </span>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      我的身份与品味底色（一次填写，每次许愿静默注入）
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={profileDraft}
                        onChange={(e) => setProfileDraft(e.target.value)}
                        placeholder="例如：独立设计师、追求克制高级审美、反感空话套话"
                        className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${
                          isDark
                            ? 'border-white/15 bg-[#141419] text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/70'
                            : 'border-zinc-300 bg-zinc-50 text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void handleSaveInlineSettings(
                            { userProfile: profileDraft.trim() },
                            '身份底色已保存 ✓'
                          )
                        }
                        className={`shrink-0 rounded-xl px-4 py-2 text-xs whitespace-nowrap ${primaryBtn}`}
                      >
                        保存
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold">默认强度模式</div>
                    <div
                      className={`grid grid-cols-4 gap-1 rounded-xl p-1 ${
                        isDark ? 'bg-white/[0.06]' : 'bg-zinc-200'
                      }`}
                    >
                      {MODE_OPTIONS.map((opt) => {
                        const active = (settings.sceneMode || 'auto') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              void handleSaveInlineSettings(
                                { sceneMode: opt.id },
                                `已切至【${opt.label}】模式`
                              )
                            }
                            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                              active
                                ? 'bg-amber-400 text-zinc-950'
                                : isDark
                                  ? 'text-zinc-300 hover:text-white'
                                  : 'text-zinc-700 hover:text-zinc-950'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${cardSurface}`}
                  >
                    <span className="text-xs font-semibold">轻触感音效</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSaveInlineSettings({
                          soundEnabled: !settings.soundEnabled,
                        })
                      }
                      className={`h-5 w-9 rounded-full transition ${
                        settings.soundEnabled ? 'bg-amber-400' : 'bg-zinc-600'
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-zinc-950 transition-transform ${
                          settings.soundEnabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs ${cardSurface}`}
                  >
                    <span className={subtleText}>
                      个人 AI 接口（BYOK）与激活码请在右上角插件图标中配置
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        settings.byok.enabled && settings.byok.apiKey
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : isDark
                            ? 'bg-white/10 text-zinc-300'
                            : 'bg-zinc-200 text-zinc-700'
                      }`}
                    >
                      {settings.byok.enabled && settings.byok.apiKey
                        ? '个人 AI 已就绪'
                        : '云端/本地引擎'}
                    </span>
                  </div>
                </div>
              )}

              {/* Toast */}
              <AnimatePresence>
                {toast && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-amber-400/50 bg-[#0B0B0E] px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-2xl whitespace-nowrap"
                  >
                    {toast}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
