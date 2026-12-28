#!/usr/bin/env node
/**
 * Zero-cost batch License Key generator for DeluluPrompt.
 * Uses the exact HMAC-SHA256 signing format verified by /api/billing/activate and /api/delulu.
 *
 * Usage:
 *   node scripts/generate-keys.mjs --tier geek --count 20
 *   DELULU_LICENSE_SECRET=your_prod_secret node scripts/generate-keys.mjs --tier pro --cycle annual --count 50
 */
import crypto from 'node:crypto';
import { signLicenseKey, verifyLicenseKey } from '../packages/core/dist/index.js';

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const tier = getArg('tier', 'geek') === 'pro' ? 'pro' : 'geek';
const cycle =
  tier === 'geek'
    ? 'lifetime'
    : getArg('cycle', 'monthly') === 'annual'
      ? 'annual'
      : 'monthly';
const count = Math.max(1, Math.min(500, Number(getArg('count', '5')) || 5));
const secret =
  process.env.DELULU_LICENSE_SECRET ||
  'delulu-sandbox-license-secret-replace-in-prod';

const keys = [];
for (let i = 0; i < count; i++) {
  const rand = crypto.randomBytes(4).toString('hex');
  const payload = {
    keyId: `k_${Date.now().toString(36)}_${rand}`,
    tier,
    cycle,
    email: `batch-${tier}@deluluprompt.com`,
    orderId: `batch_${tier}_${Date.now()}_${i + 1}`,
    issuedAt: Date.now(),
  };
  const key = await signLicenseKey(payload, secret);
  const check = await verifyLicenseKey(key, secret);
  if (!check.valid) {
    throw new Error(`Self-verification failed for generated key #${i + 1}`);
  }
  keys.push(key);
}

console.log(
  `# DeluluPrompt ${tier.toUpperCase()} (${cycle}) License Keys x${keys.length}`
);
console.log(
  `# Secret mode: ${process.env.DELULU_LICENSE_SECRET ? 'PRODUCTION_ENV' : 'LOCAL_SANDBOX'}`
);
for (const k of keys) {
  console.log(k);
}
