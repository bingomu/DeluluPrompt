<div align="center">

# ✨ DeluluPrompt 妄想提示

**不换模型，把你随口一句大白话，一键编译成逼出 AI 100% 极致上限的顶级提示词。**

[中文](README.md) · [English](README.en.md) · [在线官网 `delulu.kitseed.app`](https://delulu.kitseed.app) · [下载最新版 v2.3.4](https://github.com/bingomu/DeluluPrompt/releases/latest)

[![macOS Native](https://img.shields.io/badge/macOS-783KB_Native_Swift-09090B?logo=apple&logoColor=white)](https://github.com/bingomu/DeluluPrompt/releases/latest)
[![Windows Native](https://img.shields.io/badge/Windows-716KB_WebView2-09090B?logo=windows&logoColor=white)](https://github.com/bingomu/DeluluPrompt/releases/latest)
[![Chrome & Edge](https://img.shields.io/badge/Extension-v1.1.0_MV3-fbbf24?logo=googlechrome&logoColor=black)](https://github.com/bingomu/DeluluPrompt/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](LICENSE)

</div>

---

## 这是什么？解决什么痛点？

平时跟 DeepSeek、ChatGPT、Claude、豆包对话时，随口打一句模糊的大白话，AI 往往只用 **30% 的力气敷衍你**——给一堆“正确但没用”的模板套话和半成品。

**DeluluPrompt** 让你依然只管说人话，自动替你完成：
1. **质疑原始前提**：先戳破需求里的隐含局限，避免在错误方向上白忙活；
2. **盲区雷达深挖**：动态挖出你没想到的专业维度，精准锁定范围（聚焦什么、排除什么）；
3. **100× 顶级指令编译**：直接输出带「冲突路线 + 边界补齐 + 自残式证伪 + 可量化验收」的完整提示词，一键写回你正在用的聊天输入框，让同一个 AI 第一轮就交出高一个维度的成品。

> 全领域通用：写作、设计、产品转化、SEO/GEO、职场汇报、代码架构、Agent Skill 制作均可直接使用。

---

## 三端协同形态

| 形态 | 版本与体积 | 核心体验与差异化能力 |
|---|---|---|
| **macOS 原生桌面端** | `v2.3.4` · **783 KB `.dmg`** | 纯 Swift + AppKit + WKWebView（从 108 MB Electron 减重 140×）；顶部悬浮刘海 + 全局 `⌥⇧Space` 呼出 + 一键自动写回任意软件输入框 |
| **Windows 原生桌面端** | `v2.3.4` · **716 KB `.zip`** | 纯 .NET 8 + 系统 WebView2；全局 `Alt+Shift+Space` 呼出 + 自动切回原窗口 `Ctrl+V`（无需辅助功能弹窗） |
| **浏览器插件（Chrome / Edge）** | `v1.1.0` · **MV3 扩展** | 支持 ChatGPT / DeepSeek / Claude / Gemini / Kimi / 豆包；**网页意图探测 + 语义骨架感知**（本地自动脱敏、跨标签页按需引用、实时敷衍风险条、抓到 AI 敷衍一键重写） |
| **Web 许愿圣境与典籍库** | `v2.4.0` · Next.js 15 | 4 套视觉圣境皮肤（赛博 / 西方星象 / 东方灵境 / 祈福许愿树）+ 21 条开箱即用成品典籍库 + 私密文件袋暂存 |

<p align="center">
  <img src="apps/web/public/realms/cyber.jpg" width="32%" alt="赛博圣境视觉封面" />
  <img src="apps/web/public/realms/talisman.jpg" width="32%" alt="东方灵境视觉封面" />
  <img src="apps/web/public/realms/wishwall.jpg" width="32%" alt="祈福许愿树视觉封面" />
</p>

---

## 3 分钟快速开始（推荐路径）

### 方式一：直接下载桌面端（最快上手）

1. 前往 [**Releases 最新版**](https://github.com/bingomu/DeluluPrompt/releases/latest) 下载对应安装包：
   - **macOS (Apple Silicon)**：`DeluluPrompt-2.3.4-arm64-native.dmg`（拖进 `Applications` 打开；首次若提示无法验证开发者，在「系统设置 → 隐私与安全性」底部点一次「仍要打开」即可）
   - **Windows 10 / 11 (x64)**：`DeluluPrompt-2.3.4-win-x64-portable.zip`（解压双击 `DeluluPrompt.exe`）
2. 打开后按快捷键呼出：macOS `⌥⇧Space` / Windows `Alt+Shift+Space`。
3. 点击右上角 **⚙️ 设置**：
   - 推荐接入 **DeepSeek API Key**（[前往充值 ¥10 够用大半年](https://platform.deepseek.com/top_up) · [创建 API Key](https://platform.deepseek.com/api_keys)），点「保存并测试连接」看到绿色成功提示即完成；
   - 如需解锁全套 Pro 皮肤、典籍全库与完整能力，可在设置页粘贴专属激活码（支持离线 HMAC-SHA256 秒激活）。

### 方式二：安装浏览器插件（Chrome / Edge）

1. 在 Releases 下载 `DeluluPrompt-Extension-v1.1.0.zip` 并解压。
2. 打开 `chrome://extensions`（或 `edge://extensions`），开启右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择解压后的文件夹；打开 DeepSeek / ChatGPT / Claude 等页面按 `⌘K`（或 `Ctrl+K`）即可唤出。

---

## 源码本地开发与门禁校验

本仓库为 `pnpm + Turborepo` Monorepo：

```text
DeluluPrompt/
├── packages/core/        # 核心许愿引擎、敷衍风险计、AI 敷衍检测、HMAC 激活码验签
├── apps/web/             # Next.js 15 官网、4 套许愿圣境、典籍库与本地 Studio
├── apps/desktop/         # 统一 React 前端 + native-mac (Swift) + native-win (.NET WebView2)
├── apps/extension/       # WXT Chrome/Edge MV3 扩展 + 网页意图感知引擎
├── contract/schema.json  # 桌面端 × 插件 × Web API 跨端契约 v2
└── scripts/              # 契约门禁、WCAG 对比度审计、文案锁、批量激活码生成
```

```bash
# 安装依赖并构建核心包
pnpm install
pnpm build:core

# 启动官网开发服务 (http://localhost:4817)
pnpm dev:web

# 构建浏览器插件
pnpm build:ext

# 运行全仓质量门禁（跨端契约 + 文案锁 + 典籍校验 + 36 项 WCAG 对比度 + TypeScript）
pnpm verify:all
```

---

## 当前限制与说明（诚实边界）

- **macOS 签名**：当前免费内测版为本地临时签名（未过 Apple Developer ID 公证），首次打开需在「系统设置 → 隐私与安全性」点一次「仍要打开」；首次使用「写入原输入框」需勾选一次辅助功能权限。
- **Windows 运行时**：`716 KB` 便携版依赖系统自带 WebView2 及 `.NET 8 Desktop Runtime`（缺失时 Windows 会自动弹窗提供微软官方一键下载）。
- **AI 调用成本**：客户端与插件默认推荐 **BYOK（自带 DeepSeek / OpenAI / Kimi / Gemini Key）**，请求直连你的模型服务商，不经过第三方中转；未填 Key 时会自动降级为内置本地规则引擎。
- **数据隐私**：浏览器插件的「网页意图感知」默认 100% 本地抽取、内置金融/邮箱/登录/支付敏感页黑名单，并在发送前自动正则脱敏 API Key、邮箱、手机号、证件号与银行卡号。

---

## 申请内测激活码 & 反馈

本期开放首批内测体验（不走自动在线扣费，作者 1v1 发码并协助配置）：
- 在 [GitHub Issues](https://github.com/bingomu/DeluluPrompt/issues) 提交你的使用反馈或申请内测激活码；
- 如果这个项目帮你让 AI 吐出了更好的成品，欢迎点一颗 **Star ⭐** 支持持续迭代！

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
