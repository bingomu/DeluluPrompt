# DeluluPrompt 妄想提示

> *“你的提示词，就该带点妄想症。”* (`Your prompts should feel a little delusional.`)

面向普通用户与 AI 新手的零门槛浏览器插件 + 极致聚焦的 3 屏互动官网。把随手敲下的“差不多能用”大白话，一键升级为带有**激进量化目标、不可逾越底线、实证验收标准与专家级术语**的顶级妄想式提示词。

## Monorepo 结构

- `packages/core` (`@deluluprompt/core`)：共享核心引擎（三档妄想度、6 大场景胶囊、3 个作弊码微开关、专家黑话灵感库、模糊提问智能嗅探器、本地结构化 Diff 改写引擎、LLM 系统提示词构建器、Web Audio 触感音效合成、Canvas 战报海报渲染器）。
- `apps/extension` (`@deluluprompt/extension`)：基于 **WXT + React 18 + Tailwind CSS + Framer Motion + Shadow DOM** 的 Manifest V3 浏览器插件，适配 ChatGPT / Claude / Gemini / DeepSeek / Kimi / 豆包。
- `apps/web` (`@deluluprompt/web`)：基于 **Next.js App Router + Tailwind CSS + Framer Motion** 的极致聚焦 3 屏官网，内置首屏聚光灯游乐场、3-Tab 单画框实测对比与 `/api/delulu` Edge 代理路由。

## 快速开始

```bash
pnpm install
pnpm test
pnpm build

# 本地启动官网（固定使用非冲突端口 4817，访问 http://localhost:4817）
pnpm dev:web

# 本地开发浏览器插件（Chrome MV3）
pnpm dev:ext
```

## 浏览器加载插件

执行 `pnpm build:ext` 后，在 Chrome / Edge / Arc 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择 `apps/extension/.output/chrome-mv3` 即可开箱使用（免 API Key，亦可在插件弹窗设置页折叠面板配置 BYOK）。
