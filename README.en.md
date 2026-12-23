# Refloupe

> [中文文档 (README)](README.md) · [Download macOS Release](https://github.com/bevantu/refloupe/releases/latest) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT License](LICENSE)

**Refloupe** is a local-first Chrome / Chromium extension and AI design tutor for UI/UX designers and front-end builders. Collect design references from popular showcases or any webpage, organize and crop screens locally, and let AI explain *why* a design works, build your design vocabulary, and generate reusable prompts plus implementation drift checks.

> **Language & Platform Scope**
> - **Extension UI & Prompts**: Currently in **Chinese (`zh-CN`)** (with bilingual design terminology). PRs for i18n/English UI are very welcome!
> - **Local Collection & Library**: Works on Chromium-based browsers across platforms.
> - **One-Click AI Bridge (`bridge/`)**: Currently requires **macOS + Node.js >= 22.18** (auto-registers Native Messaging for Google Chrome, Chrome Beta/Canary, Chromium, Arc, Brave, Edge, and Vivaldi, and stores API keys in macOS Keychain). Windows/Linux bridge contributions are welcome.

![Refloupe home library and three built-in exercise projects](docs/images/welcome.png)

## Key Features

- **Effortless Reference Capture**: Hover-to-save (`+` to append up to 6 frames to your latest item) on Dribbble, Behance, Layers, Awwwards, and Mobbin; right-click image saving, visible-tab capture, or drag-to-crop (`Alt+Shift+S`) on any webpage; plus local images and frame extraction from local screen recordings (MP4 / WebM).
- **Local-First Library**: Folders, favorites, tags, personal notes, full-text & tag/term search (`Cmd/Ctrl+K`), source filters, waterfall/grid views, color palette sampling, partial screen cropping, and unencrypted `.json` / `.refloupe` backup & merge restore.
- **Teaching-Style Design Breakdown**: Explains what the work feels like, mood tags, and 2–5 key techniques (*How it's done → Why it works → What happens without it → When to use it*) with interactive bounding-box highlights directly on the artwork.
- **Layered Design Vocabulary & Flashcards**: Aggregates bilingual design terms across **Style**, **Technique**, and **Principle** with mastery tracking and two-mode flashcard review.
- **Actionable AI Prompts & Implementation Compare**:
  - Separate **UI AI** prompt (for v0, Lovable, Cursor, ChatGPT — subject-agnostic), **Image AI** prompt, optional **Precision Spec / CSS Tokens**, and **Project Prompt** (local merge or lightweight AI adaptation without re-uploading images).
  - **Compare View (`对照验收`)**: Drop or paste your implementation screenshot for side-by-side, split-slider, grayscale hierarchy check, and AI drift diagnosis + fix prompt.
- **Bring Your Own Model**: Supports **ChatGPT subscription** (via local Codex CLI login), **OpenAI API**, **Google Gemini API**, **DeepSeek API**, and **Custom OpenAI-compatible APIs** (local HTTP without key allowed for localhost). Quick and Deep modes can use different providers, models, and reasoning efforts.

![Interactive technique highlight on original artwork](docs/images/pin.png)

## Quick Start

### Try Offline (No AI Account Required)

1. Download the latest macOS release zip (or build locally with `npm ci && npm run build`).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `extension/` folder.
3. Open Refloupe, click **练习作品** (Practice Works) → **Orbit · 黑胶唱片** → **加入收藏并打开**. Explore the interactive highlights and prompts offline without spending any quota.

### Enable One-Click AI Analysis (macOS)

1. Ensure **Node.js 22+** is installed.
2. Inspect and run `bridge/安装分析助手.command` (or run `node bridge/install.mjs` in Terminal if macOS Gatekeeper blocks unsigned `.command` files; use `--browser "<Folder>"` for a custom Chromium profile folder).
3. Open **Settings → 大模型设置** in the extension to connect ChatGPT (via local Codex CLI) or save an OpenAI / Gemini / DeepSeek / custom API key into macOS Keychain.

![Model settings for Quick and Deep analysis](docs/images/models.png)

## Development & Verification

```sh
npm ci
npm run build
npx playwright install chromium
npm run verify
```

`npm run verify` runs TypeScript checking (`tsc --noEmit`), Node unit tests, production bundling (`esbuild`), and isolated Playwright Chromium E2E tests (`browser`, `popup`, `retry`, `models`) without calling live paid APIs.

Note: `public/manifest.json` contains an RSA **public** `key` to pin the unpacked extension ID so it matches `bridge/identity.mjs`. If you fork and publish to the Chrome Web Store, remove `"key"` and update `EXTENSION_ID` in `bridge/identity.mjs`.

## Roadmap

- **English / Multi-language UI (i18n)**: Internationalize the extension interface, sample library, and generated breakdown/prompt language.
- **Windows & Linux Native Bridge**: Cross-platform Native Messaging installer and OS credential storage beyond macOS Keychain.
- **More Design Sources**: Expand built-in hover-capture adapters while keeping host permissions minimal.
- **Community-Refined Design Taste**: Higher-signal breakdown rubrics, typography/layout heuristics, and design vocabulary curated with practicing designers.

## Privacy & Disclaimer

- All saved artworks, notes, reports, and vocabulary progress stay locally in your Chrome profile. API keys are stored separately in macOS Keychain and are never exported in backups.
- Only explicitly selected frames, optional timestamps, sampled colors, and your prompt requirements are sent to the model provider you choose when you click Analyze. Local pixel measurements are excluded unless explicitly enabled.
- Refloupe is an independent open-source project under the [MIT License](LICENSE) and is not affiliated with OpenAI, Google, DeepSeek, Dribbble, Behance, Layers, Awwwards, or Mobbin. Users are responsible for respecting artwork copyrights and third-party provider terms.
