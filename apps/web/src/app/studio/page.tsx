'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  LIBRARY_TEMPLATES,
  type LibraryCategory,
  type LibraryTemplate,
} from '@/data/libraryData';
import { TemplateVisualStage } from '@/components/TemplateVisualStage';

type ConcreteCategory = Exclude<LibraryCategory, 'all'>;

interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
}

const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'anthropic/claude-3.5-sonnet',
    models: [
      'anthropic/claude-3.5-sonnet',
      'openai/gpt-4o-mini',
      'google/gemini-2.5-flash',
    ],
  },
  {
    id: 'kimi',
    label: 'Kimi 月之暗面',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k'],
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    models: ['glm-4-flash', 'glm-4-plus'],
  },
  {
    id: 'custom',
    label: '自定义中转',
    baseUrl: '',
    defaultModel: '',
    models: [],
  },
];

const STUDIO_AI_CFG_KEY = 'delulu_studio_ai_cfg_v1';

const CATEGORIES: Array<{ id: ConcreteCategory; label: string }> = [
  { id: 'skill', label: 'Agent Skill' },
  { id: 'design', label: '做设计 / UI' },
  { id: 'writing', label: '写文案 / 爆款' },
  { id: 'code', label: '写代码 / 提速' },
  { id: 'product', label: '做产品 / 方案' },
  { id: 'career', label: '职场 / 简历' },
  { id: 'bot', label: '造专家 Bot' },
];

