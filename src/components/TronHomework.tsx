import { useEffect, useState } from 'react'
import { BookOpen, ChevronDown, Copy, RefreshCw } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { cloudEnabled } from '../utils/cloud'
import {
  NEW_DAYS,
  TRON_LINKED_KEY,
  TYPE_LABEL,
  disconnectTron,
  fetchMyTron,
  fmtLeft,
  getLinkCode,
  isNewItem,
  openItems,
  rotateLinkCode,
} from '../utils/tronWidget'
import type { TronData } from '../utils/tronWidget'

const ago = (iso: string | null) => {
  if (!iso) return ''
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000)
  if (m < 1) return '剛剛'
  if (m < 60) return `${m} 分鐘前`
  if (m < 1440) return `${Math.floor(m / 60)} 小時前`
  return `${Math.floor(m / 1440)} 天前`
}

const dueLabel = (iso: string | null) => {
  if (!iso) return '沒有期限'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 待辦頁上方：電腦 Tron-Do 上傳的 TronClass 作業；還沒連線時不顯示 */
export function TronHomework() {
  const [linked] = useLocalStorage<boolean>(TRON_LINKED_KEY, false)
  const [open, setOpen] = useLocalStorage<boolean>('lifemaster.tronOpen', true)
  const [tron, setTron] = useState<TronData | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const load = async () => {
    setBusy(true)
    const r = await fetchMyTron()
    setBusy(false)
    setTron(r?.data ?? null)
    setNow(Date.now())
  }

  useEffect(() => {
    if (!cloudEnabled || !linked) return
    void load()
    const onVisible = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [linked])

  if (!linked || !tron) return null
  const items = openItems(tron.items, now)
  const fresh = items.filter(i => isNewItem(i, now)).length
  const soon = items.filter(i => i.e && Date.parse(i.e) - now <= 3 * 86400000).length

  return (
    <section className="rounded-2xl bg-surface p-4 shadow-sm">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left">
        <BookOpen className="h-4 w-4 text-orange-500" />
        <span className="font-semibold text-fg">TronClass 作業</span>
        <span className="text-xs text-muted">
          {items.length} 項{soon > 0 && `・3 天內截止 ${soon}`}
          {fresh > 0 && <span className="text-orange-600 dark:text-orange-400">・新出 {fresh}</span>}
        </span>
        <ChevronDown className={`ml-auto h-4 w-4 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          {tron.status === 'login' && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">電腦上的 TronClass 登入過期了，下面是上次的清單</p>
          )}
          {!items.length && <p className="text-sm text-muted">沒有待交作業 🎉</p>}
          <ul className="space-y-1.5">
            {items.map(i => {
              const left = i.e ? Date.parse(i.e) - now : null
              const tone = left === null ? 'text-muted' : left <= 86400000 ? 'text-rose-500' : left <= 3 * 86400000 ? 'text-orange-600 dark:text-orange-400' : 'text-muted'
              return (
                <li key={i.k}>
                  <a href={i.u} target="_blank" rel="noreferrer" className="block rounded-xl bg-surface-2 px-3 py-2">
                    <div className="flex items-center gap-2">
                      {isNewItem(i, now) && (
                        <span className="shrink-0 rounded bg-orange-500 px-1.5 text-[11px] font-bold text-white" title={`${NEW_DAYS} 天內新出的`}>
                          新
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{i.t}</span>
                      <span className={`shrink-0 text-xs font-semibold ${tone}`}>{left === null ? '' : fmtLeft(left)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {i.c}・{TYPE_LABEL[i.ty] ?? '待辦'}・{dueLabel(i.e)}
                    </p>
                  </a>
                </li>
              )
            })}
          </ul>
          <div className="flex items-center justify-between text-xs text-faint">
            <span>電腦 Tron-Do {ago(tron.syncedAt)}更新</span>
            <button onClick={() => void load()} disabled={busy} className="flex items-center gap-1 text-muted" aria-label="重新讀取">
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** 備忘頁「放到主畫面」：拿連結碼給電腦的 Tron-Do */
export function TronLinkPanel() {
  const [linked, setLinked] = useLocalStorage<boolean>(TRON_LINKED_KEY, false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const copyCode = async (get: () => Promise<string | null>) => {
    setBusy(true)
    setMsg('')
    const code = await get()
    setBusy(false)
    if (!code) {
      setMsg('取得連結碼失敗，請確認網路後再試一次')
      return
    }
    try {
      await navigator.clipboard.writeText(code)
      setLinked(true)
      setMsg('✅ 已複製，貼到電腦 Tron-Do 的「設定 → 手機小工具」')
    } catch {
      setMsg('複製失敗，請再按一次')
    }
  }

  return (
    <div className="space-y-2 rounded-xl bg-surface-2 px-3 py-3 text-sm">
      <p className="font-medium text-fg">📚 TronClass 作業（Tron-Do）</p>
      <p className="text-xs text-muted">
        學校登入有驗證碼，手機抓不到作業，所以由電腦 Chrome 的 Tron-Do 每次更新後上傳一份。電腦開著 Chrome 時大約每 30 分鐘更新。
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted">
        <li>按「複製連結碼」，傳到電腦（例如 LINE 傳給自己）</li>
        <li>電腦開 Tron-Do →「設定」→「手機小工具」貼上</li>
        <li>
          小工具的 Parameter 填 <code className="rounded bg-surface px-1">作業</code> 顯示作業清單，填 <code className="rounded bg-surface px-1">月曆</code> 顯示待辦月曆（作業截止日也會標上去，大尺寸看整個月）
        </li>
      </ol>
      <div className="flex gap-2">
        <button
          disabled={busy}
          onClick={() => void copyCode(getLinkCode)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary py-2 font-semibold text-on-primary disabled:opacity-50"
        >
          <Copy className="h-4 w-4" />
          複製連結碼
        </button>
      </div>
      {linked && (
        <div className="flex gap-4 text-xs">
          <button
            disabled={busy}
            onClick={() => {
              if (confirm('換一組連結碼？電腦上的 Tron-Do 要重新貼上才會繼續上傳。')) void copyCode(rotateLinkCode)
            }}
            className="text-muted underline"
          >
            換一組連結碼
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              if (!confirm('中斷連線？雲端上的作業清單會刪除。')) return
              setBusy(true)
              const ok = await disconnectTron()
              setBusy(false)
              if (ok) setLinked(false)
              setMsg(ok ? '已中斷連線' : '中斷失敗，請再試一次')
            }}
            className="text-rose-500 underline"
          >
            中斷連線
          </button>
        </div>
      )}
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </div>
  )
}
