'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

interface NavbarProps {
  onInstallClick: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onInstallClick }) => {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-[#09090B]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-100"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-400/15 text-amber-300">
            <Sparkles className="h-4 w-4" />
          </span>
          <span>DeluluPrompt</span>
          <span className="text-zinc-500">妄想提示</span>
        </Link>

        <div className="flex items-center gap-5">
          <Link
            href="/library"
            className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
          >
            案例与词库
          </Link>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={onInstallClick}
            className="rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-medium text-zinc-100 transition hover:border-zinc-100 hover:bg-zinc-100 hover:text-zinc-950"
          >
            免费安装
          </motion.button>
        </div>
      </div>
    </header>
  );
};
