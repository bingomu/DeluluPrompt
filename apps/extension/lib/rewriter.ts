import {
  buildLLMSystemPrompt,
  parseLLMResponse,
  rewriteLocally,
  type RewriteRequest,
  type RewriteResult,
} from '@deluluprompt/core';
import type { ExtensionSettings } from './storage';

export interface ExecuteRewriteOutcome {
  result: RewriteResult;
  paywallTriggered: boolean;
  remainingDaily: number | null;
}

/**
 * Zero-failure 3-tier rewrite pipeline:
 * 1. BYOK path (Geek lifetime or user-enabled BYOK) -> zero cloud proxy cost
 * 2. Edge proxy path (Free 5/day or Pro unlimited + Fair Use) -> sends installId & licenseKey
 * 3. Instant local intelligent engine fallback (never hard-blocks or white-screens)
 */
export async function executeRewrite(
  req: RewriteRequest,
  settings: ExtensionSettings
): Promise<RewriteResult> {
  const outcome = await executeRewriteWithMeta(req, settings);
  return outcome.result;
}

export async function executeRewriteWithMeta(
  req: RewriteRequest,
  settings: ExtensionSettings
): Promise<ExecuteRewriteOutcome> {
  // 1. BYOK path (required for Geek lifetime zero proxy cost, optional for Free/Pro)
  if (settings.byok.enabled && settings.byok.apiKey.trim()) {
    try {
      const baseUrl = settings.byok.baseUrl.replace(/\/+$/, '');
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.byok.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: settings.byok.model || 'gpt-4o-mini',
          temperature: req.level === 'xqc' ? 0.85 : 0.65,
          messages: [
            { role: 'system', content: buildLLMSystemPrompt(req) },
            { role: 'user', content: req.input },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          return {
            result: parseLLMResponse(content, req, 'byok'),
            paywallTriggered: false,
            remainingDaily: null,
          };
        }
      }
    } catch {
      // Seamless fallback to local engine
    }
  }

  // Geek lifetime enforces BYOK only (zero cloud proxy cost)
  if (settings.license.tier === 'geek') {
    return {
      result: rewriteLocally(req),
      paywallTriggered: false,
      remainingDaily: null,
    };
  }

  // 2. Edge proxy path (Free 5/day sliding window or Pro unlimited + Fair Use)
  if (settings.edgeEndpoint.trim()) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Delulu-Install-Id': settings.installId || 'anon',
      };
      if (settings.license.key) {
        headers['X-Delulu-License-Key'] = settings.license.key;
      }

      const res = await fetch(settings.edgeEndpoint.trim(), {
        method: 'POST',
        headers,
        body: JSON.stringify(req),
      });
      if (res.ok) {
        const data = (await res.json()) as RewriteResult;
        const paywallTriggered = res.headers.get('X-Delulu-Paywall') === '1';
        const remHeader = res.headers.get('X-Delulu-Remaining');
        const remainingDaily =
          remHeader !== null ? Number(remHeader) : null;
        if (data && data.rewritten && Array.isArray(data.segments)) {
          return { result: data, paywallTriggered, remainingDaily };
        }
      }
    } catch {
      // Seamless fallback to local engine
    }
  }

  // 3. Instant local intelligent engine
  return {
    result: rewriteLocally(req),
    paywallTriggered: false,
    remainingDaily: null,
  };
}

export interface ExtensionBlindspotCard {
  id: string;
  tag: string;
  title: string;
  why: string;
}

const EXT_LENSES = [
  ['掀桌子方向', '核心能力上限', '体验/交互暗角', '防翻车与验收'],
  ['创作心流加速', '二次编辑自由度', '传播与炫耀钩子', '新手 3 秒上手'],
  ['资产复用与组合', '极端场景边界', '效率数量级跃升', '差异化护城河'],
];

export async function discoverBlindspotsForExtension(params: {
  input: string;
  settings: ExtensionSettings;
  excludeTitles?: string[];
  batchIndex?: number;
}): Promise<{
  scopeSummary: string;
  cards: ExtensionBlindspotCard[];
}> {
  const batchIdx = params.batchIndex ?? 0;
  const lenses = EXT_LENSES[batchIdx % EXT_LENSES.length];
  const excluded = (params.excludeTitles ?? []).slice(-12);

  // 1. BYOK direct LLM discovery if configured
  if (params.settings.byok.enabled && params.settings.byok.apiKey.trim()) {
    const baseUrl = params.settings.byok.baseUrl.replace(/\/+$/, '');
    const prompt = [
      '你是 DeluluPrompt「精准意图理解 + 认知破壁雷达」。',
      '先精准识别否定词（不是A而是B），绝不跑偏到被排除的内容。',
      `按 4 个透镜生成 4 张高度紧扣原话的盲区卡片：1) ${lenses[0]} 2) ${lenses[1]} 3) ${lenses[2]} 4) ${lenses[3]}。`,
      excluded.length > 0 ? `禁止重复：${excluded.join('；')}` : '',
      '严格只返回 JSON：{"scopeSummary":"聚焦：... ｜ 排除：...","cards":[{"id":"1","tag":"...","title":"<=18字","why":"<=32字"}]}',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.settings.byok.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: params.settings.byok.model || 'gpt-4o-mini',
          temperature: 0.85,
          max_tokens: 750,
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: params.input },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const raw = json.choices?.[0]?.message?.content || '';
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as {
            scopeSummary?: string;
            cards?: ExtensionBlindspotCard[];
          };
          const valid = (parsed.cards ?? [])
            .filter((c) => c && c.title && c.why)
            .slice(0, 4)
            .map((c, i) => ({
              id: `${batchIdx}_${i + 1}`,
              tag: c.tag || lenses[i],
              title: c.title.trim(),
              why: c.why.trim(),
            }));
          if (valid.length >= 2) {
            return { scopeSummary: parsed.scopeSummary || '', cards: valid };
          }
        }
      }
    } catch {
      // Fallback below
    }
  }

  // 2. Instant local fallback
  const negMatch = params.input.match(
    /(?:不是|非)([^，。,\n]{2,14})[，,\s]*(?:而是|只要|只做)([^，。,\n]{2,18})/
  );
  const scopeSummary = negMatch
    ? `聚焦：${negMatch[2].trim()} ｜ 排除：${negMatch[1].trim()}`
    : `聚焦：${params.input.slice(0, 22)}${params.input.length > 22 ? '…' : ''} ｜ 排除：空洞套话`;

  return {
    scopeSummary,
    cards: [
      {
        id: `${batchIdx}_1`,
        tag: lenses[0],
        title: '质疑原有前提，寻找颠覆常规的更高维解法',
        why: '避免在错误假设上用力过猛，跳过冗余环节',
      },
      {
        id: `${batchIdx}_2`,
        tag: lenses[1],
        title: '把核心标准推过人类常规最高值（Top 0.1%）',
        why: '补齐普通人说不出口的专业机制与硬指标',
      },
      {
        id: `${batchIdx}_3`,
        tag: lenses[2],
        title: '补齐 3 秒啊哈时刻与零认知负荷体验暗角',
        why: '消除交互摩擦与视觉噪音，让结果一眼惊艳',
      },
      {
        id: `${batchIdx}_4`,
        tag: lenses[3],
        title: '主动构造 2 个致命反例与可量化验证法',
        why: '封死 AI 敷衍，确保方案落地经得起真实拷打',
      },
    ],
  };
}
