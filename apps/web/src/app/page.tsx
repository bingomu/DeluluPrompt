'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Navbar } from '@/components/Navbar';
import { HeroPlayground } from '@/components/HeroPlayground';
import { ProofShowcase } from '@/components/ProofShowcase';
import { FinalClose } from '@/components/FinalClose';
import { PricingModal } from '@/components/PricingModal';

export default function HomePage() {
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);

  // Record landing page visit into commercial funnel telemetry
  useEffect(() => {
    void fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'visit', tier: 'free' }),
    }).catch(() => undefined);
  }, []);

  return (
    <main className="min-h-screen bg-[#09090B]">
      <Navbar onInstallClick={() => setInstallModalOpen(true)} />
      <HeroPlayground onInstallClick={() => setInstallModalOpen(true)} />
      <ProofShowcase />
      <FinalClose
        onInstallClick={() => setInstallModalOpen(true)}
        onPricingClick={() => setPricingOpen(true)}
      />
      <PricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} />

      {/* Clean Install Guide Modal (until Chrome Web Store ID is live) */}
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
                  ⚡ 3 秒安装 DeluluPrompt 插件
                </h3>
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(false)}
                  className="rounded-lg px-2 py-1 text-xs text-zinc-400 hover:bg-white/10"
                >
                  关闭
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-zinc-300">
                <li className="font-semibold text-amber-300">
                  方式 A：浏览器插件（ChatGPT / Claude / Gemini / DeepSeek）
                </li>
                <li>
                  1. 打开 <code className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-100">chrome://extensions</code> 并开启「开发者模式」。
                </li>
                <li>
                  2. 点击「加载已解压的扩展程序」，选择{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-emerald-300">
                    apps/extension/.output/chrome-mv3
                  </code>
                  （v0.5.0）。
                </li>
                <li className="pt-2 font-semibold text-violet-300">
                  方式 B：跨软件全局悬浮桌面端（Cursor / Claude 客户端 / 微信）
                </li>
                <li>
                  3. 在项目根目录运行{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-300">
                    pnpm --filter @deluluprompt/desktop start
                  </code>
                  ，任意软件选中文字按 <code className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-100">⌥K</code> 即可唤起！
                </li>
              </ol>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
