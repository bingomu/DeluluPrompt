import { NextResponse } from 'next/server';
import { getBillingEngine } from '@/lib/billingRuntime';

export async function POST(request: Request) {
  let body: { email?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const email = (body.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'INVALID_EMAIL' }, { status: 400 });
  }

  const engine = getBillingEngine();
  const keys = engine.recoverByEmail(email);

  return NextResponse.json({
    ok: true,
    found: keys.length > 0,
    licenses: keys,
  });
}
