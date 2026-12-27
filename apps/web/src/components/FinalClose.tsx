'use client';

import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import { Flame, Lock, ShieldCheck, Sparkles, Zap } from 'lucide-react';

interface PlatformSpec {
  id: string;
  name: string;
  domain: string;
  accent: string;
  glow: string;
  samplePrompt: string;
  riskBefore: number;
  riskAfter: number;
  trackLabel: string;
}

const PLATFORMS: PlatformSpec[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    domain: 'chatgpt.com',
    accent: '#10A37F',
    glow: 'rgba(16, 163, 127, 0.22)',
    samplePrompt: '帮我优化一下这段 SQL 慢查询',
    riskBefore: 94,
    riskAfter: 3,
    trackLabel: '代码轨道 · 100×',
  },
  {
    id: 'claude',
    name: 'Claude',
    domain: 'claude.ai',
    accent: '#D97757',
    glow: 'rgba(217, 119, 87, 0.22)',
    samplePrompt: '网站和插件做好了，有什么疯狂的增长点子？',
    riskBefore: 91,
    riskAfter: 3,
    trackLabel: '产品轨道 · K 值裂变',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    domain: 'gemini.google.com',
    accent: '#60A5FA',
    glow: 'rgba(96, 165, 250, 0.22)',
    samplePrompt: '帮我把这份产品简历改得更有冲击力',
    riskBefore: 89,
    riskAfter: 2,
    trackLabel: '文案轨道 · STAR 量化',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    domain: 'chat.deepseek.com',
    accent: '#818CF8',
    glow: 'rgba(129, 140, 248, 0.24)',
    samplePrompt: '帮我排查这个高并发接口内存泄漏',
    riskBefore: 88,
    riskAfter: 3,
    trackLabel: '代码轨道 · 属性测试',
  },
  {
    id: 'kimi',
    name: 'Kimi',
    domain: 'kimi.moonshot.cn',
    accent: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.22)',
    samplePrompt: '帮我写一篇前 3 秒抓眼球的小红书爆款文案',
    riskBefore: 92,
    riskAfter: 3,
    trackLabel: '文案轨道 · 零 AI 味',
  },
  {
    id: 'doubao',
    name: '豆包',
    domain: 'doubao.com',
    accent: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.22)',
    samplePrompt: '纠结留大厂还是去创业，帮我做个理性决策',
    riskBefore: 86,
    riskAfter: 4,
    trackLabel: '通用轨道 · 决策矩阵',
  },
];

const SPRING = { type: 'spring' as const, stiffness: 400, damping: 30 };

interface FinalCloseProps {
  onInstallClick: () => void;
  onPricingClick?: () => void;
}

