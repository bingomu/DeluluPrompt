import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Dices,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Loader2,
  Radar,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  CHEAT_CODES,
  SCENARIO_CAPSULES,
  assessSlopRisk,
  buildHeroWishPrompt,
  generateRewriteVariants,
  isMetaBotRequest,
  pickJargonCards,
  playDeluluSound,
  type CapsuleId,
  type CheatCodeId,
  type IntentTrack,
  type RewriteVariant,
} from '@deluluprompt/core';
import type { BlindspotCard, DesktopLlmSettings } from './global';

const SPRING = { type: 'spring' as const, stiffness: 420, damping: 32 };

const TRACK_LABELS: Record<IntentTrack, string> = {
  code: '代码',
  product: '产品',
  writing: '文案',
  general: '通用',
};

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
    label: '自定义地址',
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

export const App: React.FC = () => {
  const [sourceText, setSourceText] = useState('');
  const [selectedVariantId, setSelectedVariantId] =
    useState<RewriteVariant['id']>('potato');
  const [customFinalPrompt, setCustomFinalPrompt] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSourceLabel, setAiSourceLabel] = useState<'local' | 'ai'>('local');
  const [showLocalDraftWhenAiReady, setShowLocalDraftWhenAiReady] = useState(false);

  // 2-Step Cognitive Breakthrough State: Blind-Spot Discovery Cards
  const [blindspots, setBlindspots] = useState<BlindspotCard[]>([]);
  const [selectedBlindspotIds, setSelectedBlindspotIds] = useState<string[]>([]);
  const [scopeSummary, setScopeSummary] = useState<string>('');
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [discovering, setDiscovering] = useState(false);

  const [showPresets, setShowPresets] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showKeyText, setShowKeyText] = useState(false);
  const [llmCfg, setLlmCfg] = useState<DesktopLlmSettings>(DEFAULT_CFG);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const [capsule, setCapsule] = useState<CapsuleId | null>(null);
  const [cheatCodes, setCheatCodes] = useState<CheatCodeId[]>([
    'empirical',
    'lockBaseline',
  ]);
  const [selectedJargon, setSelectedJargon] = useState<string[]>([]);
  const [boost, setBoost] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  useEffect(() => {
    const api = window.deluluDesktop;
    if (!api) return;

    void api.getSettings().then(setLlmCfg);

    const unsubscribe = api.onCapturedText((text) => {
      setSourceText(text);
      setCustomFinalPrompt(null);
      setAiSourceLabel('local');
      setShowLocalDraftWhenAiReady(false);
      setBlindspots([]);
      setSelectedBlindspotIds([]);
      setScopeSummary('');
      setSeenTitles([]);
      setBatchIndex(0);
      setBoost(0);
      setCapsule(null);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    });

    void api.readClipboard().then((initial) => {
      if (initial) setSourceText(initial);
    });

    return unsubscribe;
  }, []);

  const effectiveInput = sourceText.trim();
  const hasActiveKey = llmCfg.enabled && llmCfg.apiKey.trim().length > 0;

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
    return buildHeroWishPrompt(activeVariant.result);
  }, [activeVariant]);

  const finalPromptText =
    customFinalPrompt !== null ? customFinalPrompt : generatedPrompt;

  const inputRisk = useMemo(() => assessSlopRisk(effectiveInput), [effectiveInput]);

  const jargonCards = useMemo(
    () => pickJargonCards(effectiveInput || '代码 性能 产品', 4),
    [effectiveInput]
  );

  const runDiscoverBlindspots = async (isNextBatch = false) => {
    if (!effectiveInput) return;
    setDiscovering(true);
    setCustomFinalPrompt(null);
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
        setSelectedBlindspotIds(res.cards.slice(0, 2).map((c) => c.id));
        playDeluluSound('pop', true);
      }
    } finally {
      setDiscovering(false);
    }
  };

  const toggleBlindspot = (id: string) => {
    setSelectedBlindspotIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    playDeluluSound('pop', true);
  };

  const runAiRewrite = async (levelOverride?: 'mild' | 'potato' | 'xqc') => {
    if (!effectiveInput) return;
    if (!hasActiveKey) {
      setShowSettings(true);
      flashToast('请先配置并启用 API Key');
      return;
    }
    const level =
      levelOverride ??
      (selectedVariantId === 'clear'
        ? 'mild'
        : selectedVariantId === 'xqc'
          ? 'xqc'
          : 'potato');

    const chosenCards = blindspots.filter((b) =>
      selectedBlindspotIds.includes(b.id)
    );

    setAiLoading(true);
    try {
      const res = await window.deluluDesktop?.llmRewrite({
        input: effectiveInput,
        level,
        scopeSummary: scopeSummary || undefined,
        selectedBlindspots: chosenCards,
      });
      if (res?.ok && res.text) {
        setCustomFinalPrompt(res.text);
        setAiSourceLabel('ai');
        playDeluluSound('success', true);
        flashToast(
          chosenCards.length > 0
            ? `已融合 ${chosenCards.length} 个盲区维度生成专属提示词 ✨`
            : '已由真 AI 模型深度改写 ✨'
        );
      } else {
        flashToast(`AI 调用失败：${res?.error || '已保留本地结果'}`);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveAndTest = async () => {
    setTesting(true);
    setTestStatus(null);
    const saved = await window.deluluDesktop?.saveSettings(llmCfg);
    if (saved) setLlmCfg(saved);

    if (!llmCfg.apiKey.trim()) {
      setTesting(false);
      setTestStatus('⚠️ 请先粘贴 API Key');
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
      setTestStatus('✅ 连接成功！已自动启用 AI 深度改写');
      playDeluluSound('success', true);
    } else {
      setTestStatus(`❌ 连接失败：${res?.error || '请检查地址或密钥'}`);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showSettings) {
          setShowSettings(false);
        } else {
          window.deluluDesktop?.hide();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && finalPromptText) {
        e.preventDefault();
        void handlePasteBack();
      } else if (e.key === '1' && (e.metaKey || e.ctrlKey)) {
        setSelectedVariantId('clear');
        setCustomFinalPrompt(null);
        setAiSourceLabel('local');
      } else if (e.key === '2' && (e.metaKey || e.ctrlKey)) {
        setSelectedVariantId('potato');
        setCustomFinalPrompt(null);
        setAiSourceLabel('local');
      } else if (e.key === '3' && (e.metaKey || e.ctrlKey)) {
        setSelectedVariantId('xqc');
        setCustomFinalPrompt(null);
        setAiSourceLabel('local');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handlePasteBack = async () => {
    if (!finalPromptText) return;
    playDeluluSound('success', true);
    if (window.deluluDesktop) {
      const res = await window.deluluDesktop.pasteBack(finalPromptText);
      if (res && !res.ok) {
        flashToast('已复制到剪贴板！请按 ⌘V 粘贴（开启辅助功能可自动填入）');
      }
    } else {
      await navigator.clipboard.writeText(finalPromptText);
      flashToast('已复制到剪贴板');
    }
  };

  const handleCopyOnly = async () => {
    if (!finalPromptText) return;
    playDeluluSound('pop', true);
    if (window.deluluDesktop) {
      await window.deluluDesktop.copyOnly(finalPromptText);
    } else {
      await navigator.clipboard.writeText(finalPromptText);
    }
    flashToast('已复制，不会自动发送');
  };

  const isXqc = selectedVariantId === 'xqc';

  return (
    <div className="flex h-screen w-screen items-start justify-center p-2 font-sans select-none">
      <div
        className={`flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-[#09090B] text-zinc-100 shadow-[0_24px_70px_rgba(0,0,0,0.75)] ${
          isXqc ? 'border-red-500/60' : 'border-white/15'
        }`}
      >
        {/* Draggable Header */}
        <div className="drag-region flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <span className="text-sm font-bold tracking-tight">
              DeluluPrompt
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
              v0.7.1
            </span>
            {effectiveInput && isMetaBotRequest(effectiveInput) && !showSettings ? (
              <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                🤖 造 Bot 元提示词
              </span>
            ) : (
              activeVariant &&
              !showSettings && (
                <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  {TRACK_LABELS[activeVariant.result.track]}轨道
                </span>
              )
            )}
          </div>
          <div className="no-drag flex items-center gap-1.5 text-[10px] text-zinc-400">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              title="配置大模型 API Key（本地存储）"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                hasActiveKey
                  ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300'
                  : showSettings
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
              }`}
            >
              <KeyRound className="h-3 w-3" />
              <span>{hasActiveKey ? 'AI 已连接' : 'API Key'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.deluluDesktop?.hide()}
              className="rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-zinc-100"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Inline API Key Settings View */}
        {showSettings ? (
          <div className="flex flex-1 flex-col justify-between overflow-y-auto p-4 text-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-zinc-100">
                    配置桌面端 API Key（仅存本机）
                  </h2>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    开启后可直接调用真实大模型，生成 100% 定制的许愿式提示词
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
                >
                  返回
                </button>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                <span className="font-medium text-zinc-200">启用真 AI 大模型改写</span>
                <input
                  type="checkbox"
                  checked={llmCfg.enabled}
                  onChange={(e) =>
                    setLlmCfg((c) => ({ ...c, enabled: e.target.checked }))
                  }
                  className="accent-amber-400"
                />
              </label>

              <div>
                <div className="mb-1 text-[11px] text-zinc-400">服务商预设</div>
                <div className="grid grid-cols-3 gap-1.5">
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
                      onClick={() =>
                        setLlmCfg((c) => ({
                          ...c,
                          provider: id,
                          baseUrl: preset.baseUrl || c.baseUrl,
                          model: preset.model || c.model,
                        }))
                      }
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                        llmCfg.provider === id
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] text-zinc-400">
                  API Key（sk-...）
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type={showKeyText ? 'text' : 'password'}
                    value={llmCfg.apiKey}
                    onChange={(e) =>
                      setLlmCfg((c) => ({ ...c, apiKey: e.target.value }))
                    }
                    placeholder="sk-..."
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyText((v) => !v)}
                    className="rounded-xl border border-white/15 bg-white/5 p-2 text-zinc-300 hover:bg-white/10"
                  >
                    {showKeyText ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] text-zinc-400">Base URL</div>
                <input
                  type="text"
                  value={llmCfg.baseUrl}
                  onChange={(e) =>
                    setLlmCfg((c) => ({ ...c, baseUrl: e.target.value }))
                  }
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-amber-400/60"
                />
              </div>

              <div>
                <div className="mb-1 text-[11px] text-zinc-400">模型名称</div>
                <input
                  type="text"
                  value={llmCfg.model}
                  onChange={(e) =>
                    setLlmCfg((c) => ({ ...c, model: e.target.value }))
                  }
                  placeholder="deepseek-chat / gpt-4o-mini"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-amber-400/60"
                />
              </div>

              {testStatus && (
                <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-zinc-200">
                  {testStatus}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={testing}
              onClick={() => void handleSaveAndTest()}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-60"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{testing ? '正在测试连通性...' : '保存并测试连接'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* 1. Captured Live Raw Input */}
            <div className="px-4 pt-3 pb-2">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-zinc-400">
                  原始输入（来自选中文字 / 剪贴板）
                </span>
                {effectiveInput && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      inputRisk.score >= 70
                        ? 'border-red-500/40 bg-red-500/15 text-red-300'
                        : 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                    }`}
                  >
                    <Flame className="h-3 w-3" />
                    <span>敷衍风险 {inputRisk.score}% → 3%</span>
                  </span>
                )}
              </div>
              <textarea
                ref={inputRef}
                rows={2}
                value={sourceText}
                onChange={(e) => {
                  setSourceText(e.target.value);
                  setCustomFinalPrompt(null);
                  setAiSourceLabel('local');
                  setShowLocalDraftWhenAiReady(false);
                  setBlindspots([]);
                  setSelectedBlindspotIds([]);
                  setScopeSummary('');
                  setSeenTitles([]);
                  setBatchIndex(0);
                }}
                placeholder="在 Cursor / Claude / 微信选中一句话后按 ⌥K（Alt+K），或直接粘贴到这里…"
                className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-zinc-200 outline-none placeholder:text-zinc-500 focus:border-amber-400/50"
              />
            </div>

            {/* 2. HERO SLOT: Ready-to-Send Generated Wish Prompt */}
            <div className="flex flex-1 flex-col overflow-hidden px-4 pb-2.5">
              {!effectiveInput ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/15 p-6 text-center text-xs leading-relaxed text-zinc-400">
                  先在任意 AI 客户端选中你的提示词，按{' '}
                  <span className="mx-1 rounded bg-white/10 px-1.5 py-0.5 text-zinc-200">
                    ⌥K / Alt+K
                  </span>{' '}
                  即可生成可直接发送的许愿式提示词
                </div>
              ) : (
                <>
                  <div
                    className={`flex flex-1 flex-col overflow-hidden rounded-2xl border p-3 transition ${
                      isXqc
                        ? 'border-red-500/60 bg-red-500/[0.08]'
                        : 'border-amber-400/55 bg-amber-400/[0.06]'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1.5 font-bold ${
                          isXqc ? 'text-red-300' : 'text-amber-300'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          {effectiveInput && isMetaBotRequest(effectiveInput)
                            ? `可直接贴入 Bot 的系统提示词（${aiSourceLabel === 'ai' ? 'AI 定制' : activeVariant?.title}）`
                            : `最终许愿式提示词（${aiSourceLabel === 'ai' ? 'AI 定制' : activeVariant?.title}）`}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => void runAiRewrite()}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                            hasActiveKey
                              ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200 hover:bg-emerald-400/25'
                              : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {aiLoading ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-2.5 w-2.5" />
                          )}
                          <span>{aiLoading ? '生成中…' : 'AI 深度改写'}</span>
                        </button>
                        {customFinalPrompt !== null && blindspots.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomFinalPrompt(null);
                              setAiSourceLabel('local');
                            }}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-white/10"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            重选盲区
                          </button>
                        )}
                      </div>
                    </div>
                    {hasActiveKey &&
                    customFinalPrompt === null &&
                    !showLocalDraftWhenAiReady ? (
                      blindspots.length > 0 ? (
                        <div className="flex flex-1 flex-col justify-between gap-2.5 overflow-y-auto rounded-lg bg-black/30 p-3">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-amber-200">
                              🧠 AI 挖出的盲区（第 {batchIndex + 1} 批 · 勾你想要的）
                            </span>
                            <button
                              type="button"
                              disabled={discovering}
                              onClick={() => void runDiscoverBlindspots(true)}
                              className="shrink-0 rounded border border-white/15 px-2 py-0.5 text-[10px] text-zinc-300 hover:bg-white/10 disabled:opacity-50"
                            >
                              {discovering ? '生成中…' : '换一批全新角度'}
                            </button>
                          </div>

                          {scopeSummary && (
                            <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1.5 text-[10px] leading-snug text-emerald-200">
                              🎯 {scopeSummary}
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-2">
                            {blindspots.map((card) => {
                              const picked = selectedBlindspotIds.includes(card.id);
                              return (
                                <button
                                  key={card.id}
                                  type="button"
                                  onClick={() => toggleBlindspot(card.id)}
                                  className={`rounded-xl border p-2.5 text-left transition ${
                                    picked
                                      ? 'border-amber-400/75 bg-amber-400/15 text-zinc-50'
                                      : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 text-[10px]">
                                    <span className="font-bold text-amber-300">
                                      {card.tag}
                                    </span>
                                    {picked && (
                                      <Check className="h-3 w-3 text-amber-300" />
                                    )}
                                  </div>
                                  <div className="mt-1 text-[11px] font-bold leading-snug">
                                    {card.title}
                                  </div>
                                  <div className="mt-1 line-clamp-2 text-[10px] leading-snug text-zinc-400">
                                    {card.why}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            disabled={aiLoading}
                            onClick={() => void runAiRewrite()}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-60"
                          >
                            {aiLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Wand2 className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {aiLoading
                                ? '正在融合盲区生成掀桌子提示词…'
                                : `融合已选 ${selectedBlindspotIds.length} 个盲区 → 生成终极许愿提示词`}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg bg-black/30 p-5 text-center">
                          <div className="text-xs leading-relaxed text-zinc-300">
                            {isMetaBotRequest(effectiveInput)
                              ? '已识别为「造 Bot 元提示词」：先让 AI 挖出你没想到的 4 个高阶盲区，再合成顶级系统提示词。'
                              : '人说不出超出自己认知的需求，但能 1 秒认出来。先让 AI 挖出 4 个你没想到的盲区与掀桌子方向！'}
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              disabled={discovering || aiLoading}
                              onClick={() => void runDiscoverBlindspots(false)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-[0_0_24px_rgba(245,158,11,0.3)] transition hover:bg-amber-300 disabled:opacity-60"
                            >
                              {discovering ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Radar className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {discovering
                                  ? '正在探测隐藏盲区…'
                                  : '第 1 步：挖出我没想到的盲区'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={aiLoading || discovering}
                              onClick={() => void runAiRewrite()}
                              className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-2.5 text-[11px] text-zinc-300 hover:bg-white/10 disabled:opacity-50"
                            >
                              <Wand2 className="h-3 w-3" />
                              <span>{aiLoading ? '生成中…' : '直接一步生成'}</span>
                            </button>
                          </div>
                        </div>
                      )
                    ) : (
                      <textarea
                        value={finalPromptText}
                        onChange={(e) => setCustomFinalPrompt(e.target.value)}
                        className="w-full flex-1 resize-none rounded-lg bg-black/35 p-2.5 text-xs leading-relaxed text-zinc-50 outline-none focus:ring-1 focus:ring-amber-400/40"
                      />
                    )}
                  </div>

                  {/* 3. Style Reference Templates */}
                  <div className="mt-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] text-zinc-500">
                      <span>参考风格模板 · 点选即时切换上方成品</span>
                      <span>快捷键 ⌘1 / ⌘2 / ⌘3</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {variants.map((variant, idx) => {
                        const selected = variant.id === selectedVariantId;
                        return (
                          <motion.button
                            key={variant.id}
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            transition={SPRING}
                            onClick={() => {
                              setSelectedVariantId(variant.id);
                              setCustomFinalPrompt(null);
                              setAiSourceLabel('local');
                              playDeluluSound(
                                variant.id === 'xqc' ? 'xqc' : 'pop',
                                true
                              );
                            }}
                            className={`rounded-xl border px-2.5 py-2 text-left transition ${
                              selected
                                ? variant.id === 'xqc'
                                  ? 'border-red-500/70 bg-red-500/15 text-red-100'
                                  : variant.id === 'potato'
                                    ? 'border-amber-400/70 bg-amber-400/15 text-amber-100'
                                    : 'border-violet-400/70 bg-violet-500/15 text-violet-100'
                                : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span>
                                {variant.emoji} {variant.title.replace('版', '')}
                              </span>
                              <span className="text-[9px] opacity-60">
                                ⌘{idx + 1}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-zinc-400">
                              {variant.badge}
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Collapsible Presets Drawer */}
            <div className="border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowPresets((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2 text-[11px] text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>更多预设与微调（土豆姐胶囊 / 作弊码 / 黑话）</span>
                </span>
                {showPresets ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <AnimatePresence>
                {showPresets && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2 px-4 pb-3 pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {SCENARIO_CAPSULES.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setCapsule((prev) =>
                                prev === item.id ? null : item.id
                              );
                              setCustomFinalPrompt(null);
                              setAiSourceLabel('local');
                            }}
                            className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                              capsule === item.id
                                ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                                : 'border-white/10 text-zinc-300'
                            }`}
                          >
                            {item.emoji} {item.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {CHEAT_CODES.map((cheat) => {
                          const active = cheatCodes.includes(cheat.id);
                          return (
                            <button
                              key={cheat.id}
                              type="button"
                              onClick={() => {
                                setCheatCodes((prev) =>
                                  prev.includes(cheat.id)
                                    ? prev.filter((c) => c !== cheat.id)
                                    : [...prev, cheat.id]
                                );
                                setCustomFinalPrompt(null);
                                setAiSourceLabel('local');
                              }}
                              className={`rounded border px-2 py-0.5 text-[10px] transition ${
                                active
                                  ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
                                  : 'border-white/10 text-zinc-400'
                              }`}
                            >
                              {cheat.emoji} {cheat.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {jargonCards.map((card) => {
                          const picked = selectedJargon.includes(card.term);
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() => {
                                setSelectedJargon((prev) =>
                                  prev.includes(card.term)
                                    ? prev.filter((t) => t !== card.term)
                                    : [...prev, card.term]
                                );
                                setCustomFinalPrompt(null);
                                setAiSourceLabel('local');
                              }}
                              className={`rounded border px-2 py-0.5 text-[10px] transition ${
                                picked
                                  ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                                  : 'border-white/10 text-zinc-400'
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

            {/* Bottom Safe Action Bar */}
            <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-white/[0.02] px-4 py-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!finalPromptText}
                  onClick={() => void handleCopyOnly()}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>仅复制</span>
                </button>
                <button
                  type="button"
                  disabled={!finalPromptText}
                  onClick={() => {
                    if (hasActiveKey) {
                      void runAiRewrite();
                    } else {
                      setBoost((b) => b + 1);
                      setCustomFinalPrompt(null);
                      playDeluluSound(isXqc ? 'xqc' : 'inject', true);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
                >
                  <Dices className="h-3.5 w-3.5" />
                  <span>再狠一点</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!finalPromptText}
                onClick={() => void handlePasteBack()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-zinc-950 transition disabled:opacity-40 ${
                  isXqc
                    ? 'bg-red-400 hover:bg-red-300'
                    : 'bg-amber-400 hover:bg-amber-300'
                }`}
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>写入原输入框 ⌘↵</span>
              </button>
            </div>
          </>
        )}

        {toast && (
          <div className="bg-emerald-500/20 py-1.5 text-center text-[11px] font-medium text-emerald-200">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
};
