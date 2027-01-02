import { loadSettings, saveSettings } from '../lib/storage';
import type { PlanTier } from '@deluluprompt/core';

/**
 * Zero-Account Auto-Activation Bridge (< 3s):
 * Listens on the official DeluluPrompt checkout success page for
 * `window.postMessage({ type: 'DELULU_ACTIVATE_LICENSE', ... })`,
 * binds the device via /api/billing/activate, and writes the verified
 * License Key silently into chrome.storage.local.
 */
export default defineContentScript({
  matches: [
    'http://localhost:4817/checkout/success*',
    'https://delulu.kitseed.app/checkout/success*',
    'https://deluluprompt.com/checkout/success*',
    'https://*.deluluprompt.com/checkout/success*',
  ],

  main() {
    window.addEventListener('message', async (event) => {
      if (event.source !== window) return;
      const data = event.data as
        | {
            type?: string;
            licenseKey?: string;
            tier?: PlanTier;
            email?: string;
          }
        | undefined;

      if (data?.type !== 'DELULU_ACTIVATE_LICENSE' || !data.licenseKey) {
        return;
      }

      try {
        const settings = await loadSettings();
        const activateUrl = `${window.location.origin}/api/billing/activate`;
        const res = await fetch(activateUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            licenseKey: data.licenseKey,
            deviceId: settings.installId,
            label: navigator.userAgent.slice(0, 48),
          }),
        });

        if (res.ok) {
          const verified = (await res.json()) as {
            ok?: boolean;
            tier?: PlanTier;
            email?: string;
          };
          if (verified.ok) {
            await saveSettings({
              license: {
                key: data.licenseKey,
                tier: verified.tier || data.tier || 'pro',
                email: verified.email || data.email || '',
                activatedAt: Date.now(),
              },
            });
            window.postMessage(
              { type: 'DELULU_ACTIVATE_ACK', ok: true, tier: verified.tier },
              window.location.origin
            );
          }
        }
      } catch {
        // Fallback: user can still copy key from success page into popup
      }
    });
  },
});
