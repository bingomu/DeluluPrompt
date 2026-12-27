import type {
  BenchmarkCase,
  CheatCode,
  DeluluLevelMeta,
  JargonCard,
  PlaygroundPreset,
  ScenarioCapsule,
} from '../types.js';

export const DELULU_LEVELS: DeluluLevelMeta[] = [
  {
    id: 'mild',
    emoji: '✨',
    name: '轻度妄想',
    badge: '日常办公',
    shortDesc: '自动补全背景、受众、顶级结构与清晰验收标准',
    accentHex: '#A78BFA',
    glowRgba: 'rgba(167, 139, 250, 0.28)',
  },
  {
    id: 'potato',
    emoji: '🔥',
    name: '土豆姐模式',
    badge: '硬核 100x',
    shortDesc: '注入百倍量化目标 + 严格底线 + Empirical 实证作弊码',
    accentHex: '#F59E0B',
    glowRgba: 'rgba(245, 158, 11, 0.32)',
  },
  {
    id: 'xqc',
    emoji: '👹',
    name: 'xQc 狂暴模式',
    badge: '高压监工',
    shortDesc: '注入高压监工话术，专治 AI 偷懒敷衍与半成品',
    accentHex: '#EF4444',
    glowRgba: 'rgba(239, 68, 68, 0.38)',
  },
];

export const SCENARIO_CAPSULES: ScenarioCapsule[] = [
  {
    id: 'perf100x',
    emoji: '🚀',
    label: '性能榨干 100 倍',
    shortDesc: '禁加缓存/堆机器，逼出算法与数据结构级重构',
    targetPrompt:
      '将核心路径执行耗时或吞吐量优化 100 倍（至少 1 个数量级以上），直接从算法复杂度、内存分配与数据布局根治瓶颈。',
    guardrailPrompt:
      '严禁通过“加一层内存缓存、堆机器或牺牲精度”敷衍了事；对外函数签名、返回值语义与边界行为必须 100% 保持兼容。',
    empiricalPrompt:
      '必须给出可直接复现的微基准测试脚本，并输出【优化前 vs 优化后】的实测耗时、内存占用与加速比对比表，用数字证明而不是口头说“应该更快了”。',
  },
  {
    id: 'trim50',
    emoji: '✂️',
    label: '暴力减脂一半',
    shortDesc: '无损删掉 50% 冗余代码与过度抽象，测试全绿',
    targetPrompt:
      '将当前代码或文档的体积、冗余分支与过度抽象直接削减 50%，做到一眼可读、零废话、零死代码。',
    guardrailPrompt:
      '绝不删除任何已有业务功能、错误处理与边界校验；所有既有测试与外部契约必须保持全绿通过。',
    empiricalPrompt:
      '输出【重构前 vs 重构后】的行数、圈复杂度与文件数量对比表，并逐条说明删掉的每一块冗余为什么安全。',
  },
  {
    id: 'bugImmune',
    emoji: '🛡️',
    label: '历史坑位免疫',
    shortDesc: '把修过的 Bug 铸成永久防线，防止改 A 坏 B',
    targetPrompt:
      '不仅修复当前问题，还要把这类缺陷彻底升级为“永不再犯”的自动化防御体系（属性测试 / 不变量断言 / 回归用例）。',
    guardrailPrompt:
      '禁止只打局部补丁绕过报错；必须确保新防线在旧代码上必然失败、在修复后的代码上 100% 通过。',
    empiricalPrompt:
      '给出最小复现用例、修复前后测试运行结果对比，以及至少 3 个可能触发同类事故的衍生边界测试。',
  },
  {
    id: 'edgeAudit',
    emoji: '🔍',
    label: '挖出隐藏死角',
    shortDesc: '揪出所有隐含前提假设，给出能打崩系统的极端反例',
    targetPrompt:
      '以红队审计视角逐行审视方案，挖出所有未明说的隐含前提假设、并发竞态、空值陷阱与极端输入死角。',
    guardrailPrompt:
      '禁止泛泛而谈“注意安全与性能”这类车轱辘话；每一条风险必须绑定具体位置与触发路径。',
    empiricalPrompt:
      '对每个隐藏假设，要么给出严谨成立证明，要么直接构造一个能把当前系统干崩的最小反例（PoC）与根治方案。',
  },
  {
    id: 'overnight',
    emoji: '🌙',
    label: '睡前托管模式',
    shortDesc: '过夜自治合同：明确验收、留决策日志、不中途打断',
    targetPrompt:
      '按“端到端自治交付”标准一次推进到底：自主拆解步骤、实现方案、跑通验证并自我审查至满足全部验收标准。',
    guardrailPrompt:
      '执行中途严禁停下来向我抛开放式反问；若遇到真实阻塞无法推进，必须记录精确卡点、已尝试路径与最小决策项。',
    empiricalPrompt:
      '交付时附带一份结构化决策日志（做了什么选择、为什么拒绝备选方案）以及逐项勾选的最终验收清单。',
  },
  {
    id: 'expertJargon',
    emoji: '🧠',
    label: '教我专家黑话',
    shortDesc: '词汇盲区探测器：反向输出 8-12 个拉升产出上限的术语',
    targetPrompt:
      '先别急着给平庸成品：作为该领域顶级专家，先指出我描述中的“词汇盲区”，列出 8–12 个能彻底改变产出质量上限的专业术语与核心机制。',
    guardrailPrompt:
      '每个术语必须配一句小学生都能听懂的大白话解释 + 它具体如何提升结果，严禁堆砌无用的学术名词。',
    empiricalPrompt:
      '列出术语清单后，立刻挑出最关键的 3 个术语融入重构方案，并展示【使用前 vs 注入专家黑话后】的成品差异对比。',
  },
];

