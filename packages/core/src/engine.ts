import { JARGON_CARDS, SCENARIO_CAPSULES } from './data/presets.js';
import { routeIntent } from './intentRouter.js';
import { buildMetaBotPrompt, isMetaBotRequest } from './metaBot.js';
import { synthesizeWishPrompt } from './synthesizer.js';
import type {
  AchievementRank,
  CapsuleId,
  ConstraintFlags,
  DiffSegment,
  IntentTrack,
  RewriteRequest,
  RewriteResult,
} from './types.js';

const VAGUE_STRIKE_REGEX =
  /(帮我)?(优化一下|改改|改一下|润色一下|写个|做一个|弄一下|看看有没有问题|差不多能用就行|更好一点|更丝滑|更高级|加强优化)/;

interface TrackTemplate {
  mildTarget: string;
  potatoTarget: string;
  guardrailBase: string;
  noQuickFixesAddon: string;
  empiricalBase: string;
  empiricalStrictAddon: string;
  impact: string;
}

const TRACK_TEMPLATES: Record<IntentTrack, TrackTemplate> = {
  code: {
    mildTarget:
      '从算法复杂度、可读性与边界健壮性三个维度系统性重构，直接给出生产级可运行代码。',
    potatoTarget:
      '将核心路径执行耗时或吞吐量拉升 100 倍（至少降一个复杂度量级），同时无损削减 50% 冗余逻辑与过度抽象，直击数据结构与内存分配瓶颈。',
    guardrailBase:
      '严禁破坏既有业务功能与对外函数签名，保持现有单元测试 100% 全绿通过。',
    noQuickFixesAddon:
      '严禁通过“加一层内存缓存、局部 try/catch 掩盖或打表面补丁”敷衍了事，必须根治底层结构原因。',
    empiricalBase:
      '给出可直接复现的微基准测试脚本与【优化前 vs 优化后】耗时、内存占用、代码行数对比表。',
    empiricalStrictAddon:
      '必须附带属性测试/边界回归用例，拿真实跑分数字说话，严禁使用“应该更快了”等模糊措辞。',
    impact: '代码轨道 · 预计提速 10×–300×',
  },
  product: {
    mildTarget:
      '以第一性原理拆解核心用户痛点、3 秒啊哈时刻与关键体验摩擦，给出可直接立项评审的增长方案。',
    potatoTarget:
      '将用户首次留存压缩至 3 秒啊哈时刻，直接砍掉 50% 多余操作步骤，并设计具备病毒裂变 K 值 > 1 潜力的自传播增长机制与差异化护城河。',
    guardrailBase:
      '严禁堆砌“做社群、加积分体系、加强推广”这类空洞正确的废话；每项建议必须明确取舍（做什么、坚决砍掉什么）且不破坏现有核心流程。',
    noQuickFixesAddon:
      '禁止只做微调文案或换按钮颜色的小修小补，必须从产品机制与激励闭环层面重构增长引擎。',
    empiricalBase:
      '明确唯一北极星指标，输出【现状 vs 方案】的漏斗转化假设、A/B 测试实验设计以及 7 天内可验证的最小数据验收门槛。',
    empiricalStrictAddon:
      '必须针对每个核心创意给出一个最可能导致失败的反例风险与应对方案，用可量化指标验收而非主观拍脑袋。',
    impact: '产品轨道 · 3 秒留存与裂变 K 值跃升',
  },
  writing: {
    mildTarget:
      '明确目标受众、前 3 秒情绪钩子与黄金阅读节奏，直接输出零套话、可立即发布的高转化成品。',
    potatoTarget:
      '将前 3 秒完读率与全文信息密度直接翻倍：首句抛出强反差/量化成果，每 150 字制造一次认知转折，达到同赛道 Top 1% 传播与转化水准。',
    guardrailBase:
      '彻底禁用“家人们谁懂啊 / 综上所述 / 值得注意的是”等一切 AI 味套话与空洞形容词；若为简历或事实材料，严禁虚构经历与数据。',
    noQuickFixesAddon:
      '严禁只换几个同义词做表面润色，必须推倒重组信息结构、强化动作动词与具象场景反差。',
    empiricalBase:
      '必须输出【修改前 vs 修改后】逐句对照表，标明每一处改动如何拉高前 3 秒钩子强度、信息密度或 ATS/转化命中率。',
    empiricalStrictAddon:
      '同时给出 3 个不同切入角度的备选标题与预期转化对比理由，拒绝空口说“更流畅、更高级”。',
    impact: '文案轨道 · 信息密度翻倍与彻底去 AI 味',
  },
  general: {
    mildTarget:
      '以第一性原理拆解核心问题本质、隐藏前提与关键变量，输出结构化且可直接执行的决策方案。',
    potatoTarget:
      '跳出常规平庸思路，从底层因果与极端边界条件出发给出 3 个截然不同的破局路径，并深度推演最优解的 10× 杠杆点。',
    guardrailBase:
      '严禁模棱两可的“一方面……另一方面……”骑墙式废话，必须给出清晰立场、适用边界与明确约束前提。',
    noQuickFixesAddon:
      '禁止只停留在表象给通用建议，必须直击底层结构性矛盾并给出可落地的根治动作。',
    empiricalBase:
      '输出结构化决策矩阵（收益 / 成本 / 风险 / 可逆性），并主动构造至少 2 个能推翻该方案的强反例进行自证其伪。',
    empiricalStrictAddon:
      '每条关键判断必须附带可验证的判据或现实参照基准，严禁拍脑袋编造无依据结论。',
    impact: '通用轨道 · 第一性原理与决策矩阵',
  },
};

