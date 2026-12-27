import { verifyWebhookSignature, type BillingCycle } from '@deluluprompt/core';
import { NextResponse } from 'next/server';
import { getBillingEngine, getWebhookSecret } from '@/lib/billingRuntime';

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature =
    request.headers.get('x-signature') ||
    request.headers.get('x-delulu-signature') ||
    '';

  const secret = getWebhookSecret();
  const validSig = await verifyWebhookSignature(rawBody, signature, secret);
  if (!validSig) {
    return NextResponse.json(
      { error: 'INVALID_WEBHOOK_SIGNATURE' },
      { status: 401 }
    );
  }

  let payload: {
    eventId?: string;
    orderId?: string;
    email?: string;
    tier?: 'pro' | 'geek';
    cycle?: BillingCycle;
    // Lemon Squeezy standard payload compatibility
    meta?: { event_name?: string; custom_data?: { tier?: 'pro' | 'geek'; cycle?: BillingCycle } };
    data?: { id?: string; attributes?: { user_email?: string; order_number?: number } };
  };

  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const orderId =
    payload.orderId ||
    payload.data?.id ||
    String(payload.data?.attributes?.order_number ?? '');
  const eventId =
    payload.eventId || `${payload.meta?.event_name || 'order_created'}:${orderId}`;
  const email =
    payload.email || payload.data?.attributes?.user_email || '';
  const tier: 'pro' | 'geek' =
    payload.tier || payload.meta?.custom_data?.tier || 'pro';
  const cycle: BillingCycle =
    payload.cycle ||
    payload.meta?.custom_data?.cycle ||
    (tier === 'geek' ? 'lifetime' : 'monthly');

  if (!orderId || !email) {
    return NextResponse.json(
      { error: 'MISSING_ORDER_OR_EMAIL' },
      { status: 400 }
    );
  }

  const engine = getBillingEngine();
  const issued = await engine.handlePaymentWebhook({
    eventId,
    orderId,
    email,
    tier,
    cycle,
  });

  return NextResponse.json({
    ok: true,
    idempotent: issued.idempotent,
    licenseKey: issued.licenseKey,
    tier: issued.payload.tier,
    cycle: issued.payload.cycle,
  });
}
