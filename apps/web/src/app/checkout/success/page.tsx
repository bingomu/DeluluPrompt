'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Copy, Sparkles } from 'lucide-react';

function CheckoutSuccessContent() {
  const params = useSearchParams();
  const licenseKey = params.get('key') || '';
  const tier = params.get('tier') || 'pro';
  const cycle = params.get('cycle') || 'monthly';
  const email = params.get('email') || '';
  const isSandbox = params.get('sandbox') === '1';

  const [extSynced, setExtSynced] = useState(false);
  const [copied, setCopied] = useState(false);

  // Silent zero-account activation via window.postMessage (< 3s)
  useEffect(() => {
    if (!licenseKey) return;

    const payload = {
      type: 'DELULU_ACTIVATE_LICENSE',
      licenseKey,
      tier,
      cycle,
      email,
    };

    const onAck = (event: MessageEvent) => {
      if (event.data?.type === 'DELULU_ACTIVATE_ACK') {
        setExtSynced(true);
      }
    };

    window.addEventListener('message', onAck);
    window.postMessage(payload, window.location.origin);
    const retry = window.setTimeout(() => {
      window.postMessage(payload, window.location.origin);
    }, 800);

    return () => {
      window.removeEventListener('message', onAck);
      window.clearTimeout(retry);
    };
  }, [licenseKey, tier, cycle, email]);

  const handleCopy = async () => {
    if (!licenseKey) return;
    try {
      await navigator.clipboard.writeText(licenseKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <main className="spotlight-bg flex min-h-screen items-center justify-center px-5 py-16">
      <div className="glass-panel w-full max-w-lg rounded-3xl p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-400/15 text-emerald-300">
          <CheckCircle2 className="h-6 w-6" />
        </div>

        <h1 className="mt-5 text-2xl font-bold text-zinc-50">
          支付成功 · 权益已签发
        </h1>
        <p className="mt-2 text-xs text-zinc-400">
          当前版本：{tier === 'geek' ? 'Geek 终身买断（BYOK）' : `Pro 订阅（${cycle === 'annual' ? '年付' : '月付'}）`}
          {isSandbox && ' · Sandbox 沙盒演示'}
        </p>

        {/* Auto-activation status */}
        <div
          className={`mt-6 rounded-2xl border px-4 py-3 text-xs font-medium ${
            extSynced
              ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
              : 'border-amber-400/35 bg-amber-400/10 text-amber-200'
          }`}
        >
          {extSynced
            ? '✅ 已自动同步至浏览器插件，无需登录，现在打开 ChatGPT / Gemini 即可满血使用！'
            : '⚡ 正在尝试自动激活本地浏览器插件（若尚未安装插件，可先复制下方 License Key 备用）'}
        </div>

        {/* Copyable License Key */}
        {licenseKey && (
          <div className="mt-5 rounded-2xl border border-white/10 bg-black/50 p-4 text-left">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
              <span>专属 License Key（最多支持 3 台设备同时在线）</span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
              >
                <Copy className="h-3 w-3" />
                <span>{copied ? '已复制 ✓' : '复制'}</span>
              </button>
            </div>
            <code className="block break-all font-mono text-[11px] text-zinc-200">
              {licenseKey}
            </code>
          </div>
        )}

        <div className="mt-7 flex items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-6 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>返回首页</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#09090B] text-xs text-zinc-400">
          正在签发权益...
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
