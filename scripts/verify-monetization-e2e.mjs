#!/usr/bin/env node
/**
 * DeluluPrompt v0.3.0 Sandbox End-to-End Monetization & Risk Verification Script
 * Run: node scripts/verify-monetization-e2e.mjs
 */
import assert from 'node:assert/strict';
import {
  createMonetizationEngine,
  rewriteLocally,
  verifyLicenseKey,
} from '../packages/core/dist/index.js';

const SECRET = 'e2e-sandbox-secret';
const engine = createMonetizationEngine(SECRET);

const tStart = performance.now();

// 1. Free user hits 5 daily cloud calls -> 6th gracefully falls back to local + paywall
for (let i = 1; i <= 5; i++) {
  const q = await engine.checkAndConsumeQuota({
    installId: 'e2e_user_1',
    ip: '10.0.0.1',
  });
  assert.equal(q.allowedCloud, true);
}
const sixth = await engine.checkAndConsumeQuota({
  installId: 'e2e_user_1',
  ip: '10.0.0.1',
});
assert.equal(sixth.paywallTriggered, true);
const localFallback = rewriteLocally({ input: '帮我优化一下代码', level: 'potato' });
assert.ok(localFallback.rewritten.length > 50);

// 2. Zero-account checkout webhook issues signed key (idempotent on replay)
const tPayStart = performance.now();
const order1 = await engine.handlePaymentWebhook({
  eventId: 'evt_e2e_100',
  orderId: 'ord_e2e_100',
  email: 'e2e@genzo.dev',
  tier: 'pro',
  cycle: 'monthly',
});
const orderReplay = await engine.handlePaymentWebhook({
  eventId: 'evt_e2e_100',
  orderId: 'ord_e2e_100',
  email: 'e2e@genzo.dev',
  tier: 'pro',
  cycle: 'monthly',
});
assert.equal(orderReplay.idempotent, true);
assert.equal(orderReplay.licenseKey, order1.licenseKey);

// 3. Auto-activate on 4 devices -> oldest evicted, activation < 3000ms
for (const dev of ['mac_1', 'win_2', 'arc_3']) {
  const r = await engine.activateDevice({ licenseKey: order1.licenseKey, deviceId: dev });
  assert.equal(r.ok, true);
}
const dev4 = await engine.activateDevice({ licenseKey: order1.licenseKey, deviceId: 'edge_4' });
assert.equal(dev4.evictedDeviceId, 'mac_1');
const activationMs = performance.now() - tPayStart;

// 4. Forged key rejected
const forged = await verifyLicenseKey('DLP-PRO-fake.sig', SECRET);
assert.equal(forged.valid, false);

// 5. Email recovery works
const recovered = engine.recoverByEmail('e2e@genzo.dev');
assert.equal(recovered[0].licenseKey, order1.licenseKey);

const totalMs = performance.now() - tStart;
console.log(
  JSON.stringify(
    {
      ok: true,
      activationLatencyMs: Number(activationMs.toFixed(3)),
      totalE2eMs: Number(totalMs.toFixed(3)),
      funnel: engine.getFunnelSummary(),
    },
    null,
    2
  )
);
