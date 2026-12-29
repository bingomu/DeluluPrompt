'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronUp, Gift, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_QUEST_STATE,
  computeQuestProgress,
  loadQuestState,
  subscribeQuestState,
  updateQuestState,
  type OnboardingQuestState,
} from '@/lib/onboardingQuest';

interface QuestBarProps {
  context?: 'hero' | 'library';
  onJumpToStep?: (step: 1 | 2) => void;
}

/**
 * Non-intrusive floating bottom-right Gamified Onboarding Dock.
 * Takes 0px of the core Hero/Library viewport and completely vanishes
 * once completed & reward claimed (or dismissed by the user).
 */
export const QuestBar: React.FC<QuestBarProps> = React.memo(
  ({ context = 'hero', onJumpToStep }) => {
    const [quest, setQuest] = useState<OnboardingQuestState>(DEFAULT_QUEST_STATE);
    const [mounted, setMounted] = useState(false);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
      setQuest(loadQuestState());
      setMounted(true);
      return subscribeQuestState(setQuest);
    }, []);

    if (!mounted) return null;

    const { xp, completedCount, allDone, hasProTrial, rankTitle } =
      computeQuestProgress(quest);

    // Completely vanish after user dismisses OR after completing quest & using the Pro trial pass
    if (quest.dismissed || (allDone && !hasProTrial)) {
      return null;
    }

    const steps = [
      {
        num: 1 as const,
        done: quest.step1Wish,
        label: '选灵感或写愿望',
        xp: '+10',
        clickable: context === 'hero' && !quest.step1Wish,
      },
      {
        num: 2 as const,
        done: quest.step2Generate,
        label: '按「一键许愿」破界',
        xp: '+30',
        clickable: context === 'hero' && !quest.step2Generate,
      },
      {
        num: 3 as const,
        done: quest.step3Copy,
        label: '复制终稿或抄 1 条典籍',
        xp: '+60',
        clickable: false,
      },
    ];

    return (
      <div className="fixed right-5 bottom-5 z-40 flex flex-col items-end gap-2">
        {/* Expandable Floating Quest Card (never pushes or crowds core layout) */}
        {expanded && !allDone && (
          <div
            className="animate-tab-in w-72 rounded-2xl border p-4 text-left shadow-2xl"
            style={{
              borderColor: 'var(--wr-border-strong)',
              background: 'var(--wr-surface-elevated)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{
                  background: 'var(--wr-accent)',
                  color: 'var(--wr-accent-fg)',
                }}
              >
                <Sparkles className="h-3 w-3" />
                <span>{rankTitle}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className="font-mono text-[10px] font-semibold"
                  style={{ color: 'var(--wr-muted)' }}
                >
                  {xp}/100 灵力
                </span>
                <button
                  type="button"
                  aria-label="收起"
                  onClick={() => setExpanded(false)}
                  className="wr-btn-ghost p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p
              className="mt-2 text-[11px] leading-relaxed"
              style={{ color: 'var(--wr-muted)' }}
            >
              30 秒集满 100 灵力，即送{' '}
              <strong style={{ color: 'var(--wr-text)' }}>
                1 次 Pro 典籍免费试抄券
              </strong>
            </p>

            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--wr-hover-bg)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${xp}%`, background: 'var(--wr-accent)' }}
              />
            </div>

            <div className="mt-3 space-y-1.5">
              {steps.map((s) => (
                <button
                  key={s.num}
                  type="button"
                  disabled={!s.clickable}
                  onClick={() => {
                    if (s.clickable && s.num !== 3) {
                      onJumpToStep?.(s.num);
                      setExpanded(false);
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-[11px] font-medium transition-colors disabled:cursor-default"
                  style={{
                    borderColor: s.done
                      ? 'var(--wr-border-strong)'
                      : 'var(--wr-border)',
                    background: s.done
                      ? 'var(--wr-surface-soft)'
                      : 'var(--wr-surface)',
                    color: s.done ? 'var(--wr-text)' : 'var(--wr-muted)',
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold"
                      style={
                        s.done
                          ? {
                              background: 'var(--wr-accent)',
                              color: 'var(--wr-accent-fg)',
                            }
                          : {
                              background: 'var(--wr-hover-bg)',
                              color: 'var(--wr-text)',
                            }
                      }
                    >
                      {s.done ? <Check className="h-2.5 w-2.5" /> : s.num}
                    </span>
                    <span className={s.done ? 'line-through opacity-75' : ''}>
                      {s.label}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] opacity-75">
                    {s.xp}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() =>
                  updateQuestState((prev) => ({ ...prev, dismissed: true }))
                }
                className="wr-btn-ghost px-2 py-0.5 text-[10px]"
              >
                不再显示
              </button>
            </div>
          </div>
        )}

        {/* Compact Floating Corner Pill */}
        {hasProTrial ? (
          <div
            className="flex items-center gap-1.5 rounded-full border p-1 pl-3 shadow-xl"
            style={{
              borderColor: 'var(--wr-border-strong)',
              background: 'var(--wr-surface-elevated)',
            }}
          >
            {context === 'hero' ? (
              <Link
                href="/library"
                className="inline-flex items-center gap-1.5 text-xs font-bold"
                style={{ color: 'var(--wr-text)' }}
              >
                <Gift
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--wr-accent)' }}
                />
                <span>已获 1 张 Pro 试抄券 · 去典籍库用 →</span>
              </Link>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 text-xs font-bold"
                style={{ color: 'var(--wr-text)' }}
              >
                <Gift
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--wr-accent)' }}
                />
                <span>试炼通关 · 可免费试抄 1 条 Pro 模板</span>
              </span>
            )}
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() =>
                updateQuestState((prev) => ({ ...prev, dismissed: true }))
              }
              className="wr-btn-ghost rounded-full p-1"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div
            className="flex items-center gap-1 rounded-full border p-1 shadow-xl"
            style={{
              borderColor: 'var(--wr-border-strong)',
              background: 'var(--wr-surface-elevated)',
            }}
          >
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors"
              style={{ color: 'var(--wr-text)' }}
            >
              <Sparkles
                className="h-3.5 w-3.5"
                style={{ color: 'var(--wr-accent)' }}
              />
              <span>新手试炼 {completedCount}/3</span>
              <span
                className="rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background: 'var(--wr-surface-soft)',
                  color: 'var(--wr-accent)',
                }}
              >
                送 Pro 券
              </span>
              <ChevronUp
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  expanded ? 'rotate-180' : ''
                }`}
                style={{ color: 'var(--wr-muted)' }}
              />
            </button>
            <button
              type="button"
              aria-label="关闭新手试炼"
              onClick={() =>
                updateQuestState((prev) => ({ ...prev, dismissed: true }))
              }
              className="wr-btn-ghost rounded-full p-1"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
    );
  }
);
QuestBar.displayName = 'QuestBar';
