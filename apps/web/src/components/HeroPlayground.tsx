'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Dices, Loader2, Radar, Sparkles, Zap } from 'lucide-react';
import {
  PLAYGROUND_PRESETS,
  buildHeroWishPrompt,
  isMetaBotRequest,
  playDeluluSound,
  renderBattleReportPoster,
  rewriteLocally,
  type DeluluLevel,
  type PlaygroundPreset,
  type RewriteResult,
} from '@deluluprompt/core';

const WEB_PRESETS: PlaygroundPreset[] = [
  ...PLAYGROUND_PRESETS,
  {
    id: 'growth-bot',
    chipLabel: '🤖 写个增长黑客 Bot 提示词',
    prompt: '如何写一个增长黑客的许愿式提示词',
    defaultCapsule: 'edgeAudit',
    metricBadge: '一键造 Bot · 贴进 GPT / Claude / Coze 即用',
    mundaneAiOutput:
      '“你可以这样问：请扮演一位增长黑客，帮我制定营销推广计划，多发社交媒体内容、建立用户社群并推出积分签到活动。”',
    deluluAiOutput:
      '“已生成完整可粘贴的系统提示词：锁定 AARRR 漏斗最大漏水点 + ICE 优先级矩阵 + 3 秒啊哈时刻，严禁废话套话，强制每次输出 3 个反常识高杠杆增长实验与 7 天止损阈值，附首次唤醒开场白。”',
  },
];

import {
  WEB_REALMS,
  WEB_REALM_ORDER,
  type WebRealmId,
} from '@/lib/realm';
import { QuestBar } from '@/components/QuestBar';
import { updateQuestState } from '@/lib/onboardingQuest';
import { stashPrompt } from '@/lib/ephemeralStash';

const SPRING = { type: 'spring' as const, stiffness: 400, damping: 30 };

interface HeroPlaygroundProps {
  realm?: WebRealmId;
  onInstallClick: () => void;
}