const XQC_RAGE_LINES = [
  'Make no mistakes. 严禁敷衍、严禁给半成品、严禁写“此处略过/同理可得”。Swarm it, mega cook, 一次性交出让我直接喊卧槽的终极成品！',
  'NO CAP, NO FLUFF, LOCK IN RIGHT NOW！别给我吐教科书废话和保守补丁，直接把上限干碎，交不出数量级跃升的结果就重写！',
];

const BOOST_ESCALATIONS = [
  '先批判性推翻你脑中第一个平庸方案，从 3 个颠覆视角中只实现上限最高的那一个。',
  '按决定代表作的最高水准交付：消灭一切含糊措辞，每个细节都必须经得起顶级专家逐行拷打。',
];

/**
 * Single-source boolean flag normalizer.
 * Merges `flags`, legacy `cheatCodes`, and `level === 'xqc'` cleanly with zero duplication.
 */
export function normalizeConstraintFlags(req: RewriteRequest): ConstraintFlags {
  const cheats = new Set(req.cheatCodes ?? []);
  return {
    empirical: req.flags?.empirical ?? (cheats.size > 0 ? cheats.has('empirical') : true),
    safetyRails:
      req.flags?.safetyRails ?? (cheats.size > 0 ? cheats.has('lockBaseline') : true),
    noQuickFixes:
      req.flags?.noQuickFixes ?? (cheats.size > 0 ? cheats.has('noBandAid') : false),
    xqcMode: req.flags?.xqcMode ?? req.level === 'xqc',
  };
}

/**
 * P0 Intent-Routed & Constraint-Merged Local Rewriter.
 * Guarantees:
 * - Zero cross-domain bleed (routes across code / product / writing / general in < 5ms)
 * - Zero duplicate constraint blocks (merges all boolean flags into 1 target + 1 guardrail + 1 empirical + optional 1 rage)
 */
