import React from 'react';

export type DesktopThemeId = 'obsidian' | 'arcane' | 'talisman' | 'wishwall';

export interface DesktopThemeMeta {
  id: DesktopThemeId;
  shortLabel: string;
  brandSuffix?: string;
  titleFontClass: string;
  extraShellClass: string;
  inputPromptHint: string;
  inputPlaceholder: string;
  historyButtonLabel: string;
  recentStripLabel: string;
  apiConnectedLabel: string;
  apiSetupLabel: string;
}

export const THEME_ORDER: DesktopThemeId[] = [
  'obsidian',
  'arcane',
  'talisman',
  'wishwall',
];

export const DESKTOP_THEMES: Record<DesktopThemeId, DesktopThemeMeta> = {
  obsidian: {
    id: 'obsidian',
    shortLabel: '极夜',
    titleFontClass: 'font-sans',
    extraShellClass: '',
    inputPromptHint: '说出你的原始需求，剩下的交给我超越人类上限',
    inputPlaceholder: '已自动追踪剪贴板 · 也可直接输入你的原始需求…',
    historyButtonLabel: '历史',
    recentStripLabel: '近期许愿',
    apiConnectedLabel: 'AI 已连接',
    apiSetupLabel: '配置 API',
  },
  arcane: {
    id: 'arcane',
    shortLabel: '星象',
    brandSuffix: 'Arcane',
    titleFontClass: 'font-arcane',
    extraShellClass: 'dp-arcane-sky',
    inputPromptHint: '说出你的原始需求，剩下的交给我超越人类上限',
    inputPlaceholder: '已自动追踪剪贴板 · 写下你的原始咒语或需求…',
    historyButtonLabel: '历史',
    recentStripLabel: '近期咒语',
    apiConnectedLabel: 'AI 已连接',
    apiSetupLabel: '配置 API',
  },
  talisman: {
    id: 'talisman',
    shortLabel: '灵符',
    brandSuffix: '灵符',
    titleFontClass: 'font-talisman',
    extraShellClass: 'dp-talisman-grain',
    inputPromptHint: '道出你的原始诉求，余下交由灵符破界',
    inputPlaceholder: '已自动追踪剪贴板 · 落笔你的原始诉求…',
    historyButtonLabel: '符录',
    recentStripLabel: '近期符录',
    apiConnectedLabel: '灵脉已连',
    apiSetupLabel: '配置灵脉',
  },
  wishwall: {
    id: 'wishwall',
    shortLabel: '许愿墙',
    brandSuffix: '许愿墙',
    titleFontClass: 'font-sans',
    extraShellClass: 'dp-wishwall-paper',
    inputPromptHint: '写下你的心愿便签，把它变成超越上限的指令',
    inputPlaceholder: '已自动追踪剪贴板 · 在便签上写下你的原始需求…',
    historyButtonLabel: '心愿签',
    recentStripLabel: '墙上的近期心愿',
    apiConnectedLabel: 'AI 已连接',
    apiSetupLabel: '配置 API',
  },
};

/**
 * Pure corner ornaments + subtle watermark ONLY.
 * Zero closed inner rectangle frames -> mathematically impossible to produce clashing/white lines.
 */
export const ThemeBackdropOrnament: React.FC<{ theme: DesktopThemeId }> = ({
  theme,
}) => {
  if (theme === 'obsidian') return null;

  if (theme === 'wishwall') {
    return (
      <div className="dp-ornament-layer pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <div
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{
            background:
              'linear-gradient(90deg, rgba(230,184,122,0.35), rgba(212,101,35,0.55), rgba(230,184,122,0.35))',
          }}
        />
        <span
          className="absolute top-2.5 left-2.5 h-1.5 w-1.5 rounded-full"
          style={{ background: 'var(--dp-ornament)' }}
        />
        <span
          className="absolute top-2.5 right-2.5 h-1.5 w-1.5 rounded-full"
          style={{ background: 'var(--dp-ornament)' }}
        />
        <span
          className="absolute bottom-2.5 left-2.5 h-1.5 w-1.5 rounded-full"
          style={{ background: 'var(--dp-ornament)' }}
        />
        <span
          className="absolute right-2.5 bottom-2.5 h-1.5 w-1.5 rounded-full"
          style={{ background: 'var(--dp-ornament)' }}
        />
      </div>
    );
  }

  if (theme === 'arcane') {
    return (
      <div className="dp-ornament-layer pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        {[
          'top-2 left-2',
          'top-2 right-2 -scale-x-100',
          'bottom-2 left-2 -scale-y-100',
          'bottom-2 right-2 -scale-x-100 -scale-y-100',
        ].map((pos) => (
          <svg
            key={pos}
            className={`absolute h-3.5 w-3.5 ${pos}`}
            style={{ color: 'var(--dp-ornament)' }}
            viewBox="0 0 16 16"
            fill="none"
            shapeRendering="geometricPrecision"
          >
            <path d="M1 8V1H8" stroke="currentColor" strokeWidth="1" />
            <path
              d="M4 1V4H1"
              stroke="currentColor"
              strokeWidth="0.7"
              opacity="0.55"
            />
          </svg>
        ))}

        <svg
          className="absolute top-1/2 left-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2"
          style={{ color: 'rgba(232, 198, 120, 0.085)' }}
          viewBox="0 0 200 200"
          fill="none"
          shapeRendering="geometricPrecision"
        >
          <circle cx="100" cy="100" r="88" stroke="currentColor" strokeWidth="0.8" />
          <circle
            cx="100"
            cy="100"
            r="64"
            stroke="currentColor"
            strokeWidth="0.7"
            strokeDasharray="3 4"
          />
          <circle cx="100" cy="100" r="36" stroke="currentColor" strokeWidth="0.7" />
          <line x1="100" y1="6" x2="100" y2="194" stroke="currentColor" strokeWidth="0.5" />
          <line x1="6" y1="100" x2="194" y2="100" stroke="currentColor" strokeWidth="0.5" />
          <polygon
            points="100,18 118,82 182,100 118,118 100,182 82,118 18,100 82,82"
            stroke="currentColor"
            strokeWidth="0.6"
          />
        </svg>
      </div>
    );
  }

  // Eastern Talisman: pure 4-corner geometric fretwork (回纹) + subtle cloud-seal watermark
  return (
    <div className="dp-ornament-layer pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
      {[
        'top-2 left-2',
        'top-2 right-2 -scale-x-100',
        'bottom-2 left-2 -scale-y-100',
        'bottom-2 right-2 -scale-x-100 -scale-y-100',
      ].map((pos) => (
        <svg
          key={pos}
          className={`absolute h-4 w-4 ${pos}`}
          style={{ color: 'var(--dp-ornament)' }}
          viewBox="0 0 20 20"
          fill="none"
          shapeRendering="geometricPrecision"
        >
          <path
            d="M1 14V1H14M1 6H6V1M5 10V5H10"
            stroke="currentColor"
            strokeWidth="1"
          />
        </svg>
      ))}

      <svg
        className="absolute top-[56%] left-1/2 h-[230px] w-[230px] -translate-x-1/2 -translate-y-1/2"
        style={{ color: 'rgba(199, 51, 34, 0.07)' }}
        viewBox="0 0 200 200"
        fill="none"
        shapeRendering="geometricPrecision"
      >
        <path
          d="M40 120C40 96 62 82 84 88C92 66 122 60 136 78C158 76 172 96 164 118C174 134 160 154 140 150H62C42 150 32 134 40 120Z"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <rect
          x="84"
          y="34"
          width="32"
          height="32"
          rx="4"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M92 44H108M100 44V58M94 52H106"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
};
