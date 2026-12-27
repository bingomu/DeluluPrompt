export type PlanTier = 'free' | 'pro' | 'geek';
export type BillingCycle = 'monthly' | 'annual' | 'lifetime';
export type ModelTier = 'local' | 'primary' | 'fair_use_mini';

export const FREE_DAILY_CLOUD_LIMIT = 5;
export const PRO_FAIR_USE_MONTHLY_LIMIT = 300;
export const MAX_ACTIVE_DEVICES_PER_KEY = 3;
export const SLIDING_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface LicensePayload {
  keyId: string;
  tier: 'pro' | 'geek';
  cycle: BillingCycle;
  email: string;
  orderId: string;
  issuedAt: number;
}

export interface DeviceBinding {
  deviceId: string;
  label?: string;
  activatedAt: number;
  lastSeenAt: number;
}

export interface LicenseRecord {
  licenseKey: string;
  payload: LicensePayload;
  devices: DeviceBinding[];
  revoked: boolean;
  monthlyCloudUsage: {
    month: string;
    count: number;
  };
}

export interface QuotaDecision {
  allowedCloud: boolean;
  tier: PlanTier;
  modelTier: ModelTier;
  remainingDaily: number | null;
  monthlyCount: number;
  paywallTriggered: boolean;
  reason:
    | 'FREE_WITHIN_QUOTA'
    | 'FREE_DAILY_LIMIT_REACHED'
    | 'PRO_PRIMARY_MODEL'
    | 'PRO_FAIR_USE_MINI'
    | 'GEEK_BYOK_ONLY'
    | 'INVALID_LICENSE_KEY';
}

export interface WebhookOrderInput {
  eventId: string;
  orderId: string;
  email: string;
  tier: 'pro' | 'geek';
  cycle: BillingCycle;
  now?: number;
}

export interface WebhookIssueResult {
  ok: boolean;
  idempotent: boolean;
  licenseKey: string;
  payload: LicensePayload;
}

export interface DeviceActivationResult {
  ok: boolean;
  error?: 'INVALID_SIGNATURE' | 'KEY_REVOKED' | 'KEY_NOT_FOUND';
  tier?: 'pro' | 'geek';
  cycle?: BillingCycle;
  email?: string;
  activeDevices?: number;
  maxDevices?: number;
  evictedDeviceId?: string | null;
}

export type TelemetryEventName =
  | 'visit'
  | 'first_rewrite'
  | 'rewrite_completed'
  | 'paywall_hit'
  | 'checkout_start'
  | 'payment_success'
  | 'license_activated'
  | 'retention_ping';

export interface TelemetryEvent {
  event: TelemetryEventName;
  installId?: string;
  tier?: PlanTier;
  meta?: Record<string, string | number | boolean>;
  timestamp: number;
}

// --- Edge & Node compatible Base64URL + HMAC-SHA256 helpers ---

function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Bytes(data: string, secret: string): Promise<Uint8Array> {
  const keyData = utf8ToBytes(secret);
  const key = await crypto.subtle.importKey(
    'raw',
    keyData.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const msgData = utf8ToBytes(data);
  const sig = await crypto.subtle.sign('HMAC', key, msgData.buffer as ArrayBuffer);
  return new Uint8Array(sig);
}

/**
 * Cryptographically signs a stateless-verifiable License Key:
 * Format: DLP-<PRO|GEEK>-<base64url(json)>.<base64url(hmac256)>
 */
export async function signLicenseKey(
  payload: LicensePayload,
  secret: string
): Promise<string> {
  const prefix = payload.tier === 'pro' ? 'DLP-PRO' : 'DLP-GEEK';
  const encoded = bytesToBase64Url(utf8ToBytes(JSON.stringify(payload)));
  const body = `${prefix}-${encoded}`;
  const sig = bytesToBase64Url(await hmacSha256Bytes(body, secret));
  return `${body}.${sig}`;
}

export async function verifyLicenseKey(
  licenseKey: string,
  secret: string
): Promise<{ valid: boolean; payload?: LicensePayload; error?: string }> {
  const trimmed = licenseKey.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0) {
    return { valid: false, error: 'INVALID_FORMAT' };
  }

  const body = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  if (!body.startsWith('DLP-PRO-') && !body.startsWith('DLP-GEEK-')) {
    return { valid: false, error: 'INVALID_PREFIX' };
  }

  const expectedSig = bytesToBase64Url(await hmacSha256Bytes(body, secret));
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return { valid: false, error: 'INVALID_SIGNATURE' };
  }

  try {
    const encoded = body.replace(/^DLP-(PRO|GEEK)-/, '');
    const jsonStr = new TextDecoder().decode(base64UrlToBytes(encoded));
    const payload = JSON.parse(jsonStr) as LicensePayload;
    if (!payload.keyId || !payload.tier || !payload.email || !payload.orderId) {
      return { valid: false, error: 'INVALID_PAYLOAD' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, error: 'DECODE_FAILED' };
  }
}

