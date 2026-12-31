'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Package,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  LIBRARY_CASES,
  LIBRARY_TEMPLATES,
  isNewDrop,
  type LibraryCategory,
  type LibraryTemplate,
} from '@/data/libraryData';
import { LIBRARY_LAST_SEEN_KEY, Navbar } from '@/components/Navbar';
import { PricingModal } from '@/components/PricingModal';
import { QuestBar } from '@/components/QuestBar';
import { CaseVisualStage } from '@/components/CaseVisualStage';
import { TemplateVisualStage } from '@/components/TemplateVisualStage';
import { EphemeralStash } from '@/components/EphemeralStash';
import { stashPrompt } from '@/lib/ephemeralStash';
import {
  DEFAULT_WEB_LICENSE,
  loadWebLicense,
  subscribeWebLicense,
  type WebLicenseState,
} from '@/lib/webLicense';
import {
  REALM_STORAGE_KEY,
  WEB_REALMS,
  loadStoredRealm,
  type WebRealmId,
} from '@/lib/realm';
import {
  DEFAULT_QUEST_STATE,
  computeQuestProgress,
  loadQuestState,
  subscribeQuestState,
  updateQuestState,
  type OnboardingQuestState,
} from '@/lib/onboardingQuest';

const PAGE_SIZE = 8;

