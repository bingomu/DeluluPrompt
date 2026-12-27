'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

interface NavbarProps {
  onInstallClick: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onInstallClick }) => {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-[#09090B]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
        <a
          href="#"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-100"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-400/15 text-amber-300">
            <Sparkles className="h-4 w-4" />
          </span>
          <span>DeluluPrompt</span>
          <span className="text-zinc-500">妄想提示</span>
        </a>

        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          onClick={onInstallClick}
          className="rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
        >
          免费安装到 Chrome
        </motion.button>
      </div>
    </header>
  );
};
