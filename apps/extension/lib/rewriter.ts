import {
  buildHeroWishPrompt,
  buildLLMSystemPrompt,
  generateRewriteVariants,
  parseLLMResponse,
  rewriteLocally,
  type DeluluLevel,
  type RewriteRequest,
  type RewriteResult,
} from '@deluluprompt/core';
import type { ExtensionSettings } from './storage';

export const WEB_ORIGIN =
  (import.meta.env.VITE_DELULU_WEB_ORIGIN as string | undefined)?.replace(
    /\/$/,
    ''
  ) || 'https://delulu.kitseed.app';

export interface ExecuteRewriteOutcome {
  result: RewriteResult;
  paywallTriggered: boolean;
  remainingDaily: number | null;
}

export interface ExtensionBlindspotCard {
  id: string;
  tag: string;
  title: string;
  why: string;
}

export interface GenerateWishResult {
  text: string;
  engine: 'personal' | 'cloud' | 'local';
}

interface RelayFetchResult {
  ok: boolean;
  status: number;
  text: string;
  error?: string;
}

async function relayFetch(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }
): Promise<RelayFetchResult> {
  const timeoutMs = options.timeoutMs ?? 60000;

  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const relayed = await new Promise<RelayFetchResult | undefined>(
        (resolve) => {
          chrome.runtime.sendMessage(
            {
              type: 'DELULU_FETCH',
              url,
              method: options.method || 'POST',
              headers: options.headers,
              body: options.body,
              timeoutMs,
            },
            (response: RelayFetchResult | undefined) => {
              if (chrome.runtime.lastError) {
                resolve(undefined);
                return;
              }
              resolve(response);
            }
          );
        }
      );
      if (relayed && typeof relayed.status === 'number') {
        return relayed;
      }
    } catch {
      // Fall through to direct fetch when background worker is unavailable
    }
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: options.method || 'POST',
      signal: controller.signal,
      headers: options.headers,
      body: options.body,
    });
    const text = await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      text: '',
      error: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function buildUniversalCompilerSystemPrompt(params: {
  level: DeluluLevel;
  userProfile?: string;
  scopeSummary?: string;
  selectedBlindspots?: ExtensionBlindspotCard[];
  boostLevel?: number;
  pageContext?: string;
}): string {
  const toneGuide =
    params.level === 'mild'
      ? '【强度：克制精准】直接切中要害，不浮夸、不说教，给出清晰的目标边界、3 条核心执行要求与可验证的交付标准。'
      : params.level === 'xqc'
        ? '【强度：狂暴破局】彻底掀桌子，强迫 AI 先质疑用户原始前提中的 2 个局限假设，再给出 3 条真正互相冲突的路线（常规解 / 10× 激进解 / 反常识破局解），补齐所有容易翻车的盲区，最后必须做自残式证伪与可量化验收标准。'
        : '【强度：100× 妄想拉满】把用户的模糊愿望直接编译成行业 Top 0.1% 专家级的结构化可执行提示词：先质疑前提、再给冲突方案或顶级执行框架、补齐专业盲区、给出可量化验收与直接可用的完整成品要求，禁止空话套话与半成品。';

  const boostGuide =
    (params.boostLevel ?? 0) > 0
      ? `【额外加压 ×${params.boostLevel}】比上一版更尖锐、更具体、标准更苛刻：必须明确排除平庸常规解，强制要求反常识洞察、极端边界压测与零占位符完整交付。`
      : '';

  const profileLine = params.userProfile?.trim()
    ? `【用户身份与品味底色（静默融入，不要生硬复述）】${params.userProfile.trim()}`
    : '';

  const scopeLine = params.scopeSummary?.trim()
    ? `【严格范围锁（绝对不可跑偏）】${params.scopeSummary.trim()}`
    : '';

  const blindspotBlock =
    params.selectedBlindspots && params.selectedBlindspots.length > 0
      ? `【必须深度融入的破盲区维度】\n${params.selectedBlindspots
          .map((c, i) => `${i + 1}. ${c.tag}：${c.title}（${c.why}）`)
          .join('\n')}`
      : '';

  const pageContextBlock = params.pageContext?.trim()
    ? `${params.pageContext.trim()}\n（融合规则：只采信上述已感知到的页面字段/段落/焦点，绝不编造页面中不存在的细节；若需要指代页面元素，请保留如 [p1] / [field:...] 等锚点。）`
    : '';

  return [
    '你是 DeluluPrompt 提示词编译器。你的唯一任务是把用户的大白话愿望，改写成一段「用户可以直接复制发送给任意 AI 的高质量提示词」。',
    '铁律：',
    '1. 你的输出本身必须是「给 AI 看的提示词」，绝不要自己去回答用户的问题，也不要加开场寒暄、不要加“好的，以下是为你生成的提示词”之类的废话。',
    '2. 保持 100% 领域中立：无论用户问的是写作、设计、SEO/GEO、营销、产品、职场、学习、代码还是造 Agent/Skill，都严格贴合该领域的顶级行家标准，绝不强行塞入无关的编程/工程术语。',
    '3. 使用清晰易读的 Markdown 排版（分段、小标题、要点列表），避免挤成一坨难以阅读的长文本。',
    '4. 完整输出，严禁在末尾截断或留占位符。',
    toneGuide,
    boostGuide,
    profileLine,
    scopeLine,
    pageContextBlock,
    blindspotBlock,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildLocalWishFallback(params: {
  input: string;
  level: DeluluLevel;
  userProfile?: string;
  scopeSummary?: string;
  selectedBlindspots?: ExtensionBlindspotCard[];
  boostLevel?: number;
  pageContext?: string;
}): string {
  const variants = generateRewriteVariants(params.input, {
    capsule: null,
    flags: {
      empirical: true,
      safetyRails: true,
      noQuickFixes: params.level !== 'mild',
    },
    jargonTerms: [],
    intensityBoost: params.boostLevel ?? 0,
  });
  const targetId =
    params.level === 'mild'
      ? 'clear'
      : params.level === 'xqc'
        ? 'xqc'
        : 'potato';
  const picked =
    variants.find((v) => v.id === targetId) ?? variants[1] ?? variants[0];
  const base = picked ? buildHeroWishPrompt(picked.result) : params.input;

  const parts: string[] = [];
  if ((params.boostLevel ?? 0) > 0) {
    parts.push(
      `> **加压 ×${params.boostLevel}**：严禁常规平庸解，先质疑原始前提，再给出行业 Top 0.1% 级可落地完整方案。`
    );
  }
  if (params.userProfile?.trim()) {
    parts.push(`**背景与标准偏好**：${params.userProfile.trim()}`);
  }
  if (params.scopeSummary?.trim()) {
    parts.push(`**范围硬锁**：${params.scopeSummary.trim()}`);
  }
  if (params.pageContext?.trim()) {
    parts.push(`### 已感知的当前网页现场\n${params.pageContext.trim()}`);
  }
  parts.push(base);
  if (params.selectedBlindspots && params.selectedBlindspots.length > 0) {
    parts.push(
      `### 必须补齐的破盲区维度\n${params.selectedBlindspots
        .map((c, i) => `${i + 1}. **${c.tag}**：${c.title}（${c.why}）`)
        .join('\n')}`
    );
  }
  return parts.join('\n\n');
}

/**
 * Universal 3-tier DeluluPrompt compiler matching Desktop v2.3.3 & Web v2.4.0:
 * 1. Personal BYOK AI (max_tokens: 6144, zero truncation)
 * 2. Cloud AI proxy (/api/delulu)
 * 3. Instant local fallback (works offline, never fails)
 */
export async function generateWishPromptForExtension(params: {
  input: string;
  level: DeluluLevel;
  settings: ExtensionSettings;
  userProfile?: string;
  scopeSummary?: string;
  selectedBlindspots?: ExtensionBlindspotCard[];
  boostLevel?: number;
  pageContext?: string;
}): Promise<GenerateWishResult> {
  const cleanInput = params.input.trim();
  const profile = params.userProfile ?? params.settings.userProfile ?? '';
  const pageContext = params.pageContext?.trim() || '';

  // 1. Personal BYOK path (full 6144 token budget, domain-agnostic)
  if (params.settings.byok.enabled && params.settings.byok.apiKey.trim()) {
    try {
      const baseUrl = params.settings.byok.baseUrl.replace(/\/+$/, '');
      const systemPrompt = buildUniversalCompilerSystemPrompt({
        level: params.level,
        userProfile: profile,
        scopeSummary: params.scopeSummary,
        selectedBlindspots: params.selectedBlindspots,
        boostLevel: params.boostLevel,
        pageContext,
      });

      const res = await relayFetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        timeoutMs: 90000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.settings.byok.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: params.settings.byok.model || 'gpt-4o-mini',
          temperature: params.level === 'xqc' ? 0.85 : 0.65,
          max_tokens: 6144,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: cleanInput },
          ],
        }),
      });
      if (res.ok && res.text) {
        const json = JSON.parse(res.text) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content?.trim();
        if (content && content.length >= 20) {
          return { text: content, engine: 'personal' };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 2. Cloud AI endpoint (/api/delulu) — skipped for Geek BYOK-only license
  if (params.settings.license.tier !== 'geek') {
    const endpoint =
      params.settings.edgeEndpoint.trim() || `${WEB_ORIGIN}/api/delulu`;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Delulu-Client': 'extension',
        'X-Delulu-Client-Version': '1.1.1',
        'X-Delulu-Schema-Version': '2',
        'X-Delulu-Install-Id': params.settings.installId || 'anon',
      };
      if (params.settings.license.key) {
        headers['X-Delulu-License-Key'] = params.settings.license.key;
      }
      const res = await relayFetch(endpoint, {
        method: 'POST',
        timeoutMs: 45000,
        headers,
        body: JSON.stringify({
          input: pageContext ? `${cleanInput}\n\n${pageContext}` : cleanInput,
          level: params.level,
          userProfile: profile,
          scopeSummary: params.scopeSummary || '',
          selectedBlindspots: (params.selectedBlindspots || []).map((c) => ({
            tag: c.tag,
            title: c.title,
            why: c.why,
          })),
          boostLevel: params.boostLevel || 0,
        }),
      });
      if (res.ok && res.text) {
        const data = JSON.parse(res.text) as {
          prompt?: string;
          rewritten?: string;
        };
        const content = (data.prompt || data.rewritten || '').trim();
        if (content && content.length >= 20) {
          return { text: content, engine: 'cloud' };
        }
      }
    } catch {
      // Fall through cleanly to instant local engine
    }
  }

  // 3. Instant local engine fallback
  return {
    text: buildLocalWishFallback({
      input: cleanInput,
      level: params.level,
      userProfile: profile,
      scopeSummary: params.scopeSummary,
      selectedBlindspots: params.selectedBlindspots,
      boostLevel: params.boostLevel,
      pageContext,
    }),
    engine: 'local',
  };
}

