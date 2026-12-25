@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "NoDefaultCurrentDirectoryInExePath=1"
where.exe /q node.exe
if errorlevel 1 (
  echo 请先从 https://nodejs.org/ 安装 Windows 版 Node.js 22 或更新版本，然后重新打开此文件。
  pause
  exit /b 1
)
node.exe "%~dp0install.mjs" --remove
set "result=%errorlevel%"
if not "%result%"=="0" echo 移除失败，请按上面的提示检查后重试。
pause
exit /b %result%
