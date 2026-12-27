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

export async function POST(request: Request) {
  let body: Partial<RewriteRequest> & {
    installId?: string;
    licenseKey?: string;
  } = {};
  try {
    body = (await request.json()) as Partial<RewriteRequest> & {
      installId?: string;
      licenseKey?: string;
    };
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
    intensityBoost: body.intensityBoost ?? 0,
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

  if (apiKey && quota.allowedCloud) {
    try {
      const dynamicMaxTokens = Math.min(
        4096,
        Math.max(2048, Math.ceil(req.input.length * 1.6) + 1200)
      );
      const isMeta = isMetaBotRequest(req.input);
      const systemContent = isMeta
        ? [
            '你是 DeluluPrompt 顶级元提示词工程师。充分发挥全量知识覆盖、穷举拆解与组合能力，针对用户想创建的 Bot/系统提示词，补齐其未提到的盲区（性能、设计、审美、体验、流程、边界、验收），严禁死板套模板。',
            buildLLMSystemPrompt(req),
          ].join('\n')
        : [
            '你是 DeluluPrompt 顶级许愿式提示词工程师。充分发挥全量知识覆盖、穷举拆解与组合能力，把用户的极简需求升级为全面补齐盲区、超越人类常规表达上限的提示词，严禁死板套模板。',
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
