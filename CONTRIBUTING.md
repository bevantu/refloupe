# 参与贡献 (Contributing to Refloupe)

欢迎任何对设计、审美教学、Chrome 扩展或 AI 工程感兴趣的朋友一起完善 **Refloupe**！无论你是设计师、前端工程师，还是只是在使用中遇到了不顺手的地方，都非常欢迎提 Issue 或 PR。

## 环境要求

- **Node.js**：`>= 22.18`
- **包管理器**：`npm`（项目根目录使用 `package-lock.json`）
- **浏览器测试**：Chromium（通过 `npx playwright install chromium` 安装）
- 调试本机分析助手可用 **Windows 或 macOS**。录制裁剪测试 `npm run test:clip` 需要 FFmpeg 与 VP9 编码器。

## 本地开发与验证

```sh
npm ci
npm run build
npx playwright install chromium
npm run verify
```

`npm run verify` 会依次执行：
1. `npm run check`：TypeScript 静态类型检查（`tsc --noEmit`）
2. `npm test`：单元测试（`node --test tests/*.test.mjs`）
3. `npm run build`：使用 `esbuild` 构建 `extension/` 目录
4. `npm run test:browser`：在隔离 Chromium 实例中运行端到端测试（收藏、弹窗框选、断线重试、多模型设置、导入导出等）

提交前请运行代码格式化：

```sh
npm run format
```

额外专项检查（按需运行）：
- `npm run test:clip`：视频抽帧测试（需本机安装 FFmpeg）
- `npm run release`：同时生成 Windows 和 macOS 两份安装包，解压逐文件校验 SHA-256
- `npm run test:bundle`：按当前系统解压安装包并运行浏览器测试。传入 `-- --no-clip` 可跳过 FFmpeg 测试，`-- --native` 额外联调本机 Codex。Windows 测试使用临时的独立助手名称和目录。

## 代码结构概览

- `src/content/`：注入 5 大设计网站的悬浮收藏按钮（Shadow DOM 隔离）
- `src/popup/`：浏览器工具栏弹窗（框选收藏、整屏收藏、打开灵感库）
- `src/worker/`：Service Worker（后台截图、图片抓取、右键菜单、快捷键）
- `src/library/`：灵感库主界面（瀑布流/网格、设计拆解、原图量测、词汇抽卡、对照验收、大模型设置）
- `src/shared/`：数据模型、IndexedDB、取色与圆角量测、归档备份、词库聚合
- `bridge/`：Windows 和 macOS 的本机分析助手（浏览器连接、Codex 订阅、官方与自定义 API、Windows DPAPI 和 Mac 钥匙串）
- `public/manifest.json`：MV3 清单与固定扩展 ID 的 RSA **公钥**（配合 `bridge/identity.mjs`）

## Fork 与上架说明

- `public/manifest.json` 中的 `"key"` 字段是 RSA 公钥（并非私钥），用于固定未打包加载时的 Extension ID，以便与 `bridge/identity.mjs` 中的 `EXTENSION_ID` 匹配。
- 如果你 Fork 本项目并准备提交到 Chrome Web Store，请先移除 `public/manifest.json` 里的 `"key"`，并将商店分配的扩展 ID 更新到 `bridge/identity.mjs`。

## 特别欢迎的贡献方向

1. **设计洞察与提示词打磨**：优化 `bridge/contract.mjs` 的教学拆解结构、Prompt 质量、词汇分层与对照验收准确度（非常欢迎资深设计师参与）。
2. **Linux 支持**　为 Linux 添加本机助手和凭据管理。
3. **更多设计网站适配**：在 `src/shared/sites.ts`、`public/manifest.json` 和 `tests/browser.mjs` 中新增优质设计灵感站点（请保持最小权限白名单，避免请求广域网页权限）。
4. **多语言国际化（i18n）**：为界面、文档和报告输出增加英文等语言切换能力。
5. **测试用例与无障碍优化**：补充跨网站 DOM 结构回归测试、键盘导航与对比度改进。
