import { routeIntent } from '@deluluprompt/core';
import { NextResponse } from 'next/server';
import { buildCorsHeaders, handleCorsPreflight } from '@/lib/cors';
import {
  checkAndConsumeGlobalBudget,
  checkSlidingWindowRateLimit,
} from '@/lib/rateLimit';

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}


interface BlindspotCard {
  id: string;
  tag: string;
  title: string;
  why: string;
}

const BATCH_LENSES = [
  ['掀桌子方向', '核心能力上限', '体验/交互暗角', '防翻车与验收'],
  ['创作心流加速', '二次编辑自由度', '传播与炫耀钩子', '新手 3 秒上手'],
  ['资产复用与组合', '极端场景边界', '效率数量级跃升', '差异化护城河'],
  ['多模态/微反馈细节', '容错与撤销机制', '商业转化杠杆', '长期留存闭环'],
];

function extractScopeFallback(input: string): string {
  const negMatch = input.match(/(?:不是|非)([^，。,\n]{2,16})[，,\s]*(?:而是|只要|只做)([^，。,\n]{2,20})/);
  if (negMatch) {
    return `聚焦：${negMatch[2].trim()} ｜ 排除：${negMatch[1].trim()}`;
  }
  const short = input.trim().slice(0, 26);
  return `聚焦：${short}${input.trim().length > 26 ? '…' : ''} ｜ 排除：空洞套话与表面小修小补`;
}

function buildLocalBlindspots(input: string, batchIdx: number): BlindspotCard[] {
  const lenses = BATCH_LENSES[batchIdx % BATCH_LENSES.length];
  const track = routeIntent(input).track;

  const subject =
    track === 'code'
      ? '核心代码与架构'
      : track === 'writing'
        ? '文案与表达结构'
        : track === 'product'
          ? '产品体验与流程'
          : '当前方案与决策';

  const banks: Record<number, Array<[string, string]>> = {
    0: [
      [`推翻${subject}隐含前提，寻找跳过冗余环节的捷径`, '避免在错误假设上用力过猛，直接给出颠覆常规的更高维解法'],
      [`把${subject}的硬指标拉到行业 Top 0.1% 天花板`, '补齐普通人说不出口的专业机制、性能与效果极限要求'],
      [`补齐 3 秒啊哈时刻与零认知负荷暗角细节`, '消除用户第一眼的迷茫与交互摩擦，制造瞬间惊艳感'],
      [`主动构造最易翻车的 2 个极端反例与验收基准`, '封死 AI 敷衍和纸上谈兵，确保成品经得起真实拷打'],
    ],
    1: [
      [`压缩 50% 冗余步骤，让${subject}进入零阻力心流`, '把多步来回折腾压缩成 1 步直达结果'],
      [`赋予用户随时微调、撤销与分支对比的自由度`, '避免黑盒一次性输出导致难以二次掌控'],
      [`内置让人忍不住截屏转发的「可视化对比/战报」钩子`, '把惊艳结果本身变成自传播载体'],
      [`做到零教程、3 秒内看懂下一步点哪里`, '用清晰的信息气味替代冗长说明文字'],
    ],
    2: [
      [`将${subject}沉淀为可复用资产与组合模块`, '一次打磨，后续同类场景 10 倍提效'],
      [`覆盖弱网、超长输入、异常数据等极端边界`, '防止演示完美但真实上线立刻崩溃'],
      [`从第一性原理重构瓶颈，追求数量级效率跃升`, '拒绝治标不治本的局部补丁'],
      [`提炼竞争对手 3 个月内抄不走的差异化体验护城河`, '拉开与平庸同类工具的代差'],
    ],
    3: [
      [`加入恰到好处的微反馈与物理级顺滑过渡`, '让感官质感从“能用”跃升到“爱不释手”'],
      [`设计无损回退与防误操作安全网`, '让用户敢放手尝试而零心理负担'],
      [`围绕核心爽感瞬间设计零摩擦付费转化点`, '在价值峰值自然转化而非生硬阻断'],
      [`建立多轮越用越懂你的正反馈闭环`, '让留存来自真实提效而非强提醒'],
    ],
  };

  const picked = banks[batchIdx % 4];
  return picked.map(([title, why], idx) => ({
    id: `${batchIdx}_${idx + 1}`,
    tag: lenses[idx],
    title,
    why,
  }));
}

