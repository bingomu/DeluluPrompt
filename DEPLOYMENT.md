# DeluluPrompt 现网部署、密钥安全与三端维护手册

> 架构基线：Web（Next.js 15 + OpenNext on **Cloudflare Workers**，`delulu.kitseed.app`） · 浏览器扩展（WXT MV3） · 原生桌面端（macOS Swift/WKWebView + Windows .NET 8/WebView2）

---

## 1. 生产密钥配置（Cloudflare Workers）

**严禁将任何密钥写入 `apps/web/wrangler.jsonc` 或提交到 Git。** 所有敏感配置通过 `wrangler secret put` 注入：

```bash
cd apps/web

# 1. 激活码签发与验签密钥（必填，随机 32+ 字节字符串，与 scripts/generate-keys.mjs 保持一致）
npx wrangler secret put DELULU_LICENSE_SECRET

# 2. 云端 LLM 密钥（可选；未配置或触发预算熔断时无缝降级本地引擎）
npx wrangler secret put DELULU_LLM_API_KEY
npx wrangler secret put DELULU_LLM_BASE_URL   # 例：https://api.deepseek.com/v1
npx wrangler secret put DELULU_LLM_MODEL      # 例：deepseek-chat

# 3. 正式收款配置（开启自动收款时填写；未配置时生产环境自动禁用沙盒免费发码）
npx wrangler secret put CREEM_WEBHOOK_SECRET
npx wrangler secret put CREEM_PRO_MONTHLY_URL
npx wrangler secret put CREEM_PRO_ANNUAL_URL
npx wrangler secret put CREEM_GEEK_URL
npx wrangler secret put DELULU_CN_PRO_MONTHLY_URL
npx wrangler secret put DELULU_CN_PRO_ANNUAL_URL
npx wrangler secret put DELULU_CN_GEEK_URL
```

---

## 2. 生产持久化与安全升级清单

1. **边缘配额与设备表持久化**：当前 `apps/web/src/lib/billingRuntime.ts` 与 `rateLimit.ts` 使用 Isolate 内存存储，单节点内可防刷；若全面放量云端免费额度或正式收款，建议绑定 **Cloudflare KV / D1 / Durable Objects** 替代内存 `Map`。
2. **离线激活码升级建议**：当前客户端离线验签使用对称 HMAC-SHA256；正式商业放量前建议升级为 **Ed25519 非对称签名**（私钥仅存服务端/发码机，客户端仅嵌公钥）。

---

## 3. 健康监控与日常维护 SOP

- **存活探针**：`GET https://delulu.kitseed.app/api/health`（配置 UptimeRobot / BetterStack 每 60s 巡检，校验 `200` 且 `ok === true`）。
- **桌面端更新接口**：`GET https://delulu.kitseed.app/api/desktop/update?current=2.3.4&platform=mac|win`（自动读取 GitHub Releases 最新版本并按平台返回 `.dmg` / `.exe` / `.zip`）。
- **每周扩展站点巡检**：检查 `apps/extension/lib/adapters.ts` 在 ChatGPT / Claude / Gemini / DeepSeek / Kimi / 豆包页面的输入框与发送按钮选择器是否受上游改版影响。

---

## 4. 三端发版与一键回滚 SOP

### 发版流程
1. 同步版本号：`apps/desktop/package.json`、`apps/desktop/native-mac/DeluluNative.swift`、`apps/desktop/native-win/Program.cs`、`apps/desktop/native-win/DeluluPrompt.csproj`、`apps/extension/package.json`、`apps/extension/wxt.config.ts`。
2. 本地跑全量门禁：`pnpm build:core && pnpm verify:all && pnpm test && pnpm typecheck`。
3. 打 Tag 并推送：`git tag v2.x.x && git push origin v2.x.x` → GitHub Actions 自动构建 macOS DMG + Windows ZIP/EXE + Extension ZIP 并发布 GitHub Release。
4. Web 部署：`cd apps/web && npx opennextjs-cloudflare build && npx wrangler deploy`。

### 一键回滚
- **Cloudflare Workers**：`cd apps/web && npx wrangler rollback`（秒级回退到上一个健康版本）。
- **桌面端与扩展**：若云端接口异常，客户端与扩展均内置零失败降级链路，自动回落本地规则引擎或 BYOK 直连，保障用户不中断。
