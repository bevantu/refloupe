// Chromium reports Win32 on both 32- and 64-bit Windows.
const platform = globalThis.navigator?.platform || ''
export const isMac = /^Mac/i.test(platform)
export const isWindows = /^Win/i.test(platform)
const suffix = isWindows ? '.cmd' : isMac ? '.command' : ''
export const installer = suffix && '安装分析助手' + suffix
export const uninstaller = suffix && '移除分析助手' + suffix
