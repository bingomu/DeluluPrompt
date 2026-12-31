/**
 * DeluluPrompt Page Sense Engine (v1.1.0)
 * Architecture:
 *   C (Soul)   : Page Intent Detector (form | doc | listing | error | ai-chat | generic)
 *   B (Base)   : Budgeted Semantic Skeleton + Live Focus (L0 / L1 / L3)
 *   A (Safety) : Sensitive-site blacklist + Local PII Redaction + Fallback truncation
 *
 * Runs 100% locally in < 10ms with ZERO extra LLM cost.
 */

export type PageIntentType =
  | 'ai-chat'
  | 'form'
  | 'doc'
  | 'listing'
  | 'error'
  | 'generic';

export interface PageSenseBudget {
  L0: number;
  L1: number;
  L2: number;
  L3: number;
  L4: number;
}

export const PAGE_SENSE_BUDGET: PageSenseBudget = {
  L0: 120,
  L1: 1200,
  L2: 400,
  L3: 200,
  L4: 1500,
};

export const PAGE_INTENT_LABELS: Record<PageIntentType, string> = {
  'ai-chat': 'AI 对话',
  form: '表单页',
  doc: '文档/文章',
  listing: '商品/列表',
  error: '报错/控制台',
  generic: '通用网页',
};

export interface PageSenseSnapshot {
  id: string;
  url: string;
  host: string;
  path: string;
  title: string;
  intent: PageIntentType;
  intentLabel: string;
  confidence: number;
  top2: PageIntentType[];
  blockedReason: string | null;
  l0Meta: string;
  l1Skeleton: string;
  l3Focus: string;
  omittedCount: number;
  estimatedTokens: number;
  redactedCount: number;
  contentHash: string;
  capturedAt: number;
}

// Privacy & compliance hard blacklist: banking, payments, mail, auth, medical, password managers
const SENSITIVE_HOST_PATTERNS: RegExp[] = [
  /(^|\.)(bank|icbc|ccb|cmbchina|abchina|boc|bankcomm|alipay|tenpay|paypal|stripe|chase|wellsfargo|bankofamerica|citibank|hsbc|revolut|wise)\./i,
  /(^|\.)(mail|webmail|outlook|gmail|proton|fastmail)\./i,
  /(^|\.)(1password|bitwarden|lastpass|dashlane|keepersecurity)\./i,
  /(^|\.)(mychart|health|hospital|clinic|medical)\./i,
];

const SENSITIVE_PATH_PATTERNS: RegExp[] = [
  /\/(login|signin|sign-in|auth|oauth|sso|password|reset-password|2fa|mfa|checkout|payment|billing|card|wallet|transfer|kyc)(\/|$|\?)/i,
];

