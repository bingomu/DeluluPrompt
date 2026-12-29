import skillPack from './prompts/skill.json';
import designPack from './prompts/design.json';
import writingPack from './prompts/writing.json';
import codePack from './prompts/code.json';
import productPack from './prompts/product.json';
import careerPack from './prompts/career.json';
import botPack from './prompts/bot.json';

export type LibraryCategory =
  | 'all'
  | 'skill'
  | 'design'
  | 'writing'
  | 'code'
  | 'product'
  | 'career'
  | 'bot';

export type TemplateArtifact =
  | {
      kind: 'skill-md';
      filename: string;
      badge: string;
      triggerLine: string;
      guardrailLine: string;
      steps: string[];
    }
  | {
      kind: 'design-artboard';
      swatches: string[];
      styleTag: string;
      metric: string;
      canvasHeadline: string;
      canvasCta: string;
      deliverable: string;
    }
  | {
      kind: 'copy-note';
      channelTag: string;
      engagement: string;
      hookExcerpt: string;
      tags: string[];
    }
  | {
      kind: 'terminal-diff';
      command: string;
      speedup: string;
      beforeLine: string;
      afterLine: string;
    }
  | {
      kind: 'bot-chat';
      botName: string;
      userAsk: string;
      botReply: string;
    }
  | {
      kind: 'metric-pivot';
      metricLabel: string;
      heroMetric: string;
      deltaBadge: string;
      pivotLine: string;
    };

export interface CaseStory {
  id: string;
  templateId: string;
  category: Exclude<LibraryCategory, 'all'>;
  shortLabel?: string;
  beforeStat?: string;
  roleTag: string;
  rawPrompt: string;
  mundaneOutcome: string;
  metricBadge: string;
  deluluHighlight: string;
  userQuote: string;
}

export interface LibraryTemplate {
  id: string;
  title: string;
  category: Exclude<LibraryCategory, 'all'>;
  tier: 'free' | 'pro';
  oneLiner: string;
  rawSample: string;
  previewOutput: string;
  artifact: TemplateArtifact;
  trustAnchor?: string;
  fullPrompt: string;
  roles: string[];
  industries: string[];
  copyCount: number;
  usedByCaseId?: string;
  publishedAt?: number;
}