export const CHEAT_CODES: CheatCode[] = [
  {
    id: 'empirical',
    emoji: '📊',
    label: '拿数据证明 (Empirical)',
    shortDesc: '用跑分/对比表说话，拒绝“应该更快了”',
    suffix:
      '【实证作弊码】必须提供可复现的量化对比表或前后对照证据，严禁使用“应该更快了/更流畅了/更高级了”等模糊措辞。',
  },
  {
    id: 'noBandAid',
    emoji: '🚫',
    label: '禁止小修小补',
    shortDesc: '强制根治底层原因，拒绝敷衍式打补丁',
    suffix:
      '【根治铁律】严禁表面打补丁或局部绕过，必须直击第一性原理与底层结构问题一次性根治。',
  },
  {
    id: 'lockBaseline',
    emoji: '🔒',
    label: '锁死安全底线',
    shortDesc: '附加不破坏现有功能与格式的防呆护栏',
    suffix:
      '【安全底线】严格保护既有功能、对外接口与核心格式不被破坏，改动前先明确不变量清单。',
  },
];

export const JARGON_CARDS: JargonCard[] = [
  {
    id: 'optimistic-ui',
    term: '乐观 UI',
    en: 'Optimistic UI',
    domain: 'web',
    plainExplain: '点完赞立刻亮红心，后台偷偷同步，让用户觉得快到飞起',
    promptSnippet: '引入乐观 UI（Optimistic UI）与失败自动回滚机制',
  },
  {
    id: 'perceived-latency',
    term: '感知延迟',
    en: 'Perceived Latency',
    domain: 'web',
    plainExplain: '用骨架流光和即时反馈欺骗大脑，让 500ms 体感像 50ms',
    promptSnippet: '针对感知延迟（Perceived Latency）设计骨架流光与即时微反馈',
  },
  {
    id: 'progressive-disclosure',
    term: '渐进式披露',
    en: 'Progressive Disclosure',
    domain: 'web',
    plainExplain: '首屏只亮最重要的 1 个按钮，高级选项全折叠，绝不吓跑新手',
    promptSnippet: '遵循渐进式披露（Progressive Disclosure），首屏只保留唯一视觉焦点',
  },
  {
    id: 'spring-physics',
    term: '弹簧物理动效',
    en: 'Spring Physics',
    domain: 'web',
    plainExplain: '用真实弹簧阻尼代替死板匀速动画，手感像 iOS 原生一样跟手',
    promptSnippet: '使用弹簧物理曲线（stiffness: 400, damping: 30）替代线性过渡',
  },
  {
    id: 'hitstop',
    term: '打击停顿',
    en: 'Hitstop',
    domain: 'game',
    plainExplain: '刀砍中敌人瞬间画面微顿 40 毫秒，让一刀砍出千斤重感',
    promptSnippet: '加入打击停顿（Hitstop）与命中瞬间微震动反馈',
  },
  {
    id: 'coyote-time',
    term: '土狼时间',
    en: 'Coyote Time',
    domain: 'game',
    plainExplain: '角色跑出悬崖后 0.1 秒内仍允许起跳，手感瞬间丝滑不憋屈',
    promptSnippet: '实现土狼时间（Coyote Time）与跳跃输入缓冲（Input Buffering）',
  },
  {
    id: 'zero-copy',
    term: '零拷贝',
    en: 'Zero-Copy',
    domain: 'code',
    plainExplain: '数据在内存里原地传递不反复复印，吞吐量直接飙升一个量级',
    promptSnippet: '采用零拷贝（Zero-Copy）与内存池复用消除热路径分配开销',
  },
  {
    id: 'property-testing',
    term: '属性测试',
    en: 'Property-Based Testing',
    domain: 'code',
    plainExplain: '让机器自动狂轰上千组刁钻随机输入，专抓人脑想不到的奇葩 Bug',
    promptSnippet: '补充属性测试（Property-Based Testing）验证核心不变量',
  },
  {
    id: 'idempotency',
    term: '幂等性护栏',
    en: 'Idempotency',
    domain: 'code',
    plainExplain: '用户手抖连点十次支付，系统也只扣一次钱，绝不重复出错',
    promptSnippet: '确保关键写操作具备严格幂等性（Idempotency）与并发锁保护',
  },
  {
    id: 'hook-density',
    term: '黄金 3 秒钩子',
    en: 'Hook Density',
    domain: 'writing',
    plainExplain: '第一句就抛出反常识痛点或视觉暴击，让人根本划不走',
    promptSnippet: '拉满前 3 秒钩子密度（Hook Density），首句直击反常识痛点',
  },
  {
    id: 'scqa-structure',
    term: 'SCQA 冲突弧',
    en: 'SCQA Narrative',
    domain: 'writing',
    plainExplain: '先铺日常、立刻引爆冲突、抛出疑问再给爽解，读完停不下来',
    promptSnippet: '用 SCQA 冲突弧重构行文节奏，每 150 字制造一次情绪转折',
  },
  {
    id: 'star-quant',
    term: 'STAR 量化成果',
    en: 'Quantified STAR',
    domain: 'resume',
    plainExplain: '把“负责了某项目”改写成“把转化率从 2% 拉到 11%，省下 40 万”',
    promptSnippet: '全部经历改写为强动词 + 量化指标的 STAR 成果句式',
  },
  {
    id: 'ats-density',
    term: 'ATS 关键词命中',
    en: 'ATS Signal Density',
    domain: 'resume',
    plainExplain: '埋入招聘系统和 HR 扫视时最在意的硬核技能词，秒过初筛',
    promptSnippet: '针对目标岗位优化 ATS 关键词密度与首屏 6 秒扫读层级',
  },
  {
    id: 'cognitive-load',
    term: '零认知负荷',
    en: 'Zero Cognitive Load',
    domain: 'product',
    plainExplain: '用户根本不用动脑想下一步点哪，眼睛扫过去手就已经点完了',
    promptSnippet: '消除冗余决策分支，做到零认知负荷（Don’t Make Me Think）',
  },
];

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: 'code',
    chipLabel: '💻 帮我优化一下代码',
    prompt: '帮我优化一下代码',
    defaultCapsule: 'perf100x',
    metricBadge: '耗时 791ms → 2.49ms（提速 317×）',
    mundaneAiOutput:
      '“我帮你把几个变量名改得更清晰了，还加了一个简单的 Map 缓存，顺便抽取了一个 helper 函数。这样看起来应该会更快一些，你可以试试看。”',
    deluluAiOutput:
      '“已定位热路径 O(n²) 嵌套扫描与高频字符串拼接：重构为单遍索引 + 预分配 TypedArray（零额外缓存），对外签名 100% 兼容。基准测试 10 万条数据耗时从 791ms 降至 2.49ms（317×），内存分配减少 94%，142 个单测全绿。”',
  },
  {
    id: 'resume',
    chipLabel: '💼 帮我改改简历',
    prompt: '帮我改改简历',
    defaultCapsule: 'trim50',
    metricBadge: '面试邀约率 12% → 58%（6 秒抓眼球）',
    mundaneAiOutput:
      '“我帮你润色了语言，把‘参与开发’改成了‘深度参与核心模块开发’，整体显得更专业流畅，建议你再补充一点个人评价。”',
    deluluAiOutput:
      '“已按 6 秒 HR 扫读模型重构：砍掉 52% 空洞形容词，将 4 段流水账升级为【强动作 + 量化结果 + 技术杠杆】STAR 句式，并附上【修改前 vs 修改后】ATS 关键词命中对比表与 3 个面试必被深挖的追问预案。”',
  },
  {
    id: 'copy',
    chipLabel: '✍️ 写篇爆款文案',
    prompt: '写篇爆款文案',
    defaultCapsule: 'expertJargon',
    metricBadge: '完读率 +3.4× · 收藏转发暴涨',
    mundaneAiOutput:
      '“家人们谁懂啊！这款产品真的太好用了，颜值高、性价比绝绝子，强烈推荐大家入手，早买早享受！”',
    deluluAiOutput:
      '“已剔除全部 AI 味套话，采用【反常识首句钩子 + 痛点场景具象化 + 对比实证 + 零阻力行动指令】结构输出 3 版差异化脚本，并附带每版前 3 秒留存诊断与 6 个高转化评论区神回复。”',
  },
];

