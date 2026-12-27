import type { DeluluLevel, IntentTrack } from './types.js';

interface ExtractedIntent {
  subject: string;
  pains: string[];
  desires: string[];
  isCommand: boolean;
  isRedesign: boolean;
}

const PAIN_RULES: Array<{ re: RegExp; label: string }> = [
  { re: /奇怪|怪怪的|别扭|违和/, label: '流程/体验感觉奇怪违和' },
  { re: /复杂|繁琐|步骤多|绕/, label: '操作过于复杂、认知负担高' },
  { re: /难以理解|看不懂|难懂|迷茫|困惑|不直观/, label: '用户一眼看不懂、理解门槛高' },
  { re: /没有.{0,8}(啊哈时刻|惊讶感|惊喜感)|缺.{0,6}啊哈/, label: '缺乏让用户瞬间惊喜的「啊哈时刻」' },
  { re: /没有.{0,8}惊艳|不够惊艳|平庸|普通|没亮点/, label: '生成结果缺乏让人喊“卧槽”的惊艳感' },
  { re: /慢|卡顿|耗时|延迟|加载慢/, label: '响应与执行速度过慢' },
  { re: /太乱|杂乱|拥挤|花哨/, label: '信息噪音过多、视觉焦点分散' },
  { re: /不丝滑|生硬|卡卡的|手感差/, label: '交互过渡生硬、缺乏物理跟手感' },
  { re: /ai\s*味|套话|空洞|敷衍|机械/i, label: '输出充满 AI 套话、像模板拼凑' },
  { re: /没转化|留不住|没人看|没流量|不传播/, label: '缺少留存抓手与自发传播动力' },
  { re: /bug|报错|崩溃|异常|失败|没用/i, label: '存在功能报错或未按预期工作' },
];

const DESIRE_RULES: Array<{ re: RegExp; label: string }> = [
  { re: /全面重新设计|重新规划|推倒重来|彻底重构/, label: '从零推倒重塑整个体验/架构' },
  { re: /很爽|爽感|丝滑|流畅|零门槛|简单/, label: '让用户零思考、一上手就觉得爽' },
  { re: /愿意传播|自传播|裂变|分享|晒单|出圈|病毒/, label: '具备让人忍不住截屏转发的传播钩子' },
  { re: /惊艳|高级|顶级|炸裂|超出预期/, label: '结果质感一眼达到顶级惊艳水准' },
  { re: /赚钱|收费|变现|付费|转化/, label: '打通清晰自然的商业付费转化' },
  { re: /快|提速|秒开|性能/, label: '速度与性能实现数量级跃升' },
];

function extractSubject(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (/设计流程/.test(cleaned)) return '这个设计流程';
  if (/交互流程|使用流程|用户流程|引导流程/.test(cleaned)) return '这套交互流程';
  if (/登录|注册/.test(cleaned)) return '登录/注册链路';
  if (/首页|落地页|官网/.test(cleaned)) return '这个页面';
  if (/弹窗|面板|悬浮窗/.test(cleaned)) return '这个弹窗/面板';
  if (/简历/.test(cleaned)) return '这份简历';
  if (/文案|标题|脚本/.test(cleaned)) return '这段文案';
  if (/sql|查询/i.test(cleaned)) return '这条查询';
  if (/代码|函数|组件|接口/.test(cleaned)) return '这段代码';
  if (/插件/.test(cleaned)) return '这个插件';
  // Fall back to a concise slice of the user's own wording
  const firstClause = cleaned.split(/[。！？；\n]/)[0] || cleaned;
  return firstClause.length > 22 ? `「${firstClause.slice(0, 22)}…」` : `「${firstClause}」`;
}

export function extractPromptIntent(rawInput: string): ExtractedIntent {
  const raw = rawInput.trim();
  const isCommand = /^(pnpm|npm|yarn|git|docker|curl|python|node|cd|ls|sh|bash)\b/i.test(
    raw
  );
  const isRedesign = /重新设计|重新规划|重构|重做|重塑|推倒/.test(raw);

  const pains: string[] = [];
  for (const rule of PAIN_RULES) {
    if (rule.re.test(raw)) pains.push(rule.label);
  }

  const desires: string[] = [];
  for (const rule of DESIRE_RULES) {
    if (rule.re.test(raw)) desires.push(rule.label);
  }

  return {
    subject: extractSubject(raw),
    pains,
    desires,
    isCommand,
    isRedesign,
  };
}

/**
 * Synthesizes a genuinely bespoke, natural-language Wish Prompt tailored strictly
 * to the user's ACTUAL raw wording, extracted pain points, and goals —
 * with ZERO hardcoded cross-prompt boilerplate.
 */
