'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Navbar } from '@/components/Navbar';
import { HeroPlayground } from '@/components/HeroPlayground';
import { ProofShowcase } from '@/components/ProofShowcase';
import { FinalClose } from '@/components/FinalClose';
import { PricingModal } from '@/components/PricingModal';
import { EphemeralStash } from '@/components/EphemeralStash';
import {
  REALM_STORAGE_KEY,
  WEB_REALMS,
  loadStoredRealm,
  type WebRealmId,
} from '@/lib/realm';

export default function HomePage() {
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [realm, setRealm] = useState<WebRealmId>('cyber');

  useEffect(() => {
    setRealm(loadStoredRealm());
  }, []);

  const handleRealmChange = useCallback((next: WebRealmId) => {
    setRealm(next);
    try {
      window.localStorage.setItem(REALM_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const openInstall = useCallback(() => setInstallModalOpen(true), []);
  const openPricing = useCallback(() => setPricingOpen(true), []);
  const closePricing = useCallback(() => setPricingOpen(false), []);

  // Record landing page visit into commercial funnel telemetry
  useEffect(() => {
    void fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'visit', tier: 'free' }),
    }).catch(() => undefined);
  }, []);

  const isLightRealm = WEB_REALMS[realm].isLight;

  return (
    <>
      <main
        data-realm={realm}
        data-realm-light={isLightRealm ? 'true' : undefined}
        className="realm-page min-h-screen"
      >
        <Navbar
          realm={realm}
          onRealmChange={handleRealmChange}
          onInstallClick={openInstall}
        />
        <HeroPlayground
          realm={realm}
          onInstallClick={openInstall}
        />
        <ProofShowcase />
        <FinalClose
          onInstallClick={openInstall}
          onPricingClick={openPricing}
        />
        <EphemeralStash />
      </main>

      {/* Modals live OUTSIDE <main data-realm-light> so they are 100% immune to light-realm overrides */}
      <PricingModal open={pricingOpen} onClose={closePricing} />

      {/* Clean Install Guide Modal */}
      <AnimatePresence>
        {installModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInstallModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel w-full max-w-md rounded-3xl p-6 text-left shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-zinc-100">
                  获取 DeluluPrompt 妄想提示
                </h3>
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(false)}
                  className="rounded-lg px-2 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                >
                  关闭
                </button>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                免注册、免配 API Key，开箱即享每日免费云端满血额度。
              </p>

              <div className="mt-4 space-y-3">
                {/* Primary Path: macOS Top Scroll Island v2.3.3 */}
                <div className="rounded-2xl border border-amber-400/30 bg-white/[0.04] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                    <span>macOS 顶栏卷轴灵动岛（v2.3.3 · 仅 740 KB）</span>
                    <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px]">
                      原生极速
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    在任意客户端、浏览器、编辑器与微信中随时按{' '}
                    <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-zinc-100">
                      ⌥⇧Space
                    </kbd>{' '}
                    从菜单栏丝滑垂落，内置 4 套皮肤、剪贴板安全防火墙与 7 国语言。
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href={
                        process.env.NEXT_PUBLIC_DESKTOP_DMG_URL ||
                        'https://github.com/bingomu/DeluluPrompt/releases/latest'
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-300"
                    >
                      下载 macOS 安装包 (.dmg)
                    </a>
                    <Link
                      href="/library"
                      onClick={() => setInstallModalOpen(false)}
                      className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
                    >
                      免安装 · 先逛许愿典籍库 →
                    </Link>
                  </div>
                </div>

                {/* Secondary Path: Chrome Extension (Geek collapsible so小白 never hits "Developer Mode" wall) */}
                <details className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <summary className="cursor-pointer list-none text-xs font-semibold text-zinc-200">
                    浏览器插件（Chrome / Edge / Arc · v0.8.3）· 点此展开安装步骤 ▾
                  </summary>
                  <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-zinc-400">
                    <li>1. 打开浏览器的扩展管理页并开启右上角「开发者模式」。</li>
                    <li>
                      2. 点击「加载已解压的扩展程序」，选择已构建好的{' '}
                      <span className="text-zinc-200">chrome-mv3</span> 扩展目录即可。
                    </li>
                    <li>
                      3. 打开 ChatGPT / Claude / Gemini / DeepSeek，按{' '}
                      <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-zinc-100">
                        ⌘K
                      </kbd>{' '}
                      或点右下角悬浮球即刻使用。
                    </li>
                  </ol>
                </details>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
