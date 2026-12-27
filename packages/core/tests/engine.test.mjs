import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessSlopRisk,
  buildHeroWishPrompt,
  buildLLMSystemPrompt,
  buildMetaBotPrompt,
  detectAiSlop,
  generateRewriteVariants,
  getAchievementRank,
  isMetaBotRequest,
  parseLLMResponse,
  pickJargonCards,
  rewriteLocally,
  roastPrompt,
  routeIntent,
  scanPassiveJargon,
  sniffVaguePrompt,
} from '../dist/index.js';

const FIFTY_MIXED_CASES = [
  // --- 13 CODE cases ---
  { input: '帮我优化一下这段 TypeScript 代码性能', expected: 'code' },
  { input: '这条 SQL 慢查询跑了 8 秒，帮我加索引重构', expected: 'code' },
  { input: 'React 组件一直重复渲染导致页面卡顿，帮我排查内存泄漏', expected: 'code' },
  { input: '把这段 Python 数据处理脚本的算法复杂度降下来', expected: 'code' },
  { input: '给这个支付接口写完整的单元测试和属性测试', expected: 'code' },
  { input: '帮我修一下这个异步并发死锁 Bug', expected: 'code' },
  { input: '重构一下这个 2000 行的遗留 Java Service 函数', expected: 'code' },
  { input: '优化 Docker 打包体积和 CI/CD 编译耗时', expected: 'code' },
  { input: 'Node.js API 高并发下 QPS 上不去，怎么优化数据结构', expected: 'code' },
  { input: '帮我写一个零拷贝的 Rust JSON 解析器', expected: 'code' },
  { input: '修复这个正则表达式回溯导致的 CPU 100% 报错', expected: 'code' },
  { input: '给微服务数据库表结构做分库分表重构', expected: 'code' },
  { input: 'Next.js 首屏渲染帧率掉到 30fps，排查前端性能瓶颈', expected: 'code' },

  // --- 13 PRODUCT cases ---
  { input: '网站和浏览器插件都开发好了，你看看还有什么疯狂的想法可以加强优化的吗', expected: 'product' },
  { input: '帮我脑暴几个能拉高病毒裂变 K 值的产品功能', expected: 'product' },
  { input: '我们的 SaaS 新手引导流失率太高，怎么把首次体验压缩到 3 秒啊哈时刻', expected: 'product' },
  { input: '设计一个免费增值商业模式和付费墙定价策略', expected: 'product' },
  { input: '帮我梳理这个 AI 工具 MVP 的核心需求 PRD 和路线图', expected: 'product' },
  { input: '怎么提升小程序次日留存和转化漏斗', expected: 'product' },
  { input: '给这款笔记 App 设计一个自传播分享机制和拉新玩法', expected: 'product' },
  { input: '做一份竞品差异化定位分析，找出我们的产品护城河', expected: 'product' },
  { input: '设计一个 7 天 A/B 测试实验方案来验证北极星指标', expected: 'product' },
  { input: '冷启动期没有预算，产品本身怎么内置增长引擎实现促活复购', expected: 'product' },
  { input: '帮我想几个能让用户主动晒单传播的病毒式功能点子', expected: 'product' },
  { input: '优化我们订阅制产品的 LTV/CAC 和转化痛点', expected: 'product' },
  { input: '这个产品功能太多用户进来就迷茫，怎么重塑用户体验和交互聚焦', expected: 'product' },

  // --- 12 WRITING cases ---
  { input: '帮我改改简历，我要投一线大厂前端岗位', expected: 'writing' },
  { input: '写一篇小红书爆款种草文案，要有网感、去 AI 味', expected: 'writing' },
  { input: '帮我润色一下这封发给客户的英文商务邮件', expected: 'writing' },
  { input: '给我起 10 个高点击率的公众号推文标题和前 3 秒钩子', expected: 'writing' },
  { input: '把这段干巴巴的产品介绍改写成有情绪价值的落地页文案', expected: 'writing' },
  { input: '帮我写一份季度述职汇报 PPT 的演讲稿', expected: 'writing' },
  { input: '我的求职自我介绍太平淡，帮我按 HR 视角重写', expected: 'writing' },
  { input: '写一条抖音带货短视频脚本，前 3 秒拉满完读率', expected: 'writing' },
  { input: '把这份周报缩写成领导一眼看懂的高密度汇报', expected: 'writing' },
  { input: '帮我写一段知乎高赞风格的软文开头和金句结尾', expected: 'writing' },
  { input: '润色我的 Cover Letter 和英文 Resume 经历描述', expected: 'writing' },
  { input: '给新品牌写一句让人过目不忘的 Slogan 广告语', expected: 'writing' },

  // --- 12 GENERAL cases ---
  { input: '我今年 30 岁，纠结是留在大厂还是去创业，帮我做个理性决策分析', expected: 'general' },
  { input: '帮我调研一下未来 3 年新能源储能行业的核心变量与风险', expected: 'general' },
  { input: '我想三个月内把英语口语练到流利交流，制定一个靠谱计划', expected: 'general' },
  { input: '分析一下在东京买房自住和租房哪个更划算', expected: 'general' },
  { input: '帮我比较一下自驾川西和去新疆旅游的利弊和避坑点', expected: 'general' },
  { input: '怎么建立一套高效的个人知识管理与长期学习习惯', expected: 'general' },
  { input: '帮我拆解一下为什么很多团队开会效率极低', expected: 'general' },
  { input: '如果我要从零开始学摄影，第一年应该把精力花在什么地方', expected: 'general' },
  { input: '帮我评估一下辞职全职做自由职业需要准备哪些安全垫', expected: 'general' },
  { input: '从经济学角度解释为什么高端消费品越涨价越好卖', expected: 'general' },
  { input: '我想改善睡眠质量和精力管理，给出可执行的日常调整方案', expected: 'general' },
  { input: '帮我做一次彻底的年终复盘，找出我今年最大的盲区', expected: 'general' },
];

