import type { BillingCycle } from '@deluluprompt/core';
import { NextResponse } from 'next/server';
import { getBillingEngine, isSandboxBillingMode } from '@/lib/billingRuntime';

export async function POST(request: Request) {
  let body: {
    plan?: 'pro' | 'geek';
    cycle?: BillingCycle;
    region?: 'cn' | 'global';
    email?: string;
    installId?: string;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const plan: 'pro' | 'geek' = body.plan === 'geek' ? 'geek' : 'pro';
  const cycle: BillingCycle =
    plan === 'geek'
      ? 'lifetime'
      : body.cycle === 'annual'
        ? 'annual'
        : 'monthly';
  const email = (body.email ?? '').trim().toLowerCase() || 'sandbox@deluluprompt.dev';

  const engine = getBillingEngine();
  engine.recordTelemetry({
    event: 'checkout_start',
    installId: body.installId,
    tier: plan,
    meta: { cycle },
  });

  const region: 'cn' | 'global' = body.region === 'cn' ? 'cn' : 'global';

  // Production Checkout URLs (Domestic: 面包多/爱发电 | Global: Creem / Paddle)
  if (!isSandboxBillingMode()) {
    const cnMap: Record<string, string | undefined> = {
      'pro:monthly': process.env.DELULU_CN_PRO_MONTHLY_URL,
      'pro:annual':
        process.env.DELULU_CN_PRO_ANNUAL_URL ||
        process.env.DELULU_CN_PRO_MONTHLY_URL,
      'geek:lifetime':
        process.env.DELULU_CN_GEEK_URL || process.env.DELULU_CN_PRO_MONTHLY_URL,
    };
    const globalMap: Record<string, string | undefined> = {
      'pro:monthly':
        process.env.CREEM_PRO_MONTHLY_URL ||
        process.env.PADDLE_PRO_MONTHLY_URL ||
        process.env.LEMON_SQUEEZY_PRO_MONTHLY_URL,
      'pro:annual':
        process.env.CREEM_PRO_ANNUAL_URL ||
        process.env.PADDLE_PRO_ANNUAL_URL ||
        process.env.LEMON_SQUEEZY_PRO_ANNUAL_URL,
      'geek:lifetime':
        process.env.CREEM_GEEK_URL ||
        process.env.PADDLE_GEEK_URL ||
        process.env.LEMON_SQUEEZY_GEEK_URL,
    };

    const checkoutUrl =
      region === 'cn'
        ? cnMap[`${plan}:${cycle}`] || globalMap[`${plan}:${cycle}`]
        : globalMap[`${plan}:${cycle}`] || cnMap[`${plan}:${cycle}`];

    if (checkoutUrl) {
      const isDomestic =
        region === 'cn' && Boolean(cnMap[`${plan}:${cycle}`]);
      const sep = checkoutUrl.includes('?') ? '&' : '?';
      const prefill =
        !isDomestic && email
          ? `${sep}email=${encodeURIComponent(email)}`
          : '';
      return NextResponse.json({
        mode: 'production',
        region: isDomestic ? 'cn' : 'global',
        checkoutUrl: `${checkoutUrl}${prefill}`,
        plan,
        cycle,
      });
    }
  }

  // Block unauthenticated sandbox auto-issuance in production unless explicitly enabled
  const allowSandbox =
    process.env.NODE_ENV !== 'production' ||
    process.env.DELULU_ALLOW_SANDBOX_BILLING === '1';

  if (!allowSandbox) {
    return NextResponse.json(
      {
        error: 'CHECKOUT_NOT_CONFIGURED',
        message: '当前处于内测 1v1 发码阶段，暂未开放自动扣费，请通过 GitHub Issues 或联系作者获取激活码。',
      },
      { status: 503 }
    );
  }

  // Local Sandbox / Mock E2E flow: issues a real signed License Key immediately
  const orderId = `ord_sbx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const issued = await engine.handlePaymentWebhook({
    eventId: `evt_${orderId}`,
    orderId,
    email,
    tier: plan,
    cycle,
  });

  const origin = new URL(request.url).origin;
  const successUrl = `${origin}/checkout/success?key=${encodeURIComponent(
    issued.licenseKey
  )}&tier=${plan}&cycle=${cycle}&email=${encodeURIComponent(email)}&sandbox=1`;

  return NextResponse.json({
    mode: 'sandbox',
    checkoutUrl: successUrl,
    licenseKey: issued.licenseKey,
    orderId,
    plan,
    cycle,
  });
}
