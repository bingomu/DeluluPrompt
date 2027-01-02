interface DeluluFetchMessage {
  type: 'DELULU_FETCH';
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

interface DeluluFetchResponse {
  ok: boolean;
  status: number;
  text: string;
  error?: string;
}

export default defineBackground(() => {
  // Background service worker proxies BYOK & cloud API requests so content scripts
  // on ChatGPT / Claude / DeepSeek / etc. are never blocked by host-page CSP/CORS.
  chrome.runtime.onMessage.addListener(
    (message: unknown, _sender, sendResponse) => {
      const msg = message as Partial<DeluluFetchMessage> | undefined;
      if (!msg || msg.type !== 'DELULU_FETCH' || typeof msg.url !== 'string') {
        return false;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(msg.url);
      } catch {
        sendResponse({
          ok: false,
          status: 0,
          text: '',
          error: 'Invalid URL',
        } satisfies DeluluFetchResponse);
        return false;
      }

      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        sendResponse({
          ok: false,
          status: 0,
          text: '',
          error: 'Unsupported protocol',
        } satisfies DeluluFetchResponse);
        return false;
      }

      const controller = new AbortController();
      const timeoutMs = Math.min(Math.max(msg.timeoutMs ?? 60000, 3000), 120000);
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      fetch(parsedUrl.toString(), {
        method: msg.method || 'POST',
        headers: msg.headers,
        body: msg.body,
        signal: controller.signal,
      })
        .then(async (res) => {
          const text = await res.text().catch(() => '');
          sendResponse({
            ok: res.ok,
            status: res.status,
            text,
          } satisfies DeluluFetchResponse);
        })
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            status: 0,
            text: '',
            error: err instanceof Error ? err.message : 'Network error',
          } satisfies DeluluFetchResponse);
        })
        .finally(() => {
          clearTimeout(timer);
        });

      return true;
    }
  );
});