const QUICK_TOPICS = [
  '小红书美妆带货',
  '跨境电商亚马逊选品',
  '短视频口播钩子',
  '独立开发冷启动',
  '法律合同避坑审查',
  'AI 副业一人公司',
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadPrintableBooklet(templates: LibraryTemplate[]) {
  const year = new Date().getFullYear();
  const catLabel = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));
  const tocRows = templates
    .map(
      (t, i) =>
        `<li><span>${String(i + 1).padStart(2, '0')}. ${escapeHtml(t.title)}</span><span class="badge">${escapeHtml(catLabel[t.category] || t.category)} · ${t.tier === 'pro' ? 'Pro' : 'Free'}</span></li>`
    )
    .join('\n');

  const chapters = templates
    .map(
      (t, i) => `
      <article class="chapter">
        <div class="meta">第 ${String(i + 1).padStart(2, '0')} 式 · ${escapeHtml(catLabel[t.category] || t.category)} · ${t.tier === 'pro' ? 'Pro 典藏' : '免费精选'}</div>
        <h2>${escapeHtml(t.title)}</h2>
        <p class="oneliner">${escapeHtml(t.oneLiner)}</p>
        <div class="prompt-box">${escapeHtml(t.fullPrompt)}</div>
        ${t.trustAnchor ? `<div class="anchor">✦ ${escapeHtml(t.trustAnchor)}</div>` : ''}
      </article>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>DeluluPrompt 许愿典籍 · 印刷典藏版（共 ${templates.length} 式）</title>
<style>
  @page { size: A4; margin: 22mm 18mm; }
  body { font-family: "PingFang SC", "Songti SC", "Noto Serif SC", sans-serif; color: #1c1612; background: #faf5eb; margin: 0; padding: 32px; line-height: 1.7; }
  .cover { max-width: 720px; margin: 0 auto 48px; padding: 56px 40px; border: 2px solid #c73322; background: #fffdf5; text-align: center; page-break-after: always; }
  .cover h1 { font-size: 36px; margin: 16px 0 8px; text-wrap: balance; }
  .cover p { color: #543e2b; font-size: 14px; text-wrap: pretty; }
  .toc { max-width: 720px; margin: 0 auto 48px; background: #fffdf5; padding: 32px; border: 1px solid #d6c3a1; page-break-after: always; }
  .toc h2 { margin-top: 0; border-bottom: 1px solid #e6d5b5; padding-bottom: 8px; }
  .toc ul { list-style: none; padding: 0; margin: 0; }
  .toc li { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #e6d5b5; font-size: 13px; }
  .badge { color: #9a3412; font-size: 11px; }
  .chapter { max-width: 720px; margin: 0 auto 36px; background: #fffdf5; padding: 28px 32px; border: 1px solid #d6c3a1; page-break-inside: avoid; }
  .meta { font-size: 11px; color: #c73322; font-weight: 700; letter-spacing: 0.06em; }
  .chapter h2 { margin: 6px 0 8px; font-size: 22px; text-wrap: balance; }
  .oneliner { font-size: 13px; color: #543e2b; margin: 0 0 14px; text-wrap: pretty; }
  .prompt-box { white-space: pre-wrap; font-size: 12.5px; background: #f8f1df; border-left: 3px solid #c73322; padding: 14px 16px; color: #231811; }
  .anchor { margin-top: 10px; font-size: 11px; color: #73583f; }
  footer { max-width: 720px; margin: 32px auto 0; text-align: center; font-size: 11px; color: #73583f; }
</style>
</head>
<body>
  <section class="cover">
    <div style="color:#c73322;font-weight:700;letter-spacing:0.15em;font-size:12px;">DELULUPROMPT · 许愿典籍</div>
    <h1>别拿人类天花板，限制 AI 上限</h1>
    <p>全库精选 ${templates.length} 式高杠杆许愿式指令 · 复制粘贴即用</p>
    <p style="margin-top:32px;font-size:12px;color:#73583f;">浏览器按 ⌘P / Ctrl+P 即可另存为高清印刷级 PDF</p>
  </section>
  <section class="toc">
    <h2>目录（共 ${templates.length} 式）</h2>
    <ul>${tocRows}</ul>
  </section>
  ${chapters}
  <footer>© ${year} Genzo · DeluluPrompt 妄想提示 · 官网 https://deluluprompt.com</footer>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DeluluPrompt-许愿典籍-${templates.length}式.html`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function StudioPage() {
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState<ConcreteCategory>('writing');
  const [count, setCount] = useState<number>(3);
  const [tier, setTier] = useState<'free' | 'pro'>('pro');

  // Persistent BYOK LLM config for Studio batch generation
  const [showApiCfg, setShowApiCfg] = useState(false);
  const [providerId, setProviderId] = useState('deepseek');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com/v1');
  const [model, setModel] = useState('deepseek-chat');
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STUDIO_AI_CFG_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        providerId?: string;
        apiKey?: string;
        baseUrl?: string;
        model?: string;
      };
      if (parsed.providerId) setProviderId(parsed.providerId);
      if (parsed.apiKey) setApiKey(parsed.apiKey);
      if (parsed.baseUrl) setBaseUrl(parsed.baseUrl);
      if (parsed.model) setModel(parsed.model);
    } catch {
      // ignore
    }
  }, []);

  const handleSelectProvider = (preset: ProviderPreset) => {
    setProviderId(preset.id);
    if (preset.id !== 'custom') {
      setBaseUrl(preset.baseUrl);
      setModel(preset.defaultModel);
    }
    setConnStatus(null);
  };

  const handleSaveAiConfig = (silent = false) => {
    try {
      window.localStorage.setItem(
        STUDIO_AI_CFG_KEY,
        JSON.stringify({
          providerId,
          apiKey: apiKey.trim(),
          baseUrl: baseUrl.trim(),
          model: model.trim(),
        })
      );
      setSavedNotice(true);
      if (!silent) {
        const providerLabel =
          PROVIDER_PRESETS.find((p) => p.id === providerId)?.label || '自定义';
        setConnStatus({
          ok: true,
          text: `✅ 已保存 ${providerLabel} · ${model.trim() || '默认模型'} 配置（仅保存在本机浏览器，刷新不丢失）`,
        });
      }
      window.setTimeout(() => setSavedNotice(false), 2200);
    } catch {
      setConnStatus({ ok: false, text: '保存失败：浏览器禁用了本地存储' });
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      setConnStatus({ ok: false, text: '请先输入 API Key' });
      return;
    }
    setTestingConn(true);
    setConnStatus(null);
    try {
      const res = await fetch('/api/studio/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKey.trim(),
          baseUrl: baseUrl.trim(),
          model: model.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        model?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        handleSaveAiConfig(true);
        setConnStatus({
          ok: true,
          text: `连通成功 · ${data.model}（耗时 ${data.latencyMs}ms，配置已自动保存）`,
        });
      } else {
        setConnStatus({
          ok: false,
          text: data.error || '连接失败，请检查 Key / Base URL / 模型名',
        });
      }
    } catch {
      setConnStatus({ ok: false, text: '网络错误，请稍后重试' });
    } finally {
      setTestingConn(false);
    }
  };

  const activePreset =
    PROVIDER_PRESETS.find((p) => p.id === providerId) ?? PROVIDER_PRESETS[0];
  const isAiConfigured = Boolean(apiKey.trim());

  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [publishedList, setPublishedList] = useState<LibraryTemplate[]>(LIBRARY_TEMPLATES);
  const [showPublishedManager, setShowPublishedManager] = useState(false);
  const [drafts, setDrafts] = useState<LibraryTemplate[]>([]);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of LIBRARY_TEMPLATES) {
      map[t.category] = (map[t.category] || 0) + 1;
    }
    return map;
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          category,
          count,
          tier,
          apiKey: apiKey.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
          model: model.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        templates?: LibraryTemplate[];
        source?: string;
        error?: string;
      };
      if (!res.ok || !data.templates) {
        setStatusMsg({ ok: false, text: data.error || '生成失败，请重试' });
        return;
      }
      setDrafts(data.templates);
      setStatusMsg({
        ok: true,
        text: `已生成 ${data.templates.length} 条草稿（引擎：${data.source === 'llm' ? '云端大模型' : '本地结构化模板，可填 API Key 开启满血 AI 产词'}）。检查无误后点「一键入库上架」。`,
      });
    } catch {
      setStatusMsg({ ok: false, text: '请求失败，请确认本地服务已运行' });
    } finally {
      setGenerating(false);
    }
  };

  const handlePublishAll = async () => {
    if (drafts.length === 0) return;
    setPublishing(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/studio/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templates: drafts }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        addedCount?: number;
        updatedFiles?: string[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.error || '入库失败' });
        return;
      }
      setStatusMsg({
        ok: true,
        text: `🎉 成功入库 ${data.addedCount} 条新典籍！（写入 ${data.updatedFiles?.join(', ')}）现在打开 /library 即可直接看到上架效果。`,
      });
      setDrafts([]);
    } catch {
      setStatusMsg({ ok: false, text: '入库请求失败' });
    } finally {
      setPublishing(false);
    }
  };

  const updateDraft = (id: string, patch: Partial<LibraryTemplate>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleDeletePublished = async (tpl: LibraryTemplate) => {
    setDeletingId(tpl.id);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/studio/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deleteId: tpl.id, category: tpl.category }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.error || '下架失败' });
        return;
      }
      setPublishedList((prev) => prev.filter((item) => item.id !== tpl.id));
      setStatusMsg({ ok: true, text: `已下架并删除「${tpl.title}」` });
    } catch {
      setStatusMsg({ ok: false, text: '下架请求失败' });
    } finally {
      setDeletingId(null);
    }
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <main data-realm="cyber" className="min-h-screen bg-[#09090B] text-zinc-100">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <Link
              href="/library"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回典籍库</span>
            </Link>
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-50">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span>DeluluPrompt 典籍产词工作台</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => downloadPrintableBooklet(LIBRARY_TEMPLATES)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5 text-amber-300" />
              <span>导出印刷级典籍手册（{LIBRARY_TEMPLATES.length} 式）</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 lg:grid-cols-12">
        {/* LEFT: Batch Generator Console */}
        <section className="lg:col-span-5">
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="rounded-3xl border border-white/10 bg-zinc-900/60 p-6"
          >
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-bold text-zinc-50">
                一键批量产词入库
              </h1>
              <button
                type="button"
                onClick={() => setShowApiCfg((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-white/10"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isAiConfigured ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <Settings2 className="h-3.5 w-3.5" />
                <span>
                  {isAiConfigured
                    ? `${activePreset.label} · ${model || '已配置'}`
                    : '配置 AI 模型'}
                </span>
              </button>
            </div>

            {showApiCfg && (
              <div className="mt-4 space-y-3 rounded-2xl border border-white/15 bg-black/50 p-4 text-xs">
                {/* 1-Click Provider Presets */}
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-zinc-400">
                    选择服务商（自动填好地址与默认模型）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PROVIDER_PRESETS.map((p) => {
                      const active = providerId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectProvider(p)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-200 font-semibold'
                              : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* API Key with Eye Toggle */}
                <div>
                  <div className="mb-1 text-[11px] font-medium text-zinc-400">
                    API Key（仅保存在本机浏览器，绝不上传服务器）
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => {
                        setApiKey(e.target.value);
                        setConnStatus(null);
                      }}
                      placeholder="粘贴 sk-... 密钥"
                      className="w-full rounded-xl border border-white/15 bg-zinc-950 py-2 pr-9 pl-3 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
                    />
                    <button
                      type="button"
                      aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 text-zinc-400 hover:text-zinc-100"
                    >
                      {showKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Base URL & Model */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[11px] text-zinc-400">
                      Base URL
                    </div>
                    <input
                      type="text"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://api.deepseek.com/v1"
                      className="w-full rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-zinc-400">模型名</div>
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="deepseek-chat"
                      className="w-full rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
                    />
                  </div>
                </div>

                {/* Quick Model Chips for Selected Provider */}
                {activePreset.models.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-zinc-500">常用模型：</span>
                    {activePreset.models.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModel(m)}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] transition ${
                          model === m
                            ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                            : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}

                {/* Test Connection & Save Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={testingConn}
                      onClick={() => void handleTestConnection()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-zinc-100 transition hover:bg-white/15 disabled:opacity-50"
                    >
                      {testingConn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                      <span>{testingConn ? '测速中...' : '测试连接'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveAiConfig(false)}
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                        savedNotice
                          ? 'bg-emerald-400 text-zinc-950'
                          : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{savedNotice ? '已保存配置 ✓' : '保存配置'}</span>
                    </button>
                  </div>
                </div>

                {connStatus && (
                  <div
                    className={`rounded-xl border px-3 py-2 text-[11px] ${
                      connStatus.ok
                        ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200'
                        : 'border-red-400/35 bg-red-400/10 text-red-200'
                    }`}
                  >
                    {connStatus.text}
                  </div>
                )}
              </div>
            )}

            {/* Topic Input */}
            <div className="mt-5">
              <label className="text-xs font-semibold text-zinc-300">
                1. 输入你要产词的行业 / 场景主题
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="例如：小红书母婴带货、跨境电商选品、职场谈薪"
                className="mt-2 w-full rounded-2xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/60"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_TOPICS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopic(t)}
                    className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-amber-400/40 hover:text-zinc-100"
                  >
                    + {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Picker */}
            <div className="mt-5">
              <label className="text-xs font-semibold text-zinc-300">
                2. 放进哪个典籍分类
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => {
                  const active = category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-200 font-semibold'
                          : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {c.label} ({categoryCounts[c.id] || 0})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Count & Tier */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-zinc-300">
                  3. 批量生成数量
                </label>
                <div className="mt-2 flex gap-1.5">
                  {[1, 3, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                        count === n
                          ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {n} 条
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-300">
                  4. 商业分层
                </label>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTier('free')}
                    className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                      tier === 'free'
                        ? 'border-emerald-400 bg-emerald-400/15 text-emerald-200'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    免费引流
                  </button>
                  <button
                    type="button"
                    onClick={() => setTier('pro')}
                    className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                      tier === 'pro'
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Pro 付费
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={generating || !topic.trim()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-75"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>正在批量生成典籍草稿...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>批量生成 {count} 条典籍草稿</span>
                </>
              )}
            </button>

            {statusMsg && (
              <div
                className={`mt-4 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                  statusMsg.ok
                    ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200'
                    : 'border-red-400/35 bg-red-400/10 text-red-200'
                }`}
              >
                {statusMsg.text}
              </div>
            )}
          </form>
        </section>

        {/* RIGHT: Live Preview & 1-Click Publish */}
        <section className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-200">
              实时成品预览（待上架草稿：{drafts.length} 条）
            </h2>
            {drafts.length > 0 && (
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishAll()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-300 disabled:opacity-50"
              >
                {publishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>一键入库上架到官网</span>
              </button>
            )}
          </div>

          {drafts.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-20 text-center">
              <BookOpen className="h-9 w-9 text-zinc-600" />
              <p className="mt-3 text-sm font-semibold text-zinc-300">
                在左侧输入主题，3 秒批量产出可售卖的典籍卡片
              </p>
              <p className="mt-1 max-w-md text-xs text-zinc-500">
                每条草稿都会自动生成对应的原生视觉预览，你可以在这里微调标题、切换免费/Pro，满意后点「一键入库上架」直接写入官网词库。
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {drafts.map((draft) => (
                <div
                  key={draft.id}
                  className="rounded-2xl border border-white/15 bg-zinc-900/70 p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) =>
                        updateDraft(draft.id, { title: e.target.value })
                      }
                      className="w-full rounded-lg border border-transparent bg-transparent text-base font-bold text-zinc-50 outline-none focus:border-amber-400/40 focus:bg-black/40 focus:px-2"
                    />
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(draft.id, {
                            tier: draft.tier === 'pro' ? 'free' : 'pro',
                          })
                        }
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          draft.tier === 'pro'
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                            : 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300'
                        }`}
                      >
                        {draft.tier === 'pro' ? 'Pro' : '免费'}
                      </button>
                      <button
                        type="button"
                        aria-label="删除草稿"
                        onClick={() => removeDraft(draft.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/20 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-1.5 text-xs text-zinc-400">{draft.oneLiner}</p>

                  {/* Live Native Artifact Card Preview */}
                  <div className="mt-3">
                    <TemplateVisualStage artifact={draft.artifact} />
                  </div>

                  <textarea
                    rows={9}
                    value={draft.fullPrompt}
                    onChange={(e) =>
                      updateDraft(draft.id, { fullPrompt: e.target.value })
                    }
                    className="mt-3 w-full rounded-xl border border-white/10 bg-black/50 p-3 text-xs leading-relaxed text-zinc-200 outline-none focus:border-amber-400/50"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Published Summary & 1-Click Unpublish Manager */}
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  当前已上架全库共{' '}
                  <strong className="text-zinc-100">
                    {publishedList.length}
                  </strong>{' '}
                  条
                </span>
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowPublishedManager((v) => !v)}
                  className="font-semibold text-zinc-200 hover:text-white"
                >
                  {showPublishedManager ? '收起已上架管理 ▴' : '管理 / 下架已上架典籍 ▾'}
                </button>
                <Link
                  href="/library"
                  className="font-semibold text-amber-300 hover:underline"
                >
                  去前台查看 →
                </Link>
              </div>
            </div>

            {showPublishedManager && (
              <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto border-t border-white/10 pt-3">
                {publishedList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="truncate text-xs font-semibold text-zinc-100">
                        {item.title}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-zinc-500">
                        {item.category} · {item.tier}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDeletePublished(item)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{deletingId === item.id ? '下架中...' : '下架'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