export const FinalClose: React.FC<FinalCloseProps> = ({
  onInstallClick,
  onPricingClick,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [injected, setInjected] = useState(false);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 24 });
  const springY = useSpring(y, { stiffness: 320, damping: 24 });

  const current = PLATFORMS[activeIdx];

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    x.set(dx * 0.16);
    y.set(dy * 0.16);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  const handleSelectPlatform = (idx: number) => {
    setActiveIdx(idx);
    setInjected(false);
  };

  return (
    <section className="relative flex min-h-screen flex-col justify-between overflow-hidden px-5 pt-24 pb-10">
      {/* Dynamic platform-tinted ambient horizon glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 mx-auto h-[420px] w-[760px] -translate-y-1/2 rounded-full blur-[120px] transition-colors duration-700"
        style={{ background: current.glow }}
      />

      {/* Main Finale Stage */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center text-center">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
          装在每一个 AI 输入框里的外挂引擎
        </h2>
        <p className="mt-3 max-w-xl text-sm text-zinc-400">
          点选下方任意平台，预览插件如何在你的输入框里把「敷衍风险」从 90%+ 一键压到 3%
        </p>

        {/* Interactive 6-Platform Dock */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          {PLATFORMS.map((p, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPlatform(idx)}
                className={`relative rounded-full border px-4 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-white/30 bg-white/10 text-white shadow-lg'
                    : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                }`}
              >
                <span
                  className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: p.accent }}
                />
                {p.name}
              </button>
            );
          })}
        </div>

        {/* Live Mini Browser Input Simulation */}
        <div className="mt-7 w-full max-w-2xl">
          <div className="glass-panel overflow-hidden rounded-2xl text-left shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
            {/* Fake browser bar */}
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-[11px] text-zinc-400">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="ml-2 font-mono text-zinc-300">
                  https://{current.domain}
                </span>
              </div>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: `${current.accent}22`,
                  color: current.accent,
                }}
              >
                {current.trackLabel}
              </span>
            </div>

            {/* Simulated AI chat input + live risk thermometer + trigger */}
            <div className="p-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${current.id}-${injected}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={SPRING}
                  className="min-h-[64px] text-sm leading-relaxed"
                >
                  {injected ? (
                    <div className="space-y-1.5 text-xs sm:text-sm">
                      <span className="mr-1.5 rounded bg-amber-400/15 px-1.5 py-0.5 font-semibold text-amber-300">
                        100× 目标
                      </span>
                      <span className="mr-1.5 rounded bg-blue-400/15 px-1.5 py-0.5 font-semibold text-blue-300">
                        不可逾越底线
                      </span>
                      <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 font-semibold text-emerald-300">
                        实证对比表
                      </span>
                      <p className="pt-1 text-zinc-200">
                        已按「{current.trackLabel}」重构「{current.samplePrompt}
                        」，AI 敷衍风险已锁死在 {current.riskAfter}%。
                      </p>
                    </div>
                  ) : (
                    <p className="text-zinc-300">“{current.samplePrompt}”</p>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Bottom bar inside simulated input */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                {/* Live Risk Thermometer */}
                <div
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    injected
                      ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300'
                      : 'border-red-500/40 bg-red-500/15 text-red-300'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>
                    AI 敷衍风险：
                    {injected ? current.riskAfter : current.riskBefore}%
                  </span>
                </div>

                {/* Clickable preview button */}
                <button
                  type="button"
                  onClick={() => setInjected((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>{injected ? '重置原话' : '点我试试注入妄想 ⌘K'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 3-Pillar Zero-Friction Trust Strip */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            &lt; 1ms 本地意图路由
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            本地优先，绝不窃取聊天记录
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
            永久免费额度 · 无需配置 API Key
          </span>
        </div>

        {/* Magnetic Ultimate CTA */}
        <div className="mt-9 flex justify-center">
          <motion.button
            ref={btnRef}
            type="button"
            style={{ x: springX, y: springY }}
            whileTap={{ scale: 0.96 }}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={onInstallClick}
            className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-9 py-4 text-base font-bold text-zinc-950 shadow-[0_0_60px_rgba(245,158,11,0.42)] transition hover:bg-amber-300"
          >
            <Zap className="h-4 w-4 fill-zinc-950 text-zinc-950" />
            <span>免费安装 DeluluPrompt 妄想提示</span>
          </motion.button>
        </div>

        <p className="mt-3.5 text-xs text-zinc-500">
          支持 Chrome / Edge / Arc 浏览器插件 + macOS / Windows 全局悬浮桌面端（⌥K 跨 Cursor / Claude / 微信通吃）
        </p>
      </div>

      {/* Persistent Brand & Creator Footer */}
      <footer className="mx-auto mt-16 w-full max-w-5xl border-t border-white/[0.08] pt-6">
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
            {onPricingClick && (
              <button
                type="button"
                onClick={onPricingClick}
                className="text-zinc-400 transition hover:text-amber-300"
              >
                升级 Pro / 找回 Key
              </button>
            )}
            <a
              href="/privacy"
              className="text-zinc-400 transition hover:text-zinc-100"
            >
              隐私政策
            </a>
            <a
              href="https://x.com/robinham"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="X (Twitter) @robinham"
              className="inline-flex items-center gap-1.5 text-zinc-400 transition hover:text-zinc-100"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-3.5 w-3.5 fill-current"
              >
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
              <span>@robinham</span>
            </a>

            <a
              href="https://github.com/bingomu"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub @bingomu"
              className="inline-flex items-center gap-1.5 text-zinc-400 transition hover:text-zinc-100"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4 fill-current"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
              <span>bingomu</span>
            </a>
          </div>
        </div>
      </footer>
    </section>
  );
};
