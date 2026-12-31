import type { DeluluLevel } from '@deluluprompt/core';

export type ExtensionSceneMode = 'auto' | 'minimal' | 'standard' | 'expert';
export type ResolvedSceneMode = Exclude<ExtensionSceneMode, 'auto'>;

export interface SceneDetectionResult {
  mode: ResolvedSceneMode;
  level: DeluluLevel;
  label: string;
  reason: string;
  isAuto: boolean;
}

const DEEP_KEYWORDS = [
  '详细',
  '深入',
  '分析',
  '对比',
  '架构',
  '重构',
  '压测',
  '证伪',
  '系统设计',
  'comprehensive',
  'architecture',
  'benchmark',
  'deep dive',
];

export const SCENE_MODE_META: Record<
  ResolvedSceneMode,
  { label: string; level: DeluluLevel; desc: string }
> = {
  minimal: {
    label: '极简',
    level: 'mild',
    desc: '克制清晰，快速直出',
  },
  standard: {
    label: '标准',
    level: 'potato',
    desc: '100× 专家默认最优',
  },
  expert: {
    label: '深度',
    level: 'xqc',
    desc: '高压防敷衍 + 反例证伪',
  },
};

/**
 * Pure deterministic Scene Detector (Route C).
 * Never mutates settings; only computes the optimal mode for the current invocation.
 */
export function detectSceneMode(params: {
  selectedMode: ExtensionSceneMode;
  inputText: string;
  rewriteCount: number;
  manualLevel?: DeluluLevel;
  isLevelManuallyLocked?: boolean;
}): SceneDetectionResult {
  const {
    selectedMode,
    inputText,
    rewriteCount,
    manualLevel,
    isLevelManuallyLocked,
  } = params;

  // Rule 1: Explicit user-selected mode always wins
  if (selectedMode !== 'auto') {
    const meta = SCENE_MODE_META[selectedMode];
    return {
      mode: selectedMode,
      level:
        isLevelManuallyLocked && manualLevel ? manualLevel : meta.level,
      label: meta.label,
      reason: '你选择的模式',
      isAuto: false,
    };
  }

  // Rule 2: First-time users (< 3 rewrites) start with minimal friction
  if (rewriteCount < 3) {
    const meta = SCENE_MODE_META.minimal;
    return {
      mode: 'minimal',
      level:
        isLevelManuallyLocked && manualLevel ? manualLevel : meta.level,
      label: meta.label,
      reason: '首次使用，先给你最简配置',
      isAuto: true,
    };
  }

  // Rule 3: Long input (> 800 chars) or deep-analysis intent -> expert
  const trimmed = inputText.trim();
  const lower = trimmed.toLowerCase();
  if (
    trimmed.length > 800 ||
    DEEP_KEYWORDS.some((kw) => lower.includes(kw))
  ) {
    const meta = SCENE_MODE_META.expert;
    return {
      mode: 'expert',
      level:
        isLevelManuallyLocked && manualLevel ? manualLevel : meta.level,
      label: meta.label,
      reason: '检测到深度需求',
      isAuto: true,
    };
  }

  // Rule 4: Standard default
  const meta = SCENE_MODE_META.standard;
  return {
    mode: 'standard',
    level: isLevelManuallyLocked && manualLevel ? manualLevel : meta.level,
    label: meta.label,
    reason: '按你的使用习惯',
    isAuto: true,
  };
}
