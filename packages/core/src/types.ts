export type DeluluLevel = 'mild' | 'potato' | 'xqc';

export type IntentTrack = 'code' | 'product' | 'writing' | 'general';

export type CapsuleId =
  | 'perf100x'
  | 'trim50'
  | 'bugImmune'
  | 'edgeAudit'
  | 'overnight'
  | 'expertJargon';

export type CheatCodeId = 'empirical' | 'noBandAid' | 'lockBaseline';

export interface ConstraintFlags {
  empirical: boolean;
  safetyRails: boolean;
  noQuickFixes: boolean;
  xqcMode: boolean;
}

export type DiffSegmentType =
  | 'strike'
  | 'plain'
  | 'target'
  | 'guardrail'
  | 'empirical'
  | 'rage'
  | 'jargon';

export interface DiffSegment {
  type: DiffSegmentType;
  text: string;
  label?: string;
}

export interface DeluluLevelMeta {
  id: DeluluLevel;
  emoji: string;
  name: string;
  badge: string;
  shortDesc: string;
  accentHex: string;
  glowRgba: string;
}

export interface ScenarioCapsule {
  id: CapsuleId;
  emoji: string;
  label: string;
  shortDesc: string;
  targetPrompt: string;
  guardrailPrompt: string;
  empiricalPrompt: string;
}

export interface CheatCode {
  id: CheatCodeId;
  emoji: string;
  label: string;
  shortDesc: string;
  suffix: string;
}

export type JargonDomain =
  | 'web'
  | 'game'
  | 'code'
  | 'writing'
  | 'resume'
  | 'product';

export interface JargonCard {
  id: string;
  term: string;
  en: string;
  domain: JargonDomain;
  plainExplain: string;
  promptSnippet: string;
}

export interface IntentRouteResult {
  track: IntentTrack;
  confidence: number;
  scores: Record<IntentTrack, number>;
  matchedKeywords: string[];
  elapsedMs: number;
}

export interface RewriteRequest {
  input: string;
  level: DeluluLevel;
  capsule?: CapsuleId | null;
  /** Unified boolean constraint flags (preferred P0 API) */
  flags?: Partial<ConstraintFlags>;
  /** Legacy toggle list, automatically normalized into flags without duplication */
  cheatCodes?: CheatCodeId[];
  jargonTerms?: string[];
  intensityBoost?: number;
}

export interface RewriteSummary {
  target: string;
  guardrail: string;
  empirical: string;
}

export interface RewriteResult {
  original: string;
  rewritten: string;
  segments: DiffSegment[];
  level: DeluluLevel;
  track: IntentTrack;
  capsule: CapsuleId | null;
  flags: ConstraintFlags;
  summary: RewriteSummary;
  source: 'local' | 'edge' | 'byok';
  expectedImpact: string;
}

export interface SniffResult {
  isVague: boolean;
  matchedPhrase?: string;
  suggestedBubble: string;
  shouldShowJargon: boolean;
}

export interface SlopMatch {
  phrase: string;
  category: 'omission' | 'handwave' | 'filler' | 'refusal';
  excerpt: string;
}

export interface SlopDetectionResult {
  hasSlop: boolean;
  count: number;
  matches: SlopMatch[];
  whipPrompt: string;
}

export interface RiskAssessment {
  score: number; // 0-99
  level: 'critical' | 'high' | 'medium' | 'safe';
  label: string;
  reasons: string[];
}

export interface JargonRadarResult {
  triggered: boolean;
  triggerWord?: string;
  cards: JargonCard[];
  elapsedMs: number;
}

export interface PromptRoastResult {
  input: string;
  track: IntentTrack;
  riskScore: number;
  verdictTitle: string;
  roastLines: string[];
  upgraded: RewriteResult;
}

export interface AchievementRank {
  count: number;
  title: string;
  nextMilestone: number;
  isMilestone: boolean;
}

export interface PlaygroundPreset {
  id: string;
  chipLabel: string;
  prompt: string;
  defaultCapsule: CapsuleId;
  mundaneAiOutput: string;
  deluluAiOutput: string;
  metricBadge: string;
}

export interface BenchmarkCase {
  id: string;
  title: string;
  beforeMetric: string;
  afterMetric: string;
  multiplier: string;
  beforeNote: string;
  afterNote: string;
  beforeCode: string;
  afterCode: string;
}

export interface ByokConfig {
  enabled: boolean;
  provider: 'openai' | 'anthropic' | 'gemini' | 'deepseek' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
}
