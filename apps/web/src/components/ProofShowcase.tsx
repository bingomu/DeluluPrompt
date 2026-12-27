'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Flame } from 'lucide-react';
import {
  BENCHMARK_CASES,
  DELULU_LEVELS,
  JARGON_CARDS,
  playDeluluSound,
  renderRoastDiagnosisPoster,
  rewriteLocally,
  roastPrompt,
  type DeluluLevel,
  type IntentTrack,
  type PromptRoastResult,
} from '@deluluprompt/core';

const SPRING = { type: 'spring' as const, stiffness: 400, damping: 30 };

type TabId = 'benchmark' | 'slider' | 'jargon' | 'roast';

const TABS: { id: TabId; label: string }[] = [
  { id: 'benchmark', label: '真实战绩对比' },
  { id: 'slider', label: '三档妄想度体验' },
  { id: 'jargon', label: '词穷救星黑话卡' },
  { id: 'roast', label: '🔥 测测你的提示词有多废' },
];

const TRACK_NAMES: Record<IntentTrack, string> = {
  code: '代码轨道',
  product: '产品轨道',
  writing: '文案轨道',
  general: '通用轨道',
};

const ROAST_SAMPLES = [
  '网站和浏览器插件都开发好了，你看看还有什么疯狂的想法可以加强优化的吗',
  '帮我优化一下这段代码',
  '帮我写个吸引人的小红书文案',
];

