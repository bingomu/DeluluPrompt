import { rewriteLocally } from './engine.js';
import { routeIntent } from './intentRouter.js';
import { assessSlopRisk } from './riskMeter.js';
import type { PromptRoastResult } from './types.js';

export function roastPrompt(rawInput: string): PromptRoastResult {
  const input = rawInput.trim() || '帮我优化一下代码';
  const route = routeIntent(input);
  const risk = assessSlopRisk(input);
  const upgraded = rewriteLocally({
    input,
    level: 'potato',
    flags: {
      empirical: true,
      safetyRails: true,
      noQuickFixes: true,
      xqcMode: false,
    },
  });

  const roastLines: string[] = [];
  if (input.length <= 14) {
    roastLines.push(
      `总共才打了 ${Array.from(input).length} 个字，AI 看完直接原地摸鱼，给你吐两句“应该更好了”就下班。`
    );
  } else if (risk.score >= 70) {
    roastLines.push(
      '这句话温和得像在求 AI 施舍，既没有数量级目标，也没有验收底线，AI 敷衍起来毫无心理负担。'
    );
  } else {
    roastLines.push(
      '方向是对的，但压迫感远远不够——没有逼 AI 拿出前后对比实证，它大概率只会给你交个半成品。'
    );
  }

  const trackQuip: Record<PromptRoastResult['track'], string> = {
    code: '代码场景不锁死兼容底线和跑分表，AI 最爱给你改俩变量名再加个鸡肋缓存交差。',
    product: '产品脑暴不锁死 3 秒留存和裂变 K 值，AI 只会背诵“加强社交分享、做积分体系”这类废话。',
    writing: '文案/简历不禁用 AI 套话、不要求逐句对比，写出来的东西满屏都是“综上所述、家人们谁懂啊”。',
    general: '通用决策不逼它主动找反例自证其伪，AI 只会顺着你的话头当个毫无主见的捧哏。',
  };
  roastLines.push(trackQuip[route.track]);

  let verdictTitle = '重度敷衍高危患者 💀';
  if (risk.score < 20) {
    verdictTitle = '顶级妄想驯兽师 🏆';
  } else if (risk.score < 50) {
    verdictTitle = '轻度客气型提问者 😅';
  } else if (risk.score < 75) {
    verdictTitle = 'AI 摸鱼慈善家 🫠';
  }

  return {
    input,
    track: route.track,
    riskScore: risk.score,
    verdictTitle,
    roastLines,
    upgraded,
  };
}
