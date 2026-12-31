import React, { useEffect, useState } from 'react';
import {
  DELULU_LEVELS,
  getAchievementRank,
  type ByokConfig,
  type DeluluLevel,
} from '@deluluprompt/core';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  removeSensedPage,
  saveSensedPage,
  saveSettings,
  type ExtensionSettings,
} from '../../lib/storage';
import {
  checkSensitivePage,
  clampToTokenBudget,
  estimateTokens,
  PAGE_INTENT_LABELS,
  PAGE_SENSE_BUDGET,
  redactSensitiveText,
  type PageIntentType,
  type PageSenseSnapshot,
} from '../../lib/pageSense';
import {
  SCENE_MODE_META,
  detectSceneMode,
  type ExtensionSceneMode,
} from '../../lib/sceneDetector';
import { WEB_ORIGIN } from '../../lib/rewriter';

const PROVIDER_PRESETS: Record<
  ByokConfig['provider'],
  { label: string; baseUrl: string; defaultModel: string }
> = {
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
  },
  anthropic: {
    label: 'Anthropic (OpenAI 兼容网关)',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-latest',
  },
  gemini: {
    label: 'Gemini (OpenAI 兼容)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
  },
  custom: {
    label: '自定义 OpenAI 兼容地址',
    baseUrl: '',
    defaultModel: '',
  },
};

const MODE_OPTIONS: Array<{ id: ExtensionSceneMode; label: string }> = [
  { id: 'auto', label: '自动' },
  { id: 'minimal', label: '极简' },
  { id: 'standard', label: '标准' },
  { id: 'expert', label: '深度' },
];

