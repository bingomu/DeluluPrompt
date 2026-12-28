import { NextResponse } from 'next/server';
import {
  APP_VERSION,
  getUptimeSeconds,
  isSandboxBillingMode,
} from '@/lib/billingRuntime';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'deluluprompt-web',
    version: APP_VERSION,
    billingMode: isSandboxBillingMode() ? 'sandbox' : 'production',
    llmReady: Boolean(process.env.DELULU_LLM_API_KEY),
    cloudLlmConfigured: Boolean(process.env.DELULU_LLM_API_KEY),
    uptimeSec: getUptimeSeconds(),
    timestamp: new Date().toISOString(),
  });
}
