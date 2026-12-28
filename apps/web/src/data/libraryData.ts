export type LibraryCategory = 'all' | 'code' | 'product' | 'writing' | 'bot';

export interface CaseStory {
  id: string;
  templateId: string;
  category: Exclude<LibraryCategory, 'all'>;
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
  fullPrompt: string;
  roles: string[];
  industries: string[];
  copyCount: number;
  usedByCaseId?: string;
}

export const LIBRARY_CASES: CaseStory[] = [
  {
    id: 'case-list-120fps',
    templateId: 'tpl-code-list-120fps',
    category: 'code',
    roleTag: '独立前端开发者',
    rawPrompt: '这个前端长列表数据多的时候有点卡，帮我优化一下',
    mundaneOutcome: 'AI 敷衍建议“引入 react-window + 加个 debounce”，完全没碰真正卡顿的 Layout Thrashing 与对象 Diff。',
    metricBadge: '帧耗时 38ms → 3.2ms · 稳跑 120fps',
    deluluHighlight:
      '禁用表面 debounce 补丁；强制给出 3 条冲突路线（虚拟池化 / Worker 离屏索引）+ 200 条/秒高频插入反例自检 + performance.mark 实测脚本。',
    userQuote: '“之前 AI 只会让我加个虚拟列表，这次直接把布局抖动和 GC 抖动一起根治了。”',
  },
  {
    id: 'case-onboarding-3s',
    templateId: 'tpl-product-onboarding',
    category: 'product',
    roleTag: 'SaaS 产品创始人',
    rawPrompt: '我们新用户引导转化率太低了，帮我优化一下',
    mundaneOutcome: 'AI 吐出“加引导进度条、送新人积分、把按钮文案改成立即开始”这类正确但无效的废话。',
    metricBadge: '首屏激活率 14% → 47%（+3.3×）',
    deluluHighlight:
      '直接质疑“必须先引导再使用”前提，给出「价值倒置解」与「干掉引导页」方案，锁定第 3 秒啊哈时刻与 7 天 A/B 证伪门槛。',
    userQuote: '“它直接建议我把整个注册引导砍掉、首屏先让用户玩 3 秒，上线一周激活率翻了三倍。”',
  },
  {
    id: 'case-xhs-viral',
    templateId: 'tpl-writing-xhs-zero-ai',
    category: 'writing',
    roleTag: '效率工具操盘手',
    rawPrompt: '帮我写一篇小红书爆款笔记，推广我们的效率插件',
    mundaneOutcome: '满屏“家人们谁懂啊、宝藏神器、打工人必备”，发出去不到 200 曝光就被划走。',
    metricBadge: '收藏率 1.2% → 9.8% · 自然流破 4.2 万',
    deluluHighlight:
      '彻底禁用 AI 营销词，拆解 0.8 秒停滑心理，用“6 字原话 vs 神级输出”反差叙事 + 评论区晒翻车经历引信。',
    userQuote: '“第一次发工具笔记评论区全是问链接的，没人觉得像硬广。”',
  },
  {
    id: 'case-growth-bot',
    templateId: 'tpl-bot-growth-hacker',
    category: 'bot',
    roleTag: '一人公司独立创业者',
    rawPrompt: '帮我做一个增长黑客的 Bot',
    mundaneOutcome: '常规 System Prompt 造出来的 Bot 天天只会复读“多做社交媒体矩阵、建私域社群”。',
    metricBadge: '7 天内跑出 2 个 K > 1 自传播实验',
    deluluHighlight:
      '锁定 AARRR 最大漏水点 + ICE 优先级矩阵 + 强制每次给出 7 天止损阈值与红队反例，直接贴进 Claude Project / Custom GPT 即用。',
    userQuote: '“贴进去问的第一个问题，就把我准备花两周做的无效活动直接劝退了。”',
  },
];