export function checkSensitivePage(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    if (
      parsed.protocol === 'chrome:' ||
      parsed.protocol === 'chrome-extension:' ||
      parsed.protocol === 'about:'
    ) {
      return '浏览器内部页面，不读取内容';
    }
    if (SENSITIVE_HOST_PATTERNS.some((re) => re.test(parsed.hostname))) {
      return '敏感站点（金融/邮箱/医疗/密码库），已自动静默保护';
    }
    if (SENSITIVE_PATH_PATTERNS.some((re) => re.test(parsed.pathname))) {
      return '登录/支付/验证页面，已自动静默保护';
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Rough token estimator (CJK ~ 1.4 chars/token, Latin ~ 4 chars/token)
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const other = text.length - cjk;
  return Math.ceil(cjk * 0.75 + other * 0.28);
}

/**
 * Truncates text cleanly to stay strictly within a token budget.
 */
export function clampToTokenBudget(
  text: string,
  maxTokens: number
): { text: string; truncated: boolean } {
  if (!text) return { text: '', truncated: false };
  if (estimateTokens(text) <= maxTokens) return { text, truncated: false };
  // Binary shrink by character slice
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (estimateTokens(text.slice(0, mid)) <= maxTokens - 6) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return {
    text: `${text.slice(0, Math.max(0, lo)).trimEnd()}…`,
    truncated: true,
  };
}

/**
 * Local PII & secret redactor (runs before ANY text leaves the browser).
 */
export function redactSensitiveText(input: string): {
  text: string;
  redactedCount: number;
} {
  let count = 0;
  const replace = (str: string, regex: RegExp, token: string) =>
    str.replace(regex, () => {
      count += 1;
      return token;
    });

  let out = input;
  // API Keys / Bearer tokens / GitHub tokens
  out = replace(out, /\b(sk-[a-zA-Z0-9_-]{16,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{25,})\b/g, '[已脱敏:密钥]');
  out = replace(out, /Bearer\s+[A-Za-z0-9._-]{20,}/gi, 'Bearer [已脱敏:令牌]');
  // Emails
  out = replace(out, /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[已脱敏:邮箱]');
  // Mainland China ID card (18 digits)
  out = replace(out, /\b[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, '[已脱敏:证件号]');
  // Bank / credit card (16-19 digits, optional spaces/dashes)
  out = replace(out, /\b(?:\d[ -]?){16,19}\b/g, '[已脱敏:卡号]');
  // Mobile phone (CN 11 digits)
  out = replace(out, /(?<!\d)1[3-9]\d{9}(?!\d)/g, '[已脱敏:手机号]');

  return { text: out, redactedCount: count };
}

function fastHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function isVisibleElement(el: Element): boolean {
  const htmlEl = el as HTMLElement;
  if (htmlEl.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  if (typeof window !== 'undefined' && window.getComputedStyle) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

const AI_CHAT_HOSTS = [
  'chatgpt.com',
  'chat.openai.com',
  'claude.ai',
  'gemini.google.com',
  'chat.deepseek.com',
  'kimi.moonshot.cn',
  'doubao.com',
];

/**
 * Layer C: Lightweight rule-based Page Intent Detector
 */
export function detectPageIntent(doc: Document, urlStr: string): {
  intent: PageIntentType;
  confidence: number;
  top2: PageIntentType[];
} {
  let host = '';
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch {
    host = '';
  }

  if (AI_CHAT_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return { intent: 'ai-chat', confidence: 0.98, top2: ['ai-chat', 'doc'] };
  }

  const scores: Record<PageIntentType, number> = {
    'ai-chat': 0,
    form: 0,
    doc: 0,
    listing: 0,
    error: 0,
    generic: 0.25,
  };

  // Form density
  const inputs = doc.querySelectorAll(
    'input:not([type="hidden"]):not([type="search"]), select, textarea'
  ).length;
  const forms = doc.querySelectorAll('form').length;
  if (inputs >= 3 || (forms >= 1 && inputs >= 2)) {
    scores.form += Math.min(0.92, 0.45 + inputs * 0.08);
  }

  // Error / console density
  const bodySample = cleanText(doc.body?.innerText || '').slice(0, 3000);
  const errorHits = (
    bodySample.match(
      /\b(TypeError|ReferenceError|SyntaxError|Exception|Traceback|Stack trace|ERR_[A-Z_]+|HTTP\s*[45]\d{2}|Failed to compile|Unhandled)\b/gi
    ) || []
  ).length;
  if (errorHits >= 2) {
    scores.error += Math.min(0.95, 0.55 + errorHits * 0.1);
  }

  // Doc / Article density
  const headings = doc.querySelectorAll('h1, h2, h3').length;
  const paragraphs = doc.querySelectorAll('article p, main p, p').length;
  const hasArticle = Boolean(doc.querySelector('article, [role="article"], .markdown-body'));
  if (hasArticle || (headings >= 2 && paragraphs >= 4)) {
    scores.doc += Math.min(0.9, 0.45 + (hasArticle ? 0.2 : 0) + Math.min(0.25, headings * 0.04));
  }

  // Listing / Product / Table comparison density
  const tables = doc.querySelectorAll('table').length;
  const priceHits = (bodySample.match(/(¥|\$|€|£)\s?\d+([.,]\d{1,2})?/g) || []).length;
  const listItems = doc.querySelectorAll('[role="listitem"], [class*="card"], [class*="product"]').length;
  if (priceHits >= 3 || tables >= 1 || listItems >= 8) {
    scores.listing += Math.min(0.88, 0.4 + Math.min(0.3, priceHits * 0.06) + (tables > 0 ? 0.18 : 0));
  }

  const ranked = (Object.entries(scores) as Array<[PageIntentType, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const [bestIntent, bestScore] = ranked[0];
  const secondIntent = ranked[1]?.[0] ?? 'generic';

  if (bestScore < 0.45) {
    return { intent: 'generic', confidence: 0.5, top2: ['generic', bestIntent] };
  }
  return {
    intent: bestIntent,
    confidence: Number(bestScore.toFixed(2)),
    top2: [bestIntent, secondIntent],
  };
}

/**
 * Layer B + C: Intent-guided semantic skeleton extraction (strictly under budget)
 */
export function captureCurrentPageSense(opts?: {
  doc?: Document;
  url?: string;
  assistantMessages?: HTMLElement[];
}): PageSenseSnapshot {
  const doc = opts?.doc ?? document;
  const url = opts?.url ?? window.location.href;
  let host = '';
  let path = '';
  try {
    const u = new URL(url);
    host = u.hostname;
    path = u.pathname;
  } catch {
    host = 'unknown';
    path = '/';
  }

  const title = cleanText(doc.title || host);
  const blockedReason = checkSensitivePage(url);
  if (blockedReason) {
    return {
      id: `ps_${fastHash(url)}`,
      url,
      host,
      path,
      title,
      intent: 'generic',
      intentLabel: '已静默保护',
      confidence: 1,
      top2: ['generic'],
      blockedReason,
      l0Meta: '',
      l1Skeleton: '',
      l3Focus: '',
      omittedCount: 0,
      estimatedTokens: 0,
      redactedCount: 0,
      contentHash: 'blocked',
      capturedAt: Date.now(),
    };
  }

  const { intent, confidence, top2 } = detectPageIntent(doc, url);
  const intentLabel = PAGE_INTENT_LABELS[intent];
  let totalRedacted = 0;
  let omittedCount = 0;

  const sanitize = (raw: string) => {
    const r = redactSensitiveText(raw);
    totalRedacted += r.redactedCount;
    return r.text;
  };

  // L0: Site / Page Meta (<= 120 tokens)
  const l0Raw = sanitize(
    `站点：${host}${path !== '/' ? path.slice(0, 48) : ''} ｜ 标题：${title.slice(0, 60)} ｜ 页面意图：${intentLabel}（置信度 ${Math.round(confidence * 100)}%）`
  );
  const l0Meta = clampToTokenBudget(l0Raw, PAGE_SENSE_BUDGET.L0).text;

  // L3: User active selection or focused element (<= 200 tokens)
  let l3Raw = '';
  try {
    const sel = cleanText(window.getSelection()?.toString() || '');
    if (sel.length >= 4) {
      l3Raw = `用户当前选中文本：${sel}`;
    } else if (doc.activeElement && doc.activeElement !== doc.body) {
      const ae = doc.activeElement as HTMLElement;
      const label =
        ae.getAttribute('aria-label') ||
        ae.getAttribute('placeholder') ||
        ae.getAttribute('name') ||
        '';
      if (label) {
        l3Raw = `用户当前聚焦控件：${ae.tagName.toLowerCase()}（${label}）`;
      }
    }
  } catch {
    // Ignore selection errors
  }
  const l3Focus = clampToTokenBudget(sanitize(l3Raw), PAGE_SENSE_BUDGET.L3).text;

  // L1: Intent-specialized semantic skeleton (<= 1200 tokens)
  const lines: string[] = [];

  if (intent === 'ai-chat') {
    const messages = opts?.assistantMessages ?? [];
    if (messages.length > 0) {
      const recent = messages.slice(-2);
      recent.forEach((el, idx) => {
        const txt = cleanText(el.innerText || el.textContent || '');
        if (!txt) return;
        const snippet = txt.length > 420 ? `${txt.slice(0, 420)}…` : txt;
        lines.push(`[AI 最近回复 ${idx + 1}] ${snippet}`);
      });
      if (messages.length > 2) {
        omittedCount += messages.length - 2;
      }
    } else {
      const main = doc.querySelector('main') || doc.body;
      const blocks = Array.from(main.querySelectorAll('p, pre, li'))
        .filter((el) => isVisibleElement(el))
        .slice(-8);
      blocks.forEach((el, idx) => {
        const txt = cleanText(el.textContent || '');
        if (txt.length >= 12) {
          lines.push(`[对话片段 ${idx + 1}] ${txt.slice(0, 220)}`);
        }
      });
    }
  } else if (intent === 'form') {
    const controls = Array.from(
      doc.querySelectorAll(
        'input:not([type="hidden"]), select, textarea, button[type="submit"]'
      )
    ).filter((el) => isVisibleElement(el));
    const shown = controls.slice(0, 18);
    omittedCount += Math.max(0, controls.length - shown.length);
    shown.forEach((el) => {
      const input = el as HTMLInputElement;
      const type = input.type || el.tagName.toLowerCase();
      if (type === 'password') {
        lines.push(`[field:password] 密码输入框（值已隐藏）`);
        return;
      }
      const label =
        el.getAttribute('aria-label') ||
        input.placeholder ||
        input.name ||
        cleanText(el.textContent || '') ||
        type;
      const req = input.required ? '必填' : '选填';
      lines.push(`[field:${type}] ${label.slice(0, 48)}（${req}）`);
    });
  } else if (intent === 'error') {
    const preBlocks = Array.from(doc.querySelectorAll('pre, code, [class*="error"], [role="alert"]'))
      .filter((el) => isVisibleElement(el))
      .map((el) => cleanText(el.textContent || ''))
      .filter((t) => t.length >= 12);
    const shown = preBlocks.slice(0, 8);
    omittedCount += Math.max(0, preBlocks.length - shown.length);
    shown.forEach((t, i) => lines.push(`[err:${i + 1}] ${t.slice(0, 260)}`));
  } else if (intent === 'listing') {
    const headings = Array.from(doc.querySelectorAll('h1, h2, h3'))
      .filter((el) => isVisibleElement(el))
      .slice(0, 10)
      .map((el) => cleanText(el.textContent || ''))
      .filter(Boolean);
    if (headings.length > 0) {
      lines.push(`核心标题：${headings.join(' / ')}`);
    }
    const rows = Array.from(doc.querySelectorAll('table tr, li'))
      .filter((el) => isVisibleElement(el))
      .map((el) => cleanText(el.textContent || ''))
      .filter((t) => t.length >= 12 && t.length <= 240);
    const shown = rows.slice(0, 12);
    omittedCount += Math.max(0, rows.length - shown.length);
    shown.forEach((t, i) => lines.push(`[item:${i + 1}] ${t.slice(0, 180)}`));
  } else {
    // doc & generic: headings tree + high-signal paragraphs
    const root = doc.querySelector('article, main, [role="main"]') || doc.body;
    const headings = Array.from(root.querySelectorAll('h1, h2, h3'))
      .filter((el) => isVisibleElement(el))
      .map((el) => `${el.tagName}: ${cleanText(el.textContent || '')}`)
      .filter((t) => t.length > 4);
    headings.slice(0, 10).forEach((h) => lines.push(h.slice(0, 100)));

    const paras = Array.from(root.querySelectorAll('p, li'))
      .filter((el) => isVisibleElement(el))
      .map((el) => cleanText(el.textContent || ''))
      .filter((t) => t.length >= 24);
    const shown = paras.slice(0, 8);
    omittedCount += Math.max(0, paras.length - shown.length);
    shown.forEach((p, i) => lines.push(`[p${i + 1}] ${p.slice(0, 220)}`));
  }

  // Fallback A: if structured extraction yielded nothing, fall back to truncated body innerText
  if (lines.length === 0) {
    const fallback = cleanText(doc.body?.innerText || '').slice(0, 1000);
    if (fallback) lines.push(`[body] ${fallback}`);
  }

  const l1Sanitized = sanitize(lines.join('\n'));
  const l1Clamped = clampToTokenBudget(l1Sanitized, PAGE_SENSE_BUDGET.L1);
  if (l1Clamped.truncated) omittedCount += 1;

  const estimatedTokens =
    estimateTokens(l0Meta) +
    estimateTokens(l1Clamped.text) +
    estimateTokens(l3Focus);

  const contentHash = fastHash(`${l0Meta}|${l1Clamped.text}|${l3Focus}`);

  return {
    id: `ps_${fastHash(url)}`,
    url,
    host,
    path,
    title,
    intent,
    intentLabel,
    confidence,
    top2,
    blockedReason: null,
    l0Meta,
    l1Skeleton: l1Clamped.text,
    l3Focus,
    omittedCount,
    estimatedTokens,
    redactedCount: totalRedacted,
    contentHash,
    capturedAt: Date.now(),
  };
}

/**
 * Assembles the final compact context block injected into the DeluluPrompt compiler.
 */
export function formatPageSenseForCompiler(
  snapshot: PageSenseSnapshot | null
): string {
  if (!snapshot || snapshot.blockedReason) return '';
  const parts: string[] = [
    '【当前网页实时现场上下文（由浏览器插件自动感知并脱敏，严禁编造未出现的事实）】',
    snapshot.l0Meta,
  ];
  if (snapshot.l3Focus) {
    parts.push(`【用户当前焦点】\n${snapshot.l3Focus}`);
  }
  if (snapshot.l1Skeleton) {
    parts.push(`【页面语义骨架】\n${snapshot.l1Skeleton}`);
  }
  return parts.join('\n');
}
