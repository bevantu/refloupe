<div align="center">

<img src="public/logo.svg" width="76" height="76" alt="Refloupe Logo" />

<h1>Refloupe</h1>

**Your Local-First Design Reference Library & AI Design Tutor**
Collect UI/UX and graphic inspirations in Chromium, let AI explain **what works and why right on the artwork**, and turn great taste into **ready-to-use prompts**.

[![Version](https://img.shields.io/badge/version-v0.5.0-ef522e?style=flat-square)](https://github.com/bevantu/refloupe/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-1c1917?style=flat-square)](LICENSE)
[![Browser](https://img.shields.io/badge/browser-Chrome%20%7C%20Arc%20%7C%20Brave%20%7C%20Edge-44403c?style=flat-square)](#quick-start)
[![Bridge](https://img.shields.io/badge/AI%20Bridge-Windows%20%7C%20macOS%20·%20Node%2022+-78716c?style=flat-square)](#connect-ai)

[Download for Windows or macOS](https://github.com/bevantu/refloupe/releases/latest) · [Quick Start](#quick-start) · [中文文档](README.md) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)

<br />

![Interactive technique highlight and teaching breakdown directly on the artwork](docs/images/pin.png)

*Built-in sample "Orbit · 黑胶唱片": click any key technique to highlight the exact region on the artwork with plain-language explanations of how it works and why it matters.*

</div>

> **Language & Platform Scope**
> - **Extension UI & Prompts**: Currently in **Chinese (`zh-CN`)** with bilingual design terminology. PRs for i18n / English UI are very welcome!
> - **Local Library & Capture**: Works on Chromium-based browsers across platforms.
> - **One-click analysis** runs on Windows and macOS with Node.js 22 or later. On Windows, use Chrome or Edge and install the helper under the same Windows account you use for browsing.

## What Can Refloupe Do?

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. Capture Inspiration Anywhere</strong><br />
      Hover-to-save (<code>+</code> appends up to 6 frames) on Dribbble, Behance, Layers, Awwwards, and Mobbin. Right-click or drag-to-crop (<code>Alt+Shift+S</code>) on any webpage, import local images, extract frames from MP4/WebM recordings, or crop multi-screen boards into individual screens.
    </td>
    <td width="50%" valign="top">
      <strong>2. AI That Points &amp; Teaches "Why"</strong><br />
      No vague buzzwords. Explains the overall vibe and mood first, then breaks down 2–5 key techniques (<em>How it's done → Why it works → Without it → When to use</em>) with interactive bounding-box highlights on the reference image.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. Actionable Prompts &amp; Drift Checks</strong><br />
      Splits outputs into <strong>UI AI</strong> (v0, Lovable, Cursor, ChatGPT), <strong>Image AI</strong> (Midjourney), and <strong>Project Prompts</strong>. Drop your implementation screenshot into <strong>Compare View</strong> for side-by-side, slider, grayscale, and AI drift-fix feedback.
    </td>
    <td width="50%" valign="top">
      <strong>4. Build a Living Design Vocabulary</strong><br />
      Automatically organizes bilingual design terms by <strong>Style</strong>, <strong>Technique</strong>, and <strong>Principle</strong> across reports, with example jumps back to highlights, mastery tracking, and two-mode flashcard review.
    </td>
  </tr>
</table>

## Visual Tour

### 1. Effortless Capture & Local-First Library (With 3 Built-in Exercises)

- **Multi-way capture**: One-click hover buttons on 5 top design showcases, right-click image saving or area crop on any site, plus local image and screen-recording frame capture.
- **Clean organization**: Folders, favorites, tags, personal notes, `Cmd/Ctrl+K` search, auto color sampling (click swatches to copy), and partial screen cropping.

![Refloupe home library and three built-in exercise projects](docs/images/welcome.png)

### 2. Turn Good Design into AI-Ready Prompts & Drift Checks

- **UI AI & Image AI**: Strips away the original subject matter while preserving visual mood, layout hierarchy, and anti-patterns to avoid.
- **Adapt & Verify**: Adapt any breakdown to your own product without re-uploading images, then drop your built screenshot into **Compare View** (`对照验收`) to inspect side-by-side, slider overlay, grayscale hierarchy, and AI fix prompts.

![Separated UI AI, Image AI, and Project prompts with one-click copy](docs/images/copy.png)

### 3. Design Vocabulary & Flashcard Review

- **Layered glossary**: Groups terms into **Style**, **Technique**, and **Principle** with plain explanations and linked artwork examples that jump straight to the highlighted box.
- **Active recall**: Track mastery progress and review with two flashcard modes (*Term → Artwork* and *Artwork → Technique*).

![Layered design vocabulary grouped by style, technique, and principle](docs/images/terms.png)

### 4. Original Image Inspector & Ruler, Multi-Work Fusion & Recording Frames

Every artwork viewer includes an offline **Image Inspector & Ruler** (`原图检查与标尺`)—also embedded in the collapsible section at the bottom of reports—for interactive distance/proportion measuring (with 1×/2×/3× DPR scaling), pixel eyedropper + WCAG 2.1 contrast checking, draggable guides, layout grids, optional manual corner-arc matching, and color distribution. You can also fuse **2–6 saved works** into a single synthesis report.

![Interactive image inspector with manual ruler, guides, grid overlay, and color distribution](docs/images/measure.png)

<details>
<summary>More screenshots: Extension popup &amp; screen-recording frame picker</summary>

<table>
  <tr>
    <td align="center" valign="top" width="38%">
      <img src="docs/images/popup.png" width="280" alt="Refloupe browser toolbar popup" /><br />
      <sub><b>Toolbar Popup</b>: Quick area crop or visible-tab capture</sub>
    </td>
    <td align="center" valign="top" width="62%">
      <img src="docs/images/clip.png" alt="Screen recording frame picker" /><br />
      <sub><b>Recording Frame Picker</b>: Scrub MP4/WebM locally; only chosen frames are saved</sub>
    </td>
  </tr>
</table>

</details>

<a id="quick-start"></a>

## Quick Start (Try Offline in 30 Seconds)

1. Download the [Windows or macOS zip](https://github.com/bevantu/refloupe/releases/latest) and extract the entire archive to a permanent folder.
2. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `extension/` folder.
3. Open Refloupe, click **练习作品** (Practice Works) → **Orbit · 黑胶唱片** → **加入收藏并打开**. Explore interactive highlights, breakdowns, and prompts completely offline with zero AI quota spent.

<a id="connect-ai"></a>

## Connect Your AI Model on Windows or macOS

1. Install [Node.js 22 or later](https://nodejs.org/). In the extracted `bridge` folder, run `安装分析助手.cmd` on Windows or `安装分析助手.command` on macOS.
2. Open **设置 → 大模型设置** in the extension to connect a provider. Quick and Deep modes can use separate models and reasoning efforts:

| Provider | How It Connects |
| --- | --- |
| **ChatGPT Subscription** | Sign in to Codex with ChatGPT on the same computer. Windows users need a native Windows login, even if already signed in through WSL. Analysis uses your [Codex allowance](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan). |
| **Official APIs** | **OpenAI**, **Google Gemini**, or **DeepSeek** with your own API key. |
| **Custom OpenAI-Compatible API** | Any trusted endpoint (or passwordless `localhost` server) supporting vision + chat completions. |

![Model settings for Quick and Deep analysis](docs/images/models.png)

*Demo account shown above; available models and reasoning efforts depend on your connected service. Refloupe always shows which service receives images before running and stops rather than silently switching providers.*

## Privacy & Local-First Design

- **Local storage & backups**: All artworks, notes, reports, and vocabulary progress stay inside your browser profile with no cloud sync. Export unencrypted `.json` / `.refloupe` backups anytime.
- **API keys** are encrypted for the current Windows user or stored in macOS Keychain. Backups exclude keys. Disconnecting or uninstalling the helper preserves keys. To delete them, use **移除密钥** in model settings first.
- **Explicit AI submission**: Only selected frames, timestamps, sampled colors, and your prompt notes are sent when you click Analyze (local measurements are off by default; titles, authors, URLs, and personal notes are not sent). Mask sensitive text in screenshots before analyzing.

See [SECURITY.md](SECURITY.md) for security reporting.

## Development & Roadmap

Requires **Node.js 22.18+**:

```sh
npm ci
npm run build
npx playwright install chromium
npm run verify
```

`npm run verify` runs `tsc --noEmit`, unit tests, production bundling, and isolated Playwright Chromium E2E tests (`browser`, `popup`, `retry`, `models`) using mocked responses without calling live paid APIs.

<details>
<summary>Additional commands &amp; manifest public key note</summary>

- `npm run test:clip` — Tests recording frame extraction (requires FFmpeg + VP9).
- `npm run test:sites` — Smoke-tests live showcase capture on the 5 supported sites (no AI calls).
- `npm run test:ai` / `node tests/vision.mjs --deep` — Runs real quick/deep analysis via local Codex login (uses Codex quota).
- `npm run release` & `npm run test:bundle -- --native` — Builds both Windows and macOS archives with SHA-256 checksums and verifies the local platform’s unpacked bundle.
- `public/manifest.json` includes an RSA **public** `key` to pin the unpacked extension ID so it matches `bridge/identity.mjs`. If you fork and publish to the Chrome Web Store, remove `"key"` and update `EXTENSION_ID` in `bridge/identity.mjs`.

</details>

### Roadmap

- **English / Multi-language UI (i18n)**: Internationalize the extension interface, sample library, and generated breakdown/prompt language.
- **Linux support** for the local assistant and credential storage.
- **More Design Sources & Curated Taste**: Expand hover-capture adapters cleanly and refine typography/layout rubrics with practicing designers.

---

Refloupe is an independent open-source project under the [MIT License](LICENSE) and is not affiliated with OpenAI, Google, DeepSeek, Dribbble, Behance, Layers, Awwwards, or Mobbin. Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
