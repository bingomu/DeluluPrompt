'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { saveWebLicense } from '@/lib/webLicense';

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
}

const AUTHOR_CONTACT =
  process.env.NEXT_PUBLIC_AUTHOR_WECHAT || '在 GitHub / 朋友圈私信作者 @bingomu 获取 1v1 激活码';

export const PricingModal: React.FC<PricingModalProps> = ({
  open,
  onClose,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'pro' | 'geek'>('pro');
  const [showContactCard, setShowContactCard] = useState(false);
  const [copiedContact, setCopiedContact] = useState(false);
  const [activateKey, setActivateKey] = useState('');
  const [showKeyText, setShowKeyText] = useState(false);
  const [activating, setActivating] = useState(false);
  const [activateMsg, setActivateMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = activateKey.trim();
    if (!trimmed) return;
    setActivating(true);
    setActivateMsg(null);
    try {
      const res = await fetch('/api/billing/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey: trimmed,
          deviceId: 'web-browser-vault',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        valid?: boolean;
        tier?: 'pro' | 'geek';
        plan?: 'pro' | 'geek';
        license?: { tier?: 'pro' | 'geek' };
        error?: string;
        reason?: string;
      };
      const resolvedTier =
        data.license?.tier ||
        data.tier ||
        data.plan ||
        (trimmed.toUpperCase().startsWith('DLP-GEEK-') ? 'geek' : 'pro');
      if (res.ok && (data.ok || data.valid)) {
        const masked =
          trimmed.length > 10
            ? `${trimmed.slice(0, 8)}****${trimmed.slice(-4)}`
            : 'DLP-****';
        saveWebLicense({
          active: true,
          plan: resolvedTier,
          maskedKey: masked,
          activatedAt: Date.now(),
        });
        setActivateMsg({
          ok: true,
          text: `🎉 ${resolvedTier.toUpperCase()} 激活成功！全库 Pro 典籍已全部解锁，现在即可直接复制。`,
        });
        setActivateKey('');
        window.setTimeout(() => onClose(), 1200);
      } else {
        setActivateMsg({
          ok: false,
          text:
            data.error ||
            data.reason ||
            '激活码无效或格式不正确，请核对后重试。',
        });
      }
    } catch {
      setActivateMsg({ ok: false, text: '网络请求失败，请稍后重试。' });
    } finally {
      setActivating(false);
    }
  };

  const handleRequestKey = (plan: 'pro' | 'geek') => {
    setSelectedPlan(plan);
    setShowContactCard(true);
  };

  const handleCopyContact = async () => {
    try {
      await navigator.clipboard.writeText(AUTHOR_CONTACT);
      setCopiedContact(true);
      window.setTimeout(() => setCopiedContact(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6 text-left shadow-2xl sm:p-8"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-50 sm:text-xl">
                  申请激活码 · 作者 1v1 人工发码
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  本期开放首批内测，不走自动扣费；联系作者 1v1 领取专属激活码，Mac / Windows / 网页典籍库三端通用
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
              >
                关闭
              </button>
            </div>

            {/* 3 Clear Tiers */}
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {/* Free */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="text-xs font-semibold text-zinc-400">
                  Free 体验版
                </div>
                <div className="mt-1 text-2xl font-bold text-zinc-100">¥0</div>
                <p className="mt-1 text-[11px] text-zinc-400">免登录直接用</p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    网页端免费许愿 & 精选免费典籍
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    客户端基础版下载体验
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    浏览器插件基础版可用
                  </li>
                </ul>
              </div>

              {/* Pro */}
              <div className="rounded-2xl border border-amber-400/50 bg-amber-400/[0.07] p-5 shadow-[0_0_40px_rgba(245,158,11,0.12)]">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>Pro 内测激活码</span>
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px]">
                    推荐
                  </span>
                </div>
                <div className="mt-1 text-2xl font-bold text-zinc-50">
                  1v1 申请
                </div>
                <p className="mt-1 text-[11px] text-amber-200/80">
                  解锁全套皮肤 + 完整典籍库 + 个人 AI
                </p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-200">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    Mac / Windows / 网页典籍库三端通用
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    直连个人 DeepSeek / OpenAI Key
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    进作者私域内测群 · 新版优先体验
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => handleRequestKey('pro')}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>联系作者申请 Pro 激活码</span>
                </button>
              </div>

              {/* Geek */}
              <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5">
                <div className="text-xs font-semibold text-violet-300">
                  Geek 极客内测版
                </div>
                <div className="mt-1 text-2xl font-bold text-zinc-100">
                  1v1 申请
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  自备 API Key (BYOK) · 零中转
                </p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                    支持离线 HMAC 秒激活
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                    自定义任意 OpenAI 兼容接口
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                    附赠 3 分钟 DeepSeek 配置教程
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => handleRequestKey('geek')}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 py-2.5 text-xs font-semibold text-zinc-100 transition hover:bg-white/15"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>联系作者申请 Geek 激活码</span>
                </button>
              </div>
            </div>

            {/* 1v1 Contact Author Card */}
            {showContactCard && (
              <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/[0.08] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-amber-200">
                      正在申请：{selectedPlan === 'geek' ? 'Geek 极客版' : 'Pro 完整版'} 专属激活码
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                      加作者微信或进内测群，备注「DeluluPrompt 激活码」，作者 1v1 发你专属 Key 并协助完成 3 分钟 DeepSeek 配置。
                    </p>
                    <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 font-mono text-xs text-amber-200">
                      <span>{AUTHOR_CONTACT}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyContact()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-300"
                    >
                      {copiedContact ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedContact ? '已复制' : '复制联系方式'}</span>
                    </button>
                    <a
                      href="https://github.com/bingomu/DeluluPrompt/issues/new?title=%E7%94%B3%E8%AF%B7+DeluluPrompt+%E5%86%85%E6%B5%8B%E6%BF%80%E6%B4%BB%E7%A0%81"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-white/15"
                    >
                      <span>GitHub 留言申请</span>
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Direct Downloads Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
                <Download className="h-3.5 w-3.5 text-amber-300" />
                <span>客户端与插件直下（v2.3.4）</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/downloads/DeluluPrompt-2.3.4-arm64-native.dmg"
                  download
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/15"
                >
                  macOS (.dmg · 783KB)
                </a>
                <a
                  href="/downloads/DeluluPrompt-2.3.4-win-x64-portable.zip"
                  download
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/15"
                >
                  Windows (.zip · 716KB)
                </a>
                <a
                  href="/downloads/DeluluPrompt-Extension-v1.1.0.zip"
                  download
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/15"
                >
                  浏览器插件 (.zip)
                </a>
              </div>
            </div>

            {/* Instant License Key Activation */}
            <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
              <form
                onSubmit={(e) => void handleActivateKey(e)}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                  <span>已有激活码？</span>
                </span>
                <input
                  type={showKeyText ? 'text' : 'password'}
                  value={activateKey}
                  onChange={(e) => setActivateKey(e.target.value)}
                  placeholder="粘贴 DLP-PRO-... 或 DLP-GEEK-... 立刻解锁全库"
                  className="min-w-[220px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
                />
                <button
                  type="button"
                  onClick={() => setShowKeyText((v) => !v)}
                  aria-label="显示或隐藏激活码"
                  className="rounded-xl border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:bg-white/10"
                >
                  {showKeyText ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="submit"
                  disabled={activating || !activateKey.trim()}
                  className="rounded-xl bg-zinc-100 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-white disabled:opacity-50"
                >
                  {activating ? '验证中...' : '激活全库'}
                </button>
              </form>
              {activateMsg && (
                <div
                  className={`text-xs ${
                    activateMsg.ok ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {activateMsg.text}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