export const App: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showL2, setShowL2] = useState(false);
  const [showL3, setShowL3] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showByok, setShowByok] = useState(false);
  const [showLicense, setShowLicense] = useState(false);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatus, setLicenseStatus] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [showLicenseKey, setShowLicenseKey] = useState(false);
  const [activating, setActivating] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [profileInput, setProfileInput] = useState('');
  const [sensing, setSensing] = useState(false);
  const [senseNotice, setSenseNotice] = useState<string | null>(null);
  const [expandedSenseId, setExpandedSenseId] = useState<string | null>(null);

  useEffect(() => {
    void loadSettings().then((s) => {
      setSettings(s);
      setLicenseInput(s.license.key);
      setProfileInput(s.userProfile || '');
    });
  }, []);

  const updateField = async (
    patch: Partial<ExtensionSettings>,
    lockKey?: string
  ) => {
    const manualLockedKeys = lockKey
      ? Array.from(new Set([...(settings.manualLockedKeys || []), lockKey]))
      : settings.manualLockedKeys;
    const next = await saveSettings({ ...patch, manualLockedKeys });
    setSettings(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1400);
  };

  const updateByok = async (patch: Partial<ByokConfig>) => {
    const next = await saveSettings({
      byok: { ...settings.byok, ...patch },
    });
    setSettings(next);
  };

  const handleSelectSceneMode = async (mode: ExtensionSceneMode) => {
    const levelPatch =
      mode === 'auto' ? {} : { level: SCENE_MODE_META[mode].level };
    // Switching scene mode releases manual lock on 'level' so mode takes effect cleanly
    const nextLocks = (settings.manualLockedKeys || []).filter(
      (k) => k !== 'level'
    );
    const next = await saveSettings({
      sceneMode: mode,
      ...levelPatch,
      manualLockedKeys: nextLocks,
    });
    setSettings(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1400);
  };

  const handleSenseActiveTab = async () => {
    setSensing(true);
    setSenseNotice(null);
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab?.id || !tab.url) {
        setSenseNotice('无法读取当前标签页');
        return;
      }
      const blocked = checkSensitivePage(tab.url);
      if (blocked) {
        setSenseNotice(`🛡 ${blocked}`);
        return;
      }

      const [execRes] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
          const isVis = (el: Element) => {
            const h = el as HTMLElement;
            if (h.hidden || el.getAttribute('aria-hidden') === 'true') return false;
            const st = window.getComputedStyle(el);
            return st.display !== 'none' && st.visibility !== 'hidden';
          };

          const url = window.location.href;
          const host = window.location.hostname;
          const path = window.location.pathname;
          const title = clean(document.title || host);
          const bodySample = clean(document.body?.innerText || '').slice(0, 3000);

          // Intent detection (C)
          const inputs = document.querySelectorAll(
            'input:not([type="hidden"]):not([type="search"]), select, textarea'
          ).length;
          const forms = document.querySelectorAll('form').length;
          const errorHits = (
            bodySample.match(
              /\b(TypeError|ReferenceError|SyntaxError|Exception|Traceback|Stack trace|ERR_[A-Z_]+|HTTP\s*[45]\d{2}|Failed to compile|Unhandled)\b/gi
            ) || []
          ).length;
          const headings = document.querySelectorAll('h1, h2, h3').length;
          const paragraphs = document.querySelectorAll('article p, main p, p').length;
          const hasArticle = Boolean(
            document.querySelector('article, [role="article"], .markdown-body')
          );
          const tables = document.querySelectorAll('table').length;
          const priceHits = (bodySample.match(/(¥|\$|€|£)\s?\d+([.,]\d{1,2})?/g) || []).length;

          let intent: 'form' | 'doc' | 'listing' | 'error' | 'generic' = 'generic';
          let confidence = 0.55;
          if (errorHits >= 2) {
            intent = 'error';
            confidence = Math.min(0.95, 0.6 + errorHits * 0.1);
          } else if (inputs >= 3 || (forms >= 1 && inputs >= 2)) {
            intent = 'form';
            confidence = Math.min(0.92, 0.5 + inputs * 0.08);
          } else if (priceHits >= 3 || tables >= 1) {
            intent = 'listing';
            confidence = 0.8;
          } else if (hasArticle || (headings >= 2 && paragraphs >= 4)) {
            intent = 'doc';
            confidence = 0.84;
          }

          const sel = clean(window.getSelection()?.toString() || '');
          const l3Raw = sel.length >= 4 ? `用户当前选中文本：${sel}` : '';

          const lines: string[] = [];
          let omittedCount = 0;

          if (intent === 'form') {
            const controls = Array.from(
              document.querySelectorAll(
                'input:not([type="hidden"]), select, textarea, button[type="submit"]'
              )
            ).filter(isVis);
            omittedCount += Math.max(0, controls.length - 18);
            controls.slice(0, 18).forEach((el) => {
              const inp = el as HTMLInputElement;
              const type = inp.type || el.tagName.toLowerCase();
              if (type === 'password') {
                lines.push('[field:password] 密码输入框（值已隐藏）');
                return;
              }
              const lbl =
                el.getAttribute('aria-label') ||
                inp.placeholder ||
                inp.name ||
                clean(el.textContent || '') ||
                type;
              lines.push(`[field:${type}] ${lbl.slice(0, 48)}（${inp.required ? '必填' : '选填'}）`);
            });
          } else if (intent === 'error') {
            const errs = Array.from(
              document.querySelectorAll('pre, code, [class*="error"], [role="alert"]')
            )
              .filter(isVis)
              .map((el) => clean(el.textContent || ''))
              .filter((t) => t.length >= 12);
            omittedCount += Math.max(0, errs.length - 8);
            errs.slice(0, 8).forEach((t, i) => lines.push(`[err:${i + 1}] ${t.slice(0, 260)}`));
          } else if (intent === 'listing') {
            const hs = Array.from(document.querySelectorAll('h1, h2, h3'))
              .filter(isVis)
              .slice(0, 8)
              .map((el) => clean(el.textContent || ''))
              .filter(Boolean);
            if (hs.length) lines.push(`核心标题：${hs.join(' / ')}`);
            const rows = Array.from(document.querySelectorAll('table tr, li'))
              .filter(isVis)
              .map((el) => clean(el.textContent || ''))
              .filter((t) => t.length >= 12 && t.length <= 240);
            omittedCount += Math.max(0, rows.length - 12);
            rows.slice(0, 12).forEach((t, i) => lines.push(`[item:${i + 1}] ${t.slice(0, 180)}`));
          } else {
            const root = document.querySelector('article, main, [role="main"]') || document.body;
            Array.from(root.querySelectorAll('h1, h2, h3'))
              .filter(isVis)
              .slice(0, 10)
              .forEach((h) => {
                const t = clean(h.textContent || '');
                if (t.length > 2) lines.push(`${h.tagName}: ${t.slice(0, 100)}`);
              });
            const paras = Array.from(root.querySelectorAll('p, li'))
              .filter(isVis)
              .map((el) => clean(el.textContent || ''))
              .filter((t) => t.length >= 24);
            omittedCount += Math.max(0, paras.length - 8);
            paras.slice(0, 8).forEach((p, i) => lines.push(`[p${i + 1}] ${p.slice(0, 220)}`));
          }

          if (lines.length === 0 && bodySample) {
            lines.push(`[body] ${bodySample.slice(0, 900)}`);
          }

          return {
            url,
            host,
            path,
            title,
            intent,
            confidence,
            l1Raw: lines.join('\n'),
            l3Raw,
            omittedCount,
          };
        },
      });

      const payload = execRes?.result as
        | {
            url: string;
            host: string;
            path: string;
            title: string;
            intent: PageIntentType;
            confidence: number;
            l1Raw: string;
            l3Raw: string;
            omittedCount: number;
          }
        | undefined;

      if (!payload) {
        setSenseNotice('当前页面不支持脚本读取');
        return;
      }

      const intentLabel = PAGE_INTENT_LABELS[payload.intent] || '通用网页';
      const l0Redacted = redactSensitiveText(
        `站点：${payload.host}${payload.path !== '/' ? payload.path.slice(0, 48) : ''} ｜ 标题：${payload.title.slice(0, 60)} ｜ 页面意图：${intentLabel}（置信度 ${Math.round(payload.confidence * 100)}%）`
      );
      const l1Redacted = redactSensitiveText(payload.l1Raw);
      const l3Redacted = redactSensitiveText(payload.l3Raw);

      const l0Meta = clampToTokenBudget(l0Redacted.text, PAGE_SENSE_BUDGET.L0).text;
      const l1Clamped = clampToTokenBudget(l1Redacted.text, PAGE_SENSE_BUDGET.L1);
      const l3Focus = clampToTokenBudget(l3Redacted.text, PAGE_SENSE_BUDGET.L3).text;

      const snapshot: PageSenseSnapshot = {
        id: `ps_${Date.now().toString(36)}`,
        url: payload.url,
        host: payload.host,
        path: payload.path,
        title: payload.title,
        intent: payload.intent,
        intentLabel,
        confidence: payload.confidence,
        top2: [payload.intent],
        blockedReason: null,
        l0Meta,
        l1Skeleton: l1Clamped.text,
        l3Focus,
        omittedCount: payload.omittedCount + (l1Clamped.truncated ? 1 : 0),
        estimatedTokens:
          estimateTokens(l0Meta) +
          estimateTokens(l1Clamped.text) +
          estimateTokens(l3Focus),
        redactedCount:
          l0Redacted.redactedCount +
          l1Redacted.redactedCount +
          l3Redacted.redactedCount,
        contentHash: `${payload.host}:${payload.l1Raw.length}`,
        capturedAt: Date.now(),
      };

      const nextPages = await saveSensedPage(snapshot);
      setSettings((s) => ({ ...s, sensedPages: nextPages }));
      setExpandedSenseId(snapshot.id);
      setSenseNotice(
        `已感知 ${snapshot.host}（${snapshot.intentLabel} · ~${snapshot.estimatedTokens} tok），切到 AI 网页按 ⌘K 即可一键引用`
      );
    } catch {
      setSenseNotice('无法读取此页面（可能是受保护页面或尚未加载完成）');
    } finally {
      setSensing(false);
    }
  };

  const handleManualActivate = async () => {
    const key = licenseInput.trim();
    if (!key.startsWith('DLP-PRO-') && !key.startsWith('DLP-GEEK-')) {
      setLicenseStatus('Key 格式无效，请检查是否完整复制');
      return;
    }
    setActivating(true);
    setLicenseStatus('正在校验签名...');
    try {
      const apiBase =
        (import.meta.env.VITE_DELULU_WEB_ORIGIN as string | undefined)?.replace(
          /\/$/,
          ''
        ) || 'https://delulu.kitseed.app';
      const res = await fetch(`${apiBase}/api/billing/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey: key,
          deviceId: 'chrome-extension',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        valid?: boolean;
        tier?: 'pro' | 'geek';
        license?: { tier?: 'pro' | 'geek' };
        error?: string;
      };
      if (!res.ok || !(data.ok || data.valid)) {
        setLicenseStatus(`激活失败：${data.error || '签名校验未通过'}`);
        return;
      }
      const tier =
        data.license?.tier ||
        data.tier ||
        (key.startsWith('DLP-GEEK-') ? 'geek' : 'pro');
      const next = await saveSettings({
        license: {
          key,
          tier,
          email: settings.license.email,
          activatedAt: Date.now(),
        },
      });
      setSettings(next);
      setLicenseStatus(
        `已激活 ${tier === 'geek' ? 'Geek 终身 BYOK' : 'Pro 订阅'} 权益 ✓`
      );
    } catch {
      setLicenseStatus('网络错误：无法连接校验服务器，请稍后重试');
    } finally {
      setActivating(false);
    }
  };

  const rank = getAchievementRank(settings.rewriteCount);
  const detected = detectSceneMode({
    selectedMode: settings.sceneMode || 'auto',
    inputText: '',
    rewriteCount: settings.rewriteCount,
    manualLevel: settings.level,
    isLevelManuallyLocked: (settings.manualLockedKeys || []).includes('level'),
  });

  const q = searchQuery.trim().toLowerCase();
  const matchSetting = (keywords: string) =>
    !q || keywords.toLowerCase().includes(q);

  const isOptimized = settings.optimizedUI !== false;

  return (
    <div className="w-[348px] bg-[#09090B] p-4 text-zinc-100">
      {/* L1 Header & Achievement Rank */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight">
            <span>DeluluPrompt 妄想提示</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
              v1.1.0
            </span>
          </div>
          <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
            {settings.license.tier === 'pro'
              ? 'Pro 会员'
              : settings.license.tier === 'geek'
                ? 'Geek 终身'
                : 'Free · 免 Key'}
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-300">
          已帮 AI 戒掉{' '}
          <span className="font-bold text-amber-300">
            {settings.rewriteCount}
          </span>{' '}
          次敷衍 · 段位：
          <span className="font-semibold text-white">{rank.title}</span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
            style={{
              width: `${Math.min(100, (settings.rewriteCount / rank.nextMilestone) * 100)}%`,
            }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
          <span className="text-zinc-400">网页内按 ⌘K 随时呼出</span>
          <a
            href={`${WEB_ORIGIN}/library`}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-amber-300 hover:text-amber-200"
          >
            许愿典籍库 ↗
          </a>
        </div>
      </div>

      {/* L1 PAGE SENSE HERO: On-demand activeTab Intent & Semantic Capture */}
      <div className="mt-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.04] p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-amber-200">
              网页现场感知（按需读取）
            </div>
            <div className="text-[10px] text-zinc-400">
              只抽意图与骨架 · 本地自动脱敏 · 不读整页
            </div>
          </div>
          <button
            type="button"
            disabled={sensing}
            onClick={() => void handleSenseActiveTab()}
            className="shrink-0 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            {sensing ? '感知中...' : '感知当前页'}
          </button>
        </div>

        {senseNotice && (
          <p className="mt-2 rounded-lg bg-black/40 px-2.5 py-1.5 text-[11px] leading-relaxed text-emerald-300">
            {senseNotice}
          </p>
        )}

        {settings.sensedPages.length > 0 && (
          <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2">
            <div className="text-[10px] font-medium text-zinc-400">
              已缓存的跨页现场（24h 内可在 AI 对话中一键引用）
            </div>
            {settings.sensedPages.slice(0, 3).map((page) => {
              const expanded = expandedSenseId === page.id;
              return (
                <div
                  key={page.id}
                  className="rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSenseId(expanded ? null : page.id)
                      }
                      className="min-w-0 flex-1 truncate text-left font-medium text-zinc-200 hover:text-amber-200"
                    >
                      {page.host} · {page.intentLabel} · ~{page.estimatedTokens} tok
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = await removeSensedPage(page.id);
                        setSettings((s) => ({ ...s, sensedPages: next }));
                      }}
                      className="shrink-0 text-[10px] text-zinc-500 hover:text-red-400"
                    >
                      移除
                    </button>
                  </div>
                  {expanded && (
                    <pre className="mt-1.5 max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/50 p-2 font-sans text-[10px] leading-relaxed text-zinc-400">
                      {page.l1Skeleton || page.l0Meta}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* L1 ZERO-CONFIG LAYER: Single Mode Switch + Transparent Reason Line */}
      {isOptimized && (
        <div className="mt-3.5 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-zinc-300">
              运行模式
            </span>
            {savedNotice && (
              <span className="text-[10px] font-medium text-emerald-300">
                已保存 ✓
              </span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-black/50 p-1">
            {MODE_OPTIONS.map((opt) => {
              const active = (settings.sceneMode || 'auto') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSelectSceneMode(opt.id)}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-zinc-100 font-bold text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span>
              已按【
              <strong className="text-zinc-200">
                {detected.isAuto ? `自动→${detected.label}` : detected.label}
              </strong>
              】运行 · {detected.reason}
            </span>
          </div>
        </div>
      )}

      {/* L2 Progressive Disclosure Trigger */}
      {isOptimized && (
        <div className="mt-3 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => setShowL2((v) => !v)}
            className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
          >
            {showL2 ? '▾ 收起高级设置' : '▸ 高级设置（身份底色 / 音效 / 激活码 / 接口）'}
          </button>
        </div>
      )}

      {/* L2 ONE-CLICK LAYER (Or Legacy Direct View if feature.optimizedUI === false) */}
      {(showL2 || !isOptimized) && (
        <div className="mt-2.5 space-y-2.5">
          {/* Quick Search for Settings */}
          {isOptimized && (
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 搜索设置项（身份 / 音效 / 激活码 / 接口 / 档位）"
              className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/50"
            />
          )}

          {/* Universal 1-Line Identity & Taste Profile */}
          {matchSetting('身份 品味 底色 profile 职业 角色') && (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div className="mb-1.5 text-xs font-medium text-zinc-200">
                我的身份与品味底色（静默注入）
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={profileInput}
                  onChange={(e) => setProfileInput(e.target.value)}
                  placeholder="例如：独立设计师、追求克制高级审美、反感套话"
                  className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/50"
                />
                <button
                  type="button"
                  onClick={() =>
                    void updateField({ userProfile: profileInput.trim() })
                  }
                  className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-zinc-950 hover:bg-amber-300"
                >
                  保存
                </button>
              </div>
            </div>
          )}

          {/* Sound Toggle */}
          {matchSetting('音效 sound 触感') && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <div>
                <div className="text-xs font-medium">治愈系触感音效</div>
                <div className="text-[10px] text-zinc-400">
                  一键许愿与狂暴模式轻音效
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void updateField({ soundEnabled: !settings.soundEnabled })
                }
                className={`h-5 w-9 rounded-full transition ${
                  settings.soundEnabled ? 'bg-amber-400' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-zinc-950 transition-transform ${
                    settings.soundEnabled ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          )}

          {/* License Key HMAC Activation (Masked + Eye Toggle) */}
          {matchSetting('激活码 license key 会员 pro geek') && (
            <div className="rounded-xl border border-white/10 bg-white/[0.02]">
              <button
                type="button"
                onClick={() => setShowLicense((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium text-zinc-300"
              >
                <span>🔑 License Key 权益激活（HMAC 验签）</span>
                <span className="text-zinc-500">
                  {showLicense ? '收起' : '展开'}
                </span>
              </button>

              {showLicense && (
                <div className="space-y-2 border-t border-white/10 p-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <input
                      type={showLicenseKey ? 'text' : 'password'}
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="粘贴 DLP-PRO-... 或 DLP-GEEK-..."
                      className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 outline-none focus:border-amber-400/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLicenseKey((v) => !v)}
                      className="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[10px] text-zinc-400 hover:text-zinc-100"
                    >
                      {showLicenseKey ? '隐藏' : '查看'}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={activating}
                    onClick={() => void handleManualActivate()}
                    className="w-full rounded-lg bg-amber-400 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-70"
                  >
                    {activating ? '正在验证签名...' : '激活权益'}
                  </button>
                  {licenseStatus && (
                    <p className="text-[11px] text-emerald-300">
                      {licenseStatus}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* L3 ESCAPE HATCH TRIGGER */}
          {isOptimized && (
            <button
              type="button"
              onClick={() => setShowL3((v) => !v)}
              className="px-1 text-[11px] text-zinc-500 transition hover:text-zinc-200"
            >
              {showL3 ? '▾ 收起完整设置（逃生层）' : '▸ 完整设置（原样保留全部旧配置）'}
            </button>
          )}

          {/* L3 ESCAPE HATCH: 100% Legacy Settings Preserved + Instant Rollback Switch */}
          {(showL3 || !isOptimized || Boolean(q)) && (
            <div className="space-y-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.03] p-3">
              {isOptimized && (
                <div className="rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-200">
                  这些项已由上方模式自动管理，手动修改将锁定覆盖。
                </div>
              )}

              {/* Legacy Manual Delulu Level */}
              {matchSetting('默认妄想档位 轻度 克制 100x 狂暴 level') && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-zinc-400">
                    <span>手动锁定妄想档位</span>
                    {(settings.manualLockedKeys || []).includes('level') && (
                      <span className="text-[10px] text-amber-300">已手动锁定</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DELULU_LEVELS.map((tier) => {
                      const active = settings.level === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() =>
                            void updateField(
                              { level: tier.id as DeluluLevel },
                              'level'
                            )
                          }
                          className={`rounded-xl border px-2 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                              : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <div>{tier.emoji}</div>
                          <div className="mt-0.5 text-[11px]">{tier.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Legacy BYOK Custom API */}
              {matchSetting('byok 自定义接口 api key base url 模型') && (
                <div className="rounded-xl border border-white/10 bg-black/30">
                  <button
                    type="button"
                    onClick={() => setShowByok((v) => !v)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-zinc-300"
                  >
                    <span>🔧 极客自定义接口（BYOK · 可选）</span>
                    <span className="text-zinc-500">
                      {showByok ? '收起' : '展开'}
                    </span>
                  </button>

                  {showByok && (
                    <div className="space-y-2 border-t border-white/10 p-3 text-xs">
                      <label className="flex items-center justify-between">
                        <span className="text-zinc-300">启用自定义 LLM 改写</span>
                        <input
                          type="checkbox"
                          checked={settings.byok.enabled}
                          onChange={(e) =>
                            void updateByok({ enabled: e.target.checked })
                          }
                          className="accent-amber-400"
                        />
                      </label>
                      <select
                        value={settings.byok.provider}
                        onChange={(e) => {
                          const provider = e.target
                            .value as ByokConfig['provider'];
                          const preset = PROVIDER_PRESETS[provider];
                          void updateByok({
                            provider,
                            baseUrl: preset.baseUrl,
                            model: preset.defaultModel,
                          });
                        }}
                        className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                      >
                        {Object.entries(PROVIDER_PRESETS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={settings.byok.baseUrl}
                        onChange={(e) =>
                          void updateByok({ baseUrl: e.target.value })
                        }
                        placeholder="https://api.openai.com/v1"
                        className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type={showKey ? 'text' : 'password'}
                          value={settings.byok.apiKey}
                          onChange={(e) =>
                            void updateByok({ apiKey: e.target.value })
                          }
                          placeholder="sk-..."
                          className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((v) => !v)}
                          className="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[10px] text-zinc-400"
                        >
                          {showKey ? '隐藏' : '显示'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={settings.byok.model}
                        onChange={(e) =>
                          void updateByok({ model: e.target.value })
                        }
                        placeholder="deepseek-chat / gpt-4o-mini"
                        className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Instant Rollback Toggle (feature.optimizedUI) */}
              <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-zinc-400">
                <span>启用新版极简三层界面（可随时一键回滚）</span>
                <button
                  type="button"
                  onClick={() =>
                    void updateField({ optimizedUI: !isOptimized })
                  }
                  className="rounded-lg border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-white/10"
                >
                  {isOptimized ? '切回旧版' : '启用新版'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
