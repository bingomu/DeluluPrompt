'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  LIBRARY_CASES,
  LIBRARY_TEMPLATES,
  type LibraryCategory,
  type LibraryTemplate,
} from '@/data/libraryData';
import { Navbar } from '@/components/Navbar';
import { PricingModal } from '@/components/PricingModal';

const SPRING = { type: 'spring' as const, stiffness: 400, damping: 30 };

const CATEGORY_TABS: Array<{ id: LibraryCategory; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'code', label: '写代码' },
  { id: 'product', label: '做产品' },
  { id: 'writing', label: '写文案' },
  { id: 'bot', label: '造专家 Bot' },
];

function sendTelemetry(
  event: string,
  meta?: Record<string, string | number | boolean>
) {
  void fetch('/api/telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, tier: 'free', meta }),
  }).catch(() => undefined);
}

export default function LibraryPage() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [category, setCategory] = useState<LibraryCategory>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [installNotice, setInstallNotice] = useState(false);

  const searchTimerRef = useRef<number | null>(null);
  const activeCase = LIBRARY_CASES[caseIdx];

  useEffect(() => {
    sendTelemetry('library_visit');
  }, []);

  // Natural-language fuzzy match across title, oneLiner, rawSample, roles, industries
  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LIBRARY_TEMPLATES.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (!q) return true;
      const haystack = [
        tpl.title,
        tpl.oneLiner,
        tpl.rawSample,
        tpl.previewOutput,
        ...tpl.roles,
        ...tpl.industries,
      ]
        .join(' ')
        .toLowerCase();
      return q
        .split(/\s+/)
        .filter(Boolean)
        .every((token) => haystack.includes(token));
    });
  }, [category, query]);

  // Debounced search telemetry (600ms)
  useEffect(() => {
    if (!query.trim()) return;
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(() => {
      sendTelemetry('template_search', {
        queryLen: query.trim().length,
        hitCount: filteredTemplates.length,
        isZeroResult: filteredTemplates.length === 0,
      });
    }, 600);
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [query, filteredTemplates.length]);

  const handleCopyTemplate = async (tpl: LibraryTemplate) => {
    if (tpl.tier === 'pro') {
      sendTelemetry('library_paywall_open', {
        templateId: tpl.id,
        source: 'library_card',
      });
      setPricingOpen(true);
      return;
    }

    try {
      await navigator.clipboard.writeText(tpl.fullPrompt);
      setCopiedId(tpl.id);
      setInstallNotice(true);
      sendTelemetry('template_copy', {
        templateId: tpl.id,
        isPaid: false,
      });
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCaseToTemplate = (templateId: string, caseId: string) => {
    sendTelemetry('case_to_template_click', { caseId, templateId });
    setCategory('all');
    setQuery('');
    setHighlightedId(templateId);
    setExpandedId(templateId);
    const el = document.getElementById(`tpl-${templateId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => setHighlightedId(null), 2400);
  };

  return (
    <main className="min-h-screen bg-[#09090B] text-zinc-100">
      <Navbar onInstallClick={() => setPricingOpen(true)} />

      {/* SECTION 1: SINGLE-FRAME STORY CASE SHOWCASE (NO 9-GRID WALL!) */}
      <section className="spotlight-bg px-5 pt-28 pb-16">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight text-zinc-50 [text-wrap:balance] sm:text-5xl">
              真实战绩，不是演示稿。
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm text-zinc-400 [text-wrap:pretty] sm:text-base">
              每一条案例背后，都是一句可直接复制的许愿式提示词。
            </p>
          </div>

          {/* Single Focused Story Card */}
          <div className="mt-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeCase.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={SPRING}
                className="glass-panel rounded-3xl p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
                      {activeCase.roleTag}
                    </span>
                    <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                      {activeCase.metricBadge}
                    </span>
                  </div>

                  {/* Clean Horizontal Story Controls */}
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <button
                      type="button"
                      aria-label="上一个案例"
                      onClick={() =>
                        setCaseIdx(
                          (i) => (i - 1 + LIBRARY_CASES.length) % LIBRARY_CASES.length
                        )
                      }
                      className="rounded-full border border-white/10 p-1.5 hover:bg-white/10 hover:text-zinc-100"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-[11px]">
                      {caseIdx + 1} / {LIBRARY_CASES.length}
                    </span>
                    <button
                      type="button"
                      aria-label="下一个案例"
                      onClick={() =>
                        setCaseIdx((i) => (i + 1) % LIBRARY_CASES.length)
                      }
                      className="rounded-full border border-white/10 p-1.5 hover:bg-white/10 hover:text-zinc-100"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Story Body: Calm Obsidian Contrast — Data Leads, Zero Color Fatigue */}
                <div className="mt-6 grid gap-5 md:grid-cols-12">
                  <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-5 md:col-span-5">
                    <div className="text-[11px] font-medium text-zinc-500">
                      原始大白话
                    </div>
                    <p className="mt-2 text-sm text-zinc-300">
                      “{activeCase.rawPrompt}”
                    </p>
                    <div className="mt-5 text-[11px] font-medium text-zinc-500">
                      常规 AI 敷衍结果
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                      {activeCase.mundaneOutcome}
                    </p>
                  </div>

                  <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-5 md:col-span-7">
                    <div>
                      <div className="text-[11px] font-semibold text-amber-300/90">
                        注入的许愿式核心机制
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-zinc-100 sm:text-sm">
                        {activeCase.deluluHighlight}
                      </p>
                      <p className="mt-4 border-l-2 border-white/15 pl-3 text-xs leading-relaxed text-zinc-400">
                        {activeCase.userQuote}
                      </p>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          handleCaseToTemplate(
                            activeCase.templateId,
                            activeCase.id
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:bg-amber-400/15 hover:text-amber-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>查看同款模板</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* SECTION 2: ZERO-CLUTTER SEARCH-DRIVEN TEMPLATE LIBRARY */}
      <section className="px-5 pt-8 pb-24">
        <div className="mx-auto max-w-4xl">
          {/* Natural-Language Search Bar (Hides 4D Taxonomy Inside Search!) */}
          <div className="glass-panel flex items-center gap-3 rounded-2xl px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="用大白话搜你要干嘛（如：小红书、SQL 慢查询、前端、增长黑客、简历）"
              className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-xs text-zinc-400 hover:text-zinc-200"
              >
                清除
              </button>
            )}
          </div>

          {/* Single Row Minimal Scenario Tabs (Max 5, ZERO sidebars/trees) */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-white/25 bg-white/10 text-zinc-50'
                        : 'border-transparent bg-transparent text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-zinc-500">
              共 {filteredTemplates.length} 条精选模板 · 免费款免登录直接复制
            </span>
          </div>

          {/* Subtle Post-Copy Extension Conversion Banner */}
          <AnimatePresence>
            {installNotice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200"
              >
                <span>
                  ✅ 已复制到剪贴板！装上浏览器插件或桌面端，下次按 ⌥⇧Space 原地生成不用来网站翻找。
                </span>
                <Link
                  href="/"
                  className="font-semibold text-amber-300 underline"
                >
                  去安装
                </Link>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 2-Column Spacious Self-Explaining Template Cards */}
          {filteredTemplates.length === 0 ? (
            <div className="glass-panel mt-8 rounded-3xl p-8 text-center">
              <p className="text-sm text-zinc-300">
                词库里还没收录「{query}」的现成模板——直接用你的原话现场生成一条？
              </p>
              <Link
                href={`/?q=${encodeURIComponent(query)}`}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-6 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>立即去首屏现场生成</span>
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {filteredTemplates.map((tpl) => {
                const isPro = tpl.tier === 'pro';
                const isCopied = copiedId === tpl.id;
                const isExpanded = expandedId === tpl.id;
                const isHighlighted = highlightedId === tpl.id;
                const partialPreview = isPro
                  ? tpl.fullPrompt.slice(0, Math.floor(tpl.fullPrompt.length * 0.42)) +
                    '…'
                  : tpl.fullPrompt;

                return (
                  <div
                    key={tpl.id}
                    id={`tpl-${tpl.id}`}
                    className={`group glass-panel flex flex-col justify-between rounded-2xl p-5 transition duration-200 ${
                      isHighlighted
                        ? 'ring-2 ring-amber-400 shadow-[0_0_40px_rgba(245,158,11,0.22)]'
                        : 'hover:border-white/20 hover:bg-zinc-900/80'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-zinc-100 transition group-hover:text-white [text-wrap:balance]">
                          {tpl.title}
                        </h3>
                        {isPro && (
                          <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-amber-300/90 transition group-hover:border-amber-400/45 group-hover:bg-amber-400/10">
                            Pro
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                        {tpl.oneLiner}
                      </p>

                      {/* Clean Borderless Micro-Example — Fast Eye Scanning */}
                      <div className="mt-3.5 space-y-1 border-l-2 border-white/10 pl-3 text-[11px] transition group-hover:border-white/25">
                        <div className="text-zinc-500">原话：{tpl.rawSample}</div>
                        <div className="text-zinc-300">{tpl.previewOutput}</div>
                      </div>

                      {/* Progressive Disclosure Full/35% Prompt Preview */}
                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-3 overflow-hidden"
                          >
                            <div className="relative rounded-xl border border-white/10 bg-black/60 p-3 text-[11px] leading-relaxed text-zinc-200 whitespace-pre-line">
                              {partialPreview}
                              {isPro && (
                                <div className="mt-2 border-t border-white/10 pt-2 text-[10px] text-amber-300">
                                  已展示前 40% 核心结构 · 解锁 Pro / Geek 即可复制完整版
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Card Footer: Context Tags + Expand + Copy/Unlock */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                        <span>{tpl.roles[0]}</span>
                        <span>·</span>
                        <span>{tpl.copyCount.toLocaleString()} 次复制</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : tpl.id)
                          }
                          className="px-2 py-1 text-[11px] text-zinc-500 transition hover:text-zinc-200 group-hover:text-zinc-300"
                        >
                          {isExpanded ? '收起' : '预览'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyTemplate(tpl)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                            isCopied
                              ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                              : isPro
                                ? 'border-transparent bg-transparent text-zinc-500 group-hover:border-white/12 group-hover:bg-white/[0.04] group-hover:text-zinc-200 hover:!border-amber-400/50 hover:!bg-amber-400/15 hover:!text-amber-200'
                                : 'border-transparent bg-transparent text-zinc-500 group-hover:border-white/12 group-hover:bg-white/[0.05] group-hover:text-zinc-100 hover:!border-white/30 hover:!bg-white/15 hover:!text-white'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>已复制</span>
                            </>
                          ) : isPro ? (
                            <>
                              <Sparkles className="h-3 w-3" />
                              <span>解锁复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>复制</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Consistent Global Footer (Genzo + Dynamic Year + X + GitHub) */}
      <footer className="mx-auto max-w-5xl border-t border-white/[0.08] px-5 py-8">
        <div className="flex flex-col items-center justify-between gap-4 text-xs text-zinc-500 sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-300">
              DeluluPrompt 妄想提示
            </span>
            <span>·</span>
            <span suppressHydrationWarning>
              © {new Date().getFullYear()} Genzo. All rights reserved.
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-zinc-400 hover:text-zinc-100">
              返回首页
            </Link>
            <Link href="/privacy" className="text-zinc-400 hover:text-zinc-100">
              隐私政策
            </Link>
            <a
              href="https://x.com/robinham"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-zinc-100"
            >
              @robinham
            </a>
            <a
              href="https://github.com/bingomu"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-zinc-100"
            >
              bingomu
            </a>
          </div>
        </div>
      </footer>

      <PricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} />
    </main>
  );
}
