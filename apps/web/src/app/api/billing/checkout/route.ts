import type { BillingCycle } from '@deluluprompt/core';
import { NextResponse } from 'next/server';
import { getBillingEngine, isSandboxBillingMode } from '@/lib/billingRuntime';

export async function POST(request: Request) {
  let body: {
    plan?: 'pro' | 'geek';
    cycle?: BillingCycle;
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

  // Production MoR Checkout URLs (Lemon Squeezy / Paddle)
  if (!isSandboxBillingMode()) {
    const urlMap: Record<string, string | undefined> = {
      'pro:monthly':
        process.env.LEMON_SQUEEZY_PRO_MONTHLY_URL ||
        process.env.PADDLE_PRO_MONTHLY_URL,
      'pro:annual':
        process.env.LEMON_SQUEEZY_PRO_ANNUAL_URL ||
        process.env.PADDLE_PRO_ANNUAL_URL,
      'geek:lifetime':
        process.env.LEMON_SQUEEZY_GEEK_URL || process.env.PADDLE_GEEK_URL,
    };
    const checkoutUrl = urlMap[`${plan}:${cycle}`];
    if (checkoutUrl) {
      const sep = checkoutUrl.includes('?') ? '&' : '?';
      const prefill = email ? `${sep}checkout[email]=${encodeURIComponent(email)}` : '';
      return NextResponse.json({
        mode: 'production',
        checkoutUrl: `${checkoutUrl}${prefill}`,
        plan,
        cycle,
      });
    }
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
