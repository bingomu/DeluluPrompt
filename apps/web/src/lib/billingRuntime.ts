import { createMonetizationEngine } from '@deluluprompt/core';

export const APP_VERSION = '0.8.0';
const BOOT_TIME = Date.now();

const globalRef = globalThis as unknown as {
  __deluluBillingEngine?: ReturnType<typeof createMonetizationEngine>;
};

export function getLicenseSecret(): string {
  return (
    process.env.DELULU_LICENSE_SECRET ||
    'delulu-sandbox-license-secret-replace-in-prod'
  );
}

export function getWebhookSecret(): string {
  return (
    process.env.CREEM_WEBHOOK_SECRET ||
    process.env.PADDLE_WEBHOOK_SECRET ||
    process.env.LEMON_SQUEEZY_WEBHOOK_SECRET ||
    'delulu-sandbox-webhook-secret-replace-in-prod'
  );
}

export function isSandboxBillingMode(): boolean {
  return !(
    process.env.CREEM_PRO_MONTHLY_URL ||
    process.env.DELULU_CN_PRO_MONTHLY_URL ||
    process.env.PADDLE_PRO_MONTHLY_URL ||
    process.env.LEMON_SQUEEZY_PRO_MONTHLY_URL
  );
}

export function getBillingEngine() {
  if (!globalRef.__deluluBillingEngine) {
    globalRef.__deluluBillingEngine = createMonetizationEngine(
      getLicenseSecret()
    );
  }
  return globalRef.__deluluBillingEngine;
}

export function getUptimeSeconds(): number {
  return Math.floor((Date.now() - BOOT_TIME) / 1000);
}