export function rewriteLocally(req: RewriteRequest): RewriteResult {
  const cleanInput = req.input.trim() || '帮我优化一下代码';
  const route = routeIntent(cleanInput);
  const track = route.track;
  const template = TRACK_TEMPLATES[track];
  const flags = normalizeConstraintFlags(req);

  const capsuleObj = req.capsule
    ? SCENARIO_CAPSULES.find((c) => c.id === req.capsule) ?? null
    : null;
  const boost = Math.max(0, req.intensityBoost ?? 0);

  // Extract strikethrough vague phrase if present
  const strikeMatch = cleanInput.match(VAGUE_STRIKE_REGEX);
  const struckText = strikeMatch
    ? strikeMatch[0]
    : cleanInput.slice(0, Math.min(cleanInput.length, 14));

  // 1. Target pillar (single merged block)
  let targetText = capsuleObj
    ? capsuleObj.targetPrompt
    : req.level === 'mild'
      ? template.mildTarget
      : template.potatoTarget;

  if (boost > 0) {
    const extra = BOOST_ESCALATIONS[(boost - 1) % BOOST_ESCALATIONS.length];
    targetText = `${targetText} ${extra}`;
  }

  // 2. Guardrail pillar (single merged block absorbing safetyRails + noQuickFixes)
  const guardrailParts: string[] = [];
  if (capsuleObj) {
    guardrailParts.push(capsuleObj.guardrailPrompt);
  } else if (flags.safetyRails) {
    guardrailParts.push(template.guardrailBase);
  }
  if (flags.noQuickFixes) {
    const addon = template.noQuickFixesAddon;
    if (!guardrailParts.some((p) => p.includes('补丁') && addon.includes('补丁'))) {
      guardrailParts.push(addon);
    }
  }
  const guardrailText =
    guardrailParts.length > 0 ? guardrailParts.join(' ') : template.guardrailBase;

  // 3. Empirical pillar (single merged block absorbing empirical flag without duplication)
  const empiricalParts: string[] = [];
  if (capsuleObj) {
    empiricalParts.push(capsuleObj.empiricalPrompt);
  } else {
    empiricalParts.push(template.empiricalBase);
  }
  if (flags.empirical && !capsuleObj) {
    empiricalParts.push(template.empiricalStrictAddon);
  }
  const empiricalText = empiricalParts.join(' ');

  const segments: DiffSegment[] = [
    {
      type: 'strike',
      text: struckText,
      label: '已划掉模糊废话',
    },
    {
      type: 'plain',
      text: `针对「${cleanInput}」，请直接按顶级专家标准执行：`,
    },
    {
      type: 'target',
      label: req.level === 'mild' ? '升级目标' : '100× 妄想目标',
      text: targetText,
    },
    {
      type: 'guardrail',
      label: '不可逾越底线',
      text: guardrailText,
    },
    {
      type: 'empirical',
      label: '实证验收标准',
      text: empiricalText,
    },
  ];

  // Optional jargon terms injected from Inspiration Cards / Passive Jargon Radar
  if (req.jargonTerms && req.jargonTerms.length > 0) {
    const uniqueTerms = Array.from(new Set(req.jargonTerms));
    const snippets = uniqueTerms.map((term) => {
      const card = JARGON_CARDS.find((c) => c.term === term || c.id === term);
      return card ? `${card.term}（${card.en}）：${card.promptSnippet}` : term;
    });
    segments.push({
      type: 'jargon',
      label: '注入专家黑话',
      text: `必须深度融合以下专业机制而非流于表面：${snippets.join('；')}。`,
    });
  }

  // Optional single xQc rage supervisor block
  if (flags.xqcMode) {
    const rageLine = XQC_RAGE_LINES[boost % XQC_RAGE_LINES.length];
    segments.push({
      type: 'rage',
      label: 'xQc 狂暴监工',
      text: rageLine,
    });
  }

  const rewritten = buildFinalPromptText(cleanInput, segments, flags);

  return {
    original: cleanInput,
    rewritten,
    segments,
    level: flags.xqcMode ? 'xqc' : req.level,
    track,
    capsule: (req.capsule ?? null) as CapsuleId | null,
    flags,
    summary: {
      target: targetText,
      guardrail: guardrailText,
      empirical: empiricalText,
    },
    source: 'local',
    expectedImpact: template.impact,
  };
}

export function buildFinalPromptText(
  original: string,
  segments: DiffSegment[],
  flags: ConstraintFlags
): string {
  const lines: string[] = [];
  lines.push(`原始诉求：${original}`);
  lines.push('');

  // Deduplicate by label so no constraint header can ever appear twice
  const emittedLabels = new Set<string>();

  for (const seg of segments) {
    if (seg.type === 'strike') continue;
    if (seg.type === 'plain') {
      lines.push(seg.text);
      continue;
    }
    if (seg.label) {
      if (emittedLabels.has(seg.label)) continue;
      emittedLabels.add(seg.label);
      lines.push(`【${seg.label}】${seg.text}`);
    } else {
      lines.push(seg.text);
    }
  }

  if (flags.xqcMode) {
    lines.push('');
    lines.push('>>> 执行前先自查 3 秒：这份输出够不够硬核？不够就重写再发。');
  }

  return lines.join('\n').trim();
}

