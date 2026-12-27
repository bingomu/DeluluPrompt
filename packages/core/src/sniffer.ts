import { JARGON_CARDS } from './data/presets.js';
import type { JargonCard, JargonDomain, SniffResult } from './types.js';

const VAGUE_PATTERNS: RegExp[] = [
  /优化一下/,
  /改改|改一下|润色一下/,
  /写个.{0,8}(文案|文章|脚本|介绍|邮件|方案)/,
  /帮我(做|写|整|搞|弄)一个?/,
  /差不多|更好一点|更高级|更丝滑|更好看|更有感觉/,
  /看看有没有(问题|bug)/i,
  /总结一下/,
  /improve this|make it better|fix this|optimize this/i,
];

const JARGON_TRIGGER_PATTERNS: RegExp[] = [
  /不够丝滑|不够高级|说不上来|没感觉|土|死板|怪怪的|词穷|专业一点|怎么描述/,
  /more polished|feels off|smoother|more premium/i,
];

export function sniffVaguePrompt(raw: string): SniffResult {
  const text = raw.trim();
  if (!text || text.length < 3) {
    return {
      isVague: false,
      suggestedBubble: '',
      shouldShowJargon: false,
    };
  }

  // Already looks like a structured or high-detail prompt
  const hasStructure =
    text.length > 90 ||
    (text.includes('底线') && text.includes('对比')) ||
    text.includes('【实证') ||
    text.includes('Benchmark');

  const shouldShowJargon = JARGON_TRIGGER_PATTERNS.some((p) => p.test(text));

  if (hasStructure && !shouldShowJargon) {
    return {
      isVague: false,
      suggestedBubble: '',
      shouldShowJargon: false,
    };
  }

  for (const pattern of VAGUE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      return {
        isVague: true,
        matchedPhrase: match[0],
        suggestedBubble: shouldShowJargon
          ? '感觉“不够丝滑”却词穷？点我注入专家黑话 ✨'
          : '这样问 AI 只会敷衍你，点我拉满 100 倍上限 ✨',
        shouldShowJargon,
      };
    }
  }

  // Very short prompt without numbers or constraints
  if (text.length <= 24 && !/\d+/.test(text)) {
    return {
      isVague: true,
      matchedPhrase: text,
      suggestedBubble: '这样问 AI 只会敷衍你，点我拉满 100 倍上限 ✨',
      shouldShowJargon,
    };
  }

  return {
    isVague: shouldShowJargon,
    suggestedBubble: shouldShowJargon
      ? '词穷了？点我挑几个顶级专家黑话 ✨'
      : '',
    shouldShowJargon,
  };
}

export function detectDomain(input: string): JargonDomain {
  const lower = input.toLowerCase();
  if (/简历|求职|面试|hr|跳槽|resume|cv/.test(lower)) return 'resume';
  if (/文案|小红书|抖音|公众号|推文|标题|爆款|营销|copy/.test(lower)) return 'writing';
  if (/游戏|打击感|跳跃|关卡|角色|unity|godot|game/.test(lower)) return 'game';
  if (/网页|界面|按钮|前端|ui|ux|交互|丝滑|动画|css|react|设计/.test(lower)) return 'web';
  if (/产品|需求|用户|转化|留存|漏斗|体验|prd/.test(lower)) return 'product';
  return 'code';
}

export function pickJargonCards(input: string, limit = 6): JargonCard[] {
  const primaryDomain = detectDomain(input);
  const primary = JARGON_CARDS.filter((c) => c.domain === primaryDomain);
  const secondary = JARGON_CARDS.filter((c) => c.domain !== primaryDomain);
  return [...primary, ...secondary].slice(0, limit);
}
