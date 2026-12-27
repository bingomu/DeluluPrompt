import type { IntentRouteResult, IntentTrack } from './types.js';

interface WeightedRule {
  pattern: RegExp;
  weight: number;
  tag: string;
}

const TRACK_RULES: Record<Exclude<IntentTrack, 'general'>, WeightedRule[]> = {
  code: [
    { pattern: /代码|重构|函数|接口|算法|数据结构|编译|打包|报错|异常|堆栈/g, weight: 4, tag: 'code-core' },
    { pattern: /bug|debug|sql|api|css|html|json|regex|docker|k8s|git|ci\/cd/gi, weight: 4, tag: 'code-tech' },
    { pattern: /typescript|javascript|python|rust|golang|java|react|vue|next\.?js|node\.?js/gi, weight: 4, tag: 'code-lang' },
    { pattern: /性能|耗时|内存|泄漏|卡顿|并发|死锁|索引|查询慢|慢查询|缓存|qps|tps|latency|o\(n/gi, weight: 3.5, tag: 'code-perf' },
    { pattern: /单元测试|单测|属性测试|回归测试|测试用例|benchmark|基准测试|脚本|插件|dom|shadow/gi, weight: 3.5, tag: 'code-test' },
    { pattern: /组件|前端|后端|数据库|表结构|微服务|架构图|渲染|帧率|60fps/gi, weight: 3, tag: 'code-arch' },
  ],
  product: [
    { pattern: /产品|需求|prd|功能|脑暴|点子|创意|玩法|商业模式|变现|定价|收费/g, weight: 4, tag: 'product-core' },
    { pattern: /增长|裂变|留存|转化|漏斗|拉新|促活|复购|北极星|k\s*值|病毒|传播|分享机制/gi, weight: 4, tag: 'product-growth' },
    { pattern: /用户体验|交互|onboarding|新手引导|aha|啊哈时刻|冷启动|付费墙|订阅/gi, weight: 3.5, tag: 'product-ux' },
    { pattern: /mvp|roadmap|路线图|竞品|护城河|定位|痛点|用户画像|pmf|saas|app|小程序|插件.*想法|加强优化/gi, weight: 3.5, tag: 'product-strat' },
    { pattern: /a\/b\s*测试|实验指标|埋点|核心指标|dau|mau|ltv|cac/gi, weight: 3.5, tag: 'product-metric' },
  ],
  writing: [
    { pattern: /文案|标题|推文|公众号|小红书|抖音|知乎|软文|种草|带货|广告语|slogan/g, weight: 4.5, tag: 'writing-copy' },
    { pattern: /简历|求职|自我介绍|面试|跳槽|岗位|hr|offer|cover\s*letter|cv|resume/gi, weight: 4.5, tag: 'writing-resume' },
    { pattern: /邮件|周报|汇报|ppt|演讲稿|发言稿|故事|小说|剧本|润色|改写|扩写|缩写/gi, weight: 3.5, tag: 'writing-doc' },
    { pattern: /爆款|完读率|点击率|情绪价值|钩子|开头|结尾|金句|去\s*ai\s*味|吸引人|有网感/gi, weight: 3.5, tag: 'writing-hook' },
    { pattern: /品牌故事|产品介绍|落地页文案|新闻稿|发朋友圈|评论区|话术|沟通/gi, weight: 3, tag: 'writing-comm' },
  ],
};

// Disambiguation boosters when a prompt mentions "website/plugin" in a product brainstorm context
const PRODUCT_OVERRIDE_SIGNALS =
  /疯狂的想法|怎么推广|怎么火|怎么赚钱|加什么功能|怎么让人分享|产品.*优化|产品.*想法|增长.*玩法|裂变|脑暴/;

/**
 * Zero-latency (< 5ms) deterministic weighted Intent Router.
 * Classifies prompts cleanly into 4 tracks: code | product | writing | general.
 */
export function routeIntent(rawInput: string): IntentRouteResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const text = rawInput.trim();

  const scores: Record<IntentTrack, number> = {
    code: 0,
    product: 0,
    writing: 0,
    general: 0.5, // mild baseline so truly neutral queries land on general
  };

  const matchedKeywords: string[] = [];

  for (const track of ['code', 'product', 'writing'] as const) {
    for (const rule of TRACK_RULES[track]) {
      rule.pattern.lastIndex = 0;
      const hits = text.match(rule.pattern);
      if (hits && hits.length > 0) {
        // Diminishing returns for repeated matches of the same rule
        const uniqueHits = Array.from(new Set(hits.map((h) => h.toLowerCase())));
        scores[track] += rule.weight * (1 + Math.min(uniqueHits.length - 1, 2) * 0.45);
        matchedKeywords.push(...uniqueHits.slice(0, 3));
      }
    }
  }

  // Disambiguate: "网站和浏览器插件都开发好了，有什么疯狂的想法可以加强优化" -> product, not code!
  if (PRODUCT_OVERRIDE_SIGNALS.test(text)) {
    scores.product += 5.5;
  }

  // Pick winning track
  let bestTrack: IntentTrack = 'general';
  let bestScore = scores.general;

  for (const track of ['code', 'product', 'writing'] as const) {
    if (scores[track] > bestScore) {
      bestScore = scores[track];
      bestTrack = track;
    }
  }

  // Require minimum signal threshold (>= 2.5) to leave 'general'
  if (bestTrack !== 'general' && bestScore < 2.5) {
    bestTrack = 'general';
  }

  const total = scores.code + scores.product + scores.writing + scores.general;
  const confidence = total > 0 ? Math.min(0.99, Number((bestScore / total).toFixed(2))) : 0.5;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    track: bestTrack,
    confidence,
    scores: {
      code: Number(scores.code.toFixed(2)),
      product: Number(scores.product.toFixed(2)),
      writing: Number(scores.writing.toFixed(2)),
      general: Number(scores.general.toFixed(2)),
    },
    matchedKeywords: Array.from(new Set(matchedKeywords)),
    elapsedMs: Number((t1 - t0).toFixed(3)),
  };
}
