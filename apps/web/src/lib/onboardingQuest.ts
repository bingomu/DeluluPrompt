'use client';

export interface OnboardingQuestState {
  step1Wish: boolean;
  step2Generate: boolean;
  step3Copy: boolean;
  proTrialUsed: boolean;
  dismissed: boolean;
  recentTemplateIds: string[];
}

const STORAGE_KEY = 'delulu_quest_v1';
const EVENT_NAME = 'delulu-quest-updated';

export const DEFAULT_QUEST_STATE: OnboardingQuestState = {
  step1Wish: false,
  step2Generate: false,
  step3Copy: false,
  proTrialUsed: false,
  dismissed: false,
  recentTemplateIds: [],
};

export function loadQuestState(): OnboardingQuestState {
  if (typeof window === 'undefined') return DEFAULT_QUEST_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_QUEST_STATE;
    const parsed = JSON.parse(raw) as Partial<OnboardingQuestState>;
    return {
      ...DEFAULT_QUEST_STATE,
      ...parsed,
      recentTemplateIds: Array.isArray(parsed.recentTemplateIds)
        ? parsed.recentTemplateIds.slice(0, 3)
        : [],
    };
  } catch {
    return DEFAULT_QUEST_STATE;
  }
}

export function updateQuestState(
  updater: (prev: OnboardingQuestState) => OnboardingQuestState
): OnboardingQuestState {
  const prev = loadQuestState();
  const next = updater(prev);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function subscribeQuestState(
  cb: (state: OnboardingQuestState) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = () => cb(loadQuestState());
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}

export function computeQuestProgress(q: OnboardingQuestState) {
  const xp =
    (q.step1Wish ? 10 : 0) +
    (q.step2Generate ? 30 : 0) +
    (q.step3Copy ? 60 : 0);
  const completedCount =
    (q.step1Wish ? 1 : 0) +
    (q.step2Generate ? 1 : 0) +
    (q.step3Copy ? 1 : 0);
  const allDone = completedCount === 3;
  const hasProTrial = allDone && !q.proTrialUsed;
  const rankTitle = allDone
    ? 'Lv.2 破界许愿师'
    : completedCount >= 1
      ? 'Lv.1 见习许愿师'
      : 'Lv.0 初入圣殿';
  return { xp, completedCount, allDone, hasProTrial, rankTitle };
}
