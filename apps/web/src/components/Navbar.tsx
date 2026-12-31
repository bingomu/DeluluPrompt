'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  FolderArchive,
  Palette,
  Sparkles,
} from 'lucide-react';
import { playDeluluSound } from '@deluluprompt/core';
import {
  WEB_REALMS,
  WEB_REALM_ORDER,
  type WebRealmId,
} from '@/lib/realm';
import { loadStashItems, subscribeStash } from '@/lib/ephemeralStash';
import { STASH_TOGGLE_EVENT } from '@/components/EphemeralStash';
import { LIBRARY_TEMPLATES, isNewDrop } from '@/data/libraryData';

export const LIBRARY_LAST_SEEN_KEY = 'delulu_library_last_seen_v1';

interface NavbarProps {
  realm?: WebRealmId;
  onRealmChange?: (next: WebRealmId) => void;
  onInstallClick: () => void;
}

export const Navbar: React.FC<NavbarProps> = React.memo(({
  realm = 'cyber',
  onRealmChange,
  onInstallClick,
}) => {
  const isTalisman = realm === 'talisman';
  const isWishWall = realm === 'wishwall';
  const [realmMenuOpen, setRealmMenuOpen] = useState(false);
  const [stashCount, setStashCount] = useState(0);
  const [unseenDrops, setUnseenDrops] = useState(0);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setStashCount(loadStashItems().length);
    try {
      const lastSeen = Number(window.localStorage.getItem(LIBRARY_LAST_SEEN_KEY) || '0');
      const count = LIBRARY_TEMPLATES.filter(
        (t) => isNewDrop(t) && (t.publishedAt || 0) > lastSeen
      ).length;
      setUnseenDrops(count);
    } catch {
      // ignore
    }
    return subscribeStash((items) => setStashCount(items.length));
  }, []);

  useEffect(() => {
    if (!realmMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setRealmMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRealmMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [realmMenuOpen]);

  return (
    <header
      className="fixed inset-x-0 top-0 z-50 border-b backdrop-blur-md transition-colors duration-200"
      style={{
        background: 'var(--wr-nav, rgba(9, 9, 11, 0.78))',
        borderColor: 'var(--wr-border, rgba(255,255,255,0.08))',
      }}
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight"
          style={{ color: 'var(--wr-text, #f4f4f5)' }}
        >
          {isTalisman ? (
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#C73322] bg-[#C73322]/10 font-talisman text-xs font-bold text-[#B52516]">
              妄
            </span>
          ) : (
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
              style={{
                borderColor: 'var(--wr-border-strong, rgba(251,191,36,0.35))',
                background: 'var(--wr-surface-soft, rgba(251,191,36,0.12))',
                color: 'var(--wr-accent, #fbbf24)',
              }}
            >
              <Sparkles className="h-4 w-4" />
            </span>
          )}
          <span className={isTalisman || isWishWall ? 'font-talisman' : realm === 'arcane' ? 'font-arcane' : ''}>
            DeluluPrompt
          </span>
          <span style={{ color: 'var(--wr-muted, #71717a)' }}>
            {isTalisman ? '东方灵境' : isWishWall ? '祈福许愿树' : '妄想许愿所'}
          </span>
        </Link>

        <div className="flex items-center gap-3 sm:gap-4">
          <a
            href="https://www.kitseed.app"
            target="_blank"
            rel="noreferrer"
            title="回到作者个人主站 www.kitseed.app 查看更多 AI 产品"
            className="hidden items-center gap-1 text-xs font-medium whitespace-nowrap transition hover:opacity-80 sm:inline-flex"
            style={{ color: 'var(--wr-muted, #a1a1aa)' }}
          >
            <span>KitSeed 主站 ↗</span>
          </a>

          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-xs font-medium transition hover:opacity-80"
            style={{ color: 'var(--wr-muted, #a1a1aa)' }}
          >
            <span>许愿典籍库</span>
            {unseenDrops > 0 && (
              <span
                className="rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold"
                style={{
                  background: 'var(--wr-accent)',
                  color: 'var(--wr-accent-fg)',
                }}
              >
                +{unseenDrops}
              </span>
            )}
          </Link>

          {/* Always-Accessible Document Pouch Trigger in Navbar (summons back even if hidden) */}
          <button
            type="button"
            title="打开 / 唤回私密文件袋（快捷键 ⌥S）"
            onClick={() =>
              window.dispatchEvent(new CustomEvent(STASH_TOGGLE_EVENT))
            }
            className="wr-tab inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold"
            style={{
              borderColor:
                stashCount > 0 ? 'var(--wr-border-strong)' : 'var(--wr-border)',
              background: 'var(--wr-surface)',
              color: 'var(--wr-text)',
            }}
          >
            <FolderArchive
              className="h-3.5 w-3.5"
              style={{
                color: stashCount > 0 ? 'var(--wr-accent)' : 'var(--wr-muted)',
              }}
            />
            {stashCount > 0 && (
              <span className="font-mono text-[11px]">{stashCount}</span>
            )}
          </button>

          {/* Relocated 4-Realm Theme Switcher — Compact Navbar Popover (zero hero clutter) */}
          {onRealmChange && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-expanded={realmMenuOpen}
                aria-label="切换许愿境皮肤"
                onClick={() => setRealmMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150"
                style={{
                  borderColor: realmMenuOpen
                    ? 'var(--wr-border-strong)'
                    : 'var(--wr-border)',
                  background: 'var(--wr-surface)',
                  color: 'var(--wr-text)',
                }}
              >
                <Palette
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--wr-accent)' }}
                />
                <span className="hidden sm:inline">
                  {WEB_REALMS[realm].tabLabel}
                </span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform duration-150 ${
                    realmMenuOpen ? 'rotate-180' : ''
                  }`}
                  style={{ color: 'var(--wr-muted)' }}
                />
              </button>

              {realmMenuOpen && (
                <div
                  className="animate-tab-in absolute right-0 mt-2 w-44 rounded-2xl border p-1.5 shadow-2xl"
                  style={{
                    borderColor: 'var(--wr-border-strong)',
                    background: 'var(--wr-surface-elevated)',
                  }}
                >
                  <div
                    className="px-2.5 py-1 text-[10px] font-semibold"
                    style={{ color: 'var(--wr-subtle)' }}
                  >
                    切换许愿圣境（4 套皮肤）
                  </div>
                  {WEB_REALM_ORDER.map((id) => {
                    const cfg = WEB_REALMS[id];
                    const active = realm === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onRealmChange(id);
                          setRealmMenuOpen(false);
                          window.setTimeout(
                            () => playDeluluSound('pop', true),
                            0
                          );
                        }}
                        className={`mt-0.5 flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium ${
                          active ? 'wr-tab-active' : 'wr-tab'
                        }`}
                      >
                        <span>{cfg.tabLabel}</span>
                        {active && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={onInstallClick}
            className="rounded-full border px-4 py-1.5 text-xs font-semibold transition"
            style={{
              borderColor: 'var(--wr-border-strong, rgba(255,255,255,0.18))',
              background: 'var(--wr-surface, rgba(255,255,255,0.06))',
              color: 'var(--wr-text, #f4f4f5)',
            }}
          >
            免费安装
          </motion.button>
        </div>
      </div>
    </header>
  );
});
Navbar.displayName = 'Navbar';