export const LIBRARY_CASES: CaseStory[] = [
  {
    id: 'case-design-hero',
    templateId: 'tpl-design-hero-editorial',
    category: 'design',
    shortLabel: '设计重构',
    beforeStat: '3秒跳出 78%',
    roleTag: '独立 UI 设计师',
    rawPrompt: '帮我把官网首屏改高级一点',
    mundaneOutcome: 'AI 照例吐出紫蓝渐变 + 居中三栏卡片 + 浅灰看不清的模板货。',
    metricBadge: '首屏停留 +2.8× · WCAG AAA',
    deluluHighlight:
      '禁用 AI 模板味，强制输出杂志级留白系统 + 全套交互状态令牌 + 零孤字换行，直接拿来就能上线。',
    userQuote: '“以前让 AI 改 UI 总是一股廉价模板味，这条指令直接出了能直接发 Product Hunt 的水准。”',
  },
  {
    id: 'case-agent-skill',
    templateId: 'tpl-skill-architect',
    category: 'skill',
    shortLabel: 'Agent Skill',
    beforeStat: '3轮就失忆跑偏',
    roleTag: 'AI Agent 开发者',
    rawPrompt: '帮我写一个上线前自动体检修复代码的 Skill',
    mundaneOutcome: '普通对话写出来的规则既无触发边界也无自检门禁，聊 3 轮 AI 就忘光规范。',
    metricBadge: '100% 稳定触发 · 0 人工重复喂规则',
    deluluHighlight:
      '生成标准 YAML 触发/排除边界 + 3 阶段确定性流水线 + 门禁自检清单，直接放进 Claude Code / Antigravity 永久复用。',
    userQuote: '“把每天重复交代给 AI 的 20 条规范封装成 1 个 SKILL.md，以后一句话全自动按标准走完。”',
  },
  {
    id: 'case-xhs-viral',
    templateId: 'tpl-writing-xhs-zero-ai',
    category: 'writing',
    shortLabel: '爆款文案',
    beforeStat: '曝光 186 · 划走 94%',
    roleTag: '效率工具操盘手',
    rawPrompt: '帮我写一篇小红书爆款笔记，推广我们的效率插件',
    mundaneOutcome: '满屏“家人们谁懂啊、宝藏神器、打工人必备”，发出去不到 200 曝光就被划走。',
    metricBadge: '收藏率 1.2% → 9.8% · 4.2 万曝光',
    deluluHighlight:
      '彻底禁用 AI 营销词，拆解 0.8 秒停滑心理，用“6 字原话 vs 神级输出”反差叙事 + 评论区晒翻车经历引信。',
    userQuote: '“第一次发工具笔记评论区全是问链接的，没人觉得像硬广。”',
  },
  {
    id: 'case-onboarding-3s',
    templateId: 'tpl-product-onboarding',
    category: 'product',
    shortLabel: '产品转化',
    beforeStat: '激活率 14%',
    roleTag: 'SaaS 产品创始人',
    rawPrompt: '我们新用户引导转化率太低了，帮我优化一下',
    mundaneOutcome: 'AI 吐出“加引导进度条、送新人积分、把按钮文案改成立即开始”这类正确但无效的废话。',
    metricBadge: '激活率 14% → 47% (+3.3×)',
    deluluHighlight:
      '直接质疑“必须先引导再使用”前提，给出「价值倒置解」与「干掉引导页」方案，锁定第 3 秒啊哈时刻与 7 天 A/B 证伪门槛。',
    userQuote: '“它直接建议我把整个注册引导砍掉、首屏先让用户玩 3 秒，上线一周激活率翻了三倍。”',
  },
  {
    id: 'case-list-120fps',
    templateId: 'tpl-code-list-120fps',
    category: 'code',
    shortLabel: '代码提速',
    beforeStat: '38ms 掉帧',
    roleTag: '独立前端开发者',
    rawPrompt: '这个前端长列表数据多的时候有点卡，帮我优化一下',
    mundaneOutcome: 'AI 敷衍建议“引入 react-window + 加个 debounce”，完全没碰真正卡顿的 Layout Thrashing 与对象 Diff。',
    metricBadge: '38ms → 3.2ms · 稳跑 120fps',
    deluluHighlight:
      '禁用表面 debounce 补丁；强制给出 3 条冲突路线（虚拟池化 / Worker 离屏索引）+ 200 条/秒高频插入反例自检 + performance.mark 实测脚本。',
    userQuote: '“之前 AI 只会让我加个虚拟列表，这次直接把布局抖动和 GC 抖动一起根治了。”',
  },
  {
    id: 'case-growth-bot',
    templateId: 'tpl-bot-growth-hacker',
    category: 'bot',
    shortLabel: '造专家 Bot',
    beforeStat: '复读机建议',
    roleTag: '一人公司独立创业者',
    rawPrompt: '帮我做一个增长黑客的 Bot',
    mundaneOutcome: '常规 System Prompt 造出来的 Bot 天天只会复读“多做社交媒体矩阵、建私域社群”。',
    metricBadge: '7 天跑出 2 个 K > 1 实验',
    deluluHighlight:
      '锁定 AARRR 最大漏水点 + ICE 优先级矩阵 + 强制每次给出 7 天止损阈值与红队反例，直接贴进 Claude Project / Custom GPT 即用。',
    userQuote: '“贴进去问的第一个问题，就把我准备花两周做的无效活动直接劝退了。”',
  },
];

const ALL_PACKS: LibraryTemplate[] = [
  ...(skillPack as LibraryTemplate[]),
  ...(designPack as LibraryTemplate[]),
  ...(writingPack as LibraryTemplate[]),
  ...(codePack as LibraryTemplate[]),
  ...(productPack as LibraryTemplate[]),
  ...(careerPack as LibraryTemplate[]),
  ...(botPack as LibraryTemplate[]),
];

// Curated display order: Newly published first within each tier, Free lead magnets first then Pro packs
const byNewestFirst = (a: LibraryTemplate, b: LibraryTemplate) =>
  (b.publishedAt || 0) - (a.publishedAt || 0);

export const LIBRARY_TEMPLATES: LibraryTemplate[] = [
  ...ALL_PACKS.filter((t) => t.tier === 'free').sort(byNewestFirst),
  ...ALL_PACKS.filter((t) => t.tier === 'pro').sort(byNewestFirst),
];

export const NEW_DROP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function isNewDrop(tpl: LibraryTemplate, now = Date.now()): boolean {
  return Boolean(tpl.publishedAt && now - tpl.publishedAt <= NEW_DROP_WINDOW_MS);
}
