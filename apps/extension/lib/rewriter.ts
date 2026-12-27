import {
  buildLLMSystemPrompt,
  parseLLMResponse,
  rewriteLocally,
  type RewriteRequest,
  type RewriteResult,
} from '@deluluprompt/core';
import type { ExtensionSettings } from './storage';

export interface ExecuteRewriteOutcome {
  result: RewriteResult;
  paywallTriggered: boolean;
  remainingDaily: number | null;
}

/**
 * Zero-failure 3-tier rewrite pipeline:
 * 1. BYOK path (Geek lifetime or user-enabled BYOK) -> zero cloud proxy cost
 * 2. Edge proxy path (Free 5/day or Pro unlimited + Fair Use) -> sends installId & licenseKey
 * 3. Instant local intelligent engine fallback (never hard-blocks or white-screens)
 */
export async function executeRewrite(
  req: RewriteRequest,
  settings: ExtensionSettings
): Promise<RewriteResult> {
  const outcome = await executeRewriteWithMeta(req, settings);
  return outcome.result;
}

export async function executeRewriteWithMeta(
  req: RewriteRequest,
  settings: ExtensionSettings
): Promise<ExecuteRewriteOutcome> {
  // 1. BYOK path (required for Geek lifetime zero proxy cost, optional for Free/Pro)
  if (settings.byok.enabled && settings.byok.apiKey.trim()) {
    try {
      const baseUrl = settings.byok.baseUrl.replace(/\/+$/, '');
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.byok.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: settings.byok.model || 'gpt-4o-mini',
          temperature: req.level === 'xqc' ? 0.85 : 0.65,
          messages: [
            { role: 'system', content: buildLLMSystemPrompt(req) },
            { role: 'user', content: req.input },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          return {
            result: parseLLMResponse(content, req, 'byok'),
            paywallTriggered: false,
            remainingDaily: null,
          };
        }
      }
    } catch {
      // Seamless fallback to local engine
    }
  }

  // Geek lifetime enforces BYOK only (zero cloud proxy cost)
  if (settings.license.tier === 'geek') {
    return {
      result: rewriteLocally(req),
      paywallTriggered: false,
      remainingDaily: null,
    };
  }

  // 2. Edge proxy path (Free 5/day sliding window or Pro unlimited + Fair Use)
  if (settings.edgeEndpoint.trim()) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Delulu-Install-Id': settings.installId || 'anon',
      };
      if (settings.license.key) {
        headers['X-Delulu-License-Key'] = settings.license.key;
      }

      const res = await fetch(settings.edgeEndpoint.trim(), {
        method: 'POST',
        headers,
        body: JSON.stringify(req),
      });
      if (res.ok) {
        const data = (await res.json()) as RewriteResult;
        const paywallTriggered = res.headers.get('X-Delulu-Paywall') === '1';
        const remHeader = res.headers.get('X-Delulu-Remaining');
        const remainingDaily =
          remHeader !== null ? Number(remHeader) : null;
        if (data && data.rewritten && Array.isArray(data.segments)) {
          return { result: data, paywallTriggered, remainingDaily };
        }
      }
    } catch {
      // Seamless fallback to local engine
    }
  }

  // 3. Instant local intelligent engine
  return {
    result: rewriteLocally(req),
    paywallTriggered: false,
    remainingDaily: null,
  };
}
