# 资本观察 · 部署工程

部署时请在 .openai/hosting.json 填入自己的站点标识，并配置仅所有者访问。

## 单一产品来源

`../asset-dashboard` 是界面、计算、导入解析、校验及视觉规范的唯一维护来源。`node ../asset-dashboard/scripts/sync-deployment.mjs` 将这些文件与字体、生成素材同步到本工程的 `shared/` 和 `public/`。本工程 dev/build 会自动执行同步（独立云端构建使用仓库中已同步的文件）。不要直接修改 `shared/`，不再维护简化的只读看板。

本目录只保留 Cloudflare Workers 的身份验证、D1 持久化与 MCP 适配。资产数据不嵌入源码或静态资源。发布沿用 `.openai/hosting.json` 的 Site 身份和私有访问设置。

## 数据与功能

总览、资产记录、配置与预算、配置执行、主动账户、FIRE 进度、设置与备份共用完整界面。云端支持手动录入、表格 / CSV 导入、编辑删除、现金流、预留、参数版本、JSON 备份恢复及 CSV 导出。每次写入检查 `If-Match` 修订号，在 D1 同一事务中保留旧版本并比较更新；冲突返回 409，刷新后再操作。

云端是部署后的日常工作入口。原本地 SQLite 数据作为已有备份保留；两端不是自动双向同步的数据库。不要从旧本地备份覆盖云端后续修改，确需恢复时使用设置中的明确恢复操作。旧 `/api/sync` 仍保留版本检查以兼容既有导入。

在线版支持截图粘贴（⌘V / Ctrl+V）、拖入、选择 PNG / JPEG，以及表格、CSV、手动填写。截图通过浏览器内 Tesseract.js 6 + WASM 中英文识别，模型随本站部署，按需加载并缓存。原图不上传，只保留到核对窗口关闭；识别失败仍可对照原图手填。云端 JSON 备份包含结构化记录和参数，不含截图。

网站由 Sites 私有访问控制保护，应用层核对 `OWNER_EMAIL`；MCP 同样核对，只提供只读 `read_capital`。不要将站点改为公开。`OWNER_EMAIL` 通过 Sites 环境变量配置，不写源码。初始化接口已永久关闭。

UI 规范见 [UI_SPEC.md](UI_SPEC.md)。

## 配置执行

四资产基金/黄金产品账本独立于资本快照；所有者验证、审计、版本计划、日历覆盖、幂等写入和快照对账见 [实施与操作说明](docs/CONFIG_EXECUTION.md)。

`npm test` 运行 21 项独立执行验收；`npm run test:smoke` 仅针对隔离的本机 Worker/D1。原日报任务接入状态与交接规则见 [日报联动](docs/DAILY_EXECUTION_HANDOFF.md)。迁移 `0001_unusual_marvex.sql` 仅新增表，回滚代码时保留新增表及数据。
