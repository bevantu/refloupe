import { useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, HardDrive, PlugZap, ShieldCheck } from 'lucide-react'
import { Dialog, External, Loader } from './common.tsx'
import { readable, type Notice } from '../shared/model.ts'
import { backup, restore } from '../shared/backup.ts'
import { status } from '../shared/analysis.ts'
export function Settings({
  close,
  notify,
  linked,
  onLink,
}: {
  close: () => void
  notify: Notice
  linked: boolean
  onLink: (next: boolean) => void
}) {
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
      <div className="settings">
        <h3>
          <PlugZap />
          ChatGPT 分析助手
        </h3>
        <p>使用这台 Mac 上已登录的 Codex。每次点击分析会使用你当前账号的额度，连接检测不发送作品。</p>
        <div className="settings-row">
          <span className={'dot-label ' + (linked ? 'online' : '')}>
            {linked ? '已启用 ChatGPT' : '尚未连接'}
          </span>
          <div className="row-gap">
            {linked && (
              <button
                className="btn small"
                disabled={!!busy}
                onClick={() => {
                  onLink(false)
                  setHint('已关闭插件中的 AI 连接。')
                  setProblem('')
                }}
              >
                断开
              </button>
            )}
            <button
              className="btn solid small"
              disabled={!!busy}
              onClick={() =>
                run('connect', async () => {
                  try {
                    await status()
                    onLink(true)
                    return '检测成功，可以在作品中分析图片了。'
                  } catch (e) {
                    onLink(false)
                    throw e
                  }
                })
              }
            >
              {busy === 'connect' ? <Loader /> : <PlugZap />}
              {linked ? '重新检测' : '连接 ChatGPT'}
            </button>
          </div>
        </div>
        {!linked && (
          <ol className="instructions">
            <li>安装新版 ChatGPT 或 Codex，用 ChatGPT 账号登录。</li>
            <li>打开下载包的「bridge」文件夹，运行「安装分析助手.command」。需要 Node.js 22 或更新版本。</li>
            <li>回到这里点「连接 ChatGPT」。只需设置一次。</li>
          </ol>
        )}
        <External href="https://github.com/bevantu/UIDesign/releases/latest">下载插件和分析助手</External>
        <hr />
        <h3>
          <HardDrive />
          本机数据
        </h3>
        <p>
          作品、原链接和报告保存在当前 Chrome 个人资料中。卸载插件前请导出备份。导入会合并作品，跳过已有的记录。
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
            accept="application/json,.json,.lens"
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
          仅在点击分析时向 Codex
          提交所选画面、录屏时间点（如有）、色值、原图量测数据（深度分析）、分析侧重点和项目要求。标题、作者、链接与个人备注不随请求发送。请先遮挡敏感内容，并尊重作品版权。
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
    </Dialog>
  )
}
