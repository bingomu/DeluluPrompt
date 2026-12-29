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
  saveSettings,
  type ExtensionSettings,
} from '../../lib/storage';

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

export const App: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showByok, setShowByok] = useState(false);
  const [showLicense, setShowLicense] = useState(false);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatus, setLicenseStatus] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [showLicenseKey, setShowLicenseKey] = useState(false);
  const [activating, setActivating] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    void loadSettings().then((s) => {
      setSettings(s);
      setLicenseInput(s.license.key);
    });
  }, []);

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
        ) || 'http://localhost:4817';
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

  const updateField = async (patch: Partial<ExtensionSettings>) => {
    const next = await saveSettings(patch);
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

  return (
    <div className="w-[340px] bg-[#09090B] p-4 text-zinc-100">
      {/* Header & Achievement Rank */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight">
            <span>DeluluPrompt 妄想提示</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
              v0.8.3
            </span>
          </div>
          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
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
          次敷衍 · 当前段位：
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
      </div>

      {/* Default Delulu Level */}
      <div className="mt-3.5">
        <div className="mb-1.5 text-[11px] font-medium text-zinc-400">
          默认妄想档位
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {DELULU_LEVELS.map((tier) => {
            const active = settings.level === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => void updateField({ level: tier.id as DeluluLevel })}
                className={`rounded-xl border px-2 py-2 text-xs font-medium transition ${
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

      {/* Sound toggle */}
      <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
        <div>
          <div className="text-xs font-medium">治愈系触感音效</div>
          <div className="text-[10px] text-zinc-400">
            一键许愿与 xQc 狂暴模式轻音效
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

      {/* Collapsible License Key Activation */}
      <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02]">
        <button
          type="button"
          onClick={() => setShowLicense((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium text-zinc-300"
        >
          <span>🔑 License Key 权益激活（免登录 · 3 台设备）</span>
          <span className="text-zinc-500">{showLicense ? '收起' : '展开'}</span>
        </button>

        {showLicense && (
          <div className="space-y-2 border-t border-white/10 p-3 text-xs">
            <input
              type="text"
              value={licenseInput}
              onChange={(e) => setLicenseInput(e.target.value)}
              placeholder="粘贴 DLP-PRO-... 或 DLP-GEEK-..."
              className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 outline-none focus:border-amber-400/50"
            />
            <button
              type="button"
              onClick={() => void handleManualActivate()}
              className="w-full rounded-lg bg-amber-400 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-300"
            >
              激活权益
            </button>
            {licenseStatus && (
              <p className="text-[11px] text-emerald-300">{licenseStatus}</p>
            )}
          </div>
        )}
      </div>

      {/* Collapsible BYOK Settings (Zero clutter for beginners) */}
      <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02]">
        <button
          type="button"
          onClick={() => setShowByok((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium text-zinc-300"
        >
          <span>🔧 极客自定义接口（BYOK · 可选）</span>
          <span className="text-zinc-500">{showByok ? '收起' : '展开'}</span>
        </button>

        {showByok && (
          <div className="space-y-2.5 border-t border-white/10 p-3 text-xs">
            <label className="flex items-center justify-between">
              <span className="text-zinc-300">启用自定义 LLM 改写</span>
              <input
                type="checkbox"
                checked={settings.byok.enabled}
                onChange={(e) => void updateByok({ enabled: e.target.checked })}
                className="accent-amber-400"
              />
            </label>

            <div>
              <div className="mb-1 text-[10px] text-zinc-400">服务商</div>
              <select
                value={settings.byok.provider}
                onChange={(e) => {
                  const provider = e.target.value as ByokConfig['provider'];
                  const preset = PROVIDER_PRESETS[provider];
                  void updateByok({
                    provider,
                    baseUrl: preset.baseUrl,
                    model: preset.defaultModel,
                  });
                }}
                className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
              >
                {Object.entries(PROVIDER_PRESETS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 text-[10px] text-zinc-400">Base URL</div>
              <input
                type="text"
                value={settings.byok.baseUrl}
                onChange={(e) => void updateByok({ baseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
                className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[10px] text-zinc-400">
                <span>API Key（仅存本机 chrome.storage.local）</span>
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="text-amber-300"
                >
                  {showKey ? '隐藏' : '显示'}
                </button>
              </div>
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.byok.apiKey}
                onChange={(e) => void updateByok({ apiKey: e.target.value })}
                placeholder="sk-..."
                className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
              />
            </div>

            <div>
              <div className="mb-1 text-[10px] text-zinc-400">模型名称</div>
              <input
                type="text"
                value={settings.byok.model}
                onChange={(e) => void updateByok({ model: e.target.value })}
                placeholder="gpt-4o-mini / deepseek-chat"
                className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400/50"
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer status */}
      <div className="mt-3 flex items-center justify-between text-[10px] text-zinc-500">
        <span>支持 ChatGPT · Claude · Gemini · DeepSeek · Kimi · 豆包</span>
        {savedNotice && <span className="text-emerald-400">已保存</span>}
      </div>
    </div>
  );
};
