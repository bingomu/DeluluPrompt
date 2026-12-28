import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Dices,
  Flame,
  GripVertical,
  Loader2,
  Radar,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import {
  CHEAT_CODES,
  SCENARIO_CAPSULES,
  assessSlopRisk,
  buildHeroWishPrompt,
  detectAiSlop,
  generateRewriteVariants,
  isMetaBotRequest,
  getAchievementRank,
  pickJargonCards,
  playDeluluSound,
  renderBattleReportPoster,
  scanPassiveJargon,
  sniffVaguePrompt,
  type CapsuleId,
  type CheatCodeId,
  type IntentTrack,
  type JargonCard,
  type RewriteVariant,
  type RiskAssessment,
  type SlopDetectionResult,
} from '@deluluprompt/core';
import type { SiteAdapter } from '../lib/adapters';
import {
  discoverBlindspotsForExtension,
  type ExtensionBlindspotCard,
} from '../lib/rewriter';
import {
  DEFAULT_SETTINGS,
  incrementRewriteCount,
  loadSettings,
  saveSettings,
  type ExtensionSettings,
} from '../lib/storage';

const SPRING = { type: 'spring' as const, stiffness: 400, damping: 30 };

const TRACK_LABELS: Record<IntentTrack, string> = {
  code: '代码',
  product: '产品',
  writing: '文案',
  general: '通用',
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

  // Live monitored prompt from the host page input box
  const [sourceText, setSourceText] = useState('');
  const [hasLiveInput, setHasLiveInput] = useState(false);

  // 3 tailored rewrite versions generated from sourceText
  const [selectedVariantId, setSelectedVariantId] = useState<
    RewriteVariant['id']
  >('potato');
  const [customFinalPrompt, setCustomFinalPrompt] = useState<string | null>(null);
  const [showPresetsDrawer, setShowPresetsDrawer] = useState(false);

  // 2-Step Blind-Spot Discovery State (v0.8.0)
  const [blindspots, setBlindspots] = useState<ExtensionBlindspotCard[]>([]);
  const [selectedBlindspotIds, setSelectedBlindspotIds] = useState<string[]>([]);
  const [scopeSummary, setScopeSummary] = useState('');
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [discovering, setDiscovering] = useState(false);

  // Optional preset overrides (hidden inside collapsed drawer by default)
  const [capsule, setCapsule] = useState<CapsuleId | null>(null);
  const [cheatCodes, setCheatCodes] = useState<CheatCodeId[]>([
    'empirical',
    'lockBaseline',
  ]);
  const [selectedJargon, setSelectedJargon] = useState<string[]>([]);
  const [boost, setBoost] = useState(0);
  const [xqcShakeKey, setXqcShakeKey] = useState(0);

  const [sniffBubble, setSniffBubble] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Zero-obstruction positioning: default safely above chat send buttons (bottom: 96px, right: 16px)
  // Supports free dragging + edge collapse + persisted position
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

  // Restore saved dock position for this host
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

  // P1 Feature #4: Real-time AI Slop Risk Thermometer
  const [risk, setRisk] = useState<RiskAssessment>({
    score: 0,
    level: 'safe',
    label: '等待输入',
    reasons: [],
  });

  // P1 Feature #5: Passive Jargon Radar (< 16ms)
  const [passiveRadar, setPassiveRadar] = useState<{
    triggerWord?: string;
    cards: JargonCard[];
  }>({ cards: [] });

  // P1 Feature #3: AI Slop Detector (debounced >= 220ms MutationObserver)
  const [slopAlert, setSlopAlert] = useState<SlopAnchorAlert | null>(null);
  const dismissedSlopSigRef = useRef<string>('');

  const sniffTimerRef = useRef<number | null>(null);
  const slopTimerRef = useRef<number | null>(null);
  const lastInputRef = useRef<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  }, []);

  // Load saved preferences once
  useEffect(() => {
    void loadSettings().then((s) => {
      setSettings(s);
      setCheatCodes(s.cheatCodes);
      if (s.level === 'mild') setSelectedVariantId('clear');
      else if (s.level === 'xqc') setSelectedVariantId('xqc');
      else setSelectedVariantId('potato');
    });
  }, []);

  // Sync host theme (dark/light)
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

  // Unified low-CPU live input monitor
  useEffect(() => {
    const pollInput = () => {
      const text = adapter.getInputText().trim();
      if (text === lastInputRef.current) return;
      lastInputRef.current = text;

      if (!text) {
        setHasLiveInput(false);
        setSniffBubble(null);
        setPassiveRadar({ cards: [] });
        setRisk({ score: 0, level: 'safe', label: '等待输入', reasons: [] });
        if (isOpen) setSourceText('');
        return;
      }

      setHasLiveInput(true);
      setRisk(assessSlopRisk(text));

      // Keep panel synced with live host input when open
      if (isOpen) {
        setSourceText(text);
        setPassiveRadar({ cards: [] });
        return;
      }

      // Passive Jargon Radar (< 16ms)
      const radar = scanPassiveJargon(text);
      if (radar.triggered && radar.cards.length > 0) {
        setPassiveRadar({
          triggerWord: radar.triggerWord,
          cards: radar.cards,
        });
      } else {
        setPassiveRadar({ cards: [] });
      }

      // 1.5s Smart Sniffer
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

  // Debounced MutationObserver for AI Slop Detection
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

  // Instantly generate 3 tailored versions from the user's ACTUAL raw input
  const variants = useMemo<RewriteVariant[]>(() => {
    if (!effectiveInput) return [];
    return generateRewriteVariants(effectiveInput, {
      capsule,
      flags: {
        empirical: cheatCodes.includes('empirical'),
        safetyRails: cheatCodes.includes('lockBaseline'),
        noQuickFixes: cheatCodes.includes('noBandAid'),
      },
      jargonTerms: selectedJargon,
      intensityBoost: boost,
    });
  }, [effectiveInput, capsule, cheatCodes, selectedJargon, boost]);

  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[1] ?? variants[0];

  const generatedPrompt = useMemo(() => {
    if (!activeVariant) return '';
    const base = buildHeroWishPrompt(activeVariant.result);
    const chosen = blindspots.filter((b) => selectedBlindspotIds.includes(b.id));
    if (chosen.length === 0 && !scopeSummary) return base;
    const prefix = scopeSummary ? `【范围硬锁】${scopeSummary}\n` : '';
    const suffix =
      chosen.length > 0
        ? `\n\n【必须超越人类常规上限的破盲区维度】\n${chosen
            .map((c, i) => `${i + 1}. ${c.tag}：${c.title}（${c.why}）`)
            .join('\n')}`
        : '';
    return `${prefix}${base}${suffix}`;
  }, [activeVariant, blindspots, selectedBlindspotIds, scopeSummary]);

  const handleDiscoverBlindspots = async (isNextBatch = false) => {
    if (!effectiveInput) return;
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
      setCustomFinalPrompt(null);
      playDeluluSound('pop', settings.soundEnabled);
    } finally {
      setDiscovering(false);
    }
  };

  const finalPromptText =
    customFinalPrompt !== null ? customFinalPrompt : generatedPrompt;

  const inputRisk = useMemo(
    () => assessSlopRisk(effectiveInput),
    [effectiveInput]
  );

  const openPanel = useCallback(() => {
    const liveText = adapter.getInputText().trim();
    setSourceText(liveText);
    setCustomFinalPrompt(null);
    setHasLiveInput(liveText.length > 0);
    setSniffBubble(null);
    setPassiveRadar({ cards: [] });
    setBoost(0);
    setCapsule(null); // Start clean — never force irrelevant presets
    setIsOpen(true);
    playDeluluSound('inject', settings.soundEnabled);
  }, [adapter, settings.soundEnabled]);

  // Global shortcut: Cmd/Ctrl + K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) {
          setIsOpen(false);
        } else {
          openPanel();
        }
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, openPanel]);

  const handleSelectVariant = (id: RewriteVariant['id']) => {
    setSelectedVariantId(id);
    setCustomFinalPrompt(null);
    const nextLevel = id === 'clear' ? 'mild' : id === 'xqc' ? 'xqc' : 'potato';
    void saveSettings({ level: nextLevel });
    if (id === 'xqc') {
      setXqcShakeKey((k) => k + 1);
      playDeluluSound('xqc', settings.soundEnabled);
    } else {
      playDeluluSound('pop', settings.soundEnabled);
    }
  };

  const handleCapsuleClick = (id: CapsuleId) => {
    setCapsule((prev) => (prev === id ? null : id));
    playDeluluSound('pop', settings.soundEnabled);
  };

  const handleCheatToggle = (id: CheatCodeId) => {
    const next = cheatCodes.includes(id)
      ? cheatCodes.filter((c) => c !== id)
      : [...cheatCodes, id];
    setCheatCodes(next);
    void saveSettings({ cheatCodes: next });
    playDeluluSound('pop', settings.soundEnabled);
  };

  const handleJargonToggle = (term: string) => {
    setSelectedJargon((prev) =>
      prev.includes(term) ? prev.filter((t) => t !== term) : [...prev, term]
    );
    playDeluluSound('pop', settings.soundEnabled);
  };

  const handlePassiveJargonInject = (card: JargonCard) => {
    const current = adapter.getInputText().trim();
    const addition = `（请重点融入专业机制：${card.term} ${card.en} —— ${card.promptSnippet}）`;
    const merged = current.includes(card.term) ? current : `${current}\n${addition}`;
    adapter.setInputText(merged);
    lastInputRef.current = merged;
    setSourceText(merged);
    setRisk(assessSlopRisk(merged));
    setPassiveRadar({ cards: [] });
    playDeluluSound('success', settings.soundEnabled);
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
      showToast('已填入鞭尸重写指令，确认后自行发送');
    }
  };

  const handleReplaceIntoInput = async () => {
    if (!finalPromptText) return;
    const written = adapter.setInputText(finalPromptText);
    if (written) {
      playDeluluSound('success', settings.soundEnabled);
      lastInputRef.current = finalPromptText;
      setRisk(assessSlopRisk(finalPromptText));
      const nextCount = await incrementRewriteCount();
      setSettings((s) => ({ ...s, rewriteCount: nextCount }));
      showToast('已替换到输入框，确认后点发送');
      window.setTimeout(() => {
        setIsOpen(false);
      }, 650);
    }
  };

  const handleCopyVariant = async () => {
    if (!finalPromptText) return;
    try {
      await navigator.clipboard.writeText(finalPromptText);
      playDeluluSound('success', settings.soundEnabled);
      showToast('已复制最终许愿式提示词');
    } catch {
      showToast('复制失败，请手动选中');
    }
  };

  const handleSharePoster = () => {
    if (!activeVariant) return;
    const rank = getAchievementRank(settings.rewriteCount + 1);
    const dataUrl = renderBattleReportPoster({
      result: activeVariant.result,
      rankTitle: rank.title,
      rewriteCount: settings.rewriteCount + 1,
    });
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `deluluprompt-report-${Date.now()}.png`;
    link.click();
    showToast('战报海报已保存');
  };

  const jargonCards = useMemo(
    () => pickJargonCards(effectiveInput || '产品 体验', 4),
    [effectiveInput]
  );

  const isXqc = selectedVariantId === 'xqc';
  const dividerClass = isDark ? 'border-white/10' : 'border-zinc-200';
  const surfaceClass = isDark
    ? 'bg-[#09090B] text-zinc-100 border-white/15'
    : 'bg-white text-zinc-900 border-zinc-200';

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

  const riskBarFill =
    risk.score >= 75
      ? 'bg-red-500'
      : risk.score >= 40
        ? 'bg-amber-400'
        : 'bg-emerald-500';

  return (
    <>
      {/* AI Slop Detector Floating Alert Pill */}
      <AnimatePresence>
        {slopAlert && slopAlert.visible && !isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.94 }}
            transition={SPRING}
            style={{ top: slopAlert.top, right: slopAlert.right }}
            className="fixed z-[2147483638] font-sans select-none"
          >
            <div className="flex items-center gap-1.5 rounded-full border border-red-500/60 bg-red-950 px-3 py-1.5 text-xs font-semibold text-red-100 shadow-[0_8px_30px_rgba(239,68,68,0.35)]">
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
              <button
                type="button"
                onClick={handleWhipSlop}
                className="hover:underline"
              >
                抓到 {slopAlert.detection.count} 处敷衍，一键鞭尸重写
              </button>
              <button
                type="button"
                aria-label="忽略敷衍提醒"
                onClick={() => {
                  const latest = adapter.findAssistantMessages().at(-1);
                  const txt = (latest?.innerText || '').trim();
                  dismissedSlopSigRef.current = `${txt.slice(0, 48)}::${slopAlert.detection.count}`;
                  setSlopAlert(null);
                }}
                className="ml-1 rounded-full px-1 text-[10px] text-red-300/80 hover:bg-red-500/20 hover:text-white"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        style={{
          right: collapsedToEdge && !isOpen ? 0 : dockPos.right,
          bottom: dockPos.bottom,
        }}
        className="fixed z-[2147483640] font-sans select-none"
      >
        {/* Passive Jargon Radar (< 16ms) */}
        <AnimatePresence>
          {passiveRadar.cards.length > 0 && !isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={SPRING}
              className={`mb-2.5 ml-auto w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border p-2.5 shadow-xl ${
                isDark
                  ? 'border-violet-400/35 bg-[#09090B] text-zinc-100'
                  : 'border-violet-300 bg-white text-zinc-900'
              }`}
            >
              <div
                className={`mb-1.5 flex items-center justify-between text-[11px] font-semibold ${
                  isDark ? 'text-violet-300' : 'text-violet-800'
                }`}
              >
                <span>
                  🧠 黑话雷达命中「{passiveRadar.triggerWord}」· 点卡片融入
                </span>
                <button
                  type="button"
                  onClick={() => setPassiveRadar({ cards: [] })}
                  className="text-[10px] opacity-70 hover:opacity-100"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {passiveRadar.cards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handlePassiveJargonInject(card)}
                    className={`rounded-xl border p-2 text-left transition ${
                      isDark
                        ? 'border-white/10 bg-white/[0.04] hover:border-violet-400/60 hover:bg-violet-500/15'
                        : 'border-violet-200 bg-violet-50 hover:border-violet-400 hover:bg-violet-100'
                    }`}
                  >
                    <div className="text-[11px] font-bold">{card.term}</div>
                    <div
                      className={`mt-0.5 line-clamp-2 text-[10px] leading-snug ${
                        isDark ? 'text-zinc-400' : 'text-zinc-600'
                      }`}
                    >
                      {card.plainExplain}
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Smart Sniffer Floating Bubble */}
        <AnimatePresence>
          {sniffBubble && passiveRadar.cards.length === 0 && !isOpen && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.94 }}
              transition={SPRING}
              onClick={openPanel}
              className={`mb-2.5 ml-auto block max-w-[300px] rounded-2xl border px-3.5 py-2 text-left text-xs font-medium shadow-xl transition ${
                isDark
                  ? 'border-amber-400/40 bg-[#09090B] text-amber-200 hover:border-amber-400/70'
                  : 'border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100'
              }`}
            >
              {sniffBubble}
            </motion.button>
          )}
        </AnimatePresence>

        {/* Streamlined Input-First Extension Panel */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              key="delulu-panel"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                x: isXqc && xqcShakeKey > 0 ? [0, -5, 5, -3, 3, 0] : 0,
              }}
              exit={{ opacity: 0, y: 14, scale: 0.96 }}
              transition={{
                ...SPRING,
                x: { type: 'tween', duration: 0.34, ease: 'easeInOut' },
              }}
              className={`mb-3 w-[440px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border ${surfaceClass} ${
                isXqc
                  ? 'ring-1 ring-red-500/60 shadow-[0_0_40px_rgba(239,68,68,0.28)]'
                  : isDark
                    ? 'shadow-[0_20px_60px_rgba(0,0,0,0.6)]'
                    : 'shadow-[0_20px_50px_rgba(15,23,42,0.22)]'
              }`}
            >
              {/* 1. Compact Header */}
              <div
                className={`flex items-center justify-between border-b px-4 py-3 ${dividerClass}`}
              >
                <div className="flex items-center gap-2">
                  <Sparkles
                    className={`h-4 w-4 ${isDark ? 'text-amber-300' : 'text-amber-600'}`}
                  />
                  <span className="text-sm font-semibold tracking-tight">
                    DeluluPrompt
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      isDark
                        ? 'bg-white/10 text-zinc-300'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {adapter.name}
                  </span>
                  {activeVariant && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isDark
                          ? 'bg-amber-400/15 text-amber-300'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {TRACK_LABELS[activeVariant.result.track]}轨道
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className={`rounded-lg px-2 py-1 text-xs font-medium transition ${
                    isDark
                      ? 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
                      : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  ESC
                </button>
              </div>

              {/* 2. Monitored Original Input from Host Page */}
              <div className={`border-b px-4 py-3 ${dividerClass}`}>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span
                    className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}
                  >
                    {hasLiveInput
                      ? '已读取输入框原话'
                      : '输入框暂时为空 · 可直接在这里输入'}
                  </span>
                  {effectiveInput && (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        inputRisk.score >= 70
                          ? isDark
                            ? 'border-red-500/40 bg-red-500/15 text-red-300'
                            : 'border-red-300 bg-red-50 text-red-700'
                          : isDark
                            ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                            : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      原话敷衍风险 {inputRisk.score}% → 3%
                    </span>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder="先在网页输入框打一句话，或直接在这里输入你的真实需求…"
                  className={`w-full resize-none rounded-xl border px-3 py-2 text-xs leading-relaxed outline-none transition ${
                    isDark
                      ? 'border-white/10 bg-white/[0.04] text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/50'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:bg-white'
                  }`}
                />
              </div>

              {/* 3. HERO Final Wish Prompt + 3 Compact Style Reference Templates */}
              <div className="space-y-2.5 px-4 py-3">
                {!effectiveInput ? (
                  <div
                    className={`rounded-xl border border-dashed p-5 text-center text-xs ${
                      isDark
                        ? 'border-white/15 text-zinc-400'
                        : 'border-zinc-300 text-zinc-600'
                    }`}
                  >
                    在上方或聊天输入框里写一句你的真实问题，这里会立刻为你生成{' '}
                    <strong>可直接发送的最终许愿式提示词</strong>。
                  </div>
                ) : (
                  <>
                    <div
                      className={`rounded-2xl border p-3 transition ${
                        isXqc
                          ? isDark
                            ? 'border-red-500/60 bg-red-500/10'
                            : 'border-red-400 bg-red-50'
                          : isDark
                            ? 'border-amber-400/55 bg-amber-400/[0.07]'
                            : 'border-amber-400 bg-amber-50'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            isXqc
                              ? isDark
                                ? 'text-red-300'
                                : 'text-red-800'
                              : isDark
                                ? 'text-amber-300'
                                : 'text-amber-900'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            {effectiveInput && isMetaBotRequest(effectiveInput)
                              ? `🤖 Bot 系统提示词`
                              : `最终许愿式提示词（${activeVariant?.title}）`}
                          </span>
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={discovering}
                            onClick={() => void handleDiscoverBlindspots(blindspots.length > 0)}
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                              isDark
                                ? 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                                : 'border-amber-500/60 bg-amber-100 text-amber-950 hover:bg-amber-200'
                            }`}
                          >
                            {discovering ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <Radar className="h-2.5 w-2.5" />
                            )}
                            <span>
                              {blindspots.length > 0 ? '换一批引导' : '引导许愿'}
                            </span>
                          </button>
                          {customFinalPrompt !== null && (
                            <button
                              type="button"
                              onClick={() => setCustomFinalPrompt(null)}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${
                                isDark
                                  ? 'text-zinc-300 hover:bg-white/10'
                                  : 'text-zinc-700 hover:bg-black/5'
                              }`}
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              还原
                            </button>
                          )}
                        </div>
                      </div>

                      {blindspots.length > 0 && (
                        <div className="mb-2 space-y-1.5">
                          {scopeSummary && (
                            <div
                              className={`rounded-md border px-2 py-1 text-[10px] ${
                                isDark
                                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                                  : 'border-emerald-400 bg-emerald-50 text-emerald-900'
                              }`}
                            >
                              🎯 {scopeSummary}
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-1">
                            {blindspots.map((card) => {
                              const picked = selectedBlindspotIds.includes(card.id);
                              return (
                                <button
                                  key={card.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedBlindspotIds((prev) =>
                                      prev.includes(card.id)
                                        ? prev.filter((x) => x !== card.id)
                                        : [...prev, card.id]
                                    );
                                    setCustomFinalPrompt(null);
                                  }}
                                  className={`rounded-lg border px-2 py-1 text-left text-[10px] transition ${
                                    picked
                                      ? isDark
                                        ? 'border-amber-400 bg-amber-400/20 text-amber-50'
                                        : 'border-amber-500 bg-amber-200 text-amber-950 font-semibold'
                                      : isDark
                                        ? 'border-white/10 bg-black/30 text-zinc-300'
                                        : 'border-zinc-200 bg-white text-zinc-700'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-bold">
                                    <span className="truncate">{card.tag}</span>
                                    {picked && <Check className="h-2.5 w-2.5 shrink-0" />}
                                  </div>
                                  <div className="line-clamp-1 opacity-90">{card.title}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      <textarea
                        rows={6}
                        value={finalPromptText}
                        onChange={(e) => setCustomFinalPrompt(e.target.value)}
                        className={`w-full resize-none rounded-lg p-2.5 text-[11px] leading-relaxed outline-none ${
                          isDark
                            ? 'bg-black/40 text-zinc-50 focus:ring-1 focus:ring-amber-400/40'
                            : 'bg-white text-zinc-900 border border-amber-200 focus:ring-1 focus:ring-amber-500/40'
                        }`}
                      />
                    </div>

                    <div>
                      <div
                        className={`mb-1.5 text-[10px] ${
                          isDark ? 'text-zinc-500' : 'text-zinc-500'
                        }`}
                      >
                        参考风格模板 · 点选即时切换上方成品
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {variants.map((variant) => {
                          const selected = variant.id === selectedVariantId;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() => handleSelectVariant(variant.id)}
                              className={`rounded-xl border px-2 py-1.5 text-left transition ${
                                selected
                                  ? variant.id === 'xqc'
                                    ? isDark
                                      ? 'border-red-500/70 bg-red-500/15 text-red-100'
                                      : 'border-red-500 bg-red-100 text-red-950 font-semibold'
                                    : variant.id === 'potato'
                                      ? isDark
                                        ? 'border-amber-400/70 bg-amber-400/15 text-amber-100'
                                        : 'border-amber-500 bg-amber-100 text-amber-950 font-semibold'
                                      : isDark
                                        ? 'border-violet-400/70 bg-violet-500/15 text-violet-100'
                                        : 'border-violet-500 bg-violet-100 text-violet-950 font-semibold'
                                  : isDark
                                    ? 'border-white/10 bg-white/[0.03] text-zinc-300'
                                    : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                              }`}
                            >
                              <div className="text-[11px] font-bold">
                                {variant.emoji} {variant.title.replace('版', '')}
                              </div>
                              <div
                                className={`text-[10px] ${
                                  isDark ? 'text-zinc-400' : 'text-zinc-600'
                                }`}
                              >
                                {variant.badge}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* 4. Optional Collapsible Presets Drawer (Hidden by Default!) */}
              <div className={`border-t ${dividerClass}`}>
                <button
                  type="button"
                  onClick={() => setShowPresetsDrawer((v) => !v)}
                  className={`flex w-full items-center justify-between px-4 py-2 text-[11px] font-medium transition ${
                    isDark
                      ? 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200'
                      : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>
                      更多预设与微调（土豆姐胶囊 / 作弊码 / 黑话）
                      {(capsule || selectedJargon.length > 0) && ' · 已启用'}
                    </span>
                  </span>
                  {showPresetsDrawer ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                <AnimatePresence>
                  {showPresetsDrawer && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2.5 px-4 pb-3 pt-1">
                        {/* Optional Scenario Capsules */}
                        <div className="flex flex-wrap gap-1.5">
                          {SCENARIO_CAPSULES.map((item) => {
                            const active = capsule === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleCapsuleClick(item.id)}
                                className={`rounded-full border px-2.5 py-1 text-[10px] font-medium transition ${
                                  active
                                    ? isDark
                                      ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                                      : 'border-amber-500 bg-amber-100 text-amber-950 font-semibold'
                                    : isDark
                                      ? 'border-white/10 bg-white/[0.04] text-zinc-300'
                                      : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                                }`}
                              >
                                {item.emoji} {item.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Optional Cheat Code Flags */}
                        <div className="flex flex-wrap gap-1.5">
                          {CHEAT_CODES.map((cheat) => {
                            const active = cheatCodes.includes(cheat.id);
                            return (
                              <button
                                key={cheat.id}
                                type="button"
                                onClick={() => handleCheatToggle(cheat.id)}
                                className={`rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                                  active
                                    ? isDark
                                      ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
                                      : 'border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold'
                                    : isDark
                                      ? 'border-white/10 bg-white/[0.03] text-zinc-400'
                                      : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                                }`}
                              >
                                {cheat.emoji} {cheat.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Quick Domain Jargon */}
                        <div className="flex flex-wrap gap-1.5">
                          {jargonCards.map((card) => {
                            const picked = selectedJargon.includes(card.term);
                            return (
                              <button
                                key={card.id}
                                type="button"
                                onClick={() => handleJargonToggle(card.term)}
                                className={`rounded-md border px-2 py-1 text-[10px] font-medium transition ${
                                  picked
                                    ? isDark
                                      ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                                      : 'border-violet-500 bg-violet-100 text-violet-950 font-semibold'
                                    : isDark
                                      ? 'border-white/10 bg-white/[0.03] text-zinc-400'
                                      : 'border-zinc-200 bg-white text-zinc-700'
                                }`}
                              >
                                {picked ? '✓ ' : '+ '}
                                {card.term}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 5. Clean Primary Action Bar */}
              <div
                className={`flex items-center justify-between gap-2 border-t px-4 py-3 ${dividerClass} ${
                  isDark ? 'bg-white/[0.02]' : 'bg-zinc-50'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!activeVariant}
                    onClick={() => void handleCopyVariant()}
                    title="复制当前选中版本"
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium transition disabled:opacity-40 ${
                      isDark
                        ? 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>复制</span>
                  </button>
                  <button
                    type="button"
                    disabled={!activeVariant}
                    onClick={handleSharePoster}
                    title="生成 3:4 战报海报"
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium transition disabled:opacity-40 ${
                      isDark
                        ? 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!activeVariant}
                    onClick={() => {
                      setBoost((b) => b + 1);
                      playDeluluSound(
                        isXqc ? 'xqc' : 'inject',
                        settings.soundEnabled
                      );
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition disabled:opacity-40 ${
                      isDark
                        ? 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                        : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100'
                    }`}
                  >
                    <Dices className="h-3.5 w-3.5" />
                    <span>再狠一点</span>
                  </button>
                  <button
                    type="button"
                    disabled={!activeVariant}
                    onClick={() => void handleReplaceIntoInput()}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-zinc-950 shadow-sm transition disabled:opacity-40 ${
                      isXqc
                        ? 'bg-red-400 hover:bg-red-300'
                        : 'bg-amber-400 hover:bg-amber-300'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5 fill-zinc-950 text-zinc-950" />
                    <span>替换到输入框</span>
                  </button>
                </div>
              </div>

              {toast && (
                <div
                  className={`py-1.5 text-center text-[11px] font-medium ${
                    isDark
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {toast}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom-Right Cluster: Zero-Obstruction Draggable Trigger or Edge Tab */}
        {collapsedToEdge && !isOpen ? (
          <button
            type="button"
            title="展开 DeluluPrompt（⌘K）"
            onClick={() => {
              setCollapsedToEdge(false);
              persistDock(dockPos, false);
            }}
            className={`flex items-center gap-1 rounded-l-full border border-r-0 py-2 pl-2.5 pr-1.5 text-xs font-semibold shadow-lg transition hover:pr-2.5 ${
              isDark
                ? 'border-amber-400/45 bg-[#09090B] text-amber-300'
                : 'border-amber-500/60 bg-white text-amber-700'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
        ) : (
          <div className="flex items-center justify-end gap-1.5">
            <AnimatePresence>
              {risk.score > 0 && (
                <motion.div
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={SPRING}
                  className={`overflow-hidden rounded-full border px-2.5 py-1.5 text-[11px] font-semibold ${riskColor}`}
                >
                  <div className="flex items-center gap-1.5">
                    <Flame className="h-3 w-3" />
                    <span>敷衍风险：{risk.score}%</span>
                  </div>
                  <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-black/15">
                    <motion.div
                      className={`h-full ${riskBarFill}`}
                      animate={{ width: `${risk.score}%` }}
                      transition={SPRING}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div
              onPointerDown={handleDockPointerDown}
              className={`delulu-breathe flex items-center rounded-full border transition ${
                isDark
                  ? 'border-amber-400/40 bg-[#09090B] text-amber-200 hover:border-amber-400/75'
                  : 'border-amber-500/50 bg-white text-zinc-900 shadow-lg hover:border-amber-600'
              }`}
            >
              <span
                title="按住拖动位置（避开网页按钮）"
                className="cursor-grab pl-2 pr-0.5 py-2 opacity-50 hover:opacity-100 active:cursor-grabbing"
              >
                <GripVertical className="h-3 w-3" />
              </span>

              <button
                type="button"
                onClick={() => {
                  if (dragStateRef.current?.moved) return;
                  if (isOpen) setIsOpen(false);
                  else openPanel();
                }}
                className="flex items-center gap-1.5 py-2 pl-1 pr-2 text-xs font-semibold"
              >
                <Sparkles
                  className={`h-3.5 w-3.5 ${isDark ? 'text-amber-300' : 'text-amber-600'}`}
                />
                <span>妄想一下</span>
                <span
                  className={`rounded px-1 py-0.5 text-[10px] font-medium ${
                    isDark
                      ? 'bg-white/10 text-zinc-300'
                      : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  ⌘K
                </span>
              </button>

              <button
                type="button"
                title="贴边收起（永不遮挡按钮）"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  setCollapsedToEdge(true);
                  persistDock(dockPos, true);
                }}
                className="border-l border-current/15 py-2 pl-1.5 pr-2 opacity-60 hover:opacity-100"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
