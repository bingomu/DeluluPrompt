import type { SlopDetectionResult, SlopMatch } from './types.js';

interface SlopRule {
  pattern: RegExp;
  category: SlopMatch['category'];
}

const SLOP_RULES: SlopRule[] = [
  // Omission / laziness
  { pattern: /此处略过|这里略过|略去细节|篇幅有限|不再赘述/g, category: 'omission' },
  { pattern: /同理可得|依此类推|其余部分类似|以此类推/g, category: 'omission' },
  { pattern: /你可以自行补充|请自行完善|留给你自行实现|根据实际情况自行调整/g, category: 'omission' },
  { pattern: /left as an exercise|rest of (the )?code (remains|is) unchanged|similarly for the rest|implement the rest/gi, category: 'omission' },
  { pattern: /\/\/\s*\.\.\.\s*(其余|省略|rest|todo|existing code)/gi, category: 'omission' },

  // Hand-waving without empirical proof
  { pattern: /应该会更快|应该能提升|理论上会更好|大概可以解决|通常会更流畅/g, category: 'handwave' },
  { pattern: /should be faster|should improve|probably works|in theory this/gi, category: 'handwave' },

  // AI filler / sycophancy
  { pattern: /这是一个很好的问题|你提出了一个非常好的问题|非常棒的想法/g, category: 'filler' },
  { pattern: /总的来说|综上所述|需要注意的是|值得注意的是/g, category: 'filler' },
  { pattern: /as an ai( language model)?|that'?s a great question|it'?s worth noting/gi, category: 'filler' },
];

function extractExcerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 18);
  const end = Math.min(text.length, index + length + 22);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

/**
 * 100% local regex Slop Detector for AI replies.
 * Detects omissions, hand-waving, and robotic AI filler in < 2ms.
 */
export function detectAiSlop(replyText: string): SlopDetectionResult {
  const clean = replyText.trim();
  if (clean.length < 15) {
    return { hasSlop: false, count: 0, matches: [], whipPrompt: '' };
  }

  const matches: SlopMatch[] = [];
  const seenPhrases = new Set<string>();

  for (const rule of SLOP_RULES) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(clean)) !== null) {
      const phrase = m[0];
      const key = `${phrase.toLowerCase()}@${Math.floor(m.index / 40)}`;
      if (!seenPhrases.has(key)) {
        seenPhrases.add(key);
        matches.push({
          phrase,
          category: rule.category,
          excerpt: extractExcerpt(clean, m.index, phrase.length),
        });
      }
      if (matches.length >= 8) break;
    }
    if (matches.length >= 8) break;
  }

  if (matches.length === 0) {
    return { hasSlop: false, count: 0, matches: [], whipPrompt: '' };
  }

  const bulletList = matches
    .slice(0, 5)
    .map((item, i) => `${i + 1}. 「${item.phrase}」 → 原文片段：${item.excerpt}`)
    .join('\n');

  const whipPrompt = [
    `🚨 抓到你刚才回复里存在 ${matches.length} 处敷衍/省略：`,
    bulletList,
    '',
    '【一键鞭尸重写指令 · LOCK IN】',
    '严禁省略任何步骤、代码或细节，把上述全部敷衍部分 100% 补全为可直接落地的完整成品，并给出修改前后的实证对比数据或可复现验证方式。不许再写“此处略过 / 自行补充 / 应该更快”！',
  ].join('\n');

  return {
    hasSlop: true,
    count: matches.length,
    matches,
    whipPrompt,
  };
}
