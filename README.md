# 资本观察 · Capital Observe

个人资产配置与 FIRE 进度仪表盘。按日期记录资产快照，查看资产变化、配置预算、交易记录、主动账户历史和静态生活储备。

## 目录

- [asset-dashboard](asset-dashboard/) 是界面、计算、导入和本地服务的主工程，使用 React、TypeScript、Vite 和 SQLite。
- [asset-dashboard-site](asset-dashboard-site/) 提供 Sites 部署入口、身份验证、Cloudflare Workers、D1 和 MCP。保留两个目录的相邻位置，便于同步共享模块。

## 本地运行

使用 Node.js 24，在仓库根目录执行以下命令。

```sh
cd asset-dashboard
npm ci
npm test
npm run build
npm start
```

浏览器打开 [本地仪表盘](http://127.0.0.1:4317)。macOS 本地截图识别需要安装 Xcode Command Line Tools 并执行 `npm run ocr:build`。也可手工录入或导入 CSV。

## 部署与数据

该仓库保存源码快照。归档不含个人资产记录、原始截图、数据库、备份、环境变量或生产站点标识。测试金额及部分规划常量使用示例值。恢复部署需要单独配置 Sites 项目标识、D1 和所有者身份，并保持站点仅所有者可访问。线上资产需单独备份。

修改共享界面后，在 `asset-dashboard` 中运行 `node scripts/sync-deployment.mjs`。部署工程的构建脚本也会自动同步。详情见 [UI 规范](asset-dashboard/UI_SPEC.md) 和 [部署说明](asset-dashboard-site/README.md)。