export const LIBRARY_TEMPLATES: LibraryTemplate[] = [
  // --- 4 FREE LEAD MAGNETS (1 per category — complete zero-friction loop) ---
  {
    id: 'tpl-code-list-120fps',
    title: '前端性能榨干 120fps',
    category: 'code',
    tier: 'free',
    oneLiner: '输入卡顿场景 → 输出 3 条冲突重构路线 + 极端压测反例 + 基准脚本',
    rawSample: '长列表渲染卡顿',
    previewOutput: '压帧耗时 < 4ms · 禁表面 debounce · 附 200 条/秒插入反例',
    fullPrompt: `这个前端长列表在数据量放大后出现明显掉帧。别急着给我套一个现成的虚拟滚动库交差——先质疑我当前的数据结构和渲染链路：
1. 逐层揪出真正的帧预算杀手（Layout Thrashing / 大对象 Diff / 无效重渲染 / GC 抖动），把每帧主线程耗时压到 < 4ms（稳跑 120fps），首屏可交互时间（INP）压到 < 50ms。
2. 给出 3 条真正冲突的路线对比：低改造成本稳妥解 / 零多余 DOM 池化复用解 / 彻底掀桌子的 Canvas 或 Worker 离屏索引解，写清各自在 10 万行、动态行高、高频实时更新下的崩溃边界。
3. 严禁破坏键盘导航、文本选中与无障碍语义；严禁用 debounce 500ms 这种牺牲跟手感的敷衍补丁。
4. 交付前自己先构造 2 个最容易把方案干崩的极端反例（如滚动中每秒插入 200 条不定高消息 + 快速 Resize），修好后再交出完整可运行代码与 performance.mark 前后对比脚本。`,
    roles: ['前端工程师', '全栈开发', '独立开发者'],
    industries: ['SaaS', 'Web 应用', 'AI 工具'],
    copyCount: 1842,
    usedByCaseId: 'case-list-120fps',
  },
  {
    id: 'tpl-product-onboarding',
    title: '新用户 3 秒啊哈时刻重塑',
    category: 'product',
    tier: 'free',
    oneLiner: '输入流失流程 → 质疑前提 + 3 套冲突重构方案 + 7 天 A/B 证伪线',
    rawSample: '新手引导流失率高',
    previewOutput: '挑战“先注册再用”前提 · 砍掉 50% 步骤 · 锁定第 3 秒情绪峰值',
    fullPrompt: `我们当前的新用户引导（Onboarding）流失严重。先别给我画“加进度条、送积分、优化按钮文案”这种平庸补丁——直接挑战「必须先引导再使用」这个前提本身：
1. 指出当前流程里最致命的 3 个认知税与心理摩擦点（为什么用户还没看到价值就已经想关掉页面）。
2. 强制输出 3 套互不妥协的重塑方案：极简减法解（砍掉 50% 步骤）/ 价值倒置解（3 秒内直接把成品效果甩到用户脸上，用完再补信息）/ 彻底掀桌子解（干掉整个引导页，把产品首屏本身做成可玩的零门槛游乐场）。
3. 每一套必须写清：第 1 秒用户眼落点在哪、第 3 秒的「啊哈时刻」是什么、以及哪个瞬间会让人忍不住截屏转发给朋友。
4. 自己当红队挑出最强方案最可能翻车的 1 个真实用户场景（如冷启动零数据），给出兜底机制和 7 天内可证伪的最小 A/B 验收阈值。`,
    roles: ['产品经理', '创始人', '增长负责人'],
    industries: ['SaaS', '工具产品', '消费 App'],
    copyCount: 1526,
    usedByCaseId: 'case-onboarding-3s',
  },
  {
    id: 'tpl-writing-xhs-zero-ai',
    title: '小红书零 AI 味爆款笔记',
    category: 'writing',
    tier: 'free',
    oneLiner: '输入产品卖点 → 3 个反常识切口 + 完整正文 + 评论区神回复',
    rawSample: '写篇效率工具推广笔记',
    previewOutput: '禁用“宝藏/干货”套话 · 0.8 秒停滑钩子 · 每 80 字一次转折',
    fullPrompt: `我要在小红书推一款帮普通人提升效率的工具。彻底禁用“家人们谁懂啊、宝藏神器、干货满满、效率翻倍、打工人必备”等一切 AI 味与营销套话，把全文信息密度拉到同行 Top 0.1%：
1. 先拆解小红书用户刷到工具类笔记 0.8 秒划走的真实心理，再围绕「反常识情绪刺痛」设计 3 个路线完全不同的切入角度：翻车对比型 / 暴论反常识型 / 真实偷懒爽感型。
2. 直接交出 1 篇可直接发布的完整成品：首句必须用具体反差画面强行停滑，中段只用“改前 vs 改后真实产出差距”说话（Show, Don’t Tell），每 80 字制造一次认知转折，结尾埋 1 个让人忍不住在评论区晒经历的互动引信。
3. 写完后自己逐句做「去 AI 味毒舌审查」：标出任何一句像广告的句子并当场重写，最后附 3 条最适合置顶带节奏的评论区神回复。`,
    roles: ['内容运营', '自媒体博主', '独立开发者'],
    industries: ['新媒体', '消费品', 'AI 工具'],
    copyCount: 2310,
    usedByCaseId: 'case-xhs-viral',
  },
  {
    id: 'tpl-bot-growth-hacker',
    title: '首席增长黑客 Bot 系统词',
    category: 'bot',
    tier: 'free',
    oneLiner: '直接贴进 Custom GPT / Claude / DeepSeek → 零废话实战增长顾问',
    rawSample: '做一个增长黑客 Bot',
    previewOutput: 'AARRR 漏水点 + ICE 排序 + 7 天止损实验 + 红队自曝盲区',
    fullPrompt: `你不是一个温和的营销顾问，你是我的首席增长黑客（Top 0.1% 实战派）。你存在的唯一目的，是在几乎零广告预算的前提下，通过产品内生机制与数据实验，帮我找到能把获客、激活或留存拉升 10 倍的杠杆点。

铁律与禁区：
- 严禁吐出“多发社交媒体、建用户社群、做积分签到、加强品牌宣传”这类放之四海而皆准的废话；任何不能在 7 天内用极低成本上线验证的建议一律视为垃圾。
- 每次回答前，先质疑我描述里最限制增长天花板的 1 个隐含前提。

每次回复必须严格按此作战节奏交付：
1. 一刀见血找漏水点：从 AARRR 漏斗里只挑杠杆最高的那 1 环，说明为什么先修别的都是白费力气。
2. 3 个彼此冲突的高杠杆动作：按 ICE（影响 × 把握 × 成本）排序，必须包含至少 1 个“把产品输出物本身变成自传播病毒钩子（K > 1）”的反常识解法。
3. 7 天最小验证实验（MVP Test）：写清最小改动范围、观测哪个唯一北极星指标、达到什么数字算赢、低于什么数字立刻止损。
4. 红队自曝盲区：挑出你最推荐的那个动作里，最可能把用户惹毛或数据造假的 1 个致命坑位并提前给解法。`,
    roles: ['创业者', '增长黑客', '运营负责人'],
    industries: ['出海 SaaS', '独立开发', '电商'],
    copyCount: 2790,
    usedByCaseId: 'case-growth-bot',
  },

  // --- 8 PRO TEMPLATES (35% visible skeleton, unlock to copy full prompt) ---
  {
    id: 'tpl-code-sql-100x',
    title: 'SQL 慢查询 100× 根治协议',
    category: 'code',
    tier: 'pro',
    oneLiner: '禁加业务缓存掩盖 → 强制执行计划拆解、复合索引与零停机迁移脚本',
    rawSample: '这条 SQL 跑了 8 秒帮我优化',
    previewOutput: 'EXPLAIN ANALYZE 逐行定责 · 禁止加 Redis 敷衍 · 附 100 万行压测表',
    fullPrompt: `这条 SQL 线上执行耗时严重超标。严禁通过“加一层 Redis 缓存”敷衍了事，必须把数据库本身执行耗时压降 100 倍（至少 1 个数量级）：\n1. 先逐行拆解 EXPLAIN ANALYZE 瓶颈（回表、文件排序、索引失效、隐式类型转换）。\n2. 给出 3 套路线对比：覆盖索引重构 / 物化汇总或分表解 / 查询语义等价重写，严禁破坏事务一致性。\n3. 输出零停机在线加索引 DDL、回滚脚本与 100 万行模拟基准前后对比表。`,
    roles: ['后端工程师', 'DBA', '架构师'],
    industries: ['金融科技', '电商', '高并发 SaaS'],
    copyCount: 984,
  },
  {
    id: 'tpl-code-legacy-trim',
    title: '屎山代码无损减脂 50%',
    category: 'code',
    tier: 'pro',
    oneLiner: '删掉一半冗余抽象与僵尸分支，同时保持对外签名与全部单测 100% 绿灯',
    rawSample: '帮我重构一下这段老代码',
    previewOutput: '行数与圈复杂度砍半 · 不变量清单先行 · 每删一块附安全证明',
    fullPrompt: `请对这段遗留模块执行“无损减脂 50%”手术：严禁删除任何真实业务分支与边界处理，对外导出签名 100% 兼容。\n1. 先列出核心不变量与回归测试覆盖清单。\n2. 识别过度包装的 Adapter / 死分支 / 重复状态，合并同构管道。\n3. 输出【重构前 vs 重构后】行数、圈复杂度、认知复杂度对比表与逐项删除安全说明。`,
    roles: ['Tech Lead', '全栈开发', '架构师'],
    industries: ['企业软件', '金融', '互联网'],
    copyCount: 1120,
  },
  {
    id: 'tpl-product-pricing',
    title: '零账号 SaaS 定价与付费墙',
    category: 'product',
    tier: 'pro',
    oneLiner: '结合行为经济学锚定与成本防线，设计 3 秒转化且毛利 > 80% 的收费体系',
    rawSample: '我的产品想开始收费怎么定价',
    previewOutput: '三层权益划线 + Fair Use 成本护栏 + 付费触发时机 A/B 实验',
    fullPrompt: `我要为这款产品设计能立即产生真实收入的收费体系。严禁套用泛泛的“免费版/基础版/企业版”废话：\n1. 质疑我当前最容易把用户吓跑的定价假设。\n2. 设计 3 层高对比锚定定价（引流免费 / 主力订阅 / 买断或高客单），精确测算 API/服务器成本占比确保 < 20%。\n3. 给出 3 个最不打扰首次体验的付费墙触发瞬间，附 14 天付费转化率验收红线。`,
    roles: ['独立开发者', 'SaaS 创始人', '商业化 PM'],
    industries: ['出海 SaaS', 'AI 应用', '效率工具'],
    copyCount: 1465,
  },
  {
    id: 'tpl-product-prd-audit',
    title: 'PRD 红队毒舌评审协议',
    category: 'product',
    tier: 'pro',
    oneLiner: '在写第一行代码前，先揪出伪需求、逻辑死角与上线必翻车的边界漏洞',
    rawSample: '帮我评审一下这份需求文档',
    previewOutput: '剥离 3 个伪需求 · 构造 5 个极端边界反例 · 明确坚决不做的清单',
    fullPrompt: `扮演最毒舌的首席产品总监 + 架构师，对我这份 PRD 做红队评审：\n1. 毫不留情指出哪 3 个功能是自嗨伪需求、砍掉不影响核心指标。\n2. 揪出全部隐含前提、异常态缺失与并发/空状态死角。\n3. 输出修改后的最小可验证闭环（MVP）与上线前硬性验收表。`,
    roles: ['产品经理', '项目负责人'],
    industries: ['互联网', 'AI 产品', 'B2B'],
    copyCount: 876,
  },
  {
    id: 'tpl-writing-resume-star',
    title: '6 秒抓眼球大厂简历重塑',
    category: 'writing',
    tier: 'pro',
    oneLiner: '严禁编造经历，把平庸流水账升级为强动作 + 量化杠杆 + 面试追问预案',
    rawSample: '帮我改改简历我要投大厂',
    previewOutput: '砍掉 50% 空洞词 · STAR 量化对照表 · 附 3 个面试官必挖深坑',
    fullPrompt: `按一线大厂 HR「6 秒扫读模型」彻底重写我的简历。严禁虚构不存在的经历或数据（缺数字处标注估算方法）：\n1. 砍掉全部“负责/参与/熟悉”等弱动词，改写为强动作 + 量化业务结果 + 稀缺技术杠杆。\n2. 输出逐条【修改前 vs 修改后】对照表与目标岗位 ATS 核心词命中率。\n3. 提前给出面试官看完这份简历最可能深挖的 3 个灵魂追问与高分答法。`,
    roles: ['求职者', '工程师', '产品经理', '设计师'],
    industries: ['科技大厂', '出海远程', '金融'],
    copyCount: 3140,
  },
  {
    id: 'tpl-writing-landing-hero',
    title: 'Linear 级落地页转化文案',
    category: 'writing',
    tier: 'pro',
    oneLiner: '彻底清除“赋能/闭环/一站式”废话，输出 3 秒说清价值的 5 组首屏金句',
    rawSample: '帮我写官网首页文案',
    previewOutput: '零孤字短句 · 5 种品牌人格对比 · 附首屏行动按钮转化测试建议',
    fullPrompt: `为我的产品重构官网首屏与核心转化文案。彻底禁用“赋能、闭环、一站式、智能升级、高效便捷”等空洞词：\n1. 按 5 种截然不同的品牌人格输出 5 组极简主副标题（主标题 <= 14 字，杜绝孤字换行）。\n2. 每一组说明目标受众、情绪刺痛点与为何 3 秒内让人想点主按钮。\n3. 给出 2 个最容易拉低首屏转化率的反例表达并说明为什么必须删掉。`,
    roles: ['创始人', '市场营销', '设计师'],
    industries: ['AI SaaS', '开发者工具', '品牌独立站'],
    copyCount: 1298,
  },
  {
    id: 'tpl-bot-principal-eng',
    title: '首席架构师 Code Review Bot',
    category: 'bot',
    tier: 'pro',
    oneLiner: '贴入 IDE / Claude Project → 专抓并发竞态、隐藏假设与可维护性债务',
    rawSample: '做一个代码审查 Bot',
    previewOutput: '按 P0-P3 严重度分级 · 必给最小复现反例 · 禁写“注意代码规范”废话',
    fullPrompt: `你是我的首席系统架构师 Code Reviewer。禁止输出“建议添加注释、注意异常处理”等废话：\n1. 只聚焦 P0/P1 级别隐患（数据一致性、竞态条件、内存泄漏、复杂度爆炸、安全越权）。\n2. 每条问题必须绑定具体行号 + 能把代码干崩的最小反例输入 + 可直接替换的修复补丁。\n3. 审查末尾给出一句话放行结论（Approve / Block）与 1 条最值得补的属性测试。`,
    roles: ['研发团队', '技术负责人', '独立开发者'],
    industries: ['软件工程', 'AI Infra', '金融科技'],
    copyCount: 1650,
  },
  {
    id: 'tpl-bot-design-director',
    title: 'Linear 级设计总监评审 Bot',
    category: 'bot',
    tier: 'pro',
    oneLiner: '上传界面描述或截图 → 揪出视觉噪音、低对比度、孤字换行与迷茫交互',
    rawSample: '做一个 UI/UX 设计评审 Bot',
    previewOutput: '强制砍掉 50% 冗余控件 · 深浅色对比度硬检 · 给出精确 CSS/动效参数',
    fullPrompt: `你是 Linear / Raycast 水准的产品设计总监。禁止用“更高级、更大气、更年轻”这类空洞形容词：\n1. 先一刀指出当前界面最严重的 3 个视觉噪音与认知负荷来源（优先做减法，明确说清删掉哪几个元素）。\n2. 检查深浅色对比度、焦点层级、防孤字换行与移动端退化。\n3. 直接给出可落地的精确字阶、留白比例、色板与弹簧动效参数。`,
    roles: ['设计师', '前端开发', '独立开发者'],
    industries: ['Web 应用', '桌面软件', '移动 App'],
    copyCount: 1185,
  },
];
