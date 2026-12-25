import { clean, readable, site, validUrl, type Message, type Reply, type Site } from '../shared/model.ts'
import { siteConfig } from '../shared/sites.ts'
type Media = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | HTMLElement
const web = site(location.href)
if (web) mount(web)
function mount(website: Site) {
  const cfg = siteConfig[website]
  const host = document.createElement('div')
  host.style.cssText =
    'all:initial!important;position:fixed!important;z-index:2147483646!important;top:0!important;left:0!important;width:0!important;height:0!important;display:none!important;'
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `<style>
 *{box-sizing:border-box}.bar{display:inline-flex;align-items:center;gap:4px}
 button{display:flex;align-items:center;justify-content:center;gap:5px;border:1px solid #ffffff42;background:#242522ee;color:white;padding:0 13px;height:37px;white-space:nowrap;border-radius:20px;font:550 13px/1.3 -apple-system,BlinkMacSystemFont,'PingFang SC','Segoe UI','Microsoft YaHei',sans-serif;box-shadow:0 3px 12px #17171332;cursor:pointer;backdrop-filter:blur(12px);transition:background .15s}
 button.plus{width:37px;padding:0}
 button:hover{background:#eb4c27}button:focus-visible{outline:3px solid #ff9c85}button:disabled{cursor:progress}
 button.saved{background:#14694d}button.error{background:#903f23}
 svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
 </style><div class="bar"><button type="button" class="main" title="收藏到 Refloupe"><svg viewBox="0 0 24 24"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z"/></svg><span>收藏灵感</span></button><button type="button" class="plus" title="追加到最近收藏的作品" aria-label="追加到最近收藏的作品"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>`
  const bar = root.querySelector('.bar') as HTMLElement,
    btn = root.querySelector('.main') as HTMLButtonElement,
    plus = root.querySelector('.plus') as HTMLButtonElement,
    label = btn.querySelector('span')!
  let active: Media | undefined,
    saved = '',
    hideTimer = 0,
    working = false,
    raf = 0,
    point: MouseEvent | undefined
  function hide() {
    if (working) return
    host.style.setProperty('display', 'none', 'important')
    active = undefined
    saved = ''
  }
  function place() {
    if (!active?.isConnected) return hide()
    const r = active.getBoundingClientRect()
    if (r.bottom < 50 || r.top > innerHeight - 50) return hide()
    host.style.setProperty('display', 'block', 'important')
    const width = bar.offsetWidth
    host.style.setProperty(
      'left',
      Math.max(6, Math.min(innerWidth - width - 10, r.right - width - 12)) + 'px',
      'important',
    )
    host.style.setProperty(
      'top',
      Math.max(9, Math.min(innerHeight - 46, r.top + 12, r.bottom - 46)) + 'px',
      'important',
    )
  }
  function search() {
    raf = 0
    if (!point || working || point.target === host) return
    const { clientX: x, clientY: y } = point
    let found: Media | undefined, background: HTMLElement | undefined
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === host) return
      if (!(el instanceof HTMLElement) || el === document.body) continue
      const r = el.getBoundingClientRect()
      if (r.width < 112 || r.height < 92) continue
      if (el.matches('img,video,canvas')) {
        found = el
        break
      }
      if (!background && getComputedStyle(el).backgroundImage.startsWith('url(')) background = el
      const group = el.closest(cfg.card) || el.closest(cfg.link)
      const container =
        group ||
        (el.childElementCount < 20 && r.width < innerWidth * 0.9 && r.height < innerHeight * 1.5 ? el : null)
      // Some sites put an opaque link or controls over a pointer-events:none picture.
      if (container) {
        const images = container.querySelectorAll<HTMLElement>('img,video,canvas')
        found = Array.from(images).find((img) => {
          const b = img.getBoundingClientRect()
          return b.width >= 112 && b.height >= 92 && b.left <= x && b.top <= y && b.right >= x && b.bottom >= y
        })
        if (found) break
      }
    }
    found ??= background
    clearTimeout(hideTimer)
    if (!found) {
      hideTimer = window.setTimeout(hide, 180)
      return
    }
    if (found !== active || identity(active) !== current) {
      active = found
      saved = ''
      current = identity(found)
      btn.className = 'main'
      plus.hidden = false
      label.textContent = '收藏灵感'
      btn.title = '收藏到 Refloupe'
      if (!host.isConnected) document.documentElement.append(host)
    }
    place()
  }
  let current = ''
  function identity(el: Media) {
    if (el instanceof HTMLImageElement) return el.currentSrc || el.src || el.dataset.src || ''
    if (el instanceof HTMLVideoElement)
      return el.poster || el.parentElement?.querySelector('img')?.currentSrc || el.currentSrc
    return getComputedStyle(el).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1] || location.href
  }
  function info(el: Media) {
    let region = el.closest(cfg.card) || el.closest('article, figure, [data-testid*="card"]')
    if (!region) {
      let p: HTMLElement | null = el
      for (let i = 0; p && i < 9; ++i, p = p.parentElement) {
        if (p.querySelector(cfg.link) && p.querySelector(cfg.author)) {
          region = p
          break
        }
      }
    }
    const anchor =
      el.closest<HTMLAnchorElement>(cfg.link) ||
      region?.querySelector<HTMLAnchorElement>(cfg.link) ||
      el.closest<HTMLAnchorElement>('a[href]')
    const link = validUrl(anchor?.href)
    const url = link && site(link) === website ? link : validUrl(location.href)
    const credit = region?.querySelector(cfg.author)
    const author = clean(
      credit?.textContent?.trim() ||
        credit?.getAttribute('title') ||
        credit?.querySelector('img[alt]')?.getAttribute('alt') ||
        (website === 'Layers' ? credit?.getAttribute('href')?.replace(/^\//, '') : ''),
      80,
    )
    const title = clean(
      el.getAttribute('alt')?.split('\n')[0] ||
        region?.querySelector(cfg.name)?.textContent ||
        anchor?.title ||
        anchor?.getAttribute('aria-label') ||
        document.title,
    )
    return { title, author, url }
  }
  function frame(el: Media) {
    if (!(el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLCanvasElement))
      return
    const [w, h] =
      el instanceof HTMLImageElement
        ? [el.naturalWidth, el.naturalHeight]
        : el instanceof HTMLVideoElement
          ? [el.videoWidth, el.videoHeight]
          : [el.width, el.height]
    if (w < 48 || h < 48 || (el instanceof HTMLVideoElement && el.readyState < 2)) return
    try {
      const ratio = Math.min(1, 3840 / Math.max(w, h)),
        canvas = document.createElement('canvas')
      canvas.width = w * ratio
      canvas.height = h * ratio
      canvas.getContext('2d')!.drawImage(el, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/webp', 0.97)
    } catch {
      return
    }
  }
  async function message(m: Message) {
    const response: Reply = await chrome.runtime.sendMessage(m)
    if (!response?.ok) throw Error(response?.error || '请点击工具栏插件，框选收藏。')
    return response
  }
  window.addEventListener(
    'click',
    async (ev) => {
      if (ev.target !== host || !ev.composedPath().includes(host)) return
      ev.preventDefault()
      ev.stopPropagation()
      if (!ev.isTrusted || working || !active) return
      const clicked = ev.composedPath().find((n): n is HTMLButtonElement => n instanceof HTMLButtonElement)
      const appendRecent = clicked === plus
      working = true
      btn.disabled = true
      plus.disabled = true
      clearTimeout(hideTimer)
      try {
        if (saved) {
          await message({ action: 'open', id: saved })
          return
        }
        let src = identity(active),
          image = frame(active)
        const details = info(active)
        if (active instanceof HTMLVideoElement && !image && !active.poster) {
          const still = active.parentElement?.querySelector('img')
          if (still) {
            src = identity(still)
            image = frame(still)
          }
        }
        label.textContent = appendRecent ? '追加中…' : '收藏中…'
        place()
        const response = await message({ action: 'save', src, ...details, image, appendRecent })
        saved = response.id || ''
        btn.className = 'main saved'
        plus.hidden = true
        if (response.appended) {
          label.textContent = '已追加 (' + (response.count || 2) + '/6) · 查看'
          btn.title = '在「' + (response.title || '最近作品') + '」中查看'
        } else {
          label.textContent = response.duplicate ? '已收藏 · 查看' : '已保存 · 查看'
          btn.title = '在灵感库中打开'
        }
      } catch (e) {
        label.textContent = appendRecent ? readable(e).slice(0, 14) : '请用插件框选'
        btn.className = 'main error'
        btn.title = readable(e)
      } finally {
        btn.disabled = false
        plus.disabled = false
        working = false
        place()
        hideTimer = window.setTimeout(hide, 4000)
      }
    },
    true,
  )
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!e.isTrusted || e.pointerType === 'touch') return
      if (e.target === host) {
        clearTimeout(hideTimer)
        return
      }
      point = e
      if (!raf) raf = requestAnimationFrame(search)
    },
    { capture: true, passive: true },
  )
  document.addEventListener('scroll', hide, { capture: true, passive: true })
  window.addEventListener('resize', hide)
  document.addEventListener('mouseleave', () => {
    if (!working) hide()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide()
  })
}
