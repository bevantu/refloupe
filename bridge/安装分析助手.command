#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v node >/dev/null 2>&1 || { echo '请先从 nodejs.org 安装 Node.js 22 或更新版本。'; exit 1; }
node install.mjs