export async function POST(request: Request) {
  const corsHeaders = buildCorsHeaders(request);
  let body: {
    input?: string;
    userProfile?: string;
    excludeTitles?: string[];
    batchIndex?: number;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON' },
      { status: 400, headers: corsHeaders }
    );
  }

  const input = (body.input ?? '').trim();
  if (!input) {
    return NextResponse.json(
      { error: 'Missing input' },
      { status: 400, headers: corsHeaders }
    );
  }

  const batchIdx = body.batchIndex ?? 0;
  const lenses = BATCH_LENSES[batchIdx % BATCH_LENSES.length];
  const excluded = (body.excludeTitles ?? []).slice(-16);

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  const installId =
    request.headers.get('x-delulu-install-id')?.trim() || `ip:${ip}`;
  const rate = checkSlidingWindowRateLimit(`blindspots:${installId}`, 12, 60_000);

  const apiKey = process.env.DELULU_LLM_API_KEY;
  const baseUrl = (
    process.env.DELULU_LLM_BASE_URL || 'https://api.openai.com/v1'
  ).replace(/\/+$/, '');
  const model = process.env.DELULU_LLM_MODEL || 'gpt-4o-mini';

  if (apiKey && rate.allowed && checkAndConsumeGlobalBudget()) {
    const excludeBlock =
      excluded.length > 0
        ? [
            '',
            '【绝对禁止重复】以下角度已展示过，本次必须给出完全不同维度的 4 个全新切入点：',
            ...excluded.map((t, i) => `${i + 1}. ${t}`),
          ].join('\n')
        : '';

    const profileHint = body.userProfile?.trim()
      ? `【用户身份与品味底色】：${body.userProfile.trim()}（盲区维度请贴合该用户真实视角）`
      : '';

    const discoverPrompt = [
      '你是 DeluluPrompt「精准意图理解 + 认知破壁雷达」。',
      '【第一步：精准读懂否定词与真实边界（最高优先级！）】仔细识别“不是 A 而是 B / 非 XX 而是 YY”，绝不允许被排除的词带偏。',
      profileHint,
      `【第二步：按本轮 4 个透镜生成 4 张高度紧扣用户原话的盲区卡片】：1) ${lenses[0]}  2) ${lenses[1]}  3) ${lenses[2]}  4) ${lenses[3]}。`,
      '目标：挖出超出人类常规认知和现有最高值的维度。',
      excludeBlock,
      '严格只返回 JSON 对象：{"scopeSummary":"聚焦：... ｜ 排除：...","cards":[{"id":"1","tag":"透镜名","title":"<=20字具体方向","why":"<=36字大白话价值"}]}',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: Math.min(1.0, 0.8 + batchIdx * 0.05),
          max_tokens: 850,
          messages: [
            { role: 'system', content: discoverPrompt },
            { role: 'user', content: input },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const raw = data.choices?.[0]?.message?.content?.trim() || '';
        const objMatch = raw.match(/\{[\s\S]*\}/);
        if (objMatch) {
          const parsed = JSON.parse(objMatch[0]) as {
            scopeSummary?: string;
            cards?: BlindspotCard[];
          };
          const valid = (parsed.cards ?? [])
            .filter((c) => c && c.title && c.why)
            .slice(0, 4)
            .map((c, idx) => ({
              id: `${batchIdx}_${idx + 1}`,
              tag: c.tag || lenses[idx],
              title: c.title.trim(),
              why: c.why.trim(),
            }));
          if (valid.length >= 2) {
            return NextResponse.json(
              {
                ok: true,
                source: 'ai',
                scopeSummary: (parsed.scopeSummary || '').trim(),
                cards: valid,
              },
              { headers: corsHeaders }
            );
          }
        }
      }
    } catch {
      // Seamless local fallback below
    }
  }

  return NextResponse.json(
    {
      ok: true,
      source: 'local',
      scopeSummary: extractScopeFallback(input),
      cards: buildLocalBlindspots(input, batchIdx),
    },
    {
      headers: {
        ...corsHeaders,
        ...(rate.allowed ? {} : { 'X-Delulu-Rate-Limited': '1' }),
      },
    }
  );
}
