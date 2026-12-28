import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DeluluPrompt 妄想提示 — 别拿人类天花板，限制 AI 上限',
  description:
    '写出你自己都想不到的需求，逼 AI 交出颠覆最高标准的解法。支持 Chrome 插件与跨软件全局悬浮桌面端。',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className="dark">
      <body className="min-h-screen bg-[#09090B] font-sans text-zinc-100 antialiased selection:bg-amber-400/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
