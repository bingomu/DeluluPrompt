'use client';

import React from 'react';
import type { CaseStory } from '@/data/libraryData';

interface CaseVisualStageProps {
  story: CaseStory;
}

/**
 * Large, high-impact Visual Before vs After Showcase Stage for /library Hero Carousel.
 * Makes the quality leap unmistakable in < 1 second without reading dense prose.
 */
export const CaseVisualStage: React.FC<CaseVisualStageProps> = React.memo(
  ({ story }) => {
    return (
      <div
        className="relative mt-5 grid overflow-hidden rounded-2xl border md:h-[248px] md:grid-cols-2"
        style={{ borderColor: 'var(--wr-border)' }}
      >
        {/* Center VS Medallion */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-10 hidden h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[11px] font-black shadow-lg md:flex"
          style={{
            background: 'var(--wr-tab-active-bg)',
            color: 'var(--wr-tab-active-fg)',
            borderColor: 'var(--wr-border-strong)',
          }}
        >
          VS
        </div>

        {/* LEFT: BEFORE (Mediocre AI Output) */}
        <div
          className="flex flex-col justify-between border-b p-5 md:border-r md:border-b-0"
          style={{
            borderColor: 'var(--wr-border)',
            background: 'var(--wr-surface-soft)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                background: 'var(--wr-hover-bg)',
                color: 'var(--wr-subtle)',
              }}
            >
              普通 AI 敷衍产出
            </span>
            <span
              className="font-mono text-xs line-through"
              style={{ color: 'var(--wr-subtle)' }}
            >
              {story.beforeStat ?? '一眼模板味'}
            </span>
          </div>

          {/* Visual Mockup per Category */}
          <div className="mt-4">
            {story.category === 'skill' ? (
              <div className="space-y-2 rounded-xl border border-dashed border-zinc-500/35 bg-zinc-500/10 p-3.5">
                <div className="text-[11px] font-medium" style={{ color: 'var(--wr-subtle)' }}>
                  普通对话临时叮嘱（无边界、易失忆）：
                </div>
                <p className="text-xs leading-relaxed italic" style={{ color: 'var(--wr-muted)' }}>
                  “以后记得帮我检查性能、对比度和代码规范哦……”
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-red-400">
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5">聊 3 轮就忘</span>
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5">日常对话频繁误触</span>
                </div>
              </div>
            ) : story.category === 'design' ? (
              <div className="rounded-xl border border-dashed border-zinc-500/40 bg-zinc-500/10 p-3.5 opacity-80">
                <div className="flex items-center justify-between border-b border-zinc-500/20 pb-2">
                  <div className="h-2 w-14 rounded bg-zinc-500/45" />
                  <div className="flex gap-1.5">
                    <div className="h-2 w-7 rounded bg-zinc-500/35" />
                    <div className="h-2 w-7 rounded bg-zinc-500/35" />
                    <div className="h-2 w-7 rounded bg-zinc-500/35" />
                  </div>
                </div>
                <div className="mt-3 space-y-1.5 text-center">
                  <div className="mx-auto h-3 w-3/4 rounded bg-zinc-500/40" />
                  <div className="mx-auto h-2 w-1/2 rounded bg-zinc-500/30" />
                  <div className="mt-2.5 flex justify-center gap-2 pt-1">
                    <div className="h-5 w-16 rounded bg-blue-500/45" />
                    <div className="h-5 w-16 rounded border border-zinc-500/40" />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  <div className="h-8 rounded bg-zinc-500/20" />
                  <div className="h-8 rounded bg-zinc-500/20" />
                  <div className="h-8 rounded bg-zinc-500/20" />
                </div>
              </div>
            ) : story.category === 'writing' ? (
              <div className="rounded-xl border border-dashed border-zinc-500/35 bg-zinc-500/10 p-3.5">
                <div className="text-[11px] font-medium" style={{ color: 'var(--wr-subtle)' }}>
                  普通 AI 吐出的废话笔记：
                </div>
                <p className="mt-1.5 text-xs leading-relaxed italic" style={{ color: 'var(--wr-muted)' }}>
                  “家人们谁懂啊！今天分享一个宝藏效率神器，打工人必备，真的绝绝子，快去试试吧…”
                </p>
                <div className="mt-3 flex items-center gap-3 font-mono text-[10px]" style={{ color: 'var(--wr-subtle)' }}>
                  <span>👁 曝光 186</span>
                  <span>♡ 点赞 3</span>
                  <span>★ 收藏 1.2%</span>
                </div>
              </div>
            ) : story.category === 'product' ? (
              <div className="space-y-2 rounded-xl border border-dashed border-zinc-500/35 bg-zinc-500/10 p-3.5">
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--wr-subtle)' }}>
                  <span>5 步强制注册引导漏斗</span>
                  <span className="font-mono font-bold text-red-400">激活 14%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-500/25">
                  <div className="h-full w-[14%] rounded-full bg-red-500/75" />
                </div>
                <div className="flex flex-wrap gap-1 pt-1 text-[10px]" style={{ color: 'var(--wr-subtle)' }}>
                  <span className="rounded bg-zinc-500/20 px-1.5 py-0.5">1. 注册</span>
                  <span>→</span>
                  <span className="rounded bg-zinc-500/20 px-1.5 py-0.5">2. 问卷</span>
                  <span>→</span>
                  <span className="rounded bg-zinc-500/20 px-1.5 py-0.5">3. 教程弹窗</span>
                  <span>→</span>
                  <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-400">86% 流失</span>
                </div>
              </div>
            ) : story.category === 'code' ? (
              <div className="space-y-2 rounded-xl border border-dashed border-zinc-500/35 bg-zinc-500/10 p-3.5">
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--wr-subtle)' }}>
                  <span>主线程每帧耗时（掉帧卡顿）</span>
                  <span className="font-mono font-bold text-red-400">38.0 ms</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-500/25">
                  <div className="h-full w-[92%] rounded-full bg-red-500/75" />
                </div>
                <p className="text-[11px]" style={{ color: 'var(--wr-muted)' }}>
                  AI 只敷衍建议“加 react-window + debounce 500ms”，根因未动。
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-500/35 bg-zinc-500/10 p-3.5">
                <div className="text-[11px]" style={{ color: 'var(--wr-subtle)' }}>
                  普通 Prompt 造出的复读机 Bot：
                </div>
                <p className="mt-1.5 text-xs leading-relaxed italic" style={{ color: 'var(--wr-muted)' }}>
                  “建议多做社交媒体矩阵、建立私域社群、推出积分签到与邀请有礼活动。”
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 text-[11px]" style={{ color: 'var(--wr-subtle)' }}>
            原始原话：“{story.rawPrompt}”
          </div>
        </div>

        {/* RIGHT: AFTER (Delulu 100x Result) */}
        <div
          className="flex flex-col justify-between p-5"
          style={{ background: 'var(--wr-surface-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-bold"
              style={{ color: 'var(--wr-accent)' }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: 'var(--wr-accent)' }}
              />
              <span>Delulu 许愿指令产出</span>
            </span>
          </div>

          {/* High-Craft Visual After Preview */}
          <div className="mt-4">
            {story.category === 'skill' ? (
              <div
                className="overflow-hidden rounded-xl border font-mono text-[11px]"
                style={{
                  borderColor: 'rgba(255, 255, 255, 0.14)',
                  background: '#121318',
                  color: '#e4e4e7',
                }}
              >
                <div
                  className="flex items-center justify-between border-b px-3 py-1.5 text-[10px]"
                  style={{
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    background: '#1a1c24',
                    color: '#fcd34d',
                  }}
                >
                  <span>SKILL.md · 标准技能包</span>
                  <span style={{ color: '#6ee7b7' }}>永久复用</span>
                </div>
                <div className="space-y-1 p-3 text-[10px]">
                  <div>
                    <span style={{ color: '#7dd3fc' }}>trigger:</span>{' '}
                    <span style={{ color: '#fde68a' }}>精准命中 + 排除非相关任务</span>
                  </div>
                  <div>
                    <span style={{ color: '#7dd3fc' }}>pipeline:</span>{' '}
                    <span style={{ color: '#6ee7b7' }}>① 诊断 → ② 修复 → ③ 门禁全绿</span>
                  </div>
                </div>
              </div>
            ) : story.category === 'design' ? (
              <div
                className="rounded-xl border p-3.5 shadow-md"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background:
                    'linear-gradient(135deg, rgba(251,191,36,0.14) 0%, rgba(16,185,129,0.09) 100%)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: 'var(--wr-accent)' }}
                    />
                    <div
                      className="h-2 w-16 rounded-full"
                      style={{ background: 'var(--wr-text)' }}
                    />
                  </div>
                  <div
                    className="rounded-full border px-2 py-0.5 text-[9px] font-bold"
                    style={{
                      borderColor: 'var(--wr-border-strong)',
                      background: 'var(--wr-surface-soft)',
                      color: 'var(--wr-accent)',
                    }}
                  >
                    WCAG AAA
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-2">
                  <div
                    className="col-span-3 rounded-lg border p-2"
                    style={{
                      borderColor: 'var(--wr-border-strong)',
                      background: 'var(--wr-surface)',
                    }}
                  >
                    <div
                      className="h-2 w-20 rounded"
                      style={{ background: 'var(--wr-text)' }}
                    />
                    <div
                      className="mt-1.5 h-1.5 w-24 rounded opacity-45"
                      style={{ background: 'var(--wr-text)' }}
                    />
                    <div
                      className="mt-2.5 h-4 w-14 rounded-full"
                      style={{ background: 'var(--wr-accent)' }}
                    />
                  </div>
                  <div
                    className="col-span-2 flex flex-col justify-between rounded-lg border p-2"
                    style={{
                      borderColor: 'var(--wr-border)',
                      background: 'var(--wr-surface)',
                    }}
                  >
                    <div className="font-mono text-sm font-black text-emerald-300">
                      +2.8×
                    </div>
                    <div className="text-[9px]" style={{ color: 'var(--wr-muted)' }}>
                      首屏停留时长
                    </div>
                  </div>
                </div>
              </div>
            ) : story.category === 'writing' ? (
              <div
                className="rounded-xl border p-3.5"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background: 'var(--wr-surface-soft)',
                }}
              >
                <div className="text-[11px] font-bold text-amber-300">
                  0.8 秒停滑爆款钩子（零 AI 味）：
                </div>
                <p
                  className="mt-1.5 text-xs font-semibold leading-relaxed"
                  style={{ color: 'var(--wr-text)' }}
                >
                  “把这 6 个字原话丢进去，AI 直接把我准备干 2 周的废方案当场撕了重做——附真实对比图。”
                </p>
                <div className="mt-3 flex items-center gap-3 font-mono text-[10px] font-bold text-emerald-300">
                  <span>👁 自然流 4.2 万</span>
                  <span>★ 收藏率 9.8%</span>
                  <span>💬 问链接 340+</span>
                </div>
              </div>
            ) : story.category === 'product' ? (
              <div
                className="space-y-2 rounded-xl border p-3.5"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background: 'var(--wr-surface-soft)',
                }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: 'var(--wr-text)' }} className="font-semibold">
                    干掉注册墙 · 3 秒首屏直接玩
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    激活 47% (+3.3×)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-500/20">
                  <div className="h-full w-[82%] rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px]" style={{ color: 'var(--wr-muted)' }}>
                  直接颠覆“先注册再用”前提，上线 7 天激活率翻 3 倍。
                </p>
              </div>
            ) : story.category === 'code' ? (
              <div
                className="space-y-2 rounded-xl border p-3.5"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background: 'var(--wr-surface-soft)',
                }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: 'var(--wr-text)' }} className="font-semibold">
                    零布局抖动 · 稳跑 120fps
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    3.2 ms (提速 11.8×)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-500/20">
                  <div className="h-full w-[11%] rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px]" style={{ color: 'var(--wr-muted)' }}>
                  附 200 条/秒高频插入压测反例 + performance.mark 实测脚本。
                </p>
              </div>
            ) : (
              <div
                className="rounded-xl border p-3.5"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background: 'var(--wr-surface-soft)',
                }}
              >
                <div className="text-[11px] font-bold text-emerald-300">
                  贴进 Claude / GPT 即刻生效的毒舌顾问：
                </div>
                <p
                  className="mt-1.5 text-xs font-semibold leading-relaxed"
                  style={{ color: 'var(--wr-text)' }}
                >
                  锁定 AARRR 最大漏水点 → 输出 2 个 K &gt; 1 自传播实验 + 7 天止损红线，当场毙掉无效活动。
                </p>
              </div>
            )}
          </div>

          <p
            className="mt-3 border-l-2 pl-2.5 text-xs leading-relaxed"
            style={{
              borderColor: 'var(--wr-border-strong)',
              color: 'var(--wr-muted)',
            }}
          >
            {story.userQuote}
          </p>
        </div>
      </div>
    );
  }
);
CaseVisualStage.displayName = 'CaseVisualStage';
