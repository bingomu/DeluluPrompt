import { NextResponse } from 'next/server';
import { getBillingEngine } from '@/lib/billingRuntime';

export async function POST(request: Request) {
  let body: {
    licenseKey?: string;
    deviceId?: string;
    label?: string;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const licenseKey = (body.licenseKey ?? '').trim();
  const deviceId = (body.deviceId ?? '').trim();

  if (!licenseKey || !deviceId) {
    return NextResponse.json(
      { error: 'MISSING_LICENSE_OR_DEVICE' },
      { status: 400 }
    );
  }

  const engine = getBillingEngine();
  const res = await engine.activateDevice({
    licenseKey,
    deviceId,
    label: body.label,
  });

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error || 'INVALID_SIGNATURE' },
      { status: 403 }
    );
  }

  return NextResponse.json(res);
}
