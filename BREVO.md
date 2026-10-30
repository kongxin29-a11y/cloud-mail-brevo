# Cloud Mail v3.4.0 · Brevo edition

基于 [maillab/cloud-mail v3.4.0](https://github.com/maillab/cloud-mail/releases/tag/v3.4.0)，基础提交 `c0009ddae326197e22c44986b6537ca7d97e803a`。保留上游 MIT 许可证。

## 配置发信

1. 按上游部署文档配置 Cloudflare Workers、D1、KV 和邮件接收路由。
2. 在 Brevo 中验证发件域名/发件人，按 Brevo 提供的记录配置 DNS。
3. 在 Brevo 获取 **API Key**，不是 SMTP 密码。
4. 登录 Cloud Mail 管理员后台 → 系统设置 → 发信设置 → **Brevo API Key**，选择域名并保存令牌。
5. 先发送一封测试邮件，并在 Brevo 的事务邮件日志中核对投递结果。

同一 Brevo API Key 可用于其账号下已经验证的多个发件域名，需在后台为每个域名分别添加。配置了 Brevo Key 的域名优先使用 Brevo；没有配置 Key 时保留上游可选的 Cloudflare Email 服务。站内邮件仍本地投递。

原有 `resend_tokens`、`resend_email_id` 数据库列和内部 API 字段为兼容旧数据而保留，实际发送已经改为 Brevo HTTP API。旧 Resend Key 不能继续使用；已填入的 Brevo Key 可继续使用，无需迁移数据库列。

## 独立部署

新仓库默认使用 Worker 名称 `cloud-mail-brevo`。在 GitHub Actions 的仓库 Secrets/Variables 中按原部署工作流配置 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`D1_DATABASE_ID`、`KV_NAMESPACE_ID`、`DOMAIN`（JSON 数组字符串）、`ADMIN`、`JWT_SECRET` 和可选 `CUSTOM_DOMAIN`、`R2_BUCKET_NAME`，然后运行 Deploy 工作流。

独立试用建议使用新的 D1、KV 和 Worker 名称；若升级已有部署，先备份数据，并确保前后端一起更新。仅创建本仓库不会改动现有线上服务。Brevo API Key 在应用后台保存，不写入源码。

## 发送状态回调（可选）

不配置回调时，API 接受的邮件显示“已发送”，不会假定已送达。

1. 在 Cloudflare Worker 的机密中设置随机值 `BREVO_WEBHOOK_SECRET`。
2. 在 Brevo 事务邮件 Webhook 中配置 `https://你的邮箱站点/webhooks`。
3. 配置 Token/自定义请求头认证：请求头名 **`X-Brevo-Token`**，值与 Worker 机密一致。
4. 订阅 delivered、hardBounce、softBounce、blocked、spam、invalid、deferred 等投递事件。

回调未设置机密或令牌不匹配时返回 401；未知事件、未知邮件正常忽略。打开/点击事件不会重置投递状态。群发共享一条邮件记录，状态沿用上游的邮件级汇总方式；需要逐收件人状态时使用“分开发送”。

## 功能与限制

- 普通发送每次最多 99 个收件人；分开发送逐个调用 API，支持附件，并保留失败前已成功的记录。
- HTTP 拒绝、配额不足和限流会显示 Brevo 返回的错误，不会自动重发。网络超时结果不明确时，先检查 Brevo 日志再重试。
- 正文图片复用站点公开的 `/oss/attachments/...` 地址。站点需能从公网 HTTPS 访问；收件客户端可能需要允许加载远程图片。图片在发信前上传，失败的发信可能留下没有邮件记录关联的图片对象。
- Brevo API 不保证支持标准 `In-Reply-To` / `References` 头。站内回复关联保留，外部邮箱的会话合并不保证；`Reply-To` 指向实际发件地址。
- 真实投递取决于 Brevo 账号状态、域名验证及额度。自动测试使用模拟 API，不发送真实邮件。

## 本地验证

```sh
pnpm --dir mail-worker install
pnpm --dir mail-vue install
pnpm --dir mail-worker test:brevo
pnpm --dir mail-worker test:brevo:integration
pnpm --dir mail-vue build
cd mail-worker
pnpm exec wrangler deploy --dry-run --outdir ../build-check
```

注意：上游 `pnpm test` 脚本会部署测试 Worker，不是单元测试。本版本使用 `test:brevo`。

推送只运行 Check 工作流。部署工作流需手动运行，避免未配置新仓库时误触发部署。

接口依据：[Brevo 发信 API](https://developers.brevo.com/reference/send-transac-email)、[事务邮件回调](https://developers.brevo.com/docs/transactional-webhooks)、[回调认证](https://developers.brevo.com/docs/secured-webhooks)。