export const BENCHMARK_CASES: BenchmarkCase[] = [
  {
    id: 'latency-317x',
    title: '核心解析器性能优化',
    beforeMetric: '791 ms',
    afterMetric: '2.49 ms',
    multiplier: '提速 317 倍',
    beforeNote: '平庸提示词：“帮我优化一下这段代码” → AI 只改了命名、加了鸡肋缓存',
    afterNote: '妄想提示词：禁加缓存 + 100× 目标 + 实证基准表 → AI 重构底层索引与零拷贝扫描',
    beforeCode: `// 普通问法产出：只做了表面重构
const cache = new Map();
export function matchRecords(rows, rules) {
  return rows.filter(r =>
    rules.some(rule => JSON.stringify(r).includes(rule.key))
  );
}`,
    afterCode: `// 妄想提示词产出：单遍位图索引 + 零序列化分配
export function matchRecords(rows, index) {
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    if (index.hasBit(rows[i].tagId)) out.push(rows[i]);
  }
  return out; // 100k rows: 791ms -> 2.49ms (317x)
}`,
  },
  {
    id: 'loc-trim',
    title: '遗留系统无损减脂',
    beforeMetric: '150,000 行',
    afterMetric: '116,000 行',
    multiplier: '无损砍掉 3.4 万行',
    beforeNote: '平庸提示词：“帮我整理一下代码” → AI 甚至不敢删旧分支，越改越长',
    afterNote: '妄想提示词：暴力减脂 50% + 测试全绿底线 + 删除证明表 → 彻底清除僵尸抽象层',
    beforeCode: `// 普通问法：保留 4 层无意义 Adapter 包装
AbstractFactory -> LegacyServiceProxy ->
  SafeWrapper -> ConcreteHandler (34,000 LOC 冗余)`,
    afterCode: `// 妄想提示词：合并同构管道 + 回归测试 100% 绿灯
UnifiedPipeline (直连核心域逻辑)
// 删减 34,120 行死代码 · 打包体积 -28% · 0 回归缺陷`,
  },
];