export const HeroPlayground: React.FC<HeroPlaygroundProps> = ({
  realm = 'cyber',
  onInstallClick,
}) => {
  const realmCfg = WEB_REALMS[realm];
  const [selectedPresetId, setSelectedPresetId] = useState(
    WEB_PRESETS[0].id
  );
  const [input, setInput] = useState(WEB_PRESETS[0].prompt);

  // Seamless handoff from /library zero-result search (?q=...)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q && q.trim()) {
      setInput(q.trim());
    }
  }, []);
  const [isTransforming, setIsTransforming] = useState(false);
  const [result, setResult] = useState<RewriteResult | null>(null);
  const [heroLevel, setHeroLevel] = useState<DeluluLevel>('potato');
  const [boost, setBoost] = useState(0);
  const [copied, setCopied] = useState(false);
  const [posterNotice, setPosterNotice] = useState(false);

  // 2-Step Blind-Spot Discovery State (synced with Desktop v0.8.0)
  const [blindspots, setBlindspots] = useState<
    Array<{ id: string; tag: string; title: string; why: string }>
  >([]);
  const [selectedBlindspotIds, setSelectedBlindspotIds] = useState<string[]>([]);
  const [scopeSummary, setScopeSummary] = useState('');
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [discovering, setDiscovering] = useState(false);

  const activePreset =
    WEB_PRESETS.find((p) => p.id === selectedPresetId) ?? WEB_PRESETS[0];

  const handleChipClick = (presetId: string) => {
    const preset = WEB_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setInput(preset.prompt);
    setBoost(0);
    setBlindspots([]);
    setSelectedBlindspotIds([]);
    setScopeSummary('');
    setSeenTitles([]);
    setBatchIndex(0);
    updateQuestState((prev) => ({ ...prev, step1Wish: true }));
    playDeluluSound('pop', true);
    if (result) {
      void triggerTransform(preset.prompt, preset.defaultCapsule, 0);
    }
  };

  const handleDiscoverBlindspots = async (isNextBatch = false) => {
    const targetInput = input.trim() || activePreset.prompt;
    setDiscovering(true);
    playDeluluSound('inject', true);
    const nextIdx = isNextBatch ? batchIndex + 1 : 0;
    const exclude = isNextBatch ? seenTitles : [];
    try {
      const res = await fetch('/api/blindspots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: targetInput,
          excludeTitles: exclude,
          batchIndex: nextIdx,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          scopeSummary?: string;
          cards?: Array<{ id: string; tag: string; title: string; why: string }>;
        };
        if (data.cards && data.cards.length > 0) {
          setBlindspots(data.cards);
          setScopeSummary(data.scopeSummary || '');
          setBatchIndex(nextIdx);
          setSeenTitles((prev) =>
            isNextBatch
              ? [...prev, ...data.cards!.map((c) => c.title)]
              : data.cards!.map((c) => c.title)
          );
          setSelectedBlindspotIds(data.cards.slice(0, 2).map((c) => c.id));
          playDeluluSound('pop', true);
        }
      }
    } finally {
      setDiscovering(false);
    }
  };

  const triggerTransform = async (
    textOverride?: string,
    capsuleOverride?: RewriteResult['capsule'],
    boostOverride?: number
  ) => {
    const targetInput = (textOverride ?? input).trim() || activePreset.prompt;
    const targetCapsule =
      capsuleOverride !== undefined
        ? capsuleOverride
        : activePreset.defaultCapsule;
    const targetBoost = boostOverride ?? boost;

    setIsTransforming(true);
    playDeluluSound('inject', true);

    const chosenBlindspots = blindspots.filter((b) =>
      selectedBlindspotIds.includes(b.id)
    );

    try {
      const res = await fetch('/api/delulu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: targetInput,
          level: heroLevel,
          capsule: targetCapsule,
          cheatCodes: ['empirical', 'lockBaseline'],
          scopeSummary: scopeSummary || undefined,
          selectedBlindspots: chosenBlindspots,
          intensityBoost: targetBoost,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as RewriteResult;
        setResult(data);
        updateQuestState((prev) => ({
          ...prev,
          step1Wish: true,
          step2Generate: true,
        }));
      } else {
        setResult(
          rewriteLocally({
            input: targetInput,
            level: 'potato',
            capsule: targetCapsule,
            cheatCodes: ['empirical', 'lockBaseline'],
            intensityBoost: targetBoost,
          })
        );
        updateQuestState((prev) => ({
          ...prev,
          step1Wish: true,
          step2Generate: true,
        }));
      }
    } catch {
      setResult(
        rewriteLocally({
          input: targetInput,
          level: 'potato',
          capsule: targetCapsule,
          cheatCodes: ['empirical', 'lockBaseline'],
          intensityBoost: targetBoost,
        })
      );
      updateQuestState((prev) => ({
        ...prev,
        step1Wish: true,
        step2Generate: true,
      }));
    } finally {
      window.setTimeout(() => setIsTransforming(false), 180);
    }
  };

  const handleCopyPrompt = async (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (!result) return;
    const rect = e?.currentTarget?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : undefined;
    const fullText = buildHeroWishPrompt(result);
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      stashPrompt({
        id: `hero-${input.trim().slice(0, 24) || 'wish'}`,
        title: input.trim().slice(0, 18) || '许愿终稿',
        content: fullText,
        origin,
      });
      updateQuestState((prev) => ({
        ...prev,
        step1Wish: true,
        step2Generate: true,
        step3Copy: true,
      }));
      playDeluluSound('success', true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handlePoster = () => {
    if (!result) return;
    const url = renderBattleReportPoster({
      result,
      rankTitle: '妄想大魔法师',
      rewriteCount: 28,
    });
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `deluluprompt-battle-report.png`;
    a.click();
    setPosterNotice(true);
    window.setTimeout(() => setPosterNotice(false), 2200);
  };

  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 pt-24 pb-20">
      {/* Full-Bleed Cinema-Grade 4-Realm Sanctuary Backdrops (Stacked for 0ms GPU crossfade) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {WEB_REALM_ORDER.map((id) => {
          const cfg = WEB_REALMS[id];
          const active = realm === id;
          return (
            <img
              key={id}
              src={cfg.heroImage}
              alt=""
              loading="eager"
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 will-change-[opacity] ${
                active ? 'opacity-100' : 'opacity-0'
              }`}
            />
          );
        })}
        {/* Soft center-only readability veil (keeps temple, deity, wishing tree plaques & pillars vivid on perimeter) */}
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{ background: realmCfg.heroScrim }}
        />
        {/* Seamless bottom horizon fade into Screen 2's --wr-bg */}
        <div
          className="absolute inset-x-0 bottom-0 h-44"
          style={{
            background: 'linear-gradient(to bottom, transparent 0%, var(--wr-bg) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-4xl text-center">
        {/* Realm-Native Hero H1 with zero-orphan balanced wrapping (4-Realm Switcher moved cleanly to Navbar) */}
        <h1
          key={`h1-${realm}`}
          className={`animate-tab-in mx-auto max-w-4xl text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-5xl md:text-[54px] md:leading-[1.16] ${realmCfg.fontClass}`}
          style={{
            color: 'var(--wr-text)',
            textShadow: realmCfg.isLight
              ? '0 2px 20px rgba(255, 250, 238, 0.94), 0 1px 2px rgba(255, 255, 255, 0.78)'
              : '0 4px 28px rgba(0, 0, 0, 0.82)',
          }}
        >
          {realmCfg.headline}
        </h1>

        <p
          key={`sub-${realm}`}
          className="animate-tab-in mx-auto mt-5 max-w-2xl text-sm leading-relaxed [text-wrap:pretty] sm:text-base"
          style={{
            color: 'var(--wr-muted)',
            textShadow: realmCfg.isLight
              ? '0 1px 14px rgba(255, 250, 238, 0.96)'
              : '0 2px 18px rgba(0, 0, 0, 0.78)',
          }}
        >
          {realmCfg.subheadline}
        </p>

        {/* 4 Zero-Thinking Quick-Fill Chips */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
          {WEB_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleChipClick(preset.id)}
                className="rounded-full border px-3.5 py-1.5 text-xs font-medium transition"
                style={
                  active
                    ? {
                        borderColor: 'var(--wr-border-strong)',
                        background: 'var(--wr-surface)',
                        color: 'var(--wr-text)',
                      }
                    : {
                        borderColor: 'transparent',
                        background: 'var(--wr-surface-soft)',
                        color: 'var(--wr-muted)',
                      }
                }
              >
                {preset.chipLabel}
              </button>
            );
          })}
        </div>

        {/* Central Wishing Altar Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void triggerTransform();
          }}
          className="mx-auto mt-5 max-w-2xl"
        >
          <div
            className="glass-panel flex flex-col gap-2 rounded-2xl p-2.5 transition duration-300 sm:flex-row sm:items-center"
            style={{
              borderColor: isTransforming
                ? 'var(--wr-border-strong)'
                : 'var(--wr-border)',
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={realmCfg.placeholder}
              className="wr-input w-full bg-transparent px-3.5 py-2.5 text-sm focus:outline-none sm:text-base"
              style={{ color: 'var(--wr-text)' }}
            />
            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                disabled={discovering}
                onClick={() => void handleDiscoverBlindspots(false)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition disabled:opacity-50 sm:text-sm"
                style={{
                  background: 'var(--wr-secondary-bg)',
                  borderColor: 'var(--wr-secondary-border)',
                  color: 'var(--wr-secondary-fg)',
                }}
              >
                {discovering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Radar className="h-4 w-4" />
                )}
                <span>{realmCfg.guidedCta}</span>
              </button>
              <motion.button
                type="submit"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold shadow-md transition sm:text-sm"
                style={{
                  background: 'var(--wr-accent)',
                  color: 'var(--wr-accent-fg)',
                }}
              >
                <Sparkles className="h-4 w-4" />
                <span>{isTransforming ? '许愿中...' : realmCfg.primaryCta}</span>
              </motion.button>
            </div>
          </div>
        </form>

        {/* 2-Step Blind-Spot Discovery Cards (Scope Lock + 4 Rotating Lenses) */}
        <AnimatePresence>
          {blindspots.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={SPRING}
              className="glass-panel mx-auto mt-5 max-w-3xl rounded-2xl p-4 text-left"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-200">
                  🧠 AI 替你挖出的盲区与掀桌子维度（第 {batchIndex + 1} 批 · 点选融合）
                </span>
                <button
                  type="button"
                  disabled={discovering}
                  onClick={() => void handleDiscoverBlindspots(true)}
                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10 disabled:opacity-50"
                >
                  {discovering ? '生成中…' : '换一批全新角度'}
                </button>
              </div>

              {scopeSummary && (
                <div className="mt-2.5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-[11px] text-emerald-200">
                  🎯 {scopeSummary}
                </div>
              )}

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {blindspots.map((card) => {
                  const picked = selectedBlindspotIds.includes(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() =>
                        setSelectedBlindspotIds((prev) =>
                          prev.includes(card.id)
                            ? prev.filter((x) => x !== card.id)
                            : [...prev, card.id]
                        )
                      }
                      className={`rounded-xl border p-3 text-left transition ${
                        picked
                          ? 'border-amber-400/70 bg-amber-400/15 text-zinc-50'
                          : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-amber-300">
                          {card.tag}
                        </span>
                        {picked && <Check className="h-3.5 w-3.5 text-amber-300" />}
                      </div>
                      <div className="mt-1 text-xs font-bold">{card.title}</div>
                      <div className="mt-1 text-[11px] text-zinc-400">
                        {card.why}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => void triggerTransform()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    融合已选 {selectedBlindspotIds.length} 个盲区 → 生成终极许愿提示词
                  </span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3-Second Aha! Split Comparison Reveal */}
        <AnimatePresence mode="wait">
          {result && (
            <motion.div
              key={`${result.original}-${boost}`}
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={SPRING}
              className="mx-auto mt-8 text-left"
            >
              <div className="grid gap-4 md:grid-cols-12">
                {/* Left: Mundane Prompt (Dim & Flat) */}
                <div className="rounded-2xl border border-white/[0.06] bg-zinc-950/80 p-5 md:col-span-4">
                  <div className="text-xs font-medium text-zinc-500">
                    平庸提问 · AI 只会敷衍你
                  </div>
                  <div className="mt-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3.5 text-sm text-zinc-500 line-through decoration-zinc-600">
                    “{result.original}”
                  </div>
                  <div className="mt-5 text-[11px] font-medium text-zinc-500">
                    典型 AI 敷衍回复
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                    {activePreset.mundaneAiOutput}
                  </p>
                </div>

                {/* Right: 3-Color Highlighted Delulu Prompt */}
                <div className="glass-panel rounded-2xl p-5 shadow-[0_0_50px_rgba(245,158,11,0.12)] md:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <span>⚡ Delulu 妄想指令</span>
                      <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                        {activePreset.metricBadge}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = boost + 1;
                          setBoost(next);
                          void triggerTransform(
                            input,
                            activePreset.defaultCapsule,
                            next
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 transition hover:bg-white/10"
                      >
                        <Dices className="h-3 w-3" />
                        <span>再狠一点</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 transition hover:bg-white/10"
                      >
                        {copied ? '已复制 ✓' : '复制指令'}
                      </button>
                      <button
                        type="button"
                        onClick={handlePoster}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 transition hover:bg-white/10"
                      >
                        <Camera className="h-3 w-3" />
                        <span>{posterNotice ? '已保存' : '晒一晒'}</span>
                      </button>
                    </div>
                  </div>

                  {/* HERO Final Ready-to-Send Wish Prompt */}
                  <div className="mt-4 rounded-xl border border-amber-400/45 bg-amber-400/[0.08] p-3.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-300">
                        {isMetaBotRequest(result.original)
                          ? '🤖 可直接贴入 GPT / Claude / Coze 的完整 Bot 系统提示词'
                          : '✨ 已为你生成的最终许愿式提示词（可直接复制发送）'}
                      </span>
                      <div className="flex items-center gap-1 rounded-full bg-black/35 p-0.5 text-[10px]">
                        {(
                          [
                            { id: 'mild', label: '清晰增强' },
                            { id: 'potato', label: '妄想 100×' },
                            { id: 'xqc', label: '狂暴监工' },
                          ] as const
                        ).map((style) => (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => {
                              setHeroLevel(style.id);
                              setResult(
                                rewriteLocally({
                                  input: result.original,
                                  level: style.id,
                                  capsule: activePreset.defaultCapsule,
                                  intensityBoost: boost,
                                })
                              );
                              playDeluluSound(
                                style.id === 'xqc' ? 'xqc' : 'pop',
                                true
                              );
                            }}
                            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                              heroLevel === style.id
                                ? 'bg-amber-400 text-zinc-950 font-semibold'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {style.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="whitespace-pre-line rounded-lg bg-black/40 p-3 text-xs leading-relaxed text-zinc-100">
                      {buildHeroWishPrompt(result)}
                    </p>
                  </div>

                  {/* 3-Color Semantic Breakdown — Quiet Obsidian + 2px Left Accent Bar */}
                  <div className="mt-3 space-y-2 text-[11px] leading-relaxed">
                    <div className="rounded-lg border border-white/[0.06] border-l-2 border-l-amber-400 bg-white/[0.02] p-3 text-zinc-200">
                      <span className="mr-2 font-semibold text-amber-300">
                        目标上限
                      </span>
                      {result.summary.target}
                    </div>
                    <div className="rounded-lg border border-white/[0.06] border-l-2 border-l-blue-400 bg-white/[0.02] p-3 text-zinc-200">
                      <span className="mr-2 font-semibold text-blue-300">
                        安全底线
                      </span>
                      {result.summary.guardrail}
                    </div>
                    <div className="rounded-lg border border-white/[0.06] border-l-2 border-l-emerald-400 bg-white/[0.02] p-3 text-zinc-200">
                      <span className="mr-2 font-semibold text-emerald-300">
                        实证验收
                      </span>
                      {result.summary.empirical}
                    </div>
                  </div>

                  {/* AI Output Comparison */}
                  <div className="mt-4 rounded-xl border border-white/[0.08] bg-black/35 p-3.5">
                    <div className="text-[11px] font-semibold text-zinc-300">
                      AI 实测产出跃迁
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                      {activePreset.deluluAiOutput}
                    </p>
                  </div>
                </div>
              </div>

              {/* Single Primary CTA right below comparison */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-center">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING}
                  onClick={onInstallClick}
                  className="inline-flex items-center gap-2 rounded-full bg-zinc-100 px-7 py-3.5 text-sm font-semibold text-zinc-950 shadow-[0_0_40px_rgba(255,255,255,0.2)] transition hover:bg-amber-300"
                >
                  <Zap className="h-4 w-4 fill-zinc-950 text-zinc-950" />
                  <span>获取 740 KB 原生桌面灵动岛（跨软件通吃）</span>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Gamified 3-Step Onboarding Quest Strip (Zero-Modal, Dopamine-Driven) */}
        <QuestBar
          context="hero"
          onJumpToStep={(step) => {
            if (step === 1) {
              handleChipClick(WEB_PRESETS[0].id);
            } else if (step === 2) {
              void triggerTransform();
            }
          }}
        />
      </div>
    </section>
  );
};
