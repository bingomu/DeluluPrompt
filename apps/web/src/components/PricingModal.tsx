'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, KeyRound, Sparkles, Zap } from 'lucide-react';
import { saveWebLicense } from '@/lib/webLicense';

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
}

export const PricingModal: React.FC<PricingModalProps> = ({
  open,
  onClose,
}) => {
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [region, setRegion] = useState<'cn' | 'global'>('cn');
  const [email, setEmail] = useState('');
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverMsg, setRecoverMsg] = useState<string | null>(null);
  const [showRecover, setShowRecover] = useState(false);
  const [activateKey, setActivateKey] = useState('');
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
          text: data.error || data.reason || '激活码无效或格式不正确，请核对后重试。',
        });
      }
    } catch {
      setActivateMsg({ ok: false, text: '网络请求失败，请稍后重试。' });
    } finally {
      setActivating(false);
    }
  };

  const handleCheckout = async (plan: 'pro' | 'geek') => {
    setLoadingPlan(plan);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          cycle: plan === 'geek' ? 'lifetime' : cycle,
          region,
          email: email.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { checkoutUrl?: string };
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverMsg(null);
    const res = await fetch('/api/billing/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: recoverEmail.trim() }),
    });
    const data = (await res.json()) as {
      found?: boolean;
      licenses?: Array<{ licenseKey: string; tier: string }>;
    };
    if (data.found && data.licenses && data.licenses.length > 0) {
      setRecoverMsg(`已找回 Key：${data.licenses[0].licenseKey}`);
    } else {
      setRecoverMsg('未找到该邮箱对应的订单，请确认付款邮箱。');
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
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-50 sm:text-xl">
                  免注册 · 3 秒自动激活权益
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  无需创建账号密码，支付后自动写入插件生效，单 Key 支持 3 台设备
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:bg-white/10"
              >
                关闭
              </button>
            </div>

            {/* Optional email + Payment Channel + Billing Cycle */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="输入接收收据与找回 Key 的邮箱（可选）"
                className="w-full max-w-[240px] rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setRegion('cn')}
                    className={`rounded-full border px-2.5 py-1 transition ${
                      region === 'cn'
                        ? 'border-white/20 bg-white/10 font-medium text-zinc-50'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    微信/支付宝
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegion('global')}
                    className={`rounded-full border px-2.5 py-1 transition ${
                      region === 'global'
                        ? 'border-white/20 bg-white/10 font-medium text-zinc-50'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Card / Apple Pay
                  </button>
                </div>
                <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCycle('monthly')}
                  className={`rounded-full border px-3 py-1 transition ${
                    cycle === 'monthly'
                      ? 'border-white/20 bg-white/10 font-medium text-zinc-50'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  月付
                </button>
                <button
                  type="button"
                  onClick={() => setCycle('annual')}
                  className={`rounded-full border px-3 py-1 transition ${
                    cycle === 'annual'
                      ? 'border-white/20 bg-white/10 font-medium text-zinc-50'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  年付（省 30%）
                </button>
                </div>
              </div>
            </div>

            {/* 3 Clear Tiers */}
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {/* Free */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="text-xs font-semibold text-zinc-400">Free</div>
                <div className="mt-1 text-2xl font-bold text-zinc-100">¥0</div>
                <p className="mt-1 text-[11px] text-zinc-400">免登录永久可用</p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    无限次本地极速引擎
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    每日 5 次云端满血改写
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    超额无缝降级不阻断
                  </li>
                </ul>
              </div>

              {/* Pro */}
              <div className="rounded-2xl border border-amber-400/50 bg-amber-400/[0.07] p-5 shadow-[0_0_40px_rgba(245,158,11,0.12)]">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>Pro 订阅</span>
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px]">
                    最受欢迎
                  </span>
                </div>
                <div className="mt-1 text-2xl font-bold text-zinc-50">
                  {cycle === 'annual' ? '$49 / 年' : '$5.9 / 月'}
                </div>
                <p className="mt-1 text-[11px] text-amber-200/80">
                  免配 Key · 无限次云端改写
                </p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-200">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-amber-300" />
                    免配 Key 无限次云端满血改写
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-amber-300" />
                    无限次敷衍雷达 & 黑话雷达
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-amber-300" />
                    单 Key 支持 3 台设备自动漫游
                  </li>
                </ul>
                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => void handleCheckout('pro')}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5 fill-zinc-950" />
                  <span>
                    {loadingPlan === 'pro' ? '正在拉起支付...' : '3 秒升级 Pro'}
                  </span>
                </button>
              </div>

              {/* Geek Lifetime */}
              <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5">
                <div className="text-xs font-semibold text-violet-300">
                  Geek 终身买断
                </div>
                <div className="mt-1 text-2xl font-bold text-zinc-100">
                  $19 终身
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  一次付费 · 自备 API Key (BYOK)
                </p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-violet-300" />
                    终身解锁全部 Pro 交互能力
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-violet-300" />
                    直连个人 OpenAI / DeepSeek Key
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-violet-300" />
                    零月费 · 隐私直连零中转
                  </li>
                </ul>
                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => void handleCheckout('geek')}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 py-2.5 text-xs font-semibold text-zinc-100 transition hover:bg-white/15 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {loadingPlan === 'geek' ? '正在拉起支付...' : '买断 Geek 终身版'}
                  </span>
                </button>
              </div>
            </div>

            {/* Instant License Key Activation + Email Recovery */}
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
                  type="password"
                  value={activateKey}
                  onChange={(e) => setActivateKey(e.target.value)}
                  placeholder="粘贴 DLP-PRO-... 或 DLP-GEEK-... 解锁全库"
                  className="min-w-[220px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
                />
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

              <button
                type="button"
                onClick={() => setShowRecover((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200"
              >
                <span>忘记激活码？凭付款邮箱自助找回</span>
              </button>

              {showRecover && (
                <form
                  onSubmit={(e) => void handleRecover(e)}
                  className="mt-3 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="email"
                    required
                    value={recoverEmail}
                    onChange={(e) => setRecoverEmail(e.target.value)}
                    placeholder="输入购买时填写的邮箱"
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                  >
                    找回 Key
                  </button>
                  {recoverMsg && (
                    <span className="break-all text-xs text-emerald-300">
                      {recoverMsg}
                    </span>
                  )}
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