/**
 * Generates a crisp, natural, ready-to-send Wish Prompt synthesized directly
 * from the user's own pain points, subject, and goals — ZERO static boilerplate!
 */
export function buildHeroWishPrompt(result: RewriteResult): string {
  // Meta-Prompt / Expert Bot Builder mode:
  // "如何写一个增长黑客的许愿式提示词" -> returns a copy-paste-ready System Prompt!
  if (isMetaBotRequest(result.original)) {
    return buildMetaBotPrompt(result.original, result.level);
  }

  const capsuleObj = result.capsule
    ? SCENARIO_CAPSULES.find((c) => c.id === result.capsule)
    : null;
  const jargonTerms = result.segments
    .filter((s) => s.type === 'jargon')
    .map((s) => s.text.replace(/^必须深度融合以下专业机制而非流于表面：|^核心专业机制：|。$/g, ''))
    .filter(Boolean);

  return synthesizeWishPrompt({
    rawInput: result.original,
    level: result.level,
    track: result.track,
    extraConstraints: {
      capsuleLabel: capsuleObj?.label ?? null,
      capsuleTarget: capsuleObj?.targetPrompt ?? null,
      jargonTerms,
    },
  });
}

export function buildLLMSystemPrompt(req: RewriteRequest): string {
  const route = routeIntent(req.input);
  const flags = normalizeConstraintFlags(req);
  const capsuleObj = req.capsule
    ? SCENARIO_CAPSULES.find((c) => c.id === req.capsule)
    : null;
  const jargonText =
    req.jargonTerms && req.jargonTerms.length > 0
      ? `必须融合这些专家黑话：${req.jargonTerms.join('、')}`
      : '';

  return [
    '你是 DeluluPrompt 妄想提示词引擎。你的使命是把用户的模糊大白话，改写为具备【激进量化目标 + 不可逾越底线 + 实证验收标准】的顶级提示词。',
    `识别意图轨道：${route.track}（严禁跨领域串台，非代码轨道绝不可提及代码性能/内存/单元测试）。`,
    `当前妄想档位：${req.level}；约束标志位：empirical=${flags.empirical}, safetyRails=${flags.safetyRails}, noQuickFixes=${flags.noQuickFixes}, xqcMode=${flags.xqcMode}。`,
    capsuleObj ? `激活场景胶囊：${capsuleObj.label}（${capsuleObj.shortDesc}）` : '',
    jargonText,
    '请严格返回 JSON，每个维度只输出 1 段去重合并后的精炼文本，格式如下：',
    '{"struck":"被划掉的模糊短语","target":"金色妄想目标段落","guardrail":"蓝色安全底线段落","empirical":"绿色实证验收段落","rage":"可选，仅 xqcMode=true 填写","expectedImpact":"一句 12 字以内的预期暴击效果"}',
  ]
    .filter(Boolean)
    .join('\n');
}

export function parseLLMResponse(
  raw: string,
  req: RewriteRequest,
  source: 'edge' | 'byok'
): RewriteResult {
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return rewriteLocally(req);
    const parsed = JSON.parse(jsonMatch[0]) as {
      struck?: string;
      target?: string;
      guardrail?: string;
      empirical?: string;
      rage?: string;
      expectedImpact?: string;
    };

    if (!parsed.target || !parsed.guardrail || !parsed.empirical) {
      return rewriteLocally(req);
    }

    const route = routeIntent(req.input);
    const flags = normalizeConstraintFlags(req);

    const segments: DiffSegment[] = [
      {
        type: 'strike',
        text: parsed.struck || req.input.trim().slice(0, 14),
        label: '已划掉模糊废话',
      },
      {
        type: 'plain',
        text: `针对「${req.input.trim()}」，请按以下顶级标准执行：`,
      },
      {
        type: 'target',
        label: req.level === 'mild' ? '升级目标' : '100× 妄想目标',
        text: parsed.target,
      },
      {
        type: 'guardrail',
        label: '不可逾越底线',
        text: parsed.guardrail,
      },
      {
        type: 'empirical',
        label: '实证验收标准',
        text: parsed.empirical,
      },
    ];

    if (req.jargonTerms && req.jargonTerms.length > 0) {
      segments.push({
        type: 'jargon',
        label: '注入专家黑话',
        text: `核心专业机制：${Array.from(new Set(req.jargonTerms)).join('、')}。`,
      });
    }

    if (flags.xqcMode && parsed.rage) {
      segments.push({
        type: 'rage',
        label: 'xQc 狂暴监工',
        text: parsed.rage,
      });
    }

    return {
      original: req.input.trim(),
      rewritten: buildFinalPromptText(req.input.trim(), segments, flags),
      segments,
      level: flags.xqcMode ? 'xqc' : req.level,
      track: route.track,
      capsule: req.capsule ?? null,
      flags,
      summary: {
        target: parsed.target,
        guardrail: parsed.guardrail,
        empirical: parsed.empirical,
      },
      source,
      expectedImpact: parsed.expectedImpact || 'AI 产出上限拉满',
    };
  } catch {
    return rewriteLocally(req);
  }
}

