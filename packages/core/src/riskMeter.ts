import type { RiskAssessment } from './types.js';

const VAGUE_WORDS = [
  /优化一下/,
  /改改|改一下|润色一下/,
  /帮我(写|做|整|搞|弄)一个?/,
  /差不多|更好一点|更高级|更丝滑|好看一点|专业一点/,
  /看看有没有问题|有什么想法|加强优化/,
  /improve|optimize|make it better|fix this/i,
];

const QUANT_OR_METRIC = /\d+\s*(%|倍|x|×|ms|秒|天|行|万|k|fps|px)/i;
const GUARDRAIL_SIGNALS = /底线|严禁|禁止|不破坏|兼容|保留|约束|前提|边界|不删|全绿/;
const EMPIRICAL_SIGNALS = /对比表|实证|基准|跑分|数据证明|反例|验收|可复现|测试|a\/b/i;

/**
 * Computes real-time AI Slop Risk (0-99%) in < 1ms locally.
 * - Vague short prompts score 85-96% (critical red)
 * - Delulu-rewritten prompts with target + guardrail + empirical drop to 2-4% (safe emerald)
 */
export function assessSlopRisk(rawInput: string): RiskAssessment {
  const text = rawInput.trim();
  if (!text) {
    return {
      score: 0,
      level: 'safe',
      label: '等待输入',
      reasons: [],
    };
  }

  let risk = 58;
  const reasons: string[] = [];

  // 1. Length penalty
  if (text.length <= 12) {
    risk += 28;
    reasons.push('字数过短，缺少上下文');
  } else if (text.length <= 28) {
    risk += 18;
    reasons.push('描述偏短，AI 容易自由发挥敷衍');
  } else if (text.length >= 140) {
    risk -= 18;
  }

  // 2. Vague phrase penalty
  let vagueHits = 0;
  for (const re of VAGUE_WORDS) {
    if (re.test(text)) vagueHits += 1;
  }
  if (vagueHits > 0) {
    risk += Math.min(24, vagueHits * 14);
    reasons.push('包含模糊口语词');
  }

  // 3. Protective signals (Target numbers / Guardrails / Empirical proof)
  const hasQuant = QUANT_OR_METRIC.test(text);
  const hasGuardrail = GUARDRAIL_SIGNALS.test(text);
  const hasEmpirical = EMPIRICAL_SIGNALS.test(text);

  if (hasQuant) {
    risk -= 20;
  } else {
    risk += 8;
    reasons.push('缺少量化目标');
  }

  if (hasGuardrail) {
    risk -= 24;
  } else {
    reasons.push('缺少不可逾越底线');
  }

  if (hasEmpirical) {
    risk -= 26;
  } else {
    reasons.push('缺少实证验收标准');
  }

  // Bonus drop when all 3 Delulu pillars are present
  if (hasQuant && hasGuardrail && hasEmpirical) {
    risk = Math.min(risk, 4);
  }

  const score = Math.max(2, Math.min(98, Math.round(risk)));

  let level: RiskAssessment['level'] = 'safe';
  let label = '极低风险';
  if (score >= 75) {
    level = 'critical';
    label = '极易被 AI 敷衍';
  } else if (score >= 45) {
    level = 'high';
    label = '中等敷衍风险';
  } else if (score >= 15) {
    level = 'medium';
    label = '仍有优化空间';
  } else {
    level = 'safe';
    label = '顶级压迫感 · AI 不敢敷衍';
  }

  return { score, level, label, reasons };
}
