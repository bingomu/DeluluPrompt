import {
  buildLLMSystemPrompt,
  isMetaBotRequest,
  parseLLMResponse,
  rewriteLocally,
  type RewriteRequest,
} from '@deluluprompt/core';
import { NextResponse } from 'next/server';
import { getBillingEngine } from '@/lib/billingRuntime';

export const runtime = 'edge';

const MAX_SUPPORTED_SCHEMA_VERSION = 2;

// Daily global budget circuit-breaker to protect cloud API spend from abuse
let budgetDay = '';
let budgetCallsToday = 0;

function checkAndConsumeGlobalBudget(): boolean {
  const limit = Number(process.env.DELULU_DAILY_GLOBAL_BUDGET_CALLS || '500');
  const today = new Date().toISOString().slice(0, 10);
  if (budgetDay !== today) {
    budgetDay = today;
    budgetCallsToday = 0;
  }
  if (budgetCallsToday >= limit) return false;
  budgetCallsToday += 1;
  return true;
}

export async function POST(request: Request) {
  const reqSchemaRaw = request.headers.get('x-delulu-schema-version');
  if (reqSchemaRaw && Number(reqSchemaRaw) > MAX_SUPPORTED_SCHEMA_VERSION) {
    return NextResponse.json(
      {
        ok: false,
        error: 'UNSUPPORTED_SCHEMA_VERSION',
        degradeMode: 'readonly',
        message: '客户端契约版本高于服务端支持上限，请升级服务端或降级只读',
      },
      { status: 426 }
    );
  }

  let body: Partial<RewriteRequest> & {
    installId?: string;
    licenseKey?: string;
    userProfile?: string;
    scopeSummary?: string;
    selectedBlindspots?: Array<{ tag?: string; title: string; why: string }>;
    boostLevel?: number;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const req: RewriteRequest = {
    input: (body.input ?? '').trim() || '帮我优化一下代码',
    level: body.level ?? 'potato',
    capsule: body.capsule ?? null,
    flags: body.flags,
    cheatCodes: body.cheatCodes,
    jargonTerms: body.jargonTerms ?? [],
    intensityBoost: body.intensityBoost ?? body.boostLevel ?? 0,
  };

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  const installId =
    request.headers.get('x-delulu-install-id')?.trim() ||
    body.installId?.trim() ||
    `ip:${ip}`;
  const licenseKey =
    request.headers.get('x-delulu-license-key')?.trim() ||
    body.licenseKey?.trim() ||
    null;

  const engine = getBillingEngine();
  const quota = await engine.checkAndConsumeQuota({
    installId,
    ip,
    licenseKey,
  });

  // Explicitly block forged/tampered license keys (0 privilege escalation)
  if (quota.reason === 'INVALID_LICENSE_KEY') {
    return NextResponse.json(
      { error: 'INVALID_LICENSE_KEY', message: 'License Key 无效或签名校验失败' },
      { status: 403 }
    );
  }

  const headers: Record<string, string> = {
    'X-Delulu-Schema-Version': String(MAX_SUPPORTED_SCHEMA_VERSION),
    'X-Delulu-Tier': quota.tier,
    'X-Delulu-Model-Tier': quota.modelTier,
    'X-Delulu-Paywall': quota.paywallTriggered ? '1' : '0',
    'X-Delulu-Reason': quota.reason,
  };
  if (quota.remainingDaily !== null) {
    headers['X-Delulu-Remaining'] = String(quota.remainingDaily);
  }

  // Cloud LLM route: Free within daily 5-call quota OR Pro (primary <= 300/mo, mini > 300/mo)
  const apiKey = process.env.DELULU_LLM_API_KEY;
  const baseUrl = (
    process.env.DELULU_LLM_BASE_URL || 'https://api.openai.com/v1'
  ).replace(/\/+$/, '');
  const primaryModel = process.env.DELULU_LLM_MODEL || 'gpt-4o-mini';
  const miniModel = process.env.DELULU_LLM_MINI_MODEL || 'gpt-4o-mini';
  const selectedModel =
    quota.modelTier === 'fair_use_mini' ? miniModel : primaryModel;

  if (apiKey && quota.allowedCloud && checkAndConsumeGlobalBudget()) {
    try {
      const dynamicMaxTokens = Math.min(
        4096,
        Math.max(2048, Math.ceil(req.input.length * 1.6) + 1200)
      );
      const isMeta = isMetaBotRequest(req.input);
      const profileLock = body.userProfile?.trim()
        ? `\n【用户身份与品味底色（静默贴合，勿机械复读）】：${body.userProfile.trim()}`
        : '';
      const boostLock =
        (body.boostLevel ?? 0) > 0
          ? `\n【额外加压 ×${body.boostLevel}】：比常规版本更尖锐、更苛刻，严禁常规平庸解与任何占位符。`
          : '';
      const scopeLock = body.scopeSummary
        ? `\n【范围与否定词硬锁】：${body.scopeSummary}。严禁跑偏到用户排除的领域！`
        : '';
      const blindspotBlock =
        body.selectedBlindspots && body.selectedBlindspots.length > 0
          ? `\n【必须深度融合的破盲区维度】：\n${body.selectedBlindspots
              .map((b, i) => `${i + 1}. 【${b.tag || '盲区'}】${b.title}（${b.why}）`)
              .join('\n')}`
          : '';

      const systemContent = isMeta
        ? [
            '你是 DeluluPrompt 顶级元提示词工程师。把用户的原始需求升级为超越人类常规认知与现有最高值的 Bot 系统提示词，先质疑前提再发散颠覆解，严禁死板套模板。',
            profileLock,
            boostLock,
            scopeLock,
            blindspotBlock,
            buildLLMSystemPrompt(req),
          ].join('\n')
        : [
            '你是 DeluluPrompt 顶级许愿式提示词工程师。把用户的原始需求变成超越人类正常水平与认知、走出颠覆现有最高值要求的终极指令，要求目标 AI 先质疑前提、给出 3 条冲突路线并红队证伪，严禁死板套模板，且绝对禁止输出“【在这里粘贴你的原始需求】”等任何需用户二次填空的占位符。',
            profileLock,
            boostLock,
            scopeLock,
            blindspotBlock,
            buildLLMSystemPrompt(req),
          ].join('\n');

      const baseMessages = [
        { role: 'system', content: systemContent },
        { role: 'user', content: req.input },
      ];

      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: selectedModel,
          temperature: req.level === 'xqc' ? 0.9 : 0.78,
          max_tokens: dynamicMaxTokens,
          messages: baseMessages,
        }),
      });
      if (upstream.ok) {
        const json = (await upstream.json()) as {
          choices?: Array<{
            finish_reason?: string;
            message?: { content?: string };
          }>;
        };
        const choice = json.choices?.[0];
        let content = choice?.message?.content;
        if (content && choice?.finish_reason === 'length') {
          const cont = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: selectedModel,
              temperature: req.level === 'xqc' ? 0.9 : 0.78,
              max_tokens: 2048,
              messages: [
                ...baseMessages,
                { role: 'assistant', content },
                {
                  role: 'user',
                  content: '请紧接上文最后一个字继续写完剩余部分，不要重复已有内容。',
                },
              ],
            }),
          });
          if (cont.ok) {
            const contJson = (await cont.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const tail = contJson.choices?.[0]?.message?.content;
            if (tail) content = `${content}${tail}`;
          }
        }
        if (content) {
          const parsed = parseLLMResponse(content, req, 'edge');
          engine.recordTelemetry({
            event: 'rewrite_completed',
            installId,
            tier: quota.tier,
            meta: { source: 'edge', modelTier: quota.modelTier, isMeta },
          });
          return NextResponse.json(parsed, { headers });
        }
      }
    } catch {
      // Seamless fallback to local engine below — never hard-block users
    }
  }

  // Free over-quota, Geek BYOK, or no server key: graceful instant local engine
  const localResult = rewriteLocally(req);
  engine.recordTelemetry({
    event: 'rewrite_completed',
    installId,
    tier: quota.tier,
    meta: { source: 'local', paywall: quota.paywallTriggered },
  });
  return NextResponse.json(localResult, {
    headers: {
      ...headers,
      'X-Delulu-Mode': 'local-engine',
    },
  });
}