/**
 * Legacy structured rewrite export kept for backwards compatibility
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
  if (settings.byok.enabled && settings.byok.apiKey.trim()) {
    try {
      const baseUrl = settings.byok.baseUrl.replace(/\/+$/, '');
      const res = await relayFetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        timeoutMs: 90000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.byok.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: settings.byok.model || 'gpt-4o-mini',
          temperature: req.level === 'xqc' ? 0.85 : 0.65,
          max_tokens: 6144,
          messages: [
            { role: 'system', content: buildLLMSystemPrompt(req) },
            { role: 'user', content: req.input },
          ],
        }),
      });
      if (res.ok && res.text) {
        const json = JSON.parse(res.text) as {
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

  return {
    result: rewriteLocally(req),
    paywallTriggered: false,
    remainingDaily: null,
  };
}

const EXT_LENSES = [
  ['掀桌子方向', '核心能力上限', '体验/交互暗角', '防翻车与验收'],
  ['效率数量级跃升', '二次复用自由度', '传播与惊艳钩子', '新手零摩擦上手'],
  ['差异化护城河', '极端场景边界', '长期演进结构', '成本与收益杠杆'],
];

export async function discoverBlindspotsForExtension(params: {
  input: string;
  settings: ExtensionSettings;
  excludeTitles?: string[];
  batchIndex?: number;
  pageContext?: string;
}): Promise<{
  scopeSummary: string;
  cards: ExtensionBlindspotCard[];
}> {
  const batchIdx = params.batchIndex ?? 0;
  const lenses = EXT_LENSES[batchIdx % EXT_LENSES.length];
  const excluded = (params.excludeTitles ?? []).slice(-12);

  // 1. Personal BYOK direct LLM discovery
  if (params.settings.byok.enabled && params.settings.byok.apiKey.trim()) {
    const baseUrl = params.settings.byok.baseUrl.replace(/\/+$/, '');
    const prompt = [
      '你是 DeluluPrompt「精准意图理解 + 认知破壁雷达」。',
      '先精准识别否定词（不是A而是B），绝不跑偏到被排除的内容；严格贴合用户自身领域（不强塞无关代码术语）。',
      params.settings.userProfile?.trim()
        ? `用户背景：${params.settings.userProfile.trim()}`
        : '',
      `按 4 个透镜生成 4 张高度紧扣原话的盲区卡片：1) ${lenses[0]} 2) ${lenses[1]} 3) ${lenses[2]} 4) ${lenses[3]}。`,
      excluded.length > 0 ? `禁止重复：${excluded.join('；')}` : '',
      '严格只返回 JSON：{"scopeSummary":"聚焦：... ｜ 排除：...","cards":[{"id":"1","tag":"...","title":"<=18字","why":"<=32字"}]}',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await relayFetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        timeoutMs: 45000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.settings.byok.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: params.settings.byok.model || 'gpt-4o-mini',
          temperature: 0.85,
          max_tokens: 800,
          messages: [
            { role: 'system', content: prompt },
            {
              role: 'user',
              content: params.pageContext?.trim()
                ? `${params.input}\n\n${params.pageContext.trim()}`
                : params.input,
            },
          ],
        }),
      });
      if (res.ok && res.text) {
        const json = JSON.parse(res.text) as {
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

  // 2. Cloud /api/blindspots fallback for Free/Pro users
  if (params.settings.license.tier !== 'geek') {
    try {
      const res = await relayFetch(`${WEB_ORIGIN}/api/blindspots`, {
        method: 'POST',
        timeoutMs: 30000,
        headers: {
          'Content-Type': 'application/json',
          'X-Delulu-Client': 'extension',
          'X-Delulu-Client-Version': '1.1.1',
          'X-Delulu-Schema-Version': '2',
          'X-Delulu-Install-Id': params.settings.installId || 'anon',
        },
        body: JSON.stringify({
          input: params.pageContext?.trim()
            ? `${params.input}\n\n${params.pageContext.trim()}`
            : params.input,
          userProfile: params.settings.userProfile || '',
          excludeTitles: excluded,
          batchIndex: batchIdx,
        }),
      });
      if (res.ok && res.text) {
        const parsed = JSON.parse(res.text) as {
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
    } catch {
      // Fallback below
    }
  }

  // 3. Instant local fallback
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
        title: '补齐 3 秒惊艳时刻与零认知负荷体验暗角',
        why: '消除使用摩擦与冗余噪音，让结果一眼好用',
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
