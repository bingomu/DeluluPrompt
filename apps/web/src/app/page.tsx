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
                <div className="rounded-2xl border border-amber-400/25 bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                    <span>桌面悬浮客户端（推荐 · v1.1.0）</span>
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px]">
                      跨软件通吃
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    支持在任意客户端、浏览器、编辑器与聊天软件中随时按{' '}
                    <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-zinc-100">
                      ⌥⇧Space
                    </kbd>{' '}
                    唤起，内置 4 套皮肤与剪贴板自动追踪。
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-100">
                    <span>浏览器插件（Chrome / Edge / Arc · v0.8.3）</span>
                  </div>
                  <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-zinc-400">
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
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
