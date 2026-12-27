# DeluluPrompt v0.3.0 上线部署、商业替换与回滚手册

## 1. 生产上线替换清单（外部依赖明确标示）

当前仓库内置完整 Sandbox/Mock 模式，以下 4 项为**外部商户与平台审核依赖**，正式收款前逐项替换即可，**零代码改动**：

| 序号 | 外部依赖 | 替换位置 | 影响范围 |
| --- | --- | --- | --- |
| 1 | **MoR 商户审核与商品链接**（Lemon Squeezy / Paddle） | 环境变量 `LEMON_SQUEEZY_PRO_MONTHLY_URL` / `PRO_ANNUAL_URL` / `GEEK_URL` | 未配置时自动走 Sandbox 沙盒签发；配置后立即拉起真实收银台 |
| 2 | **Webhook 签名密钥与回调地址** | 环境变量 `LEMON_SQUEEZY_WEBHOOK_SECRET`，并在 MoR 后台将 Webhook 指向 `https://你的域名/api/billing/webhook` | 保证真实订单 `order_created` 幂等签发 License Key |
| 3 | **正式云端 LLM 密钥与 Fair Use 大小模型** | 环境变量 `DELULU_LLM_API_KEY`、`DELULU_LLM_MODEL`（主模型）、`DELULU_LLM_MINI_MODEL`（超 300 次降级小模型） | 未配置时毫秒级自动降级本地智能引擎，绝不报错白屏 |
| 4 | **Chrome Web Store 商店上架审核** | 上传 `pnpm --filter @deluluprompt/extension zip` 产物，隐私政策填 `https://你的域名/privacy` | 公开商店一键安装 |

## 2. 生产持久化存储升级建议（高并发多实例）

当前 `apps/web/src/lib/billingRuntime.ts` 默认使用进程内存储（适合单实例验证与快速上线）；在 Vercel 多区域 Edge 放量后，仅需将 `createMonetizationEngine` 的 `Map` 读写替换为 **Upstash Redis / Vercel KV** 即可实现跨实例强一致配额与设备表。

## 3. 健康监控与告警（Observability）

- **存活探针**：`GET /api/health`（配置 UptimeRobot / BetterStack 每 60s 巡检，非 `200` 或 `ok !== true` 立即触发告警）
- **商业漏斗看板**：`GET /api/telemetry`（实时返回 `visit` → `first_rewrite` → `rewrite_completed` → `paywall_hit` → `checkout_start` → `payment_success` → `license_activated` → `retention_ping`）

## 4. 一键回滚 SOP

- **官网与 API（Vercel）**：在 Vercel Deployments 选中上一个健康版本点击 **Instant Rollback**（`< 10s` 生效）。
- **浏览器插件**：若云端代理异常，插件内置零失败降级链路会自动切回本地引擎，保障用户 `0` 中断；必要时在 Chrome Web Store 控制台回退至 `v0.2.0` 包。
