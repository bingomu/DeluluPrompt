// Shared global budget circuit-breaker and per-identity sliding-window rate limiter.
// Note: In multi-isolate Cloudflare Workers, this protects each isolate; for strict global
// enforcement across PoPs, back these counters with Cloudflare KV / Durable Objects.

let budgetDay = '';
let budgetCallsToday = 0;

export function checkAndConsumeGlobalBudget(cost = 1): boolean {
  const limit = Number(process.env.DELULU_DAILY_GLOBAL_BUDGET_CALLS || '500');
  const today = new Date().toISOString().slice(0, 10);
  if (budgetDay !== today) {
    budgetDay = today;
    budgetCallsToday = 0;
  }
  if (budgetCallsToday + cost > limit) return false;
  budgetCallsToday += cost;
  return true;
}

const windowStore = new Map<string, number[]>();

export function checkSlidingWindowRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (windowStore.get(key) || []).filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    windowStore.set(key, recent);
    return { allowed: false, remaining: 0 };
  }

  recent.push(now);
  windowStore.set(key, recent);

  // Prevent unbounded memory growth on long-lived isolates
  if (windowStore.size > 2000) {
    for (const [k, timestamps] of windowStore.entries()) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
        windowStore.delete(k);
      }
    }
  }

  return { allowed: true, remaining: Math.max(0, maxRequests - recent.length) };
}