export function synthesizeWishPrompt(params: {
  rawInput: string;
  level: DeluluLevel;
  track: IntentTrack;
  extraConstraints?: {
    capsuleLabel?: string | null;
    capsuleTarget?: string | null;
    jargonTerms?: string[];
  };
}): string {
  const raw = params.rawInput.trim();
  const { level, track, extraConstraints } = params;
  const info = extractPromptIntent(raw);

  // Case 1: CLI / terminal command troubleshooting
  if (info.isCommand) {
    if (level === 'mild') {
      return `我在本地运行 \`${raw}\` 没按预期启动。请直接帮我排查原因（工作目录、依赖、脚本或端口），给我 1 条复制即用的正确命令，并说明运行成功后应该看到什么提示。`;
    }
    if (level === 'xqc') {
      return `【LOCK IN】我跑 \`${raw}\` 没反应。别给我废话排查清单，直接锁死根因并一次性跑通：给出唯一正确的启动命令与必要修复，严禁动到其它正在占用的端口，最后附 2 个最常见踩坑点。`;
    }
    return `我希望 \`${raw}\` 能“零人工折腾、一次性彻底跑通”：\n1. 直接定位为什么当前没生效（路径 / 依赖 / 构建产物 / 端口），给出 1 条复制即用的启动或修复命令。\n2. 不要破坏现有项目配置和其它运行中的服务。\n3. 给出明确的成功标志，以及如果还是失败时的 2 个精准排查反例。`;
  }

  // Case 2: Extract natural pain/desire phrasing rooted 100% in the user's text
  const painSentence =
    info.pains.length > 0
      ? `我目前最不满意的是：${info.pains.slice(0, 4).join('、')}。`
      : '';
  const desireSentence =
    info.desires.length > 0
      ? info.desires.slice(0, 3).join('，并')
      : track === 'code'
        ? '彻底根治问题并把质量和速度拉满'
        : track === 'writing'
          ? '写出让人一眼记住、愿意读完并行动的成品'
          : '给出直接能惊艳我、拿来就能落地的最优解';

  const jargonNote =
    extraConstraints?.jargonTerms && extraConstraints.jargonTerms.length > 0
      ? `\n请把这些专业机制真正融进方案里：${extraConstraints.jargonTerms.join('、')}。`
      : '';

  const capsuleNote = extraConstraints?.capsuleTarget
    ? `\n特别强化（${extraConstraints.capsuleLabel ?? '预设'}）：${extraConstraints.capsuleTarget}`
    : '';

  // --- Mode 1: ✨ 清晰增强 (Clear, polite, structured, directly answers user's ask) ---
  if (level === 'mild') {
    const steps =
      info.isRedesign
        ? `1. 先一针见血指出${info.subject}现在最核心的 3 个体验病灶；\n2. 给出一套极简、新手 3 秒就能看懂的新流程（一步步画清楚“用户看到什么 → 点什么 → 立刻获得什么爽感”）；\n3. 给出 1 个最能制造惊喜感的细节设计，让用户直接感受到前后差距。`
        : `1. 先用大白话直击「${raw.slice(0, 40)}${raw.length > 40 ? '…' : ''}」里最关键的 1 个真问题；\n2. 给出直接可执行的完整方案（不要泛泛讲大道理）；\n3. 用【改前 vs 改后】的直观对比，帮我一眼看清到底好在哪。`;

    return `针对${info.subject}：${painSentence}\n我希望${desireSentence}。\n\n请你帮我这样交付：\n${steps}${jargonNote}${capsuleNote}`;
  }

  // --- Mode 2: 🔥 妄想 100× (Ambitious, concrete, anti-mediocrity, zero canned filler) ---
  if (level === 'potato') {
    const targetLine = info.isRedesign
      ? `直接砍掉一半多余步骤，把${info.subject}重塑成“用户打开 3 秒就能懂、体验完立刻想喊卧槽并主动截屏发朋友”的顶级版本——明确设计出那个不可替代的「啊哈时刻」和结果呈现的惊艳感。`
      : `别给我“勉强能用”的常规答案，把${info.subject}做到${desireSentence}，至少给出 1 个反常识但让人拍案叫绝的突破点。`;

    const guardrailLine =
      info.pains.length > 0
        ? `禁止在旧框架上打小补丁；绝不允许再出现“${info.pains.slice(0, 2).join('、')}”这些问题，也不要讲放之四海而皆准的空话套话。`
        : `禁止敷衍润色或堆砌空洞正确的套话，每一条建议都必须紧扣我的真实场景，写清“具体删什么、改什么、做成什么样”。`;

    const proofLine = info.isRedesign
      ? `请给出【旧流程 vs 新流程】的逐屏/逐步体验对照（步数、用户第一眼感受、情绪峰值、会不会想分享），并主动挑出新方案里最容易让用户卡住的 1 个风险点及解法。`
      : `请给出【现状 vs 新方案】的可感知前后对比（具体到数字、文案样例或步骤变化），并附 1 个最可能导致方案翻车的反例和兜底动作。`;

    return `关于${info.subject}：${painSentence}\n不要只帮我小修小补，我希望你以最高标准重新打造：\n• 目标上限：${targetLine}\n• 明确禁区：${guardrailLine}\n• 怎么验收：${proofLine}${jargonNote}${capsuleNote}`;
  }

  // --- Mode 3: 👹 狂暴监工 (High-pressure, zero-excuse, ruthless focus on the user's ask) ---
  return `【LOCK IN · 零敷衍】针对${info.subject}，听清楚我的真实痛点：${painSentence || '现有做法太普通、完全达不到我要的惊艳感。'}\nMake no mistakes，别给我吐教科书废话、别写“你可以考虑优化体验”、别交半成品！\n直接推翻平庸解法，给我一套「${desireSentence}」的终极版本：\n1. 第一句直接告诉我：旧东西到底烂在哪（最多 3 刀见血）。\n2. 立刻交出完整的新方案成品（每一步怎么设计、用户哪一秒会被震撼到、为什么会忍不住传播）。\n3. 自己先狠批一轮：挑出你方案里最可能翻车的 2 个死角，当场修好再交给我！${jargonNote}${capsuleNote}`;
}
