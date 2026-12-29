export type WebRealmId = 'cyber' | 'arcane' | 'talisman' | 'wishwall';

export const WEB_REALM_ORDER: WebRealmId[] = [
  'cyber',
  'arcane',
  'talisman',
  'wishwall',
];

export interface WebRealmConfig {
  id: WebRealmId;
  tabLabel: string;
  badgeText: string;
  headline: string;
  subheadline: string;
  placeholder: string;
  primaryCta: string;
  guidedCta: string;
  isLight: boolean;
  fontClass: string;
  heroImage: string;
  heroScrim: string;
}

export const WEB_REALMS: Record<WebRealmId, WebRealmConfig> = {
  cyber: {
    id: 'cyber',
    tabLabel: '赛博神殿',
    badgeText: 'CYBER SANCTUARY · 赛博许愿殿',
    headline: '别拿人类天花板，限制 AI 上限。',
    subheadline:
      '这里不是枯燥的提示词词典，而是一座 AI 许愿所。写下一句大白话，一键炼成让 AI 拼尽全力的 100× 终极指令。',
    placeholder: '写下你的原始愿望，例如：帮我把产品首页改得让人 3 秒惊艳…',
    primaryCta: '一键许愿',
    guidedCta: '引导许愿',
    isLight: false,
    fontClass: 'font-sans',
    heroImage: '/realms/cyber.jpg',
    heroScrim:
      'radial-gradient(ellipse 60% 58% at 50% 48%, rgba(9, 9, 11, 0.72) 0%, rgba(9, 9, 11, 0.36) 56%, rgba(9, 9, 11, 0.22) 100%)',
  },
  arcane: {
    id: 'arcane',
    tabLabel: '星象圣殿',
    badgeText: 'WESTERN ARCANE · 星象观测殿',
    headline: 'Cast a wish beyond human ceilings.',
    subheadline:
      '英语世界星象魔导仪式感——把模糊口语升维为结构严密、自带反例证伪与验收标准的顶级咒语，跨 ChatGPT / Claude / Cursor 通吃。',
    placeholder:
      'Speak your raw wish… e.g. Redesign my SaaS onboarding for a 3-second aha moment',
    primaryCta: 'Cast Wish · 一键许愿',
    guidedCta: 'Weave · 引导许愿',
    isLight: false,
    fontClass: 'font-arcane',
    heroImage: '/realms/arcane.jpg',
    heroScrim:
      'radial-gradient(ellipse 62% 58% at 50% 50%, rgba(16, 23, 51, 0.76) 0%, rgba(16, 23, 51, 0.42) 58%, rgba(16, 23, 51, 0.2) 100%)',
  },
  talisman: {
    id: 'talisman',
    tabLabel: '东方灵境',
    badgeText: '东方灵境 · 佛道祈愿台',
    headline: '焚香落符，破尽 AI 敷衍之界。',
    subheadline:
      '立于云海古刹与仙山道观之间——道出你最朴素的诉求，请符定界、问卦破执，逼出超越常规认知的满血方案。',
    placeholder: '落笔你的原始诉求，例如：帮我把这份方案改到让挑剔的老板一眼拍板…',
    primaryCta: '请符 · 一键许愿',
    guidedCta: '问卦 · 引导许愿',
    isLight: true,
    fontClass: 'font-talisman',
    heroImage: '/realms/talisman.jpg?v=2',
    heroScrim:
      'radial-gradient(ellipse 56% 54% at 50% 48%, rgba(246, 234, 202, 0.78) 0%, rgba(243, 226, 184, 0.34) 58%, rgba(243, 226, 184, 0.08) 100%)',
  },
  wishwall: {
    id: 'wishwall',
    tabLabel: '许愿古树',
    badgeText: 'TEMPLE WISH TREE · 祈福许愿树',
    headline: '把心愿挂上树梢，让 AI 替你破局。',
    subheadline:
      '站在挂满木质祈福牌的古树前——系上你最真实的想法，三秒化作直击本质、绝不敷衍的顶级指令。',
    placeholder: '在木牌上写下你的心愿，例如：帮我把这份简历改得更有说服力…',
    primaryCta: '挂牌 · 一键许愿',
    guidedCta: '求签 · 引导许愿',
    isLight: true,
    fontClass: 'font-talisman',
    heroImage: '/realms/wishwall.jpg',
    heroScrim:
      'radial-gradient(ellipse 54% 52% at 50% 48%, rgba(250, 245, 235, 0.78) 0%, rgba(250, 245, 235, 0.32) 58%, rgba(250, 245, 235, 0.05) 100%)',
  },
};

export const REALM_STORAGE_KEY = 'delulu_web_realm_v1';

export function loadStoredRealm(): WebRealmId {
  if (typeof window === 'undefined') return 'cyber';
  try {
    const raw = window.localStorage.getItem(REALM_STORAGE_KEY);
    if (
      raw === 'cyber' ||
      raw === 'arcane' ||
      raw === 'talisman' ||
      raw === 'wishwall'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'cyber';
}
