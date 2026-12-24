import { useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  HardDrive,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  SunMoon,
} from 'lucide-react'
import { Dialog, Loader } from './common.tsx'
import { readable, type Notice } from '../shared/model.ts'
import { backup, restore } from '../shared/backup.ts'
import type { ResolvedTheme, ThemeMode } from '../shared/theme.ts'
import { ModelSettings, type ModelProps } from './ModelSettings.tsx'
import './model-settings.css'
export function Settings({
  close,
  notify,
  prefs,
  update,
  theme,
  resolvedTheme,
  setTheme,
}: ModelProps & {
  close: () => void
  notify: Notice
  theme: ThemeMode
  resolvedTheme: ResolvedTheme
  setTheme: (next: ThemeMode) => void
}) {
  const [tab, setTab] = useState<'models' | 'appearance' | 'data'>('models')
  const [busy, setBusy] = useState(''),
    [hint, setHint] = useState(''),
    [problem, setProblem] = useState('')
  const file = useRef<HTMLInputElement>(null)
  async function run(task: string, f: () => Promise<string>) {
    setBusy(task)
    setHint('')
    setProblem('')
    try {
      setHint(await f())
    } catch (e) {
      setProblem(readable(e))
    } finally {
      setBusy('')
    }
  }
  return (
    <Dialog busy={!!busy} wide title="设置" close={close}>
      <div className="tabs settings-tabs">
        <button
          disabled={!!busy}
          aria-pressed={tab === 'models'}
          className={tab === 'models' ? 'on' : ''}
          onClick={() => setTab('models')}
        >
          大模型设置
        </button>
        <button
          disabled={!!busy}
          aria-pressed={tab === 'appearance'}
          className={tab === 'appearance' ? 'on' : ''}
          onClick={() => setTab('appearance')}
        >
          外观
        </button>
        <button
          disabled={!!busy}
          aria-pressed={tab === 'data'}
          className={tab === 'data' ? 'on' : ''}
          onClick={() => setTab('data')}
        >
          数据与隐私
        </button>
      </div>
      {tab === 'models' ? (
        <ModelSettings
          prefs={prefs}
          update={update}
          busy={!!busy}
          setBusy={(val) => setBusy(val ? 'connect' : '')}
        />
      ) : tab === 'appearance' ? (
        <div className="settings">
          <h3>
            <SunMoon />
            界面外观
          </h3>
          <p>选择灵感库与弹窗的配色模式。默认跟随系统外观自动切换。</p>
          <div className="theme-switch" role="group" aria-label="外观模式">
            <button type="button" aria-pressed={theme === 'system'} onClick={() => setTheme('system')}>
              <Monitor />
              跟随系统
            </button>
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
              <Sun />
              浅色
            </button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
              <Moon />
              深色
            </button>
          </div>
          <p className="caption">
            {theme === 'system'
              ? `当前已跟随系统，显示为${resolvedTheme === 'dark' ? '深色' : '浅色'}模式。`
              : theme === 'light'
                ? '已固定为浅色模式。'
                : '已固定为深色模式。'}
          </p>
          <hr />
          <p>外观偏好仅保存在当前浏览器，不影响作品原图与取样色值，也不会随备份导出。</p>
        </div>
      ) : (
        <>
          <div className="settings">
            <h3>
              <HardDrive />
              本机数据
            </h3>
            <p>
              作品、原链接和报告保存在当前 Chrome
              个人资料中。卸载插件前请导出备份。备份含图片、笔记、报告与词汇掌握进度；导入会合并作品，跳过已有的记录。
            </p>
            <div className="row-gap">
              <button
                className="btn small"
                disabled={!!busy}
                onClick={() =>
                  run('backup', async () => {
                    await backup()
                    return '已请求下载备份，请妥善保管其中的图片和笔记。'
                  })
                }
              >
                {busy === 'backup' ? <Loader /> : <ArrowDownToLine />}导出备份
              </button>
              <button className="btn small" disabled={!!busy} onClick={() => file.current?.click()}>
                {busy === 'restore' ? <Loader /> : <ArrowUpFromLine />}导入备份
              </button>
              <input
                type="file"
                ref={file}
                accept="application/json,.json,.refloupe,.lens"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f)
                    void run('restore', async () => {
                      const count = await restore(f)
                      notify('导入完成')
                      return '新增 ' + count + ' 件作品，已跳过重复项。'
                    })
                }}
              />
            </div>
            <hr />
            <h3>
              <ShieldCheck />
              图片与隐私
            </h3>
            <p>
              仅在点击分析时向你选定的服务商提交所选画面、录屏时间点（如有）、取样色值、分析侧重点和项目要求；原图量测数据默认不发送，仅在展开「专业选项」手动勾选时附带。密钥不随备份导出。标题、作者、链接与个人备注不随请求发送。请先遮挡敏感内容，并尊重作品版权。
            </p>
          </div>
          {hint && (
            <p role="status" className="success msg">
              <CheckCircle2 />
              {hint}
            </p>
          )}
          {problem && (
            <p className="error msg" role="alert">
              {problem}
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}