/**
 * Verifies MoR webhook HMAC-SHA256 signature (compatible with Lemon Squeezy X-Signature / Paddle).
 */
export async function verifyWebhookSignature(
  rawBody: string,
  providedHex: string,
  secret: string
): Promise<boolean> {
  if (!providedHex || !secret) return false;
  const expectedHex = bytesToHex(await hmacSha256Bytes(rawBody, secret));
  return constantTimeEqual(providedHex.trim().toLowerCase(), expectedHex);
}

export function getMonthKey(ts = Date.now()): string {
  const d = new Date(ts);
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${d.getUTCFullYear()}-${m}`;
}

/**
 * Zero-account monetization & risk-control state machine.
 * Enforces:
 * - Free 5/day sliding window (installId + IP) with graceful local fallback
 * - Pro 300/month Fair Use silent downgrade to cost-efficient mini model
 * - Geek lifetime BYOK enforcement (zero cloud proxy cost)
 * - Webhook idempotency (eventId + orderId)
 * - Single Key max 3 active devices with oldest-device eviction
 */
export function createMonetizationEngine(secret: string) {
  const licenses = new Map<string, LicenseRecord>();
  const eventToKey = new Map<string, string>();
  const orderToKey = new Map<string, string>();
  const emailToKeys = new Map<string, Set<string>>();

  // Sliding-window timestamps (ms) for Free tier anti-abuse
  const installWindow = new Map<string, number[]>();
  const ipWindow = new Map<string, number[]>();

  // Commercial observability funnel store
  const telemetryLog: TelemetryEvent[] = [];

  function pruneWindow(map: Map<string, number[]>, key: string, now: number): number[] {
    const cutoff = now - SLIDING_WINDOW_MS;
    const list = (map.get(key) ?? []).filter((ts) => ts > cutoff);
    map.set(key, list);
    return list;
  }

  async function ensureRecordFromVerifiedKey(
    licenseKey: string,
    payload: LicensePayload,
    now: number
  ): Promise<LicenseRecord> {
    let record = licenses.get(licenseKey);
    if (!record) {
      record = {
        licenseKey,
        payload,
        devices: [],
        revoked: false,
        monthlyCloudUsage: { month: getMonthKey(now), count: 0 },
      };
      licenses.set(licenseKey, record);
      const emailNorm = payload.email.trim().toLowerCase();
      const set = emailToKeys.get(emailNorm) ?? new Set<string>();
      set.add(licenseKey);
      emailToKeys.set(emailNorm, set);
    }
    return record;
  }

  return {
    async handlePaymentWebhook(input: WebhookOrderInput): Promise<WebhookIssueResult> {
      const now = input.now ?? Date.now();
      const existingByEvent = eventToKey.get(input.eventId);
      const existingByOrder = orderToKey.get(input.orderId);
      const existingKey = existingByEvent ?? existingByOrder;

      if (existingKey) {
        const existingRec = licenses.get(existingKey);
        if (existingRec) {
          eventToKey.set(input.eventId, existingKey);
          return {
            ok: true,
            idempotent: true,
            licenseKey: existingKey,
            payload: existingRec.payload,
          };
        }
      }

      const emailNorm = input.email.trim().toLowerCase();
      const payload: LicensePayload = {
        keyId: `key_${input.orderId.replace(/[^a-zA-Z0-9]/g, '').slice(-12) || now}`,
        tier: input.tier,
        cycle: input.cycle,
        email: emailNorm,
        orderId: input.orderId,
        issuedAt: now,
      };

      const licenseKey = await signLicenseKey(payload, secret);
      await ensureRecordFromVerifiedKey(licenseKey, payload, now);

      eventToKey.set(input.eventId, licenseKey);
      orderToKey.set(input.orderId, licenseKey);

      telemetryLog.push({
        event: 'payment_success',
        tier: input.tier,
        meta: { orderId: input.orderId, cycle: input.cycle },
        timestamp: now,
      });

      return {
        ok: true,
        idempotent: false,
        licenseKey,
        payload,
      };
    },

    async activateDevice(params: {
      licenseKey: string;
      deviceId: string;
      label?: string;
      now?: number;
    }): Promise<DeviceActivationResult> {
      const now = params.now ?? Date.now();
      const verified = await verifyLicenseKey(params.licenseKey, secret);
      if (!verified.valid || !verified.payload) {
        return { ok: false, error: 'INVALID_SIGNATURE' };
      }

      const record = await ensureRecordFromVerifiedKey(
        params.licenseKey.trim(),
        verified.payload,
        now
      );

      if (record.revoked) {
        return { ok: false, error: 'KEY_REVOKED' };
      }

      const existing = record.devices.find((d) => d.deviceId === params.deviceId);
      if (existing) {
        existing.lastSeenAt = now;
        if (params.label) existing.label = params.label;
        return {
          ok: true,
          tier: record.payload.tier,
          cycle: record.payload.cycle,
          email: record.payload.email,
          activeDevices: record.devices.length,
          maxDevices: MAX_ACTIVE_DEVICES_PER_KEY,
          evictedDeviceId: null,
        };
      }

      let evictedDeviceId: string | null = null;
      if (record.devices.length >= MAX_ACTIVE_DEVICES_PER_KEY) {
        // Sort by earliest activatedAt and evict the oldest device
        record.devices.sort((a, b) => a.activatedAt - b.activatedAt);
        const evicted = record.devices.shift();
        evictedDeviceId = evicted?.deviceId ?? null;
      }

      record.devices.push({
        deviceId: params.deviceId,
        label: params.label,
        activatedAt: now,
        lastSeenAt: now,
      });

      telemetryLog.push({
        event: 'license_activated',
        installId: params.deviceId,
        tier: record.payload.tier,
        meta: {
          activeDevices: record.devices.length,
          evicted: Boolean(evictedDeviceId),
        },
        timestamp: now,
      });

      return {
        ok: true,
        tier: record.payload.tier,
        cycle: record.payload.cycle,
        email: record.payload.email,
        activeDevices: record.devices.length,
        maxDevices: MAX_ACTIVE_DEVICES_PER_KEY,
        evictedDeviceId,
      };
    },

    async checkAndConsumeQuota(params: {
      installId: string;
      ip: string;
      licenseKey?: string | null;
      now?: number;
    }): Promise<QuotaDecision> {
      const now = params.now ?? Date.now();

      // Paid license path
      if (params.licenseKey && params.licenseKey.trim()) {
        const verified = await verifyLicenseKey(params.licenseKey, secret);
        if (!verified.valid || !verified.payload) {
          return {
            allowedCloud: false,
            tier: 'free',
            modelTier: 'local',
            remainingDaily: null,
            monthlyCount: 0,
            paywallTriggered: false,
            reason: 'INVALID_LICENSE_KEY',
          };
        }

        const record = await ensureRecordFromVerifiedKey(
          params.licenseKey.trim(),
          verified.payload,
          now
        );

        // Geek lifetime: strictly BYOK, zero cloud proxy cost
        if (record.payload.tier === 'geek') {
          return {
            allowedCloud: false,
            tier: 'geek',
            modelTier: 'local',
            remainingDaily: null,
            monthlyCount: 0,
            paywallTriggered: false,
            reason: 'GEEK_BYOK_ONLY',
          };
        }

        // Pro subscription: unlimited cloud with 300/month Fair Use silent model downgrade
        const currentMonth = getMonthKey(now);
        if (record.monthlyCloudUsage.month !== currentMonth) {
          record.monthlyCloudUsage = { month: currentMonth, count: 0 };
        }
        record.monthlyCloudUsage.count += 1;
        const count = record.monthlyCloudUsage.count;

        const isFairUseDowngraded = count > PRO_FAIR_USE_MONTHLY_LIMIT;
        return {
          allowedCloud: true,
          tier: 'pro',
          modelTier: isFairUseDowngraded ? 'fair_use_mini' : 'primary',
          remainingDaily: null,
          monthlyCount: count,
          paywallTriggered: false,
          reason: isFairUseDowngraded ? 'PRO_FAIR_USE_MINI' : 'PRO_PRIMARY_MODEL',
        };
      }

      // Free tier: 5 calls / 24h sliding window bound to BOTH installId + IP
      const installKey = params.installId || 'anon_install';
      const ipKey = params.ip || 'anon_ip';
      const installHits = pruneWindow(installWindow, installKey, now);
      const ipHits = pruneWindow(ipWindow, ipKey, now);

      const used = Math.max(installHits.length, ipHits.length);
      if (used >= FREE_DAILY_CLOUD_LIMIT) {
        telemetryLog.push({
          event: 'paywall_hit',
          installId: installKey,
          tier: 'free',
          timestamp: now,
        });
        return {
          allowedCloud: false,
          tier: 'free',
          modelTier: 'local',
          remainingDaily: 0,
          monthlyCount: used,
          paywallTriggered: true,
          reason: 'FREE_DAILY_LIMIT_REACHED',
        };
      }

      installHits.push(now);
      ipHits.push(now);
      installWindow.set(installKey, installHits);
      ipWindow.set(ipKey, ipHits);

      const remaining = Math.max(0, FREE_DAILY_CLOUD_LIMIT - Math.max(installHits.length, ipHits.length));
      return {
        allowedCloud: true,
        tier: 'free',
        modelTier: 'primary',
        remainingDaily: remaining,
        monthlyCount: Math.max(installHits.length, ipHits.length),
        paywallTriggered: false,
        reason: 'FREE_WITHIN_QUOTA',
      };
    },

    recoverByEmail(email: string): Array<{
      licenseKey: string;
      tier: 'pro' | 'geek';
      cycle: BillingCycle;
      issuedAt: number;
      activeDevices: number;
    }> {
      const norm = email.trim().toLowerCase();
      const keySet = emailToKeys.get(norm);
      if (!keySet) return [];
      const out: Array<{
        licenseKey: string;
        tier: 'pro' | 'geek';
        cycle: BillingCycle;
        issuedAt: number;
        activeDevices: number;
      }> = [];
      for (const k of keySet) {
        const rec = licenses.get(k);
        if (rec && !rec.revoked) {
          out.push({
            licenseKey: rec.licenseKey,
            tier: rec.payload.tier,
            cycle: rec.payload.cycle,
            issuedAt: rec.payload.issuedAt,
            activeDevices: rec.devices.length,
          });
        }
      }
      return out;
    },

    getLicenseRecord(licenseKey: string): LicenseRecord | undefined {
      return licenses.get(licenseKey.trim());
    },

    recordTelemetry(ev: Omit<TelemetryEvent, 'timestamp'> & { timestamp?: number }): void {
      telemetryLog.push({
        ...ev,
        timestamp: ev.timestamp ?? Date.now(),
      });
      if (telemetryLog.length > 5000) {
        telemetryLog.splice(0, telemetryLog.length - 5000);
      }
    },

    getFunnelSummary(): Record<TelemetryEventName, number> {
      const counts: Record<TelemetryEventName, number> = {
        visit: 0,
        first_rewrite: 0,
        rewrite_completed: 0,
        paywall_hit: 0,
        checkout_start: 0,
        payment_success: 0,
        license_activated: 0,
        retention_ping: 0,
      };
      for (const ev of telemetryLog) {
        counts[ev.event] = (counts[ev.event] ?? 0) + 1;
      }
      return counts;
    },
  };
}
