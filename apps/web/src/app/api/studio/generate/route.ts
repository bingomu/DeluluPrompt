import { NextResponse } from 'next/server';
import type {
  LibraryCategory,
  LibraryTemplate,
  TemplateArtifact,
} from '@/data/libraryData';

type ConcreteCategory = Exclude<LibraryCategory, 'all'>;

function isLocalAuthorized(req: Request): boolean {
  const host = req.headers.get('host') || '';
  if (
    process.env.NODE_ENV !== 'production' &&
    (host.startsWith('localhost') || host.startsWith('127.0.0.1'))
  ) {
    return true;
  }
  const secret = process.env.STUDIO_ADMIN_SECRET;
  if (secret && req.headers.get('x-studio-secret') === secret) {
    return true;
  }
  return false;
}

function buildFallbackArtifact(
  category: ConcreteCategory,
  topic: string,
  idx: number
): TemplateArtifact {
  switch (category) {
    case 'skill':
      return {
        kind: 'skill-md',
        filename: `${topic.slice(0, 12).replace(/\s+/g, '-')}-skill-${idx + 1}/SKILL.md`,
        badge: '跨平台即插即用',
        triggerLine: `命中「${topic}」核心任务时触发`,
        guardrailLine: '严禁跳过自检门禁 / 零占位符交付',
        steps: ['① 诊断前提', '② 分步执行', '③ 量化验收'],
      };
    case 'design':
      return {
        kind: 'design-artboard',
        swatches: ['#09090B', '#FBBF24', '#F3E2B8', '#C73322'],
        styleTag: 'Editorial Craft',
        metric: `转化 +${(2.1 + idx * 0.4).toFixed(1)}×`,
        canvasHeadline: `${topic} · 3 秒视觉破局`,
        canvasCta: '高对比令牌',
        deliverable: '精确色板 + 构图网格 + 响应式代码',
      };
    case 'writing':
      return {
        kind: 'copy-note',
        channelTag: `${topic} 实测成稿`,
        engagement: `★ 收藏率 ${(7.8 + idx * 1.1).toFixed(1)}%`,
        hookExcerpt: `做${topic}别再用 AI 味套话了——把这 3 个反常识切口放第一句，完读率直接翻倍。`,
        tags: ['零 AI 味', '0.8 秒停滑', '附评论引信'],
      };
    case 'code':
      return {
        kind: 'terminal-diff',
        command: `bench --target=${topic.slice(0, 16)}`,
        speedup: `提速 ${12 + idx * 8}×`,
        beforeLine: 'p99: 840ms | 隐性瓶颈未定位',
        afterLine: 'p99:  24ms | 附压测脚本与回滚预案',
      };
    case 'bot':
      return {
        kind: 'bot-chat',
        botName: `${topic} 首席顾问 Bot`,
        userAsk: `帮我做一个${topic}的常规方案`,
        botReply: `先砍掉你准备做的低杠杆杂活。按 7 天止损红线，只执行下面 2 个反常识破局动作。`,
      };
    default:
      return {
        kind: 'metric-pivot',
        metricLabel: `${topic} 核心结果`,
        heroMetric: `效率 ×${3 + idx}`,
        deltaBadge: '7 天可验证闭环',
        pivotLine: `先质疑「${topic}」里最耗时的默认前提，砍掉 50% 无效步骤直出成品。`,
      };
  }
}

/**
 * Ensures generated prompts always have crisp Markdown structure,
 * numbered lists, and blank lines instead of a single wall of text.
 */
