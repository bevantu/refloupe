<div align="center">

<img src="public/logo.svg" width="76" height="76" alt="Refloupe Logo" />

<h1>Refloupe</h1>

**你的私人设计参考库 & AI 审美拆解助手**
在浏览器里随手收藏喜欢的界面与平面设计，让 AI 像资深设计师一样**指着原图讲清好在哪**，并一键转成**能直接发给 AI 的提示词**。

[![Version](https://img.shields.io/badge/version-v0.5.0-ef522e?style=flat-square)](https://github.com/bevantu/refloupe/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-1c1917?style=flat-square)](LICENSE)
[![Browser](https://img.shields.io/badge/browser-Chrome%20%7C%20Arc%20%7C%20Brave%20%7C%20Edge-44403c?style=flat-square)](#quick-start)
[![Bridge](https://img.shields.io/badge/AI%20分析助手-Windows%20%7C%20macOS%20·%20Node%2022+-78716c?style=flat-square)](#connect-ai)

[下载 Windows / macOS 版](https://github.com/bevantu/refloupe/releases/latest) · [30 秒体验](#quick-start) · [详细使用指南](docs/使用指南.md) · [更新日志](docs/版本说明.md) · [English](README.en.md)

<br />

![Refloupe 指着原图讲设计：自动高亮关键区域并拆解做法与原理](docs/images/pin.png)

*内置示例「Orbit · 黑胶唱片」：点一下关键手法，原图立刻框出对应位置，用大白话讲清「怎么做、为什么好、不这样会怎样」。*

</div>

## 它能帮你做什么？

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. 随手收藏，哪里都能存</strong><br />
      在 Dribbble、Behance、Layers、Awwwards、Mobbin 上悬浮一键收藏；任意网页支持右键存图与快捷键框选，也支持本地图片、录屏抽帧与多屏裁切拆屏。
    </td>
    <td width="50%" valign="top">
      <strong>2. AI 指图讲透「为什么好看」</strong><br />
      不堆玄学术语。先讲整体风格与情绪，再挑 2–5 个关键手法，按「怎么做 → 为什么好 → 不这样会怎样 → 何时能用」讲明白，并在原图高亮位置。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. 一键变成 AI 提示词 & 对照验收</strong><br />
      拆出<strong>界面 AI</strong>（v0 / Lovable / Cursor）、<strong>图像 AI</strong>（Midjourney / 即梦）和<strong>项目落地提示词</strong>；做完页面后把截图拖进来，用并排、滑块、灰阶对照找走样并生成返修提示词。
    </td>
    <td width="50%" valign="top">
      <strong>4. 越存越懂，攒出自己的审美词库</strong><br />
      自动沉淀跨作品的中英文设计词（按<strong>风格 / 手法 / 原则</strong>分层），点开例图直达原图高亮处，支持标记掌握与双模式抽卡复习。
    </td>
  </tr>
</table>

## 界面与效果一览

### 1. 随手收藏与整理，开箱自带 3 个练习作品

- **一键收集**：在 5 大设计站作品图上点「收藏灵感」，或点旁边的 `+` 连续追加同项目多图（最多 6 张）；任意网页支持右键「收藏这张图片」、用 `Alt + Shift + S`（Mac 为 `⌥ + Shift + S`）框选局部或导入本地图片/录屏。
- **轻松整理**：支持多屏「裁切局部」拆成单屏、设为封面、自动取色（点色块直接复制），以及文件夹、最爱、标签和 `Ctrl + K`（Mac 为 `⌘ + K`）搜索。

![Refloupe 灵感库首页与三个内置练习作品](docs/images/welcome.png)

### 2. 把好设计直接翻译成 AI 提示词

- **界面 AI**：自动剥离原作题材，提炼风格骨架与避坑约束，直接贴给 v0、Lovable、Cursor 或 ChatGPT。
- **图像 AI**：生成英文风格短语，可直接发给 Midjourney、即梦等生图工具。
- **带入我的项目 & 对照验收**：输入你的产品想法，无需重传原图即可生成专属落地提示词；页面做完后拖入「对照验收」，支持并排、滑块叠图、灰阶看层级，并让 AI 找走样生成返修提示词。

![界面 AI、图像 AI 与项目提示词分开查看与一键复制](docs/images/copy.png)

### 3. 边看边攒：设计词汇库与抽卡复习

- **三层词库**：每次分析自动按**风格、手法、原则**三层沉淀中英文设计词与大白话释义，点击下方例图直达原图对应高亮区域。
- **抽卡复习**：支持标记「已掌握」，并提供「看词想图 / 看图认手法」双模式抽卡，把看过的灵感真正变成自己的设计语感。

![按风格、手法、原则分层整理的设计词汇库](docs/images/terms.png)

### 4. 进阶细节：原图检查与标尺、多图融合与录屏抽帧

深度分析会把配色占比、字体参照、避坑项与**原图检查与标尺**收纳在报告底部的折叠区，不打断主阅读流；任意作品页顶部也能**无需 AI 离线打开大画布检查**，直接拉线量距（支持 1×/2×/3× 倍率换算）、用吸管测 WCAG 对比度、叠加三分法/12 列栅格/参考线、或按需手动贴合圆角，并可勾选 **2–6 件作品**做「融合分析」。

![原图检查与标尺：手动拉线量距、参考线、网格叠加与整图色彩占比](docs/images/measure.png)

<details>
<summary>查看更多界面：浏览器快捷弹窗 & 本地录屏选图</summary>

<table>
  <tr>
    <td align="center" valign="top" width="38%">
      <img src="docs/images/popup.png" width="280" alt="浏览器快捷弹窗" /><br />
      <sub><b>浏览器工具栏弹窗</b>：随时框选局部或保存当前可见画面</sub>
    </td>
    <td align="center" valign="top" width="62%">
      <img src="docs/images/clip.png" alt="从本地录屏中截取关键帧" /><br />
      <sub><b>本地录屏抽帧</b>：拖拽进度条保留关键状态与时间点，原视频不入库</sub>
    </td>
  </tr>
</table>

</details>

<a id="quick-start"></a>

## 30 秒上手（离线可试，无需账号）

1. 在[发布页](https://github.com/bevantu/refloupe/releases/latest)选择文件名带 `Windows` 或 `macOS` 的安装包，完整解压到长期保留的文件夹。
2. 在 Chrome 打开 `chrome://extensions`，或在 Edge 打开 `edge://extensions`，开启**开发者模式** → 点**加载已解压的扩展程序** → 选择里面的 `extension` 文件夹。
3. 打开 Refloupe，点左侧**练习作品 → Orbit · 黑胶唱片 → 加入收藏并打开**，即可**离线免费体验**图上高亮、设计拆解与三类 AI 提示词，无需登录也不消耗额度。

<details>
<summary>从旧版升级到 0.5.0？点此查看升级步骤</summary>

1. 先在旧版灵感库的 **设置 → 数据与隐私** 中点**导出备份**，确认文件保存成功。
2. 保留已安装的扩展，用新版 `extension/` 里的内容覆盖原文件。之前在 Windows 上使用 Mac 包里的插件也可这样升级。
3. 使用一键分析时，运行新版 `bridge` 文件夹里的安装程序。Windows 选「安装分析助手.cmd」，Mac 选「安装分析助手.command」。
4. 在扩展管理页重新加载 Refloupe，打开灵感库并在 **设置 → 大模型设置** 核对分析偏好即可（旧报告仍可正常查看）。

</details>

<a id="connect-ai"></a>

## 连接 AI，开启一键分析

> **Windows 和 macOS** 都可以使用一键分析。收藏、整理、裁切与手动对照等本机功能无需安装分析助手。

1. 安装对应系统的 [Node.js 22 或更新版本](https://nodejs.org/)，打开解压后的 `bridge` 文件夹。
2. **Windows** 双击「安装分析助手.cmd」，建议使用 Chrome 或 Edge。**Mac** 双击「安装分析助手.command」。请使用日常打开浏览器的电脑账户安装。
3. 看到「本机配套程序已就绪」后，打开灵感库左下角的 **设置 → 大模型设置**，添加模型服务。快速分析与深度分析可以分别选择模型和思考强度。

| 连接方式 | 使用方法 |
| --- | --- |
| **ChatGPT 订阅** | 在本机新版 Codex 中登录 ChatGPT 账号（Windows 用户需在 Windows 版 Codex 登录），回到插件点「连接 ChatGPT」，无需密钥，消耗当前账号的 [Codex 额度](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)。 |
| **官方 API** | 支持 **OpenAI API**、**Google Gemini API**、**DeepSeek API**，填入对应密钥即可验证使用（与订阅分开计费）。 |
| **自定义 API** | 填写兼容 OpenAI 对话接口的可信服务地址与专用密钥（仅本机服务可免密）。 |

![大模型设置，可分别为快速分析和深度分析选择模型与思考强度](docs/images/models.png)

*上图使用演示账号，实际可选模型与思考强度取决于所连服务；分析前会明确展示接收图片的服务，服务不可用时直接停止，不会私自切换到其他账号。更多参数与自定义服务说明见 [详细使用指南](docs/使用指南.md) 与 [一分钟上手](docs/开始使用.txt)。*

## 隐私与本地优先

- **数据全留本机**：收藏图片、备注、报告和词汇掌握进度保存在当前浏览器的个人资料中，无任何云端同步；可随时在「设置」导出未加密的 `.json` / `.refloupe` 备份并合并恢复。
- **密钥独立存放**：Windows 使用当前账户加密保存密钥，Mac 使用钥匙串。备份不包含密钥。断开连接或卸载分析助手会保留密钥。如需删除，请先在大模型设置中点「移除密钥」。
- **仅在点击分析时发送**：只有点击分析后，所选画面、时间点、取样色值与项目要求才会发往当前选定的服务（默认不发送本机量测数据，标题/作者/链接/备注也不作为请求字段发出；如图片中含敏感文字请先自行遮挡）。
- **最小化网页权限**：仅在 Dribbble、Behance、Layers、Awwwards、Mobbin 五个网站注入悬浮收藏按钮；其他普通网页只有在你主动点击右键菜单、快捷键或工具栏按钮时才会读取或截图。

详见 [详细隐私说明](docs/使用指南.md#作品与隐私) 与 [安全政策](SECURITY.md)。

## 本地开发与开源

需要 **Node.js 22.18+**。安装依赖并构建后，可在 `chrome://extensions` 中直接加载生成的 `extension/` 目录：

```sh
npm ci
npm run build
npx playwright install chromium
npm run verify
```

`npm run verify` 会在离线隔离环境中自动执行 TypeScript 类型检查、单元测试、生产构建与端到端浏览器测试（内置模拟接口，不消耗真实 AI 额度）。

<details>
<summary>展开查看：更多测试脚本、打包命令与 manifest 公钥说明</summary>

| 命令 | 依赖与作用 |
| --- | --- |
| `npm run test:clip` | 需要 FFmpeg 与 VP9 编码器。用内置练习图生成视频片段并测试录屏选图。 |
| `npm run test:sites` | 访问五个公开设计站测试收藏流程（不调用 AI，受站点改版或网络影响）。 |
| `REFLOUPE_TEST_KEYCHAIN=1 node --test tests/credentials.test.mjs` | 在临时独立 Mac 钥匙串中测试密钥写入、替换与删除。 |
| `npm run test:ai` | 需要本机 Codex 已登录 ChatGPT，测试真实快速分析与项目提示词（消耗 Codex 额度）。 |
| `node tests/vision.mjs --deep` | 通过本机 Codex 测试双图深度融合分析（消耗 Codex 额度）。 |
| `npm run release` | 生成 Windows 和 macOS 两个压缩包，逐文件核对并在 `release/` 中保存 SHA-256 校验。 |
| `npm run test:bundle -- --native` | 解压发布包重跑浏览器与录屏测试，并检测本机 ChatGPT 登录与模型列表。 |

- `npm run bridge:install` / `npm run bridge:remove` 可在 Windows 和 macOS 上为当前用户安装或移除分析助手。
- **关于 `manifest.json` 中的 `key`**：[public/manifest.json](public/manifest.json) 里的 `"key"` 是 RSA **公钥**（非私钥），用来固定未打包扩展的 ID 以匹配 [bridge/identity.mjs](bridge/identity.mjs) 的 Native Messaging 白名单；若 Fork 后上架 Chrome 应用商店，请移除 `"key"` 并更新 `bridge/identity.mjs` 中的扩展 ID。

</details>

---

本项目以 [MIT 协议](LICENSE) 开源，为独立社区工具，与 OpenAI、Google、DeepSeek 以及 Dribbble、Behance、Layers、Awwwards、Mobbin 无官方关联。欢迎提交 Issue 或 PR 参与共建：[贡献指南](CONTRIBUTING.md) · [安全政策](SECURITY.md)。
