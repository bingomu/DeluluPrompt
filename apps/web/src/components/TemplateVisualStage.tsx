'use client';

import React from 'react';
import { FileCode2, MessageSquare, Sparkles, Terminal } from 'lucide-react';
import type { TemplateArtifact } from '@/data/libraryData';

interface TemplateVisualStageProps {
  artifact: TemplateArtifact;
}

/**
 * Artifact-Native Visual Preview Renderer for /library cards.
 * Every category renders like the REAL deliverable the prompt produces
 * (IDE SKILL.md / Design Artboard / Social Copy Excerpt / Terminal Diff /
 * Bot Chat Exchange / Executive Metric Pivot) — zero repetitive "VS" stamps.
 */
export const TemplateVisualStage: React.FC<TemplateVisualStageProps> =
  React.memo(({ artifact }) => {
    // 1. AGENT SKILL -> Real SKILL.md Frontmatter & Pipeline Card (self-contained dark surface)
    if (artifact.kind === 'skill-md') {
      return (
        <div
          className="overflow-hidden rounded-xl border font-mono text-[11px]"
          style={{
            borderColor: 'rgba(255, 255, 255, 0.12)',
            background: '#121318',
            color: '#e4e4e7',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3 py-1.5 text-[10px]"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.08)',
              background: '#1a1c24',
              color: '#a1a1aa',
            }}
          >
            <span
              className="inline-flex items-center gap-1.5 font-semibold"
              style={{ color: '#fcd34d' }}
            >
              <FileCode2 className="h-3 w-3" />
              <span>{artifact.filename}</span>
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
              style={{
                background: 'rgba(16, 185, 129, 0.18)',
                color: '#6ee7b7',
              }}
            >
              {artifact.badge}
            </span>
          </div>
          <div className="space-y-1 p-3 leading-relaxed">
            <div style={{ color: '#71717a' }}>---</div>
            <div>
              <span style={{ color: '#7dd3fc' }}>trigger:</span>{' '}
              <span style={{ color: '#fde68a' }}>{artifact.triggerLine}</span>
            </div>
            <div>
              <span style={{ color: '#7dd3fc' }}>guardrail:</span>{' '}
              <span style={{ color: '#6ee7b7' }}>{artifact.guardrailLine}</span>
            </div>
            <div style={{ color: '#71717a' }}>---</div>
            <div className="flex flex-wrap gap-1.5 pt-1 font-sans text-[10px]">
              {artifact.steps.map((s) => (
                <span
                  key={s}
                  className="rounded-md border px-2 py-0.5"
                  style={{
                    borderColor: 'rgba(255, 255, 255, 0.12)',
                    background: '#1e2029',
                    color: '#f4f4f5',
                  }}
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 2. DESIGN / UI -> Miniature Editorial Artboard + Color Swatches
    if (artifact.kind === 'design-artboard') {
      return (
        <div
          className="overflow-hidden rounded-xl border p-3.5"
          style={{
            borderColor: 'var(--wr-border)',
            background:
              'linear-gradient(135deg, var(--wr-surface-elevated) 0%, var(--wr-surface-soft) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {artifact.swatches.map((hex) => (
                <span
                  key={hex}
                  className="h-3.5 w-3.5 rounded-full border border-black/15 shadow-sm"
                  style={{ backgroundColor: hex }}
                />
              ))}
              <span
                className="ml-1 font-mono text-[10px]"
                style={{ color: 'var(--wr-subtle)' }}
              >
                {artifact.styleTag}
              </span>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {artifact.metric}
            </span>
          </div>

          {/* Miniature Bento Layout Canvas */}
          <div className="mt-3 grid grid-cols-12 gap-2">
            <div
              className="col-span-7 flex flex-col justify-between rounded-lg border p-2.5"
              style={{
                borderColor: 'var(--wr-border-strong)',
                background: 'var(--wr-surface-elevated)',
              }}
            >
              <div
                className="text-xs font-bold leading-snug"
                style={{ color: 'var(--wr-text)' }}
              >
                {artifact.canvasHeadline}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <span
                  className="rounded-full px-2 py-0.5 text-[9px] font-bold"
                  style={{
                    background: 'var(--wr-accent)',
                    color: 'var(--wr-accent-fg)',
                  }}
                >
                  {artifact.canvasCta}
                </span>
                <span
                  className="text-[9px]"
                  style={{ color: 'var(--wr-subtle)' }}
                >
                  WCAG AAA
                </span>
              </div>
            </div>
            <div
              className="col-span-5 flex flex-col justify-between rounded-lg border p-2.5"
              style={{
                borderColor: 'var(--wr-border)',
                background: 'var(--wr-surface)',
              }}
            >
              <div className="flex items-center gap-1">
                <Sparkles
                  className="h-3 w-3"
                  style={{ color: 'var(--wr-accent)' }}
                />
                <span
                  className="text-[9px] font-semibold"
                  style={{ color: 'var(--wr-muted)' }}
                >
                  核心交付
                </span>
              </div>
              <div
                className="mt-1.5 text-[10px] leading-snug font-medium"
                style={{ color: 'var(--wr-text)' }}
              >
                {artifact.deliverable}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 3. COPYWRITING / SOCIAL -> Real Viral Hook Excerpt Card
    if (artifact.kind === 'copy-note') {
      return (
        <div
          className="rounded-xl border p-3.5"
          style={{
            borderColor: 'var(--wr-border)',
            background: 'var(--wr-surface-elevated)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span
              className="rounded-full px-2 py-0.5 font-semibold"
              style={{
                background: 'var(--wr-surface-soft)',
                color: 'var(--wr-muted)',
              }}
            >
              {artifact.channelTag}
            </span>
            <span className="font-mono font-bold text-emerald-300">
              {artifact.engagement}
            </span>
          </div>
          <blockquote
            className="mt-2.5 border-l-2 pl-3 text-xs leading-relaxed font-semibold"
            style={{
              borderColor: 'var(--wr-accent)',
              color: 'var(--wr-text)',
            }}
          >
            “{artifact.hookExcerpt}”
          </blockquote>
          <div
            className="mt-2.5 flex flex-wrap gap-1.5 text-[10px]"
            style={{ color: 'var(--wr-subtle)' }}
          >
            {artifact.tags.map((t) => (
              <span key={t}>#{t}</span>
            ))}
          </div>
        </div>
      );
    }

    // 4. CODE / SQL / PERFORMANCE -> Real Dark Terminal Benchmark Diff (self-contained dark surface)
    if (artifact.kind === 'terminal-diff') {
      return (
        <div
          className="overflow-hidden rounded-xl border font-mono text-[11px]"
          style={{
            borderColor: 'rgba(255, 255, 255, 0.12)',
            background: '#0d0f14',
            color: '#e4e4e7',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3 py-1.5 text-[10px]"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.08)',
              background: '#161922',
              color: '#a1a1aa',
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="h-3 w-3" style={{ color: '#6ee7b7' }} />
              <span style={{ color: '#d4d4d8' }}>{artifact.command}</span>
            </span>
            <span className="font-bold" style={{ color: '#6ee7b7' }}>
              {artifact.speedup}
            </span>
          </div>
          <div className="space-y-1.5 p-3 text-[11px] leading-relaxed">
            <div
              className="rounded px-2.5 py-1.5 font-medium"
              style={{
                background: 'rgba(239, 68, 68, 0.16)',
                color: '#fca5a5',
              }}
            >
              - {artifact.beforeLine}
            </div>
            <div
              className="rounded px-2.5 py-1.5 font-medium"
              style={{
                background: 'rgba(16, 185, 129, 0.16)',
                color: '#6ee7b7',
              }}
            >
              + {artifact.afterLine}
            </div>
          </div>
        </div>
      );
    }

    // 5. EXPERT BOT -> Real 1-Turn Sharp Chat Exchange
    if (artifact.kind === 'bot-chat') {
      return (
        <div
          className="space-y-2 rounded-xl border p-3"
          style={{
            borderColor: 'var(--wr-border)',
            background: 'var(--wr-surface-soft)',
          }}
        >
          <div className="flex justify-end">
            <div
              className="max-w-[85%] rounded-2xl rounded-br-sm px-3 py-1.5 text-[11px]"
              style={{
                background: 'var(--wr-hover-bg)',
                color: 'var(--wr-muted)',
              }}
            >
              我：{artifact.userAsk}
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span
              className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
              style={{
                background: 'var(--wr-accent)',
                color: 'var(--wr-accent-fg)',
              }}
            >
              <MessageSquare className="h-2.5 w-2.5" />
            </span>
            <div
              className="rounded-2xl rounded-tl-sm border px-3 py-2 text-[11px] leading-relaxed font-medium"
              style={{
                borderColor: 'var(--wr-border-strong)',
                background: 'var(--wr-surface-elevated)',
                color: 'var(--wr-text)',
              }}
            >
              <span
                className="mr-1 font-bold"
                style={{ color: 'var(--wr-accent)' }}
              >
                {artifact.botName}：
              </span>
              {artifact.botReply}
            </div>
          </div>
        </div>
      );
    }

    // 6. PRODUCT / CAREER / STRATEGY -> Giant Metric Leap + Counter-Intuitive Pivot
    return (
      <div
        className="grid grid-cols-12 items-center gap-3 rounded-xl border p-3.5"
        style={{
          borderColor: 'var(--wr-border)',
          background: 'var(--wr-surface-elevated)',
        }}
      >
        <div
          className="col-span-5 border-r pr-3"
          style={{ borderColor: 'var(--wr-border)' }}
        >
          <div
            className="text-[10px] font-medium"
            style={{ color: 'var(--wr-subtle)' }}
          >
            {artifact.metricLabel}
          </div>
          <div
            className="mt-1 font-mono text-lg font-black tracking-tight"
            style={{ color: 'var(--wr-accent)' }}
          >
            {artifact.heroMetric}
          </div>
          <div className="mt-0.5 text-[10px] font-semibold text-emerald-300">
            {artifact.deltaBadge}
          </div>
        </div>
        <div className="col-span-7">
          <div
            className="text-[10px] font-semibold"
            style={{ color: 'var(--wr-subtle)' }}
          >
            破局关键点
          </div>
          <p
            className="mt-1 text-xs leading-relaxed font-semibold"
            style={{ color: 'var(--wr-text)' }}
          >
            {artifact.pivotLine}
          </p>
        </div>
      </div>
    );
  });
TemplateVisualStage.displayName = 'TemplateVisualStage';
