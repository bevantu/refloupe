# 安全政策 (Security Policy)

## 支持的版本

目前仅对以下版本提供安全修复：

| 版本 | 支持状态 |
| --- | --- |
| `0.5.x` | 支持中 |
| `0.4.x` | 支持中 |
| `< 0.4.0` | 不再维护 |

## 安全设计边界

Refloupe 包含浏览器扩展与本机 Native Messaging 助手（`bridge/`），在设计上遵循以下原则：

- **最小权限**：扩展仅在明确的五个设计网站注入内容脚本，仅在用户主动操作时通过 `activeTab` 截取当前网页；`bridge/host.mjs` 仅接受来自指定 `EXTENSION_ID` 的请求与白名单动作。
- **凭据隔离**：Windows 通过当前用户的 DPAPI 加密密钥，密文位于 `%LOCALAPPDATA%\Refloupe\credentials`，不同服务和自定义地址分别保护。macOS 使用钥匙串。密钥不写入 `chrome.storage`、扩展备份文件、命令行参数（`argv`）、日志或分析报告。
- **隔离推理**：通过本机 Codex CLI 执行分析时采用只读沙盒并禁用 `shell_tool`、`web_search`、`apps`、`plugins`、`computer_use`、`hooks` 与 `multi_agent`。
- **数据透明**：所有收藏、截图、笔记和报告保存在当前浏览器的个人资料中；发起分析时默认不提交标题、作者、原链接、个人备注及本机像素量测数据（除非在专业选项中手动开启量测附带）。

## 漏洞上报

如果你发现了安全漏洞（如凭据泄露、Native Messaging 注入、跨站权限绕过或路径穿越等问题），**请不要直接提交公开 Issue**。

请通过 GitHub Security Advisories 私密提交报告：
https://github.com/bevantu/refloupe/security/advisories/new

请在报告中尽量包含：
1. 问题所在文件与复现步骤；
2. 潜在影响范围；
3. 如有修复建议或补丁思路，欢迎一并附上。

我们会在确认问题后尽快修复并发布安全更新。
