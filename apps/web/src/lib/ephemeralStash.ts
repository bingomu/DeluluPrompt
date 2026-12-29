'use client';

export interface StashItem {
  id: string;
  title: string;
  content: string;
  stashedAt: number;
}

export interface StashCatchDetail {
  item: StashItem;
  count: number;
  evicted: boolean;
  origin?: { x: number; y: number };
}

const SESSION_KEY = 'delulu_ephemeral_stash_v1';
const CHANGE_EVENT = 'delulu-stash-change';
const CATCH_EVENT = 'delulu-stash-catch';
const MAX_ITEMS = 5;
const IDLE_TTL_MS = 30 * 60 * 1000; // 30 minutes auto-purge

let memoryItems: StashItem[] | null = null;
let lastActivityAt = Date.now();
let idleTimer: number | null = null;

function scheduleIdlePurge() {
  if (typeof window === 'undefined') return;
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    clearStash();
  }, IDLE_TTL_MS);
}

function persistAsync(items: StashItem[]) {
  if (typeof window === 'undefined') return;
  queueMicrotask(() => {
    try {
      if (items.length === 0) {
        window.sessionStorage.removeItem(SESSION_KEY);
      } else {
        window.sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ items, lastActivityAt })
        );
      }
    } catch {
      // Ignore sessionStorage quota / private mode restrictions
    }
  });
}

export function loadStashItems(): StashItem[] {
  if (typeof window === 'undefined') return [];
  if (memoryItems !== null) {
    if (Date.now() - lastActivityAt > IDLE_TTL_MS) {
      clearStash();
      return [];
    }
    return memoryItems;
  }
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) {
      memoryItems = [];
      return [];
    }
    const parsed = JSON.parse(raw) as {
      items?: StashItem[];
      lastActivityAt?: number;
    };
    const ts = parsed.lastActivityAt ?? 0;
    if (Date.now() - ts > IDLE_TTL_MS) {
      window.sessionStorage.removeItem(SESSION_KEY);
      memoryItems = [];
      return [];
    }
    lastActivityAt = ts || Date.now();
    memoryItems = Array.isArray(parsed.items)
      ? parsed.items.slice(0, MAX_ITEMS)
      : [];
    if (memoryItems.length > 0) scheduleIdlePurge();
    return memoryItems;
  } catch {
    memoryItems = [];
    return [];
  }
}

export function stashPrompt(input: {
  id: string;
  title: string;
  content: string;
  origin?: { x: number; y: number };
}): StashCatchDetail {
  const current = loadStashItems();
  const deduped = current.filter((i) => i.id !== input.id);
  const newItem: StashItem = {
    id: input.id,
    title: input.title,
    content: input.content,
    stashedAt: Date.now(),
  };
  const evicted = deduped.length >= MAX_ITEMS;
  const next = [newItem, ...deduped].slice(0, MAX_ITEMS);

  memoryItems = next;
  lastActivityAt = Date.now();
  scheduleIdlePurge();
  persistAsync(next);

  const detail: StashCatchDetail = {
    item: newItem,
    count: next.length,
    evicted,
    origin: input.origin,
  };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
    window.dispatchEvent(new CustomEvent(CATCH_EVENT, { detail }));
  }
  return detail;
}

export function removeStashItem(id: string): StashItem[] {
  const current = loadStashItems();
  const next = current.filter((i) => i.id !== id);
  memoryItems = next;
  lastActivityAt = Date.now();
  persistAsync(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
  }
  return next;
}

export function clearStash(): void {
  memoryItems = [];
  if (idleTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: [] }));
  }
}

export function subscribeStash(
  onChange: (items: StashItem[]) => void,
  onCatch?: (detail: StashCatchDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handleChange = () => onChange(loadStashItems());
  const handleCatch = (e: Event) => {
    const ce = e as CustomEvent<StashCatchDetail>;
    if (ce.detail) onCatch?.(ce.detail);
  };
  window.addEventListener(CHANGE_EVENT, handleChange);
  if (onCatch) window.addEventListener(CATCH_EVENT, handleCatch);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handleChange);
    if (onCatch) window.removeEventListener(CATCH_EVENT, handleCatch);
  };
}