export const ProofShowcase: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('benchmark');

  // Tab 1 state: interactive drag slider
  const [caseIdx, setCaseIdx] = useState(0);
  const [splitPos, setSplitPos] = useState(54);

  // Tab 2 state: 3-tier Delulu slider with xQc micro-shake
  const [demoLevel, setDemoLevel] = useState<DeluluLevel>('potato');
  const [shakeKey, setShakeKey] = useState(0);

  // Tab 3 state: clickable jargon cards
  const [pickedTerms, setPickedTerms] = useState<string[]>(['乐观 UI']);

  // Tab 4 state: Prompt Roast diagnostic toy
  const [roastInput, setRoastInput] = useState(ROAST_SAMPLES[0]);
  const [roastResult, setRoastResult] = useState<PromptRoastResult>(() =>
    roastPrompt(ROAST_SAMPLES[0])
  );
  const [roastSaved, setRoastSaved] = useState(false);

  const bench = BENCHMARK_CASES[caseIdx];

  const sliderPreview = useMemo(
    () =>
      rewriteLocally({
        input: '帮我优化一下这段核心代码',
        level: demoLevel,
        capsule: 'perf100x',
      }),
    [demoLevel]
  );

  const jargonShowcaseCards = useMemo(() => JARGON_CARDS.slice(0, 6), []);

  const jargonPreview = useMemo(
    () =>
      rewriteLocally({
        input: '这个交互感觉不够丝滑，帮我改高级一点',
        level: 'potato',
        jargonTerms: pickedTerms,
      }),
    [pickedTerms]
  );

  const handleTierSwitch = (tier: DeluluLevel) => {
    setDemoLevel(tier);
    if (tier === 'xqc') {
      setShakeKey((k) => k + 1);
      playDeluluSound('xqc', true);
    } else {
      playDeluluSound('pop', true);
    }
  };

  const toggleJargon = (term: string) => {
    playDeluluSound('pop', true);
    setPickedTerms((prev) =>
      prev.includes(term) ? prev.filter((t) => t !== term) : [...prev, term]
    );
  };

  const handleRunRoast = (text?: string) => {
    const target = (text ?? roastInput).trim() || ROAST_SAMPLES[0];
    setRoastInput(target);
    setRoastResult(roastPrompt(target));
    playDeluluSound('inject', true);
  };

  const handleExportRoastPoster = () => {
    const dataUrl = renderRoastDiagnosisPoster(roastResult);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `deluluprompt-roast-diagnosis-${Date.now()}.png`;
    link.click();
    setRoastSaved(true);
    playDeluluSound('success', true);
    window.setTimeout(() => setRoastSaved(false), 2200);
  };

  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center px-5 py-24">
      <div className="mx-auto w-full max-w-4xl">
        {/* Clean Centered Tab Switch */}
        <div className="mx-auto flex w-fit flex-wrap items-center justify-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  playDeluluSound('pop', true);
                }}
                className={`relative rounded-full px-4 py-2 text-xs font-medium transition sm:px-5 sm:text-sm ${
                  active ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="proof-tab-pill"
                    transition={SPRING}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Single Large Centered Frame */}
        <div className="mt-8">
          <AnimatePresence mode="wait">
            {activeTab === 'benchmark' && (
              <motion.div
                key="tab-benchmark"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING}
                className="glass-panel rounded-3xl p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-zinc-50 sm:text-2xl">
                      {bench.title}
                    </h2>
                    <p className="mt-1 text-xs text-zinc-400">
                      左右拖动滑块，直观感受平庸提问与妄想指令的实测差距
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {BENCHMARK_CASES.map((c, idx) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCaseIdx(idx)}
                        className={`rounded-full border px-3 py-1 text-xs transition ${
                          idx === caseIdx
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {c.multiplier}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative mt-6 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950">
                  <div className="grid md:grid-cols-2">
                    <div
                      className="border-b border-white/10 p-5 transition-opacity md:border-r md:border-b-0"
                      style={{ opacity: Math.max(0.32, 1 - splitPos / 120) }}
                    >
                      <div className="text-xs text-zinc-500">平庸提问产出</div>
                      <div className="mt-2 text-3xl font-bold text-zinc-500 line-through">
                        {bench.beforeMetric}
                      </div>
                      <p className="mt-2 text-xs text-zinc-400">
                        {bench.beforeNote}
                      </p>
                      <pre className="mt-4 overflow-x-auto rounded-xl bg-white/[0.03] p-3.5 text-[11px] leading-relaxed text-zinc-400">
                        <code>{bench.beforeCode}</code>
                      </pre>
                    </div>

                    <div
                      className="bg-amber-400/[0.04] p-5 transition-opacity"
                      style={{ opacity: Math.max(0.45, splitPos / 100) }}
                    >
                      <div className="flex items-center justify-between text-xs text-amber-300">
                        <span>Delulu 妄想指令产出</span>
                        <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                          {bench.multiplier}
                        </span>
                      </div>
                      <div className="mt-2 text-3xl font-bold text-amber-300">
                        {bench.afterMetric}
                      </div>
                      <p className="mt-2 text-xs text-zinc-200">
                        {bench.afterNote}
                      </p>
                      <pre className="mt-4 overflow-x-auto rounded-xl border border-amber-400/20 bg-black/50 p-3.5 text-[11px] leading-relaxed text-emerald-200">
                        <code>{bench.afterCode}</code>
                      </pre>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-4">
                  <span className="text-xs text-zinc-500">平庸提问</span>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    value={splitPos}
                    onChange={(e) => setSplitPos(Number(e.target.value))}
                    aria-label="拖动对比实测战绩"
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400"
                  />
                  <span className="text-xs font-medium text-amber-300">
                    妄想 100×
                  </span>
                </div>
              </motion.div>
            )}

            {activeTab === 'slider' && (
              <motion.div
                key={`tab-slider-${shakeKey}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  x: demoLevel === 'xqc' ? [0, -6, 6, -4, 4, 0] : 0,
                }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING}
                className={`glass-panel rounded-3xl p-6 transition sm:p-8 ${
                  demoLevel === 'xqc'
                    ? 'border-red-500/50 shadow-[0_0_60px_rgba(239,68,68,0.22)]'
                    : ''
                }`}
              >
                <div className="text-center">
                  <h2 className="text-xl font-bold text-zinc-50 sm:text-2xl">
                    像调空调一样，调节 AI 的压迫感
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    试试切到最右侧「xQc 狂暴模式」感受高压监工彩蛋
                  </p>
                </div>

                <div className="mx-auto mt-6 grid max-w-xl grid-cols-3 gap-1.5 rounded-2xl bg-white/[0.04] p-1.5">
                  {DELULU_LEVELS.map((tier) => {
                    const active = demoLevel === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => handleTierSwitch(tier.id)}
                        className={`relative rounded-xl px-3 py-3 text-center transition ${
                          active
                            ? 'text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="web-delulu-slider"
                            transition={SPRING}
                            className={`absolute inset-0 rounded-xl ${
                              tier.id === 'xqc'
                                ? 'bg-red-500/30 ring-1 ring-red-500/60'
                                : tier.id === 'potato'
                                  ? 'bg-amber-500/25 ring-1 ring-amber-400/50'
                                  : 'bg-violet-500/25 ring-1 ring-violet-400/50'
                            }`}
                          />
                        )}
                        <div className="relative z-10 text-lg">{tier.emoji}</div>
                        <div className="relative z-10 mt-0.5 text-xs font-semibold sm:text-sm">
                          {tier.name}
                        </div>
                        <div className="relative z-10 text-[10px] text-zinc-400">
                          {tier.badge}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 space-y-2.5 text-xs leading-relaxed sm:text-sm">
                  {sliderPreview.segments
                    .filter((s) => s.type !== 'strike' && s.type !== 'plain')
                    .map((seg, idx) => {
                      const cls =
                        seg.type === 'target'
                          ? 'border-amber-400/30 bg-amber-400/10 text-amber-100'
                          : seg.type === 'guardrail'
                            ? 'border-blue-400/30 bg-blue-400/10 text-blue-100'
                            : seg.type === 'rage'
                              ? 'border-red-500/50 bg-red-500/15 text-red-100 font-medium'
                              : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100';
                      return (
                        <div
                          key={`${demoLevel}-${idx}`}
                          className={`rounded-xl border p-3.5 ${cls}`}
                        >
                          {seg.label && (
                            <span className="mr-2 font-semibold opacity-90">
                              【{seg.label}】
                            </span>
                          )}
                          {seg.text}
                        </div>
                      );
                    })}
                </div>
              </motion.div>
            )}

            {activeTab === 'jargon' && (
              <motion.div
                key="tab-jargon"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING}
                className="glass-panel rounded-3xl p-6 sm:p-8"
              >
                <div className="text-center">
                  <h2 className="text-xl font-bold text-zinc-50 sm:text-2xl">
                    说不出“哪里不够丝滑”？点卡片直接注入专家黑话
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    点击任意灵感卡，自动把大白话升维成精准专业机制
                  </p>
                </div>

                <div className="mt-6 grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                  {jargonShowcaseCards.map((card) => {
                    const active = pickedTerms.includes(card.term);
                    return (
                      <motion.button
                        key={card.id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() => toggleJargon(card.term)}
                        className={`rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-violet-400/60 bg-violet-500/15 text-white shadow-[0_0_24px_rgba(167,139,250,0.2)]'
                            : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>{card.term}</span>
                          <span className="text-[10px] text-violet-300">
                            {active ? '已注入 ✓' : '+ 注入'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                          {card.plainExplain}
                        </p>
                      </motion.button>
                    );
                  })}
                </div>

                <div className="mt-6 rounded-2xl border border-violet-400/25 bg-black/45 p-4 text-xs leading-relaxed text-zinc-200 sm:text-sm">
                  <div className="mb-1.5 text-[11px] font-semibold text-violet-300">
                    实时融合后的专家提示词
                  </div>
                  <p className="whitespace-pre-line">{jargonPreview.rewritten}</p>
                </div>
              </motion.div>
            )}

            {activeTab === 'roast' && (
              <motion.div
                key="tab-roast"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING}
                className="glass-panel rounded-3xl p-6 sm:p-8"
              >
                <div className="text-center">
                  <h2 className="text-xl font-bold text-zinc-50 sm:text-2xl">
                    毒舌提示词诊断器（Prompt Roast）
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    粘贴一句你平时发给 AI 的话，3 秒测出它有多容易被 AI 敷衍
                  </p>
                </div>

                {/* Quick sample pills */}
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {ROAST_SAMPLES.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => handleRunRoast(sample)}
                      className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-zinc-400 transition hover:border-red-400/40 hover:text-zinc-200"
                    >
                      {sample.slice(0, 16)}…
                    </button>
                  ))}
                </div>

                {/* Input + Roast Trigger */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRunRoast();
                  }}
                  className="mt-4 flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    value={roastInput}
                    onChange={(e) => setRoastInput(e.target.value)}
                    placeholder="粘贴一句你平时发给 AI 的提示词..."
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-red-400/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-400"
                  >
                    <Flame className="h-4 w-4" />
                    <span>开始毒舌诊断</span>
                  </button>
                </form>

                {/* Diagnosis Report Card */}
                <div className="mt-6 grid gap-4 md:grid-cols-12">
                  {/* Left: Score & Roast */}
                  <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 md:col-span-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-red-300">
                        AI 敷衍风险指数
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-200">
                        {TRACK_NAMES[roastResult.track]}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-5xl font-black text-red-400">
                        {roastResult.riskScore}%
                      </span>
                      <span className="text-sm font-bold text-zinc-100">
                        {roastResult.verdictTitle}
                      </span>
                    </div>
                    <div className="mt-4 space-y-2 text-xs leading-relaxed text-red-100">
                      {roastResult.roastLines.map((line, idx) => (
                        <p key={idx}>• {line}</p>
                      ))}
                    </div>
                  </div>

                  {/* Right: Upgraded Delulu Prescription */}
                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-5 md:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-300">
                        ⚡ Delulu 处方（敷衍风险暴跌至 3%）
                      </span>
                      <button
                        type="button"
                        onClick={handleExportRoastPoster}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-400/15 px-3 py-1 text-[11px] font-semibold text-emerald-100 transition hover:bg-emerald-400/25"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>
                          {roastSaved ? '诊断书已保存 ✓' : '导出诊断书海报'}
                        </span>
                      </button>
                    </div>
                    <div className="mt-3 space-y-2 text-xs leading-relaxed text-zinc-100">
                      <p>
                        <span className="font-semibold text-amber-300">
                          【目标】
                        </span>
                        {roastResult.upgraded.summary.target}
                      </p>
                      <p>
                        <span className="font-semibold text-blue-300">
                          【底线】
                        </span>
                        {roastResult.upgraded.summary.guardrail}
                      </p>
                      <p>
                        <span className="font-semibold text-emerald-300">
                          【实证】
                        </span>
                        {roastResult.upgraded.summary.empirical}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};