test('P0 Intent Router: 50 mixed-domain cases achieve < 5% error rate and < 5ms latency', () => {
  assert.equal(FIFTY_MIXED_CASES.length, 50);

  let misrouted = 0;
  const failures = [];
  const latencies = [];

  for (const item of FIFTY_MIXED_CASES) {
    const t0 = performance.now();
    const res = routeIntent(item.input);
    const dt = performance.now() - t0;
    latencies.push(dt);

    if (res.track !== item.expected) {
      misrouted += 1;
      failures.push(`"${item.input}" expected=${item.expected} got=${res.track}`);
    }
  }

  const errorRate = (misrouted / FIFTY_MIXED_CASES.length) * 100;
  const avgMs = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  const maxMs = Math.max(...latencies);

  console.log(
    `[Empirical Intent Router] 50 cases | accuracy=${(100 - errorRate).toFixed(1)}% | misrouted=${misrouted}/50 (${errorRate.toFixed(1)}%) | avg=${avgMs.toFixed(4)}ms | max=${maxMs.toFixed(4)}ms`
  );

  assert.ok(
    errorRate < 5,
    `Misrouting rate ${errorRate}% exceeded 5%: ${failures.join('; ')}`
  );
  assert.ok(maxMs < 5, `Intent Router max latency ${maxMs}ms exceeded 5ms`);

  // Verify non-code prompt never leaks code-refactor boilerplate
  const prodRewrite = rewriteLocally({
    input: '网站和浏览器插件都开发好了，你看看还有什么疯狂的想法可以加强优化的吗',
    level: 'potato',
  });
  assert.equal(prodRewrite.track, 'product');
  assert.equal(prodRewrite.rewritten.includes('内存占用'), false);
  assert.equal(prodRewrite.rewritten.includes('删掉 50% 冗余代码'), false);
});

