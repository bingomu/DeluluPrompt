import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FREE_DAILY_CLOUD_LIMIT,
  MAX_ACTIVE_DEVICES_PER_KEY,
  PRO_FAIR_USE_MONTHLY_LIMIT,
  createMonetizationEngine,
  verifyLicenseKey,
  verifyWebhookSignature,
} from '../dist/index.js';

const TEST_SECRET = 'test-license-secret-256bit-key';

test('Monetization #1: Free daily 5-call sliding window degrades gracefully & triggers paywall', async () => {
  const engine = createMonetizationEngine(TEST_SECRET);
  const baseNow = Date.UTC(2026, 11, 25, 10, 0, 0);

  for (let i = 1; i <= FREE_DAILY_CLOUD_LIMIT; i++) {
    const decision = await engine.checkAndConsumeQuota({
      installId: 'inst_free_01',
      ip: '203.0.113.10',
      now: baseNow + i * 1000,
    });
    assert.equal(decision.allowedCloud, true);
    assert.equal(decision.tier, 'free');
    assert.equal(decision.remainingDaily, FREE_DAILY_CLOUD_LIMIT - i);
    assert.equal(decision.paywallTriggered, false);
  }

  // 6th call within 24h: graceful local degradation + paywall flag (no hard block)
  const sixth = await engine.checkAndConsumeQuota({
    installId: 'inst_free_01',
    ip: '203.0.113.10',
    now: baseNow + 60_000,
  });
  assert.equal(sixth.allowedCloud, false);
  assert.equal(sixth.modelTier, 'local');
  assert.equal(sixth.remainingDaily, 0);
  assert.equal(sixth.paywallTriggered, true);
  assert.equal(sixth.reason, 'FREE_DAILY_LIMIT_REACHED');

  // Anti-abuse: fresh installId from same IP within 24h is also blocked from free cloud abuse
  const spoofedInstall = await engine.checkAndConsumeQuota({
    installId: 'inst_spoofed_02',
    ip: '203.0.113.10',
    now: baseNow + 120_000,
  });
  assert.equal(spoofedInstall.allowedCloud, false);
  assert.equal(spoofedInstall.paywallTriggered, true);

  // After 24h sliding window expires, quota resets cleanly
  const nextDay = await engine.checkAndConsumeQuota({
    installId: 'inst_free_01',
    ip: '203.0.113.10',
    now: baseNow + 24 * 60 * 60 * 1000 + 10_000,
  });
  assert.equal(nextDay.allowedCloud, true);
  assert.equal(nextDay.remainingDaily, FREE_DAILY_CLOUD_LIMIT - 1);
});

test('Monetization #2: Pro Fair Use silently downgrades to mini model after 300 monthly calls', async () => {
  const engine = createMonetizationEngine(TEST_SECRET);
  const now = Date.UTC(2026, 11, 25, 10, 0, 0);

  const issued = await engine.handlePaymentWebhook({
    eventId: 'evt_pro_001',
    orderId: 'ord_pro_001',
    email: 'pro@genzo.dev',
    tier: 'pro',
    cycle: 'monthly',
    now,
  });

  // First 300 calls stay on primary flagship model
  for (let i = 1; i <= PRO_FAIR_USE_MONTHLY_LIMIT; i++) {
    const q = await engine.checkAndConsumeQuota({
      installId: 'inst_pro_01',
      ip: '198.51.100.2',
      licenseKey: issued.licenseKey,
      now: now + i,
    });
    assert.equal(q.allowedCloud, true);
    assert.equal(q.tier, 'pro');
    assert.equal(q.modelTier, 'primary');
    assert.equal(q.reason, 'PRO_PRIMARY_MODEL');
  }

  // 301st call silently routes to cost-efficient fair_use_mini
  const overFairUse = await engine.checkAndConsumeQuota({
    installId: 'inst_pro_01',
    ip: '198.51.100.2',
    licenseKey: issued.licenseKey,
    now: now + 9999,
  });
  assert.equal(overFairUse.allowedCloud, true);
  assert.equal(overFairUse.tier, 'pro');
  assert.equal(overFairUse.modelTier, 'fair_use_mini');
  assert.equal(overFairUse.reason, 'PRO_FAIR_USE_MINI');
  assert.equal(overFairUse.monthlyCount, PRO_FAIR_USE_MONTHLY_LIMIT + 1);
});

