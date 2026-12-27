import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: '隐私政策 — DeluluPrompt 妄想提示',
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#09090B] px-5 py-16 text-zinc-200">
      <article className="mx-auto max-w-3xl space-y-6 text-sm leading-relaxed">
        <div className="flex items-center justify-between border-b border-white/10 pb-5">
          <h1 className="text-2xl font-bold text-zinc-50">
            DeluluPrompt 妄想提示 · 隐私政策
          </h1>
          <Link
            href="/"
            className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            返回首页
          </Link>
        </div>

        <p className="text-xs text-zinc-400">
          最后更新日期：2026 年 12 月 25 日 · 适用于 DeluluPrompt 浏览器扩展程序与官方网站。
        </p>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">
            1. 本地优先与最小化数据原则
          </h2>
          <p className="text-zinc-300">
            DeluluPrompt 默认采用<strong>100% 本地运行</strong>策略。意图路由、敷衍风险温度计、被动黑话雷达与 AI 敷衍雷达均在您的浏览器本地执行，绝不在后台静默抓取、监听或上传您的聊天记录或浏览历史。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">
            2. 主动触发的云端改写（可选）
          </h2>
          <p className="text-zinc-300">
            仅当您主动点击「妄想一下 / 注入妄想」并启用云端改写时，当前输入框内的单条待改写文本会被发送至改写接口用于生成结构化提示词，服务端不持久化保存您的输入文本。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">
            3. 本地存储与 BYOK 密钥安全
          </h2>
          <p className="text-zinc-300">
            您的偏好设置、随机生成的匿名安装 ID（`installId`）、License Key 及可选的自定义 API Key（BYOK）仅保存在您本机的 `chrome.storage.local` 中，绝不上传至我们的服务器用于他用。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">
            4. 支付与零账号交付
          </h2>
          <p className="text-zinc-300">
            所有付费订单均由合规第三方 Merchant of Record（如 Lemon Squeezy / Paddle）处理，我们不收集、不存储您的银行卡或敏感支付信息；仅保留您的付款邮箱与 License Key 绑定关系，用于多设备上限管理（最多 3 台）及邮箱自助找回 Key。
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">
            5. 联系我们
          </h2>
          <p className="text-zinc-300">
            如有任何隐私疑问或数据删除请求，请通过 X（
            <a
              href="https://x.com/robinham"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-300 underline"
            >
              @robinham
            </a>
            ）或 GitHub（
            <a
              href="https://github.com/bingomu"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-300 underline"
            >
              bingomu
            </a>
            ）联系开发者 Genzo。
          </p>
        </section>
      </article>
    </main>
  );
}