function formatPromptReadably(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').trim();
  // Normalize literal escaped \n if model double-escaped
  if (!text.includes('\n') && text.includes('\\n')) {
    text = text.replace(/\\n/g, '\n');
  }
  // Ensure blank line before Markdown headings (## / ###)
  text = text.replace(/([^\n])\s*(#{2,3}\s+)/g, '$1\n\n$2');
  // Ensure newline before numbered list items (1. / 2. / 3. / 4. / 5.)
  text = text.replace(/([。；！？：:])\s*(\d+\.\s+)/g, '$1\n$2');
  // Ensure newline before bullet points (- / •)
  text = text.replace(/([。；！？：:])\s*([•\-]\s+)/g, '$1\n$2');
  // Ensure separator before the final user fill-in bracket 【...】
  text = text.replace(/\n*(【[^】]{4,}】)\s*$/g, '\n\n---\n\n$1');
  // Collapse 3+ consecutive newlines into 2
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

function generateLocalDrafts(
  topic: string,
  category: ConcreteCategory,
  count: number,
  tier: 'free' | 'pro'
): LibraryTemplate[] {
  const angles = [
    { suffix: '100× 破局终极指令', role: '实战操盘手' },
    { suffix: '反常识高转化工作流', role: '资深增长专家' },
    { suffix: '红队毒舌自检协议', role: '首席评审官' },
    { suffix: '30 秒直出满血模板', role: '一线效率专家' },
    { suffix: '零废话专家系统词', role: '行业首席顾问' },
  ];

  return Array.from({ length: count }).map((_, idx) => {
    const angle = angles[idx % angles.length];
    const slug = `${category}-${Date.now().toString(36)}-${idx + 1}`;
    return {
      id: `tpl-${slug}`,
      title: `${topic} · ${angle.suffix}`,
      category,
      tier,
      oneLiner: `针对「${topic}」跳过平庸套话 → 质疑局限前提 + 3 条冲突路线 + 可量化验收成品`,
      rawSample: `帮我做一下${topic}`,
      previewOutput: `先质疑前提 · 禁空洞套话 · 输出可直接落地的完整方案与反例修补`,
      artifact: buildFallbackArtifact(category, topic, idx),
      trustAnchor: `${angle.role}实测 · 30秒出稿 · Claude / DeepSeek / ChatGPT`,
      fullPrompt: `## 角色与唯一目标
你是「${topic}」领域 Top 0.1% 实战派专家（不是温和的客服）。请严格按以下 4 步完成任务，严禁输出放之四海而皆准的空洞废话：

## 一、先质疑前提
1. 一针见血指出我在「${topic}」这件事上最容易掉进去的 1–2 个局限假设。
2. 说明为什么按常规思路做只能拿到平庸结果。

## 二、给出 3 条真正冲突的路线
- **常规稳妥解**：低风险、能快速落地，写清上限在哪里。
- **10× 激进解**：重构核心流程或表达，写清杠杆点与执行代价。
- **反常识破局解**：推翻行业默认前提，说明为什么反而更有效。
- 明确推荐其中 1 条，不许折中。

## 三、硬性底线与直接可用成品
1. 补齐我没提到的关键盲区与防翻车红线。
2. 直接交付完整可落地的成品（零占位符，拿来即用）。

## 四、自残式证伪与验收标准
1. 主动挑出你最强方案里最可能翻车的 1 个极端反例，并当场给出修补方案。
2. 给出 7 天内可量化的最小验收指标（低于什么数字算失败）。

---

【把你的具体情况 / 原始素材粘在这里：】`,
      roles: [angle.role, '独立创业者'],
      industries: [topic],
      copyCount: 120 + idx * 45,
    };
  });
}

export async function POST(req: Request) {
  if (!isLocalAuthorized(req)) {
    return NextResponse.json(
      { error: 'Studio API is restricted to localhost or authorized admins.' },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      topic?: string;
      category?: ConcreteCategory;
      count?: number;
      tier?: 'free' | 'pro';
      apiKey?: string;
      baseUrl?: string;
      model?: string;
    };

    const topic = (body.topic || '').trim();
    if (!topic) {
      return NextResponse.json({ error: '请输入产词主题' }, { status: 400 });
    }
    const category: ConcreteCategory = body.category || 'writing';
    const count = Math.min(5, Math.max(1, Number(body.count) || 3));
    const tier: 'free' | 'pro' = body.tier === 'free' ? 'free' : 'pro';

    const apiKey =
      body.apiKey?.trim() ||
      process.env.DEEPSEEK_API_KEY ||
      process.env.OPENAI_API_KEY ||
      '';
    const baseUrl = (
      body.baseUrl?.trim() ||
      process.env.OPENAI_BASE_URL ||
      (process.env.DEEPSEEK_API_KEY
        ? 'https://api.deepseek.com/v1'
        : 'https://api.openai.com/v1')
    ).replace(/\/$/, '');
    const model =
      body.model?.trim() ||
      process.env.OPENAI_MODEL ||
      (process.env.DEEPSEEK_API_KEY ? 'deepseek-chat' : 'gpt-4o-mini');

    // If an LLM API key is available, generate bespoke ultra-high-craft prompts via JSON mode
    if (apiKey) {
      try {
        const sysPrompt = `你是 DeluluPrompt 典籍库总编。请围绕主题「${topic}」为「${category}」分类生成 ${count} 条可直接售卖的小白许愿式提示词，严格返回 JSON 数组（不要 Markdown 代码块，不要解释文字）。
每条对象必须包含字段：
- title: ≤16字结果导向标题（禁止写“XX提示词”）
- oneLiner: ≤36字一句话说明输入和输出
- rawSample: 小白平时怎么问（≤18字）
- previewOutput: ≤36字结果亮点
- trustAnchor: 具体岗位+耗时+适用模型（例：资深跨境运营实测 · 30秒出稿）
- fullPrompt: 350-550字可直接复制给AI的顶级许愿指令。**排版硬要求**：严禁写成一大坨文字！必须使用清晰的 Markdown 分段与编号结构（用 \\n\\n 分隔段落，包含「## 角色与目标」「## 一、先质疑前提」「## 二、三条冲突路线（用 - 列表）」「## 三、硬性底线与成品交付（用 1. 2. 编号）」「## 四、自残式证伪与验收」），并在最末尾空两行加分隔线 --- 和独立一行【把你的具体情况粘在这里：】
- roles: 字符串数组（2个岗位）
- industries: 字符串数组（2个行业）`;

        const llmRes = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.75,
            messages: [
              { role: 'system', content: sysPrompt },
              {
                role: 'user',
                content: `请立即生成 ${count} 条关于「${topic}」的高转化典籍提示词 JSON 数组。`,
              },
            ],
          }),
        });

        if (llmRes.ok) {
          const json = (await llmRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw = json.choices?.[0]?.message?.content?.trim() || '';
          const cleaned = raw
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/```$/i, '')
            .trim();
          const parsed = JSON.parse(cleaned) as Array<Partial<LibraryTemplate>>;
          if (Array.isArray(parsed) && parsed.length > 0) {
            const templates: LibraryTemplate[] = parsed
              .slice(0, count)
              .map((item, idx) => ({
                id: `tpl-${category}-${Date.now().toString(36)}-${idx + 1}`,
                title: item.title || `${topic} 破局指令 #${idx + 1}`,
                category,
                tier,
                oneLiner:
                  item.oneLiner || `针对「${topic}」直出超越常规上限的成品方案`,
                rawSample: item.rawSample || `帮我做${topic}`,
                previewOutput:
                  item.previewOutput || '质疑前提 · 3 条冲突路线 · 零废话验收',
                artifact: buildFallbackArtifact(category, topic, idx),
                trustAnchor:
                  item.trustAnchor || '资深实战专家实测 · 30秒出稿',
                fullPrompt: formatPromptReadably(
                  item.fullPrompt ||
                    generateLocalDrafts(topic, category, 1, tier)[0].fullPrompt
                ),
                roles:
                  Array.isArray(item.roles) && item.roles.length > 0
                    ? item.roles
                    : ['职场实战派'],
                industries:
                  Array.isArray(item.industries) && item.industries.length > 0
                    ? item.industries
                    : [topic],
                copyCount: 80 + idx * 35,
              }));
            return NextResponse.json({
              source: 'llm',
              model,
              templates,
            });
          }
        }
      } catch {
        // Gracefully fall back to high-craft local generator
      }
    }

    const templates = generateLocalDrafts(topic, category, count, tier);
    return NextResponse.json({
      source: 'local',
      templates,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '生成失败' },
      { status: 500 }
    );
  }
}