const RANK_TIERS = [
  { min: 0, title: '妄想见习生', next: 5 },
  { min: 5, title: '敷衍终结者', next: 15 },
  { min: 15, title: '百倍压榨师', next: 30 },
  { min: 30, title: '妄想大魔法师', next: 60 },
  { min: 60, title: 'AI 顶级监工长', next: 100 },
  { min: 100, title: '赛博妄想暴君', next: 200 },
];

export function getAchievementRank(count: number): AchievementRank {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (count >= tier.min) {
      current = tier;
    }
  }
  const milestones = new Set([5, 15, 30, 60, 100, 200]);
  return {
    count,
    title: current.title,
    nextMilestone: current.next,
    isMilestone: milestones.has(count),
  };
}

export interface RewriteVariant {
  id: 'clear' | 'potato' | 'xqc';
  emoji: string;
  title: string;
  badge: string;
  result: RewriteResult;
}

/**
 * Generates 3 tailored rewrite versions directly from the user's actual raw input.
 * Each variant routes through Intent Router and Constraint Merger so there is zero
 * cross-domain bleed and zero duplicated constraint headers.
 */
export function generateRewriteVariants(
  input: string,
  opts?: {
    capsule?: CapsuleId | null;
    flags?: Partial<ConstraintFlags>;
    jargonTerms?: string[];
    intensityBoost?: number;
  }
): RewriteVariant[] {
  const cleanInput = input.trim();
  const baseFlags = opts?.flags ?? {};
  const boost = opts?.intensityBoost ?? 0;

  return [
    {
      id: 'clear',
      emoji: '✨',
      title: '清晰增强版',
      badge: '自然好懂',
      result: rewriteLocally({
        input: cleanInput,
        level: 'mild',
        capsule: opts?.capsule ?? null,
        flags: {
          empirical: baseFlags.empirical ?? false,
          safetyRails: baseFlags.safetyRails ?? true,
          noQuickFixes: baseFlags.noQuickFixes ?? false,
          xqcMode: false,
        },
        jargonTerms: opts?.jargonTerms,
        intensityBoost: boost,
      }),
    },
    {
      id: 'potato',
      emoji: '🔥',
      title: '妄想 100× 版',
      badge: '土豆姐推荐',
      result: rewriteLocally({
        input: cleanInput,
        level: 'potato',
        capsule: opts?.capsule ?? null,
        flags: {
          empirical: baseFlags.empirical ?? true,
          safetyRails: baseFlags.safetyRails ?? true,
          noQuickFixes: baseFlags.noQuickFixes ?? true,
          xqcMode: false,
        },
        jargonTerms: opts?.jargonTerms,
        intensityBoost: boost,
      }),
    },
    {
      id: 'xqc',
      emoji: '👹',
      title: '狂暴监工版',
      badge: '专治敷衍',
      result: rewriteLocally({
        input: cleanInput,
        level: 'xqc',
        capsule: opts?.capsule ?? null,
        flags: {
          empirical: baseFlags.empirical ?? true,
          safetyRails: baseFlags.safetyRails ?? true,
          noQuickFixes: baseFlags.noQuickFixes ?? true,
          xqcMode: true,
        },
        jargonTerms: opts?.jargonTerms,
        intensityBoost: boost,
      }),
    },
  ];
}