test('Monetization #3: 4th device activation evicts oldest device and enforces max 3 devices', async () => {
  const engine = createMonetizationEngine(TEST_SECRET);
  const t0 = Date.UTC(2026, 11, 25, 12, 0, 0);

  const issued = await engine.handlePaymentWebhook({
    eventId: 'evt_dev_001',
    orderId: 'ord_dev_001',
    email: 'multi@genzo.dev',
    tier: 'pro',
    cycle: 'annual',
    now: t0,
  });

  for (let i = 1; i <= MAX_ACTIVE_DEVICES_PER_KEY; i++) {
    const act = await engine.activateDevice({
      licenseKey: issued.licenseKey,
      deviceId: `dev_${i}`,
      now: t0 + i * 1000,
    });
    assert.equal(act.ok, true);
    assert.equal(act.activeDevices, i);
    assert.equal(act.evictedDeviceId, null);
  }

  // 4th device must evict dev_1 (oldest) and keep activeDevices === 3
  const fourth = await engine.activateDevice({
    licenseKey: issued.licenseKey,
    deviceId: 'dev_4',
    now: t0 + 9000,
  });
  assert.equal(fourth.ok, true);
  assert.equal(fourth.activeDevices, MAX_ACTIVE_DEVICES_PER_KEY);
  assert.equal(fourth.evictedDeviceId, 'dev_1');

  const rec = engine.getLicenseRecord(issued.licenseKey);
  assert.deepEqual(
    rec?.devices.map((d) => d.deviceId),
    ['dev_2', 'dev_3', 'dev_4']
  );
});

test('Monetization #4: Duplicate Webhook callback is strictly idempotent & verifies HMAC', async () => {
  const engine = createMonetizationEngine(TEST_SECRET);

  const first = await engine.handlePaymentWebhook({
    eventId: 'evt_dup_777',
    orderId: 'ord_dup_777',
    email: 'buyer@genzo.dev',
    tier: 'geek',
    cycle: 'lifetime',
  });
  assert.equal(first.ok, true);
  assert.equal(first.idempotent, false);

  // Replay exact same eventId / orderId
  const second = await engine.handlePaymentWebhook({
    eventId: 'evt_dup_777',
    orderId: 'ord_dup_777',
    email: 'buyer@genzo.dev',
    tier: 'geek',
    cycle: 'lifetime',
  });
  assert.equal(second.ok, true);
  assert.equal(second.idempotent, true);
  assert.equal(second.licenseKey, first.licenseKey);

  // Email self-service recovery returns exact single key (zero duplicate issuance)
  const recovered = engine.recoverByEmail('BUYER@GENZO.DEV');
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].licenseKey, first.licenseKey);

  // Geek lifetime enforces BYOK-only (zero cloud proxy cost)
  const geekQuota = await engine.checkAndConsumeQuota({
    installId: 'inst_geek_01',
    ip: '198.51.100.88',
    licenseKey: first.licenseKey,
  });
  assert.equal(geekQuota.tier, 'geek');
  assert.equal(geekQuota.allowedCloud, false);
  assert.equal(geekQuota.reason, 'GEEK_BYOK_ONLY');

  // Webhook HMAC rejects forged signature
  const invalidSig = await verifyWebhookSignature(
    '{"orderId":"ord_dup_777"}',
    'deadbeef0000',
    'webhook-secret'
  );
  assert.equal(invalidSig, false);
});

test('Monetization #5: Forged or tampered License Key is rejected with 0 privilege escalation', async () => {
  const engine = createMonetizationEngine(TEST_SECRET);
  const valid = await engine.handlePaymentWebhook({
    eventId: 'evt_sec_1',
    orderId: 'ord_sec_1',
    email: 'sec@genzo.dev',
    tier: 'pro',
    cycle: 'monthly',
  });

  // Tamper signature byte
  const tampered = valid.licenseKey.slice(0, -2) + 'XX';
  const verifyRes = await verifyLicenseKey(tampered, TEST_SECRET);
  assert.equal(verifyRes.valid, false);

  const actForged = await engine.activateDevice({
    licenseKey: tampered,
    deviceId: 'hacker_dev_1',
  });
  assert.equal(actForged.ok, false);
  assert.equal(actForged.error, 'INVALID_SIGNATURE');

  const quotaForged = await engine.checkAndConsumeQuota({
    installId: 'hacker_inst',
    ip: '192.0.2.99',
    licenseKey: 'DLP-PRO-ZmFrZV9wYXlsb2Fk.ZmFrZV9zaWc',
  });
  assert.equal(quotaForged.allowedCloud, false);
  assert.equal(quotaForged.reason, 'INVALID_LICENSE_KEY');
});
