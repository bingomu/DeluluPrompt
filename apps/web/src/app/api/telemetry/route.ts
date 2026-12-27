import type { PlanTier, TelemetryEventName } from '@deluluprompt/core';
import { NextResponse } from 'next/server';
import { getBillingEngine } from '@/lib/billingRuntime';

const ALLOWED_EVENTS = new Set<TelemetryEventName>([
  'visit',
  'first_rewrite',
  'rewrite_completed',
  'paywall_hit',
  'checkout_start',
  'payment_success',
  'license_activated',
  'retention_ping',
]);

export async function POST(request: Request) {
  let body: {
    event?: TelemetryEventName;
    installId?: string;
    tier?: PlanTier;
    meta?: Record<string, string | number | boolean>;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  if (!body.event || !ALLOWED_EVENTS.has(body.event)) {
    return NextResponse.json({ error: 'INVALID_EVENT' }, { status: 400 });
  }

  const engine = getBillingEngine();
  engine.recordTelemetry({
    event: body.event,
    installId: body.installId,
    tier: body.tier ?? 'free',
    meta: body.meta,
  });

  return NextResponse.json({ ok: true });
}

export async function GET() {
  const engine = getBillingEngine();
  return NextResponse.json({
    ok: true,
    funnel: engine.getFunnelSummary(),
  });
}