test('P0 Constraint Merger: 0 duplicate constraint blocks across all flag/cheatCode combinations', () => {
  const combos = [
    {
      flags: { empirical: true, safetyRails: true, noQuickFixes: true, xqcMode: true },
      cheatCodes: ['empirical', 'noBandAid', 'lockBaseline'],
    },
    {
      flags: { empirical: true, safetyRails: true, noQuickFixes: false, xqcMode: false },
      cheatCodes: ['empirical', 'lockBaseline'],
    },
    {
      flags: undefined,
      cheatCodes: ['empirical', 'noBandAid', 'lockBaseline'],
    },
  ];

  for (const item of FIFTY_MIXED_CASES.slice(0, 12)) {
    for (const combo of combos) {
      const res = rewriteLocally({
        input: item.input,
        level: combo.flags?.xqcMode ? 'xqc' : 'potato',
        flags: combo.flags,
        cheatCodes: combo.cheatCodes,
      });

      const targetCount = (res.rewritten.match(/【100× 妄想目标】/g) || []).length;
      const guardrailCount = (res.rewritten.match(/【不可逾越底线】/g) || []).length;
      const empiricalCount = (res.rewritten.match(/【实证验收标准】/g) || []).length;
      const legacyDupCount = (
        res.rewritten.match(/【实证作弊码】|【拿数据证明|【根治铁律】|【安全底线】/g) || []
      ).length;

      assert.equal(targetCount, 1);
      assert.equal(guardrailCount, 1);
      assert.equal(empiricalCount, 1);
      assert.equal(legacyDupCount, 0, `Found duplicate constraint header in:\n${res.rewritten}`);
    }
  }
});

test('P1 Slop Detector: catches Chinese & English AI laziness and builds whip prompt', () => {
  const lazyReply =
    '这是一个很好的问题！核心逻辑我已经写好了，其余部分类似，此处略过，你可以自行补充异常处理。这样改完应该会更快。';
  const slop = detectAiSlop(lazyReply);
  assert.equal(slop.hasSlop, true);
  assert.ok(slop.count >= 4);
  assert.ok(slop.whipPrompt.includes('一键鞭尸重写'));

  const enLazy =
    'As an AI language model, the rest of the code remains unchanged and is left as an exercise. This should be faster.';
  assert.equal(detectAiSlop(enLazy).hasSlop, true);

  const solidReply =
    '重构后在 100,000 行基准测试中耗时从 791ms 降至 2.49ms（317×），全部 142 个测试通过。';
  assert.equal(detectAiSlop(solidReply).hasSlop, false);
});

test('P1 Risk Thermometer: vague prompt scores high (>=75%) and Delulu rewrite drops to <5%', () => {
  const before = assessSlopRisk('帮我优化一下代码');
  assert.ok(before.score >= 75, `Expected high risk, got ${before.score}`);

  const rewritten = rewriteLocally({
    input: '帮我优化一下代码',
    level: 'potato',
    flags: { empirical: true, safetyRails: true, noQuickFixes: true, xqcMode: false },
  });
  const after = assessSlopRisk(rewritten.rewritten);
  assert.ok(after.score < 5, `Expected risk < 5% after rewrite, got ${after.score}%`);
});

test('P1 Passive Jargon Radar: triggers 3 cards in < 16ms locally', () => {
  const triggers = ['这个交互不够丝滑', '主角出刀打击感差', '首屏界面太乱了'];
  const latencies = [];

  for (const text of triggers) {
    const t0 = performance.now();
    const radar = scanPassiveJargon(text);
    const dt = performance.now() - t0;
    latencies.push(dt);
    assert.equal(radar.triggered, true);
    assert.equal(radar.cards.length, 3);
    assert.ok(dt < 16, `Passive Jargon Radar latency ${dt}ms exceeded 16ms`);
  }

  const maxMs = Math.max(...latencies);
  const avgMs = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  console.log(
    `[Empirical Jargon Radar] ${triggers.length} triggers | avg=${avgMs.toFixed(4)}ms | max=${maxMs.toFixed(4)}ms`
  );
});

