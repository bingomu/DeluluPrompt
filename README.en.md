<div align="center">

# ✨ DeluluPrompt

**Stop getting lazy AI answers. Turn plain thoughts into Top-0.1% prompts that push any LLM to its true ceiling.**

[中文](README.md) · [English](README.en.md) · [Website `delulu.kitseed.app`](https://delulu.kitseed.app) · [Download v2.3.4](https://github.com/bingomu/DeluluPrompt/releases/latest)

[![macOS Native](https://img.shields.io/badge/macOS-783KB_Native_Swift-09090B?logo=apple&logoColor=white)](https://github.com/bingomu/DeluluPrompt/releases/latest)
[![Windows Native](https://img.shields.io/badge/Windows-716KB_WebView2-09090B?logo=windows&logoColor=white)](https://github.com/bingomu/DeluluPrompt/releases/latest)
[![Chrome & Edge](https://img.shields.io/badge/Extension-v1.1.0_MV3-fbbf24?logo=googlechrome&logoColor=black)](https://github.com/bingomu/DeluluPrompt/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399.svg)](LICENSE)

</div>

---

## Why DeluluPrompt?

Most AI models (DeepSeek, ChatGPT, Claude, Gemini) are far smarter than their default replies — vague one-line prompts only trigger ~30% of their capability.

**DeluluPrompt** sits quietly on top of your workflow and compiles your plain-language request into an expert-grade prompt with:
- **Premise Challenge**: Exposes hidden assumptions before the AI starts executing;
- **Blind-Spot Radar**: Discovers non-obvious domain dimensions and locks scope boundaries;
- **Quantified Acceptance Criteria**: Eliminates boilerplate and half-finished outputs on the first turn.

Works across writing, design, product strategy, SEO/GEO, code, career, and Agent Skill authoring.

## Products Included

- **macOS Native App (`v2.3.4` · `783 KB` `.dmg`)**: Pure Swift + AppKit + WKWebView floating notch, global `⌥⇧Space`, 1-click paste back into any app.
- **Windows Native App (`v2.3.4` · `716 KB` `.zip`)**: Pure .NET 8 + WebView2, global `Alt+Shift+Space`, 1-click paste back with zero accessibility popups.
- **Chrome / Edge Extension (`v1.1.0` · MV3)**: Live slop-risk meter, AI slop-reply detector, and **on-demand local Page Intent & Semantic Context sensing** with built-in PII redaction.
- **Web Sanctuary & Prompt Vault (`v2.4.0` · Next.js 15)**: 4 interactive sanctuary themes + 21 curated prompt templates + ephemeral stash pouch.

## Quick Start

1. Download the latest package from [**GitHub Releases**](https://github.com/bingomu/DeluluPrompt/releases/latest).
2. Press `⌥⇧Space` (macOS) or `Alt+Shift+Space` (Windows) to summon the floating panel.
3. Open **Settings ⚙️** and connect your own API key (DeepSeek, OpenAI, Kimi, Gemini, or any OpenAI-compatible endpoint).

## Local Development

```bash
pnpm install
pnpm build:core
pnpm dev:web       # Web app on http://localhost:4817
pnpm build:ext     # Chrome/Edge MV3 extension
pnpm verify:all    # Cross-client contract + WCAG contrast + typecheck gates
```

## License

[MIT](LICENSE)
