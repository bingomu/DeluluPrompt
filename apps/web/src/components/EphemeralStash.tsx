'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  EyeOff,
  FolderArchive,
  Lock,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearStash,
  loadStashItems,
  removeStashItem,
  subscribeStash,
  type StashCatchDetail,
  type StashItem,
} from '@/lib/ephemeralStash';

const SIDE_KEY = 'delulu_stash_side_v1';
const HIDDEN_KEY = 'delulu_stash_hidden_v1';
const OPACITY_KEY = 'delulu_stash_opacity_v1';

export const STASH_TOGGLE_EVENT = 'delulu-stash-toggle';

/**
 * Right-Edge Private Document Pouch (「复制即暂存 · 私密文件袋」)
 * - Visible by default on the right edge like a quiet document pouch waiting to collect prompts.
 * - Can be hidden/closed anytime (summon back via Navbar icon or ⌥S / Alt+S).
 * - Adjustable opacity (35%–100%, persisted in sessionStorage); hovering temporarily restores clarity.
 * - Supports Left/Right edge flip (⇄) to dodge browser extension sidebars.
 * - Session-only (memory + sessionStorage), 0 uploads, 30m idle auto-purge.
 */
export const EphemeralStash: React.FC = React.memo(() => {
  const [items, setItems] = useState<StashItem[]>([]);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [side, setSide] = useState<'right' | 'left'>('right');
  const [opacity, setOpacity] = useState<number>(92); // 35..100
  const [showOpacityBar, setShowOpacityBar] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [purging, setPurging] = useState(false);
  const [recoiling, setRecoiling] = useState(false);
  const [whisper, setWhisper] = useState<string | null>(null);
  const [hideToast, setHideToast] = useState(false);
  const [evictNotice, setEvictNotice] = useState(false);
  const [recopiedId, setRecopiedId] = useState<string | null>(null);
  const [ariaAnnouncement, setAriaAnnouncement] = useState('');

  const particleRef = useRef<HTMLDivElement | null>(null);
  const slitRef = useRef<HTMLButtonElement | null>(null);
  const firstCopyBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const whisperTimerRef = useRef<number | null>(null);
  const recoilTimerRef = useRef<number | null>(null);
  const evictTimerRef = useRef<number | null>(null);
  const sideRef = useRef<'right' | 'left'>('right');

  useEffect(() => {
    sideRef.current = side;
  }, [side]);

  useEffect(() => {
    setItems(loadStashItems());
    try {
      const savedSide = window.sessionStorage.getItem(SIDE_KEY);
      if (savedSide === 'left' || savedSide === 'right') {
        setSide(savedSide);
        sideRef.current = savedSide;
      }
      if (window.sessionStorage.getItem(HIDDEN_KEY) === '1') {
        setHidden(true);
      }
      const savedOpacity = Number(window.sessionStorage.getItem(OPACITY_KEY));
      if (!Number.isNaN(savedOpacity) && savedOpacity >= 35 && savedOpacity <= 100) {
        setOpacity(savedOpacity);
      }
    } catch {
      // ignore
    }

    const onToggle = () => {
      setHidden(false);
      try {
        window.sessionStorage.removeItem(HIDDEN_KEY);
      } catch {
        // ignore
      }
      setOpen((v) => !v);
    };
    window.addEventListener(STASH_TOGGLE_EVENT, onToggle);

    const unsub = subscribeStash(
      (nextItems) => {
        setItems(nextItems);
      },
      (detail: StashCatchDetail) => {
        // Auto-reveal pouch if user actively copied a prompt while it was hidden
        setHidden(false);
        try {
          window.sessionStorage.removeItem(HIDDEN_KEY);
        } catch {
          // ignore
        }

        setAriaAnnouncement(
          `已复制「${detail.item.title}」，已收入私密文件袋，当前共 ${detail.count} 条。按 Alt+S 打开文件袋。`
        );

        setRecoiling(false);
        requestAnimationFrame(() => setRecoiling(true));
        if (recoilTimerRef.current) window.clearTimeout(recoilTimerRef.current);
        recoilTimerRef.current = window.setTimeout(() => setRecoiling(false), 210);

        setWhisper(`已收入文件袋 · ${detail.count}/5`);
        if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
        whisperTimerRef.current = window.setTimeout(() => setWhisper(null), 1650);

        if (detail.evicted) {
          setEvictNotice(true);
          if (evictTimerRef.current) window.clearTimeout(evictTimerRef.current);
          evictTimerRef.current = window.setTimeout(() => setEvictNotice(false), 2400);
        }

        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const p = particleRef.current;
        if (p && detail.origin && !reduced) {
          const isMobile = window.innerWidth < 768;
          const targetX = isMobile
            ? window.innerWidth / 2
            : sideRef.current === 'left'
              ? 22
              : window.innerWidth - 22;
          const targetY = isMobile ? window.innerHeight - 32 : window.innerHeight / 2;
          const dx = targetX - detail.origin.x;
          const dy = targetY - detail.origin.y;

          p.getAnimations().forEach((a) => a.cancel());
          p.style.left = `${detail.origin.x}px`;
          p.style.top = `${detail.origin.y}px`;
          p.style.opacity = '1';
          p.animate(
            [
              { transform: 'translate3d(-7px, -7px, 0) scale(1)', opacity: 0.95 },
              {
                transform: `translate3d(${dx * 0.6}px, ${dy * 0.45 - 24}px, 0) scale(0.85)`,
                opacity: 0.9,
              },
              {
                transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.35)`,
                opacity: 0,
              },
            ],
            {
              duration: 240,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'forwards',
            }
          );
        }
      }
    );

    return () => {
      window.removeEventListener(STASH_TOGGLE_EVENT, onToggle);
      unsub();
      if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
      if (recoilTimerRef.current) window.clearTimeout(recoilTimerRef.current);
      if (evictTimerRef.current) window.clearTimeout(evictTimerRef.current);
    };
  }, []);

  // Global keyboard shortcut: Alt+S / Option+S toggles drawer, Esc closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 's' || e.key === 'S' || e.code === 'KeyS')) {
        e.preventDefault();
        setHidden(false);
        try {
          window.sessionStorage.removeItem(HIDDEN_KEY);
        } catch {
          // ignore
        }
        setOpen((prev) => {
          if (!prev) {
            prevFocusRef.current = document.activeElement as HTMLElement | null;
            window.setTimeout(() => firstCopyBtnRef.current?.focus(), 40);
          } else {
            window.setTimeout(() => prevFocusRef.current?.focus(), 20);
          }
          return !prev;
        });
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
        window.setTimeout(() => prevFocusRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const toggleSide = () => {
    const next = side === 'right' ? 'left' : 'right';
    setSide(next);
    sideRef.current = next;
    try {
      window.sessionStorage.setItem(SIDE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleOpacityChange = (val: number) => {
    setOpacity(val);
    try {
      window.sessionStorage.setItem(OPACITY_KEY, String(val));
    } catch {
      // ignore
    }
  };

  const handleHidePouch = () => {
    setOpen(false);
    setHidden(true);
    setHideToast(true);
    window.setTimeout(() => setHideToast(false), 3800);
    try {
      window.sessionStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleRestorePouch = () => {
    setHidden(false);
    setHideToast(false);
    try {
      window.sessionStorage.removeItem(HIDDEN_KEY);
    } catch {
      // ignore
    }
  };

  const handleRecopy = async (item: StashItem) => {
    try {
      await navigator.clipboard.writeText(item.content);
      setRecopiedId(item.id);
      setAriaAnnouncement(`已再次复制「${item.title}」到剪贴板。`);
      window.setTimeout(() => setRecopiedId(null), 900);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePurgeAll = () => {
    setPurging(true);
    window.setTimeout(() => {
      clearStash();
      setPurging(false);
      setAriaAnnouncement('已清空文件袋中的所有暂存痕迹。');
    }, 180);
  };

  const count = items.length;
  const isWarm = count >= 3;
  const isFull = count >= 5;
  // When user hovers the pouch, smoothly lift to full opacity so text is always crisp
  const effectiveOpacity = hovered ? 1 : opacity / 100;

  return (
    <>
      {/* Accessible Live Region */}
      <div role="status" aria-live="polite" className="sr-only">
        {ariaAnnouncement}
      </div>

      {/* Single Reusable Fly-Particle */}
      <div
        ref={particleRef}
        aria-hidden="true"
        className="pointer-events-none fixed z-50 h-3.5 w-3.5 rounded-full opacity-0 shadow-lg"
        style={{
          background: 'var(--wr-accent)',
          boxShadow: '0 0 14px var(--wr-accent)',
        }}
      />

      {/* Brief Toast after hiding so users ALWAYS know where to summon it back */}
      {hidden && hideToast && (
        <div
          className="animate-tab-in fixed top-20 right-5 z-50 flex items-center gap-3 rounded-full border px-4 py-2 text-xs shadow-2xl"
          style={{
            borderColor: 'var(--wr-border-strong)',
            background: 'var(--wr-surface-elevated)',
            color: 'var(--wr-text)',
          }}
        >
          <span>文件袋已隐藏 · 点顶部文件袋图标或按 ⌥S 随时唤回</span>
          <button
            type="button"
            onClick={handleRestorePouch}
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{
              background: 'var(--wr-accent)',
              color: 'var(--wr-accent-fg)',
            }}
          >
            撤销
          </button>
        </div>
      )}

      {!hidden && (
        <>
          {/* DESKTOP: Default-Visible Right/Left Document Pouch Tab (等待收纳的文件袋) */}
          {!open && (
            <div
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              className={`fixed top-1/2 z-40 hidden -translate-y-1/2 items-center transition-opacity duration-150 md:flex ${
                side === 'left' ? 'left-0 flex-row-reverse' : 'right-0'
              }`}
              style={{ opacity: effectiveOpacity }}
            >
              {whisper && (
                <div
                  className={`animate-tab-in rounded-full border px-3 py-1 text-[11px] font-semibold shadow-lg ${
                    side === 'left' ? 'ml-2' : 'mr-2'
                  }`}
                  style={{
                    borderColor: 'var(--wr-border-strong)',
                    background: 'var(--wr-surface-elevated)',
                    color: 'var(--wr-text)',
                  }}
                >
                  {whisper}
                </div>
              )}

              <div className="group relative flex flex-col items-center">
                {/* Quick Close/Hide X on hover */}
                <button
                  type="button"
                  title="隐藏文件袋（随时可在顶部导航或按 ⌥S 唤回）"
                  aria-label="隐藏私密文件袋"
                  onClick={handleHidePouch}
                  className={`absolute -top-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border opacity-0 shadow transition-opacity group-hover:opacity-100 ${
                    side === 'left' ? '-right-2' : '-left-2'
                  }`}
                  style={{
                    borderColor: 'var(--wr-border-strong)',
                    background: 'var(--wr-surface-elevated)',
                    color: 'var(--wr-text)',
                  }}
                >
                  <X className="h-2.5 w-2.5" />
                </button>

                <button
                  ref={slitRef}
                  type="button"
                  aria-label={`打开私密文件袋（已收纳 ${count}/5 条，快捷键 Alt+S）`}
                  onClick={() => {
                    prevFocusRef.current = document.activeElement as HTMLElement | null;
                    setOpen(true);
                    window.setTimeout(() => firstCopyBtnRef.current?.focus(), 40);
                  }}
                  className={`flex w-10 flex-col items-center justify-center gap-1.5 border py-3.5 shadow-xl transition-colors duration-150 ${
                    side === 'left'
                      ? 'rounded-r-2xl border-l-0'
                      : 'rounded-l-2xl border-r-0'
                  } ${recoiling ? 'stash-slit-recoil' : ''}`}
                  style={{
                    borderColor: isWarm
                      ? 'var(--wr-border-strong)'
                      : 'var(--wr-border)',
                    background: 'var(--wr-surface-elevated)',
                    color: 'var(--wr-text)',
                  }}
                >
                  {/* Pouch Flap Detail */}
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-4 rounded-full opacity-50"
                    style={{ background: 'var(--wr-accent)' }}
                  />
                  <FolderArchive
                    className="h-4 w-4"
                    style={{
                      color:
                        count > 0 ? 'var(--wr-accent)' : 'var(--wr-muted)',
                    }}
                  />
                  <span
                    className="text-[10px] leading-tight font-semibold [writing-mode:vertical-rl]"
                    style={{ color: 'var(--wr-muted)' }}
                  >
                    文件袋
                  </span>
                  <span
                    className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold"
                    style={
                      isFull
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
                    {count}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* MOBILE (<md): Bottom Floating Pouch Pill (only shown if user has items or explicitly opened) */}
          {!open && count > 0 && (
            <div
              className="fixed inset-x-0 bottom-4 z-40 flex justify-center md:hidden"
              style={{ opacity: effectiveOpacity }}
            >
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold shadow-2xl"
                style={{
                  borderColor: 'var(--wr-border-strong)',
                  background: 'var(--wr-surface-elevated)',
                  color: 'var(--wr-text)',
                }}
              >
                <FolderArchive
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--wr-accent)' }}
                />
                <span>私密文件袋 · {count}/5</span>
              </button>
            </div>
          )}

          {/* OPEN STATE: Document Pouch Drawer */}
          {open && (
            <aside
              role="dialog"
              aria-label="私密文件袋临时收纳"
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              className={`stash-drawer-in fixed right-0 bottom-0 z-50 flex max-h-[54vh] w-full flex-col border-t shadow-2xl transition-opacity duration-150 md:top-1/2 md:bottom-auto md:max-h-[72vh] md:w-[300px] md:-translate-y-1/2 md:rounded-2xl md:border ${
                side === 'left'
                  ? 'md:right-auto md:left-3'
                  : 'md:right-3 md:left-auto'
              } ${purging ? 'stash-purging' : ''}`}
              style={{
                borderColor: 'var(--wr-border-strong)',
                background: 'var(--wr-surface-elevated)',
                color: 'var(--wr-text)',
                opacity: effectiveOpacity,
                contain: 'layout style paint',
              }}
            >
              {/* Drawer Header */}
              <div
                className="flex items-center justify-between border-b px-3.5 py-3"
                style={{ borderColor: 'var(--wr-border)' }}
              >
                <div className="flex items-center gap-1.5">
                  <FolderArchive
                    className="h-4 w-4"
                    style={{ color: 'var(--wr-accent)' }}
                  />
                  <span className="text-xs font-bold">
                    {isFull
                      ? '私密文件袋 · 满载 5/5'
                      : `私密文件袋 · ${count}/5`}
                  </span>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    title="调节透明度"
                    aria-label="调节文件袋透明度"
                    onClick={() => setShowOpacityBar((v) => !v)}
                    className="wr-btn-ghost p-1.5"
                    style={
                      showOpacityBar
                        ? { color: 'var(--wr-accent)' }
                        : undefined
                    }
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={
                      side === 'right'
                        ? '被插件侧边栏遮挡？切到左侧'
                        : '切回右侧边缘'
                    }
                    aria-label={
                      side === 'right' ? '切到左侧边缘' : '切回右侧边缘'
                    }
                    onClick={toggleSide}
                    className="wr-btn-ghost hidden p-1.5 md:inline-flex"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="隐藏文件袋（顶部导航或 ⌥S 可随时唤回）"
                    aria-label="隐藏文件袋"
                    onClick={handleHidePouch}
                    className="wr-btn-ghost p-1.5"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="收起文件袋"
                    onClick={() => {
                      setOpen(false);
                      window.setTimeout(() => prevFocusRef.current?.focus(), 20);
                    }}
                    className="wr-btn-ghost p-1.5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Opacity Control Bar */}
              {showOpacityBar && (
                <div
                  className="flex items-center gap-2.5 border-b px-4 py-2 text-[11px]"
                  style={{
                    borderColor: 'var(--wr-border)',
                    background: 'var(--wr-surface-soft)',
                  }}
                >
                  <span style={{ color: 'var(--wr-muted)' }}>透明度</span>
                  <input
                    type="range"
                    min={35}
                    max={100}
                    step={5}
                    value={opacity}
                    onChange={(e) => handleOpacityChange(Number(e.target.value))}
                    aria-label="文件袋透明度"
                    className="h-1.5 flex-1 cursor-pointer accent-amber-400"
                  />
                  <span
                    className="w-8 text-right font-mono font-semibold"
                    style={{ color: 'var(--wr-text)' }}
                  >
                    {opacity}%
                  </span>
                </div>
              )}

              {evictNotice && (
                <div
                  className="border-b px-4 py-1.5 text-[10px] font-medium"
                  style={{
                    borderColor: 'var(--wr-border)',
                    background: 'var(--wr-surface-soft)',
                    color: 'var(--wr-muted)',
                  }}
                >
                  文件袋已满（5/5），已自动替换最早一条
                </div>
              )}

              {/* Pouch Content: Empty Waiting State OR Stashed Items */}
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                {count === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center"
                    style={{
                      borderColor: 'var(--wr-border)',
                      background: 'var(--wr-surface-soft)',
                    }}
                  >
                    <FolderArchive
                      className="h-7 w-7 opacity-60"
                      style={{ color: 'var(--wr-accent)' }}
                    />
                    <p
                      className="mt-2.5 text-xs font-semibold"
                      style={{ color: 'var(--wr-text)' }}
                    >
                      文件袋空着，等你收纳
                    </p>
                    <p
                      className="mt-1 text-[11px] leading-relaxed"
                      style={{ color: 'var(--wr-muted)' }}
                    >
                      在页面点任意「复制」，提示词会自动滑进这里，方便你顺手带走。
                    </p>
                  </div>
                ) : (
                  items.map((item, idx) => {
                    const isRecopied = recopiedId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="group rounded-xl border p-2.5 transition-colors"
                        style={{
                          borderColor: 'var(--wr-border)',
                          background: 'var(--wr-surface)',
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold">
                              {item.title}
                            </div>
                            <p
                              className="mt-0.5 truncate text-[10px]"
                              style={{ color: 'var(--wr-subtle)' }}
                            >
                              {item.content.replace(/\s+/g, ' ').slice(0, 32)}…
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`移出「${item.title}」`}
                            onClick={() => removeStashItem(item.id)}
                            className="wr-btn-ghost p-1 opacity-70 hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="mt-2 flex items-center justify-end">
                          <button
                            ref={idx === 0 ? firstCopyBtnRef : undefined}
                            type="button"
                            onClick={() => void handleRecopy(item)}
                            className="wr-btn-copy inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                            style={
                              isRecopied
                                ? {
                                    background: 'var(--wr-accent)',
                                    color: 'var(--wr-accent-fg)',
                                    borderColor: 'var(--wr-accent)',
                                  }
                                : undefined
                            }
                          >
                            {isRecopied ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>已拿走</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>再抄</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer: Privacy Boundary + Clear All */}
              <div
                className="flex items-center justify-between border-t px-3.5 py-2 text-[10px]"
                style={{
                  borderColor: 'var(--wr-border)',
                  color: 'var(--wr-subtle)',
                }}
              >
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-2.5 w-2.5" />
                  <span>仅本页 · 关页即毁</span>
                </span>
                {count > 0 ? (
                  <button
                    type="button"
                    onClick={handlePurgeAll}
                    className="wr-btn-ghost inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                    <span>清空痕迹</span>
                  </button>
                ) : (
                  <kbd className="font-mono opacity-80">⌥S</kbd>
                )}
              </div>
            </aside>
          )}
        </>
      )}
    </>
  );
});
EphemeralStash.displayName = 'EphemeralStash';