test('P1 Prompt Roast & legacy core helpers remain 100% green', () => {
  const roast = roastPrompt('帮我优化一下代码');
  assert.ok(roast.riskScore >= 75);
  assert.equal(roast.track, 'code');
  assert.ok(roast.roastLines.length >= 2);

  assert.equal(sniffVaguePrompt('帮我优化一下代码').isVague, true);
  assert.equal(pickJargonCards('这个跳跃手感不够丝滑', 6)[0].domain, 'game');
  assert.equal(getAchievementRank(30).title, '妄想大魔法师');

  const req = { input: '帮我改改简历', level: 'potato' };
  const parsed = parseLLMResponse(
    '```json\n{"struck":"改改","target":"STAR量化","guardrail":"不造假","empirical":"前后对比表"}\n```',
    req,
    'edge'
  );
  assert.equal(parsed.source, 'edge');
  assert.ok(buildLLMSystemPrompt(req).includes('writing'));

  const variants = generateRewriteVariants('我想把副业月收入做到 3 万，但平时下班只有 2 小时');
  assert.equal(variants.length, 3);
  assert.equal(variants[0].id, 'clear');
  assert.equal(variants[1].id, 'potato');
  assert.equal(variants[2].id, 'xqc');
  assert.equal(variants[2].result.flags.xqcMode, true);
  assert.ok(variants[1].result.rewritten.includes('副业月收入做到 3 万'));

  // Dynamic Wish Synthesizer must NOT emit canned boilerplate across distinct product prompts
  const designPrompt =
    '现在这个设计流程还是感觉很奇怪，有些复杂、难以理解、更没有那种用户的啊哈时刻和惊讶感。也没有看到生成后的惊艳感。我想你全面重新设计一下这个流程，要让用户用起来很爽、愿意传播的最高级要求来重新规划。';
  const designHeroVariants = generateRewriteVariants(designPrompt).map((v) =>
    buildHeroWishPrompt(v.result)
  );
  for (const text of designHeroVariants) {
    assert.equal(text.includes('做社群、加积分体系、加强推广'), false);
    assert.ok(text.includes('设计流程'));
    assert.ok(text.includes('啊哈时刻') || text.includes('惊艳感'));
  }
  // All 3 variants must be genuinely distinct
  assert.notEqual(designHeroVariants[0], designHeroVariants[1]);
  assert.notEqual(designHeroVariants[1], designHeroVariants[2]);
  console.log('\n--- Sample Synthesized Potato Prompt ---\n' + designHeroVariants[1] + '\n');
});

test('Meta Bot Generator: converts "如何写一个增长黑客的许愿式提示词" into a copy-paste System Prompt', () => {
  const ask = '如何写一个增长黑客的许愿式提示词';
  assert.equal(isMetaBotRequest(ask), true);
  assert.equal(isMetaBotRequest('帮我排查内存泄漏'), false);

  const botPrompt = buildMetaBotPrompt(ask, 'potato');
  assert.ok(botPrompt.includes('增长黑客'));
  assert.ok(botPrompt.includes('AARRR'));
  assert.ok(botPrompt.includes('ICE'));
  assert.ok(botPrompt.includes('首次使用开场白'));

  // Hero builder automatically switches into Meta Bot mode
  const variants = generateRewriteVariants(ask);
  const hero = buildHeroWishPrompt(variants[1].result);
  assert.ok(hero.includes('# 角色设定'));
  assert.ok(hero.includes('增长黑客'));

  // Also works cleanly for arbitrary unlisted roles
  const customBot = buildMetaBotPrompt('帮我生成一个法务合同审查的许愿式提示词', 'potato');
  assert.ok(customBot.includes('法务合同审查'));
});
