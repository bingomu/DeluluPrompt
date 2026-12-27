import { JARGON_CARDS } from './data/presets.js';
import type { JargonCard, JargonRadarResult } from './types.js';

interface JargonTriggerEntry {
  trigger: RegExp;
  label: string;
  cards: JargonCard[];
}

const byId = (id: string): JargonCard | undefined =>
  JARGON_CARDS.find((c) => c.id === id);

const EXTRA_CARDS: Record<string, JargonCard> = {
  'info-scent': {
    id: 'info-scent',
    term: '信息气味',
    en: 'Information Scent',
    domain: 'web',
    plainExplain: '让用户扫一眼按钮文案就知道点下去会发生什么，绝不猜谜',
    promptSnippet: '强化界面信息气味（Information Scent），每个入口一眼明确结果',
  },
  'visual-hierarchy': {
    id: 'visual-hierarchy',
    term: '视觉层级',
    en: 'Visual Hierarchy',
    domain: 'web',
    plainExplain: '用字号、对比度和留白强行排好主次，眼睛第一秒就落到主按钮上',
    promptSnippet: '重建视觉层级（Visual Hierarchy），每屏只保留唯一主视觉锚点',
  },
  'impact-frames': {
    id: 'impact-frames',
    term: '冲击帧',
    en: 'Impact Frames',
    domain: 'game',
    plainExplain: '重击瞬间插 1–2 帧高反差黑白闪影，把爆发感拉到动画大片级',
    promptSnippet: '在暴击/命中节点加入 2 帧冲击帧（Impact Frames）与受击闪白',
  },
  'k-factor': {
    id: 'k-factor',
    term: '病毒系数 K 值',
    en: 'Viral K-Factor',
    domain: 'product',
    plainExplain: '每个老用户平均能顺手带回几个新用户，K > 1 就能自发滚雪球',
    promptSnippet: '围绕病毒系数（K-Factor > 1）设计内置晒单与双边邀请钩子',
  },
  'aha-moment': {
    id: 'aha-moment',
    term: '3 秒啊哈时刻',
    en: 'Time-to-Aha',
    domain: 'product',
    plainExplain: '把用户第一次喊出“卧槽好用”的时间压缩到 3 秒内，绝不先让注册',
    promptSnippet: '将首次体验路径压缩至 3 秒啊哈时刻（Time-to-Aha），前置体验后置注册',
  },
  'north-star': {
    id: 'north-star',
    term: '北极星指标',
    en: 'North Star Metric',
    domain: 'product',
    plainExplain: '全团队只盯最能代表用户真实爽感的那 1 个数字，砍掉虚荣指标',
    promptSnippet: '锁定唯一北极星指标（North Star Metric）并拆解可验证的周实验',
  },
  'cache-locality': {
    id: 'cache-locality',
    term: 'CPU 缓存局部性',
    en: 'Cache Locality',
    domain: 'code',
    plainExplain: '把常一起读的数据挨着放进连续内存，让 CPU 少跑冤枉路快 10 倍',
    promptSnippet: '优化数据布局提升 CPU 缓存局部性（Cache Locality / SoA 布局）',
  },
  'info-density': {
    id: 'info-density',
    term: '信息密度翻倍',
    en: 'Information Density',
    domain: 'writing',
    plainExplain: '删掉所有铺垫和废话，每一句话都带新事实、反差或可执行动作',
    promptSnippet: '将行文信息密度翻倍，删除全部过渡废话，每句承载具体事实或反差',
  },
};

function resolveCards(ids: string[]): JargonCard[] {
  return ids
    .map((id) => byId(id) ?? EXTRA_CARDS[id])
    .filter((c): c is JargonCard => Boolean(c))
    .slice(0, 3);
}

/**
 * Lightweight (~20KB) zero-network local Passive Jargon Radar dictionary.
 * Maps everyday vague phrases to 3 high-leverage expert terms in < 16ms.
 */
const PASSIVE_DICTIONARY: JargonTriggerEntry[] = [
  {
    trigger: /不够丝滑|不丝滑|卡卡的|生硬|死板|不跟手/,
    label: '不够丝滑',
    cards: resolveCards(['optimistic-ui', 'perceived-latency', 'spring-physics']),
  },
  {
    trigger: /打击感差|没打击感|手感差|手感飘|操作别扭/,
    label: '打击感差',
    cards: resolveCards(['hitstop', 'impact-frames', 'coyote-time']),
  },
  {
    trigger: /界面太乱|太乱|太杂|好丑|土|不够高级|不知道点哪/,
    label: '界面太乱',
    cards: resolveCards(['progressive-disclosure', 'info-scent', 'visual-hierarchy']),
  },
  {
    trigger: /太慢了|跑得慢|很慢|卡顿|性能差/,
    label: '太慢了',
    cards: resolveCards(['zero-copy', 'cache-locality', 'property-testing']),
  },
  {
    trigger: /容易崩|老出bug|改完又坏|不稳定/i,
    label: '容易崩',
    cards: resolveCards(['property-testing', 'idempotency', 'zero-copy']),
  },
  {
    trigger: /没人看|没流量|不吸睛|平淡|像ai写的|ai味/i,
    label: '像 AI 写的 / 没流量',
    cards: resolveCards(['hook-density', 'scqa-structure', 'info-density']),
  },
  {
    trigger: /没转化|留不住人|怎么火|怎么推广|怎么传播|不够爆/,
    label: '没转化 / 怎么火',
    cards: resolveCards(['k-factor', 'aha-moment', 'north-star']),
  },
  {
    trigger: /简历.*普通|简历.*没亮点|投了没回复/,
    label: '简历没亮点',
    cards: resolveCards(['star-quant', 'ats-density', 'info-density']),
  },
];

export function scanPassiveJargon(rawInput: string): JargonRadarResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const text = rawInput.trim();
  if (text.length < 2) {
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return { triggered: false, cards: [], elapsedMs: Number((t1 - t0).toFixed(3)) };
  }

  for (const entry of PASSIVE_DICTIONARY) {
    if (entry.trigger.test(text)) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        triggered: true,
        triggerWord: entry.label,
        cards: entry.cards,
        elapsedMs: Number((t1 - t0).toFixed(3)),
      };
    }
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { triggered: false, cards: [], elapsedMs: Number((t1 - t0).toFixed(3)) };
}
