'use client';

export interface WebLicenseState {
  active: boolean;
  plan: 'free' | 'pro' | 'geek';
  maskedKey: string;
  activatedAt?: number;
}

const LICENSE_KEY = 'delulu_web_license_v1';
const LICENSE_EVENT = 'delulu-web-license-updated';

export const DEFAULT_WEB_LICENSE: WebLicenseState = {
  active: false,
  plan: 'free',
  maskedKey: '',
};

export function loadWebLicense(): WebLicenseState {
  if (typeof window === 'undefined') return DEFAULT_WEB_LICENSE;
  try {
    const raw = window.localStorage.getItem(LICENSE_KEY);
    if (!raw) return DEFAULT_WEB_LICENSE;
    const parsed = JSON.parse(raw) as Partial<WebLicenseState>;
    if (parsed.active && (parsed.plan === 'pro' || parsed.plan === 'geek')) {
      return {
        active: true,
        plan: parsed.plan,
        maskedKey: parsed.maskedKey || 'DLP-****',
        activatedAt: parsed.activatedAt,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_WEB_LICENSE;
}

export function saveWebLicense(next: WebLicenseState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LICENSE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(LICENSE_EVENT, { detail: next }));
  } catch {
    // ignore
  }
}

export function subscribeWebLicense(
  cb: (state: WebLicenseState) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = () => cb(loadWebLicense());
  window.addEventListener(LICENSE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(LICENSE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
