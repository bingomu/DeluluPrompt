import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DeluluPrompt 妄想提示 — 你的提示词，就该带点妄想症',
  description:
    '一键把你的大白话，变成让 AI 拼命干活的 100 倍神级指令。支持 ChatGPT、Claude、Gemini、DeepSeek、Kimi、豆包。',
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