const CATEGORY_TABS: Array<{ id: LibraryCategory; label: string }> = [
  { id: 'all', label: '全部热门' },
  { id: 'skill', label: 'Agent Skill' },
  { id: 'design', label: '做设计 / UI' },
  { id: 'writing', label: '写文案 / 爆款' },
  { id: 'code', label: '写代码 / 提速' },
  { id: 'product', label: '做产品 / 方案' },
  { id: 'career', label: '职场 / 简历' },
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
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [category, setCategory] = useState<LibraryCategory>('all');
  const [onlyNewDrops, setOnlyNewDrops] = useState(false);
  const [onlyFree, setOnlyFree] = useState(false);
  const [sortBy, setSortBy] = useState<'hot' | 'newest'>('hot');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [realm, setRealm] = useState<WebRealmId>('cyber');
  const [quest, setQuest] = useState<OnboardingQuestState>(DEFAULT_QUEST_STATE);
  const [license, setLicense] = useState<WebLicenseState>(DEFAULT_WEB_LICENSE);

  const searchTimerRef = useRef<number | null>(null);
  const activeCase = LIBRARY_CASES[caseIdx];
  const isLightRealm = WEB_REALMS[realm].isLight;
  const { hasProTrial } = computeQuestProgress(quest);
  const isProUnlocked = license.active;

  const newDropCount = useMemo(
    () => LIBRARY_TEMPLATES.filter((t) => isNewDrop(t)).length,
    []
  );

  useEffect(() => {
    setRealm(loadStoredRealm());
    setQuest(loadQuestState());
    setLicense(loadWebLicense());
    try {
      window.localStorage.setItem(LIBRARY_LAST_SEEN_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    sendTelemetry('library_visit');
    const unsubQuest = subscribeQuestState(setQuest);
    const unsubLicense = subscribeWebLicense(setLicense);
    return () => {
      unsubQuest();
      unsubLicense();
    };
  }, []);

  // Auto-play Hero Visual Before/After Carousel every 5.5s (pauses on hover)
  useEffect(() => {
    if (carouselPaused) return;
    const timer = window.setInterval(() => {
      setCaseIdx((i) => (i + 1) % LIBRARY_CASES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  const handleRealmChange = (next: WebRealmId) => {
    setRealm(next);
    try {
      window.localStorage.setItem(REALM_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  // Natural-language fuzzy match + foolproof Free toggle + Hot/Newest sort
  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = LIBRARY_TEMPLATES.filter((tpl) => {
      if (onlyNewDrops && !isNewDrop(tpl)) return false;
      if (onlyFree && tpl.tier !== 'free') return false;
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

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') {
        const diff = (b.publishedAt || 0) - (a.publishedAt || 0);
        if (diff !== 0) return diff;
      }
      return b.copyCount - a.copyCount;
    });
  }, [category, onlyNewDrops, onlyFree, sortBy, query]);

  // Reset to page 1 whenever filters, search, or sort change
  useEffect(() => {
    setPage(1);
  }, [category, onlyNewDrops, onlyFree, sortBy, query]);

  const totalPages = Math.max(1, Math.ceil(filteredTemplates.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedTemplates = useMemo(
    () =>
      filteredTemplates.slice(
        (safePage - 1) * PAGE_SIZE,
        safePage * PAGE_SIZE
      ),
    [filteredTemplates, safePage]
  );

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    const gridEl = document.getElementById('library-grid-top');
    if (gridEl) {
      gridEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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

  const handleCopyTemplate = async (
    tpl: LibraryTemplate,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    const canUseTrial = tpl.tier === 'pro' && !isProUnlocked && hasProTrial;

    if (tpl.tier === 'pro' && !isProUnlocked && !canUseTrial) {
      sendTelemetry('library_paywall_open', {
        templateId: tpl.id,
        source: 'library_card',
      });
      setPricingOpen(true);
      return;
    }

    const rect = e?.currentTarget?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : undefined;

    try {
      await navigator.clipboard.writeText(tpl.fullPrompt);
      setCopiedId(tpl.id);
      stashPrompt({
        id: tpl.id,
        title: tpl.title,
        content: tpl.fullPrompt,
        origin,
      });
      setInstallNotice(
        canUseTrial
          ? `🎁 已消耗新手试炼 Pro 试抄券复制「${tpl.title}」！打开 ChatGPT / DeepSeek / 豆包粘贴，把【】里的字换成你的即可。`
          : `✅ 已复制「${tpl.title}」！直接打开 ChatGPT / DeepSeek / 豆包粘贴，把【】里的字换成你的就能出满血结果。`
      );
      updateQuestState((prev) => ({
        ...prev,
        step1Wish: true,
        step2Generate: true,
        step3Copy: true,
        proTrialUsed: canUseTrial ? true : prev.proTrialUsed,
        recentTemplateIds: [
          tpl.id,
          ...prev.recentTemplateIds.filter((id) => id !== tpl.id),
        ].slice(0, 3),
      }));
      sendTelemetry('template_copy', {
        templateId: tpl.id,
        isPaid: tpl.tier === 'pro',
        usedTrialPass: canUseTrial,
      });
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCaseToTemplate = (templateId: string, caseId: string) => {
    sendTelemetry('case_to_template_click', { caseId, templateId });
    setCategory('all');
    setOnlyNewDrops(false);
    setOnlyFree(false);
    setQuery('');
    const idx = LIBRARY_TEMPLATES.findIndex((t) => t.id === templateId);
    if (idx >= 0) {
      setPage(Math.floor(idx / PAGE_SIZE) + 1);
    }
    setHighlightedId(templateId);
    setExpandedId(templateId);
    window.setTimeout(() => {
      const el = document.getElementById(`tpl-${templateId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    window.setTimeout(() => setHighlightedId(null), 2400);
  };

  return (
    <>
      <main
        data-realm={realm}
        data-realm-light={isLightRealm ? 'true' : undefined}
        className="min-h-screen transition-colors duration-300"
        style={{ backgroundColor: 'var(--wr-bg)', color: 'var(--wr-text)' }}
      >
      <Navbar
        realm={realm}
        onRealmChange={handleRealmChange}
        onInstallClick={() => setPricingOpen(true)}
      />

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

          {/* Auto-Playing Visual Before/After Story Carousel (Pauses on Hover) */}
          <div
            className="mt-10"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
          >
            {/* Story Switcher Strip with Auto-Play Indicator */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {LIBRARY_CASES.map((c, idx) => {
                  const active = idx === caseIdx;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCaseIdx(idx)}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        active ? 'wr-tab-active' : 'wr-tab'
                      }`}
                    >
                      {c.shortLabel ?? c.roleTag}
                    </button>
                  );
                })}
              </div>
              <span
                className="text-[11px]"
                style={{ color: 'var(--wr-subtle)' }}
              >
                {carouselPaused ? '已暂停轮播（移开继续）' : '自动轮播中 · 悬停暂停'}
              </span>
            </div>

            <div
              key={activeCase.id}
              className="animate-tab-in glass-panel flex flex-col justify-between rounded-3xl p-6 sm:p-7 md:h-[416px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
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
                        (i) =>
                          (i - 1 + LIBRARY_CASES.length) % LIBRARY_CASES.length
                      )
                    }
                    className="wr-btn-ghost rounded-full border p-1.5"
                    style={{ borderColor: 'var(--wr-border)' }}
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
                    className="wr-btn-ghost rounded-full border p-1.5"
                    style={{ borderColor: 'var(--wr-border)' }}
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* High-Impact Visual Before vs After Stage */}
              <CaseVisualStage story={activeCase} />

              {/* Instant "I Want To Try This!" Action Bar — Single Locked Row on Desktop */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 md:flex-nowrap">
                <span
                  className="min-w-0 flex-1 truncate text-xs"
                  style={{ color: 'var(--wr-muted)' }}
                >
                  核心突破：{activeCase.deluluHighlight}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/?q=${encodeURIComponent(activeCase.rawPrompt)}`}
                    className="wr-btn-ghost inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium"
                    style={{ borderColor: 'var(--wr-border)' }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>带这句去现场试</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      handleCaseToTemplate(activeCase.templateId, activeCase.id)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition hover:opacity-90"
                    style={{
                      background: 'var(--wr-accent)',
                      color: 'var(--wr-accent-fg)',
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>拿同款指令马上用</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: ZERO-CLUTTER SEARCH-DRIVEN TEMPLATE LIBRARY */}
      <section className="px-5 pt-8 pb-24">
        <div className="mx-auto max-w-4xl">
          {/* Physical Grimoire + Digital Bundle Commercial Showcase (for Xiaohongshu / X gifting & bundle sales) */}
          <div className="glass-panel mb-8 rounded-3xl p-6 sm:p-7">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                  <BookOpen className="h-3 w-3" />
                  <span>数字典籍 × 实体印刷典藏册打包</span>
                </div>
                <h2 className="mt-2.5 text-lg font-bold tracking-tight text-zinc-50 sm:text-xl">
                  《DeluluPrompt 许愿典籍》成品咒语合集
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  专为不想自己折腾提示词的普通用户打造——按职业与高频场景精选拿来即用的成品指令。支持单独解锁数字全库，后续还将推出「实体特种纸印刷咒语手账 + 朱砂灵符书签 + 桌面端激活码」礼盒打包，适合自用与社交平台晒单送礼。
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    sendTelemetry('library_bundle_click', {
                      source: 'grimoire_banner',
                    });
                    setPricingOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-bold transition hover:opacity-90"
                  style={{
                    borderColor: 'var(--wr-secondary-border)',
                    background: 'var(--wr-secondary-bg)',
                    color: 'var(--wr-secondary-fg)',
                  }}
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>解锁数字全库 / 打包权益</span>
                </button>
              </div>
            </div>
          </div>

          {/* Natural-Language Search Bar + Integrated Foolproof Filter & Sort (Zero extra rows!) */}
          <div id="library-grid-top" className="scroll-mt-24 glass-panel flex flex-wrap items-center gap-2 rounded-2xl px-4 py-2.5 sm:flex-nowrap">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="用大白话搜你要干嘛（如：小红书、SQL、前端、简历、Skill）"
                className="w-full bg-transparent py-0.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="wr-btn-ghost shrink-0 px-2 py-0.5 text-xs"
                >
                  清除
                </button>
              )}
            </div>

            {/* Foolproof 2-Button Filter/Sort Dock (tucked inside search bar) */}
            <div
              className="flex shrink-0 items-center gap-1.5 border-t pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3"
              style={{ borderColor: 'var(--wr-border)' }}
            >
              <button
                type="button"
                onClick={() => setOnlyFree((v) => !v)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  onlyFree ? 'wr-tab-active' : 'wr-tab'
                }`}
              >
                只看免费
              </button>
              <button
                type="button"
                onClick={() =>
                  setSortBy((s) => (s === 'hot' ? 'newest' : 'hot'))
                }
                className="wr-tab rounded-full border px-3 py-1 text-xs font-medium"
                style={{ borderColor: 'var(--wr-border)' }}
                title="点击切换排序：最热门 / 最新上架"
              >
                {sortBy === 'hot' ? '排序：最热门' : '排序：最新上架'}
              </button>
            </div>
          </div>

          {/* Single Clean Row Scenario Tabs (Includes "今日上新" pill ONLY when new drops exist) */}
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {newDropCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOnlyNewDrops((v) => !v);
                  setCategory('all');
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  onlyNewDrops ? 'wr-tab-active' : 'wr-tab'
                }`}
                style={
                  !onlyNewDrops
                    ? {
                        borderColor: 'var(--wr-border-strong)',
                        color: 'var(--wr-accent)',
                      }
                    : undefined
                }
              >
                <Sparkles className="h-3 w-3" />
                <span>本期上新 · {newDropCount}</span>
              </button>
            )}
            {CATEGORY_TABS.map((tab) => {
              const active = !onlyNewDrops && category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setOnlyNewDrops(false);
                    setCategory(tab.id);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                    active ? 'wr-tab-active' : 'wr-tab'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Floating Non-Intrusive Gamified Quest Dock */}
          <QuestBar context="library" />

          {/* Subtle Post-Copy Paste Guide Banner */}
          <AnimatePresence>
            {installNotice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200"
              >
                <span>{installNotice}</span>
                <Link
                  href="/"
                  className="font-semibold text-amber-300 underline"
                >
                  装桌面端随时按 ⌥⇧Space →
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
              {paginatedTemplates.map((tpl) => {
                const isPro = tpl.tier === 'pro';
                const isLockedPro = isPro && !isProUnlocked;
                const isCopied = copiedId === tpl.id;
                const isExpanded = expandedId === tpl.id;
                const isHighlighted = highlightedId === tpl.id;
                const partialPreview = isLockedPro
                  ? tpl.fullPrompt.slice(0, Math.floor(tpl.fullPrompt.length * 0.42)) +
                    '…'
                  : tpl.fullPrompt;

                return (
                  <div
                    key={tpl.id}
                    id={`tpl-${tpl.id}`}
                    className={`group glass-panel wr-card-interactive flex flex-col justify-between rounded-2xl p-5 ${
                      isHighlighted
                        ? 'ring-2 ring-amber-400 shadow-[0_0_40px_rgba(245,158,11,0.22)]'
                        : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-zinc-100 transition group-hover:text-white [text-wrap:balance]">
                          {tpl.title}
                        </h3>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {isNewDrop(tpl) && (
                            <span
                              className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                borderColor: 'var(--wr-border-strong)',
                                background: 'var(--wr-surface-soft)',
                                color: 'var(--wr-accent)',
                              }}
                            >
                              上新
                            </span>
                          )}
                          {isPro && (
                            <span className="rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-amber-300/90 transition group-hover:border-amber-400/45 group-hover:bg-amber-400/10">
                              Pro
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                        {tpl.oneLiner}
                      </p>

                      {/* Artifact-Native Visual Preview (Every Category Looks Like Its Real Deliverable) */}
                      <div className="mt-3.5">
                        <TemplateVisualStage artifact={tpl.artifact} />
                      </div>

                      {tpl.trustAnchor && (
                        <div
                          className="mt-2.5 text-[10px] font-medium"
                          style={{ color: 'var(--wr-subtle)' }}
                        >
                          ✦ {tpl.trustAnchor}
                        </div>
                      )}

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
                              {isLockedPro && (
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
                          className="wr-btn-ghost px-2.5 py-1 text-[11px] font-medium"
                        >
                          {isExpanded ? '收起' : '预览'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => void handleCopyTemplate(tpl, e)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${
                            isCopied
                              ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                              : isLockedPro
                                ? 'wr-btn-pro'
                                : 'wr-btn-copy'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>已顺走</span>
                            </>
                          ) : isLockedPro ? (
                            <>
                              <Sparkles className="h-3 w-3" />
                              <span>
                                {hasProTrial ? '用试炼券免费试抄' : '解锁复制'}
                              </span>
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

          {/* Clean Pagination Bar (Only shown when > 1 page; 8 cards per page) */}
          {totalPages > 1 && (
            <nav
              aria-label="典籍分页"
              className="mt-10 flex items-center justify-center gap-1.5"
            >
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
                className="wr-tab inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
                style={{ borderColor: 'var(--wr-border)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>上一页</span>
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePageChange(p)}
                  aria-current={p === safePage ? 'page' : undefined}
                  className={`h-8 min-w-8 rounded-full px-2.5 font-mono text-xs font-semibold ${
                    p === safePage ? 'wr-tab-active' : 'wr-tab'
                  }`}
                >
                  {p}
                </button>
              ))}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
                className="wr-tab inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
                style={{ borderColor: 'var(--wr-border)' }}
              >
                <span>下一页</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </nav>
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
            <a
              href="https://www.kitseed.app"
              target="_blank"
              rel="noreferrer"
              className="text-zinc-400 hover:text-zinc-100"
            >
              KitSeed 主站 ↗
            </a>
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

      <EphemeralStash />
      </main>

      <PricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} />
    </>
  );
}
