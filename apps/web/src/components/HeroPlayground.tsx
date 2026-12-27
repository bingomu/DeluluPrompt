'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Dices, Sparkles, Zap } from 'lucide-react';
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

const SPRING = { type: 'spring' as const, stiffness: 400, damping: 30 };

interface HeroPlaygroundProps {
  onInstallClick: () => void;
}

export const HeroPlayground: React.FC<HeroPlaygroundProps> = ({
  onInstallClick,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState(
    WEB_PRESETS[0].id
  );
  const [input, setInput] = useState(WEB_PRESETS[0].prompt);
  const [isTransforming, setIsTransforming] = useState(false);
  const [result, setResult] = useState<RewriteResult | null>(null);
  const [heroLevel, setHeroLevel] = useState<DeluluLevel>('potato');
  const [boost, setBoost] = useState(0);
  const [copied, setCopied] = useState(false);
  const [posterNotice, setPosterNotice] = useState(false);

  const activePreset =
    WEB_PRESETS.find((p) => p.id === selectedPresetId) ?? WEB_PRESETS[0];

  const handleChipClick = (presetId: string) => {
    const preset = WEB_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setInput(preset.prompt);
    setBoost(0);
    playDeluluSound('pop', true);
    if (result) {
      void triggerTransform(preset.prompt, preset.defaultCapsule, 0);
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

    try {
      const res = await fetch('/api/delulu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: targetInput,
          level: 'potato',
          capsule: targetCapsule,
          cheatCodes: ['empirical', 'lockBaseline'],
          intensityBoost: targetBoost,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as RewriteResult;
        setResult(data);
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
    } finally {
      window.setTimeout(() => setIsTransforming(false), 180);
    }
  };

  const handleCopyPrompt = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(buildHeroWishPrompt(result));
      setCopied(true);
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
    <section className="spotlight-bg relative flex min-h-screen flex-col items-center justify-center px-5 pt-24 pb-20">
      <div className="mx-auto w-full max-w-4xl text-center">
        {/* Single-line punchy headline */}
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING}
          className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-5xl md:text-[54px] md:leading-[1.12]"
        >
          别再跟 AI 说“差不多能用”了。
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.06 }}
          className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base"
        >
          DeluluPrompt 妄想提示 —— 一键把你的大白话，变成让 AI 拼命干活的 100
          倍神级指令。
        </motion.p>

        {/* 4 Zero-Thinking Quick-Fill Chips (incl. Meta Bot Builder) */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
          {WEB_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleChipClick(preset.id)}
                className={`rounded-full border px-4 py-1.5 text-xs font-medium transition sm:text-sm ${
                  active
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.18)]'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                }`}
              >
                {preset.chipLabel}
              </button>
            );
          })}
        </div>

        {/* Central Glowing Interactive Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void triggerTransform();
          }}
          className="mx-auto mt-5 max-w-2xl"
        >
          <div
            className={`glass-panel flex items-center gap-2 rounded-2xl p-2 transition duration-300 ${
              isTransforming
                ? 'border-amber-400/70 shadow-[0_0_48px_rgba(245,158,11,0.32)]'
                : 'border-white/15 shadow-[0_0_40px_rgba(245,158,11,0.12)] focus-within:border-amber-400/50'
            }`}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入你平时随手丢给 AI 的一句话..."
              className="w-full bg-transparent px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none sm:text-base"
            />
            <motion.button
              type="submit"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_0_28px_rgba(245,158,11,0.45)] transition hover:bg-amber-300"
            >
              <Sparkles className="h-4 w-4 text-zinc-950" />
              <span>{isTransforming ? '注入中...' : '注入妄想'}</span>
            </motion.button>
          </div>
        </form>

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

                  {/* 3-Color Semantic Breakdown (Reference Structure) */}
                  <div className="mt-3 space-y-2 text-[11px] leading-relaxed">
                    <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-amber-100">
                      <span className="mr-2 font-semibold text-amber-300">
                        金色 · 100× 妄想目标
                      </span>
                      {result.summary.target}
                    </div>
                    <div className="rounded-xl border border-blue-400/30 bg-blue-400/10 p-3 text-blue-100">
                      <span className="mr-2 font-semibold text-blue-300">
                        蓝色 · 安全底线护栏
                      </span>
                      {result.summary.guardrail}
                    </div>
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-emerald-100">
                      <span className="mr-2 font-semibold text-emerald-300">
                        绿色 · 实证验收标准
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
              <div className="mt-8 text-center">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING}
                  onClick={onInstallClick}
                  className="inline-flex items-center gap-2 rounded-full bg-zinc-100 px-7 py-3.5 text-sm font-semibold text-zinc-950 shadow-[0_0_40px_rgba(255,255,255,0.2)] transition hover:bg-amber-300"
                >
                  <Zap className="h-4 w-4 fill-zinc-950 text-zinc-950" />
                  <span>免费添加到 Chrome（3 秒搞定，无需注册）</span>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
