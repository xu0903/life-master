import { ensureUser, supabase } from './cloud'
import { SYNC_EVENT } from '../hooks/useLocalStorage'
import { sortMemos } from '../data/memos'
import type { Memo } from '../data/memos'

/**
 * 備忘錄小工具：PWA 不能做 iPhone 小工具，所以把備忘上傳到 Supabase，
 * 再由使用者裝在 Scriptable App 的腳本帶著 token 讀取，顯示在主畫面與鎖定畫面。
 * 這幾個設定只屬於這台裝置（sync.ts 的 LOCAL_ONLY），不跟帳號同步。
 */
export const WIDGET_ON_KEY = 'lifemaster.memoWidget'
export const WIDGET_TOKEN_KEY = 'lifemaster.memoWidgetToken'
/** token 換過（例如登入了別的帳號）但腳本還沒重新複製 */
export const WIDGET_STALE_KEY = 'lifemaster.memoWidgetStale'

/** 小工具最多顯示這麼多則 */
const MAX_MEMOS = 12

function setLocal(key: string, value: unknown) {
  try {
    // 不用 removeItem：useLocalStorage 讀到不存在的 key 會沿用舊值
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 忽略
  }
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: key }))
}

function getLocal<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    return null
  }
}

export const isWidgetOn = () => getLocal<boolean>(WIDGET_ON_KEY) === true

/** 上傳要顯示的備忘，並記下 token；失敗回傳 null */
export async function pushWidgetMemos(memos: Memo[]): Promise<string | null> {
  if (!supabase || !(await ensureUser())) return null
  const payload = sortMemos(memos)
    .slice(0, MAX_MEMOS)
    .map(m => ({ t: m.text.slice(0, 200), p: m.pinned }))
  const { data, error } = await supabase.rpc('save_memo_widget', { p_memos: payload })
  if (error || typeof data !== 'string') return null
  const old = getLocal<string>(WIDGET_TOKEN_KEY)
  if (old !== data) {
    setLocal(WIDGET_TOKEN_KEY, data)
    if (old) setLocal(WIDGET_STALE_KEY, true)
  }
  return data
}

export async function enableWidget(memos: Memo[]): Promise<boolean> {
  const token = await pushWidgetMemos(memos)
  if (!token) return false
  setLocal(WIDGET_STALE_KEY, false)
  setLocal(WIDGET_ON_KEY, true)
  return true
}

export async function disableWidget(): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase.rpc('delete_memo_widget')
  if (error) return false
  setLocal(WIDGET_ON_KEY, false)
  setLocal(WIDGET_TOKEN_KEY, null)
  setLocal(WIDGET_STALE_KEY, false)
  return true
}

/** 換一組新連結：舊的腳本會立刻失效 */
export async function rotateWidgetToken(): Promise<boolean> {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('rotate_memo_widget_token')
  if (error || typeof data !== 'string') return false
  setLocal(WIDGET_TOKEN_KEY, data)
  setLocal(WIDGET_STALE_KEY, false)
  return true
}

export const markScriptCopied = () => setLocal(WIDGET_STALE_KEY, false)

/** 貼到 Scriptable 的腳本；裡面有專屬 token */
export function widgetScript(token: string): string {
  const url: string = import.meta.env.VITE_SUPABASE_URL ?? ''
  const key: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
  return `// LifeMaster 小工具（Scriptable）：備忘錄；編輯小工具時 Parameter 填 today＝今日任務、作業＝TronClass 作業、月曆＝待辦月曆
// 這段裡有你的專屬連結，請不要分享給別人
const SUPABASE_URL = ${JSON.stringify(url)}
const ANON_KEY = ${JSON.stringify(key)}
const TOKEN = ${JSON.stringify(token)}
const APP_URL = ${JSON.stringify(typeof location === 'undefined' ? '' : location.origin + import.meta.env.BASE_URL)}
${SCRIPT_BODY}`
}

const SCRIPT_BODY = String.raw`
const fm = FileManager.local()
const cachePath = fm.joinPath(fm.cacheDirectory(), "lifemaster-memos.json")

async function load() {
  try {
    const req = new Request(SUPABASE_URL + "/rest/v1/rpc/get_memo_widget")
    req.method = "POST"
    req.headers = { apikey: ANON_KEY, Authorization: "Bearer " + ANON_KEY, "Content-Type": "application/json" }
    req.body = JSON.stringify({ p_token: TOKEN })
    req.timeoutInterval = 10
    const data = await req.loadJSON()
    if (data === null) return { memos: [], invalid: true }
    if (data && Array.isArray(data.memos)) {
      fm.writeString(cachePath, JSON.stringify(data))
      return data
    }
  } catch (e) {}
  // 離線時用上次的內容
  if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath))
  return { memos: [], offline: true }
}

const data = await load()
const family = config.widgetFamily || "medium"
const mode = String(args.widgetParameter || "").trim().toLowerCase()
const w = new ListWidget()
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
const fg = Color.dynamic(new Color("#1f2937"), new Color("#f3f4f6"))
const muted = Color.dynamic(new Color("#6b7280"), new Color("#9ca3af"))


function renderMemos() {
const memos = data.memos || []
const oneLine = m => m.t.replace(/\s+/g, " ").trim()
const emptyText = data.invalid ? "連結已失效，請到 LifeMaster 重新複製腳本" : data.offline ? "連不上網路" : "沒有備忘"

if (family === "accessoryInline") {
  w.addText(memos.length ? (memos[0].p ? "📌 " : "") + oneLine(memos[0]) : "📝 " + emptyText)
} else if (family === "accessoryCircular") {
  w.addAccessoryWidgetBackground = true
  const n = w.addText(String(memos.length))
  n.font = Font.boldSystemFont(22)
  n.centerAlignText()
  const label = w.addText("備忘")
  label.font = Font.systemFont(10)
  label.centerAlignText()
} else if (family === "accessoryRectangular") {
  if (!memos.length) w.addText(emptyText).font = Font.systemFont(13)
  for (const m of memos.slice(0, 3)) {
    const line = w.addText((m.p ? "📌 " : "• ") + oneLine(m))
    line.font = Font.systemFont(13)
    line.lineLimit = 1
  }
} else {
  w.backgroundColor = Color.dynamic(new Color("#fffbeb"), new Color("#1c1c1e"))
  const count = family === "small" ? 4 : family === "medium" ? 4 : 10
  const title = w.addText("📝 備忘")
  title.font = Font.boldSystemFont(14)
  title.textColor = muted
  w.addSpacer(6)
  if (!memos.length) {
    const t = w.addText(emptyText)
    t.font = Font.systemFont(14)
    t.textColor = muted
  }
  for (const m of memos.slice(0, count)) {
    const line = w.addText((m.p ? "📌 " : "• ") + oneLine(m))
    line.font = Font.systemFont(family === "small" ? 13 : 14)
    line.textColor = fg
    line.lineLimit = family === "small" ? 1 : 2
    w.addSpacer(3)
  }
  if (memos.length > count) {
    const more = w.addText("還有 " + (memos.length - count) + " 則")
    more.font = Font.systemFont(11)
    more.textColor = muted
  }
  w.addSpacer()
}
}

function dateKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function renderToday() {
  const s = data.today
  const now = new Date()
  const today = dateKey(now)
  const yesterday = dateKey(new Date(now.getTime() - 86400000))
  const emptyText = data.invalid
    ? "連結已失效，請到 LifeMaster 重新複製腳本"
    : data.offline
      ? "連不上網路"
      : "請到 LifeMaster 備忘錄頁開啟「小工具也顯示今日任務」"
  if (!s) {
    const t = w.addText(family.startsWith("accessory") ? "✅ " + emptyText : emptyText)
    t.font = Font.systemFont(13)
    t.textColor = muted
    return
  }
  // 跨日後 App 還沒打開：今天的習慣、單字都還沒開始
  const fresh = s.date === today
  const habits = (s.habits || []).map(h => ({ ...h, ok: fresh && h.ok }))
  const done = fresh ? s.habitsDone : 0
  const streak = s.streakEnd === today || s.streakEnd === yesterday ? s.streak : 0
  const words = fresh ? s.words : { done: 0, total: 0 }
  const todos = (s.todos || []).map(t => ({ ...t, late: t.d < today }))
  const todosDue = s.todosDue || 0
  const streakText = "🔥" + streak

  if (family === "accessoryInline") {
    w.addText(streakText + " ✅" + done + "/" + s.habitsTotal + (todosDue ? " 📋" + todosDue : ""))
    return
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true
    const n = w.addText(String(streak))
    n.font = Font.boldSystemFont(22)
    n.centerAlignText()
    const label = w.addText("🔥 天")
    label.font = Font.systemFont(10)
    label.centerAlignText()
    return
  }
  if (family === "accessoryRectangular") {
    const head = w.addText(streakText + "  習慣 " + done + "/" + s.habitsTotal)
    head.font = Font.boldSystemFont(13)
    const wl = w.addText("單字 " + (words.total ? words.done + "/" + words.total : "未開始") + (todosDue ? "  待辦 " + todosDue : ""))
    wl.font = Font.systemFont(12)
    if (todos.length) {
      const t = w.addText("• " + todos[0].t)
      t.font = Font.systemFont(12)
      t.lineLimit = 1
    }
    return
  }

  w.backgroundColor = Color.dynamic(new Color("#f0fdf4"), new Color("#1c1c1e"))
  const top = w.addStack()
  top.centerAlignContent()
  const title = top.addText("今日任務")
  title.font = Font.boldSystemFont(14)
  title.textColor = muted
  top.addSpacer()
  const st = top.addText(streakText)
  st.font = Font.boldSystemFont(16)
  st.textColor = streak ? new Color("#f97316") : muted
  w.addSpacer(6)

  const summary = w.addText("習慣 " + done + "/" + s.habitsTotal + "  ·  單字 " + (words.total ? words.done + "/" + words.total : "未開始") + (s.wordsDue ? "  ·  複習 " + s.wordsDue : ""))
  summary.font = Font.semiboldSystemFont(family === "small" ? 12 : 13)
  summary.textColor = fg
  summary.lineLimit = 2
  w.addSpacer(6)

  // 習慣圖示：做完的打勾
  const row = w.addStack()
  row.spacing = 4
  for (const h of habits.slice(0, family === "small" ? 5 : 8)) {
    const t = row.addText(h.ok ? "✅" : h.i)
    t.font = Font.systemFont(family === "small" ? 15 : 17)
    if (!h.ok) t.textOpacity = 0.85
  }

  if (family !== "small") {
    w.addSpacer(8)
    const shown = todos.slice(0, family === "medium" ? 2 : 5)
    if (!shown.length) {
      const t = w.addText("今天沒有到期的待辦 🎉")
      t.font = Font.systemFont(13)
      t.textColor = muted
    }
    for (const todo of shown) {
      const line = w.addText((todo.late ? "⚠️ " : "• ") + (todo.time ? todo.time + " " : "") + todo.t)
      line.font = Font.systemFont(13)
      line.textColor = todo.late ? new Color("#e11d48") : fg
      line.lineLimit = 1
      w.addSpacer(2)
    }
    if (todosDue > shown.length) {
      const more = w.addText("還有 " + (todosDue - shown.length) + " 件待辦")
      more.font = Font.systemFont(11)
      more.textColor = muted
    }
  } else if (todosDue) {
    w.addSpacer(6)
    const t = w.addText("📋 到期待辦 " + todosDue)
    t.font = Font.systemFont(12)
    t.textColor = fg
  }
  w.addSpacer()
}

// ---------- TronClass 作業（電腦上的 Tron-Do 上傳） ----------
const ORANGE = new Color("#e5652a")
const BLUE = new Color("#3b82f6")
const RED = new Color("#dc2626")
const NEW_MS = 3 * 86400000
const pad2 = n => String(n).padStart(2, "0")
const WEEK = "日一二三四五六"

function tronItems() {
  const t = data.tron
  if (!t || !Array.isArray(t.items)) return null
  const now = Date.now()
  return t.items
    .filter(i => !i.e || Date.parse(i.e) > now)
    .map(i => Object.assign({}, i, { due: i.e ? new Date(i.e) : null, isNew: !!i.a && now - Date.parse(i.a) <= NEW_MS }))
}

function leftText(d) {
  const m = Math.max(0, Math.floor((d.getTime() - Date.now()) / 60000))
  const day = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  if (day >= 1) return day + " 天"
  if (h >= 1) return h + " 小時"
  return m + " 分"
}

function dueText(d) {
  if (!d) return "無期限"
  return (d.getMonth() + 1) + "/" + d.getDate() + "（" + WEEK[d.getDay()] + "）" + pad2(d.getHours()) + ":" + pad2(d.getMinutes())
}

function urgentColor(i) {
  if (!i.due) return muted
  const ms = i.due.getTime() - Date.now()
  return ms <= 86400000 ? RED : ms <= 3 * 86400000 ? ORANGE : muted
}

// 電腦太久沒更新或 TronClass 登入過期時的提示
function tronNote() {
  const t = data.tron
  if (!t) return null
  if (t.status === "login") return "電腦上的 TronClass 登入過期了"
  const at = t.syncedAt ? Date.parse(t.syncedAt) : 0
  const h = (Date.now() - at) / 3600000
  if (at && h >= 3) return "作業清單 " + (h >= 48 ? Math.floor(h / 24) + " 天" : Math.floor(h) + " 小時") + "前更新"
  return null
}

function tronEmpty() {
  if (data.invalid) return "連結已失效，請到 LifeMaster 重新複製腳本"
  if (data.offline) return "連不上網路"
  return "還沒連上 Tron-Do：到 LifeMaster 備忘頁最下面複製連結碼"
}

function addNewTag(parent, size) {
  const tag = parent.addStack()
  tag.backgroundColor = ORANGE
  tag.cornerRadius = 3
  tag.setPadding(0, 3, 0, 3)
  const t = tag.addText("新")
  t.font = Font.boldSystemFont(size)
  t.textColor = Color.white()
}

function addNote(text) {
  const n = w.addText(text)
  n.font = Font.systemFont(10)
  n.textColor = muted
  n.lineLimit = 1
}

function renderTron() {
  const items = tronItems()
  w.url = "https://tronclass.ntou.edu.tw/user/index"
  if (!items) {
    const t = w.addText(family.startsWith("accessory") ? "📚 " + tronEmpty() : tronEmpty())
    t.font = Font.systemFont(13)
    t.textColor = muted
    return
  }
  const soon = items.filter(i => i.due && i.due.getTime() - Date.now() <= 3 * 86400000).length
  const fresh = items.filter(i => i.isNew).length
  const note = tronNote()

  if (family === "accessoryInline") {
    const i = items[0]
    w.addText(i ? "📚 " + (i.due ? leftText(i.due) + " " : "") + i.t : "📚 沒有待交作業")
    return
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true
    const n = w.addText(String(soon))
    n.font = Font.boldSystemFont(22)
    n.centerAlignText()
    const l = w.addText("3天內")
    l.font = Font.systemFont(9)
    l.centerAlignText()
    return
  }
  if (family === "accessoryRectangular") {
    const head = w.addText("📚 作業 " + items.length + (fresh ? "　新 " + fresh : ""))
    head.font = Font.boldSystemFont(13)
    for (const i of items.slice(0, 2)) {
      const l = w.addText((i.isNew ? "🆕" : "• ") + (i.due ? leftText(i.due) + " " : "") + i.t)
      l.font = Font.systemFont(12)
      l.lineLimit = 1
    }
    return
  }

  w.backgroundColor = Color.dynamic(new Color("#f2efe8"), new Color("#1c1c1e"))
  const top = w.addStack()
  top.centerAlignContent()
  const title = top.addText("TronClass 作業")
  title.font = Font.boldSystemFont(family === "small" ? 13 : 14)
  title.textColor = muted
  top.addSpacer()
  const cnt = top.addText(String(items.length))
  cnt.font = Font.boldSystemFont(16)
  cnt.textColor = soon ? ORANGE : fg
  const sub = w.addText((soon ? "3 天內截止 " + soon : "3 天內沒有截止") + (fresh ? " · 新出 " + fresh : ""))
  sub.font = Font.systemFont(11)
  sub.textColor = muted
  w.addSpacer(6)

  const count = family === "small" ? 3 : family === "medium" ? 4 : 8
  if (!items.length) {
    const t = w.addText("沒有待交作業 🎉")
    t.font = Font.systemFont(13)
    t.textColor = muted
  }
  for (const i of items.slice(0, count)) {
    if (family === "small") {
      const l = w.addText((i.isNew ? "🆕 " : "") + i.t)
      l.font = Font.systemFont(12)
      l.textColor = fg
      l.lineLimit = 1
      const d = w.addText(i.due ? "剩 " + leftText(i.due) : "無期限")
      d.font = Font.systemFont(10)
      d.textColor = urgentColor(i)
      w.addSpacer(2)
      continue
    }
    const row = w.addStack()
    row.centerAlignContent()
    row.spacing = 5
    if (i.isNew) addNewTag(row, 10)
    const t = row.addText(i.t)
    t.font = Font.systemFont(13)
    t.textColor = fg
    t.lineLimit = 1
    row.addSpacer()
    const left = row.addText(i.due ? leftText(i.due) : "—")
    left.font = Font.semiboldSystemFont(12)
    left.textColor = urgentColor(i)
    if (family === "large") {
      const c = w.addText(i.c + " · " + dueText(i.due))
      c.font = Font.systemFont(10)
      c.textColor = muted
      c.lineLimit = 1
      w.addSpacer(5)
    } else w.addSpacer(3)
  }
  if (items.length > count) {
    const more = w.addText("還有 " + (items.length - count) + " 項")
    more.font = Font.systemFont(11)
    more.textColor = muted
  }
  w.addSpacer()
  if (note) addNote(note)
}

// ---------- 待辦月曆（LifeMaster 待辦 + TronClass 作業截止日） ----------
function calData() {
  const map = {}
  const list = []
  const today = dateKey(new Date())
  const bump = (k, f) => {
    map[k] = map[k] || { todo: 0, hw: 0 }
    map[k][f]++
  }
  const s = data.today
  for (const t of (s && s.cal) || []) {
    bump(t.d, "todo")
    if (t.d >= today) list.push({ d: t.d, time: t.time || "", t: t.t, hw: false, isNew: false })
  }
  for (const i of tronItems() || []) {
    if (!i.due) continue
    const k = dateKey(i.due)
    bump(k, "hw")
    list.push({ d: k, time: pad2(i.due.getHours()) + ":" + pad2(i.due.getMinutes()), t: i.t, hw: true, isNew: i.isNew, item: i })
  }
  list.sort((a, b) => (a.d + (a.time || "99:99")).localeCompare(b.d + (b.time || "99:99")))
  return { map, list, today }
}

function dayLabel(k, today) {
  if (k === today) return "今天"
  const d = new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)))
  const tomorrow = dateKey(new Date(Date.now() + 86400000))
  if (k === tomorrow) return "明天"
  return (d.getMonth() + 1) + "/" + d.getDate() + " " + WEEK[d.getDay()]
}

function addDots(parent, ev, dot) {
  const row = parent.addStack()
  row.size = new Size(0, dot)
  row.spacing = 2
  row.addSpacer()
  if (ev && ev.hw) {
    const s = row.addStack()
    s.size = new Size(dot, dot)
    s.cornerRadius = dot / 2
    s.backgroundColor = ORANGE
  }
  if (ev && ev.todo) {
    const s = row.addStack()
    s.size = new Size(dot, dot)
    s.cornerRadius = dot / 2
    s.backgroundColor = BLUE
  }
  row.addSpacer()
}

// 一格日期：數字（今天加圓底）＋下方小圓點（橘＝作業截止、藍＝待辦）
function addDayCell(parent, date, k, ev, opt) {
  const cell = parent.addStack()
  cell.size = new Size(opt.w, opt.h)
  cell.layoutVertically()
  const top = cell.addStack()
  top.addSpacer()
  const isToday = k === opt.today
  const num = top.addStack()
  num.size = new Size(opt.font + 9, opt.font + 7)
  num.centerAlignContent()
  if (isToday) {
    num.backgroundColor = ORANGE
    num.cornerRadius = (opt.font + 7) / 2
  }
  const t = num.addText(String(date.getDate()))
  t.font = isToday || (opt.colorDays && ev) ? Font.boldSystemFont(opt.font) : Font.systemFont(opt.font)
  t.textColor = isToday ? Color.white() : opt.colorDays && ev ? (ev.hw ? ORANGE : BLUE) : fg
  if (!isToday && k < opt.today) t.textOpacity = 0.35
  if (opt.dimOther && date.getMonth() !== opt.month) t.textOpacity = 0.3
  top.addSpacer()
  if (opt.dot) {
    cell.addSpacer(2)
    addDots(cell, ev, opt.dot)
  }
}

function addWeekHeader(parent, labels, cellW, font) {
  const head = parent.addStack()
  for (const h of labels) {
    const c = head.addStack()
    c.size = new Size(cellW, font + 4)
    c.addSpacer()
    const t = c.addText(h)
    t.font = Font.systemFont(font)
    t.textColor = muted
    c.addSpacer()
  }
}

function addMonthGrid(parent, map, today, opt) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const offset = (new Date(y, m, 1).getDay() + 6) % 7
  const days = new Date(y, m + 1, 0).getDate()
  addWeekHeader(parent, ["一", "二", "三", "四", "五", "六", "日"], opt.w, opt.font - 2)
  const weeks = Math.ceil((offset + days) / 7)
  for (let wk = 0; wk < weeks; wk++) {
    const row = parent.addStack()
    for (let i = 0; i < 7; i++) {
      const n = wk * 7 + i - offset + 1
      if (n < 1 || n > days) {
        const empty = row.addStack()
        empty.size = new Size(opt.w, opt.h)
        continue
      }
      const d = new Date(y, m, n)
      const k = dateKey(d)
      addDayCell(row, d, k, map[k], Object.assign({ today, month: m }, opt))
    }
  }
  return weeks
}

function addEventRow(parent, e, today, size) {
  const row = parent.addStack()
  row.centerAlignContent()
  row.spacing = 5
  const bar = row.addStack()
  bar.size = new Size(3, size + 2)
  bar.cornerRadius = 1.5
  bar.backgroundColor = e.hw ? ORANGE : BLUE
  const when = row.addText(dayLabel(e.d, today) + (e.time ? " " + e.time : ""))
  when.font = Font.systemFont(size - 2)
  when.textColor = e.d === today ? ORANGE : muted
  if (e.isNew) addNewTag(row, size - 3)
  const t = row.addText(e.t)
  t.font = Font.systemFont(size)
  t.textColor = fg
  t.lineLimit = 1
  row.addSpacer()
}

function renderCal() {
  const { map, list, today } = calData()
  const now = new Date()
  const hint = !data.today
    ? data.invalid
      ? "連結已失效，請到 LifeMaster 重新複製腳本"
      : "待辦要到 LifeMaster 備忘頁開啟「今日任務和月曆」"
    : null

  if (family === "accessoryInline") {
    const e = list[0]
    w.addText(e ? "🗓 " + dayLabel(e.d, today) + " " + e.t : "🗓 接下來沒有安排")
    return
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true
    const n = w.addText(String(now.getDate()))
    n.font = Font.boldSystemFont(22)
    n.centerAlignText()
    const todayCount = list.filter(e => e.d === today).length
    const l = w.addText(todayCount ? todayCount + " 件" : WEEK[now.getDay()])
    l.font = Font.systemFont(10)
    l.centerAlignText()
    return
  }
  if (family === "accessoryRectangular") {
    const head = w.addText("🗓 " + (now.getMonth() + 1) + "/" + now.getDate() + " 週" + WEEK[now.getDay()])
    head.font = Font.boldSystemFont(13)
    if (!list.length) w.addText(hint || "接下來沒有安排").font = Font.systemFont(12)
    for (const e of list.slice(0, 2)) {
      const l = w.addText((e.hw ? (e.isNew ? "🆕" : "📚") : "• ") + dayLabel(e.d, today) + " " + e.t)
      l.font = Font.systemFont(12)
      l.lineLimit = 1
    }
    return
  }

  w.backgroundColor = Color.dynamic(new Color("#fbfaf7"), new Color("#1c1c1e"))
  if (APP_URL) w.url = APP_URL

  if (family === "small") {
    w.setPadding(10, 10, 10, 10)
    const title = w.addText((now.getMonth() + 1) + " 月")
    title.font = Font.boldSystemFont(13)
    title.textColor = ORANGE
    w.addSpacer(2)
    addMonthGrid(w, map, today, { w: 19, h: 16, font: 10, colorDays: true })
    w.addSpacer()
    return
  }

  const top = w.addStack()
  top.centerAlignContent()
  const title = top.addText((now.getMonth() + 1) + " 月")
  title.font = Font.boldSystemFont(15)
  title.textColor = ORANGE
  top.addSpacer(6)
  const sub = top.addText(now.getFullYear() + "　週" + WEEK[now.getDay()])
  sub.font = Font.systemFont(11)
  sub.textColor = muted
  top.addSpacer()
  const legend = top.addText("● 作業  ")
  legend.font = Font.systemFont(9)
  legend.textColor = ORANGE
  const legend2 = top.addText("● 待辦")
  legend2.font = Font.systemFont(9)
  legend2.textColor = BLUE
  w.addSpacer(4)

  const note = list.length && hint ? hint : tronNote()
  let rows
  if (family === "medium") {
    // 中尺寸放不下整個月：從今天起 7 天
    const strip = w.addStack()
    const labels = []
    const dates = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
      dates.push(d)
      labels.push(WEEK[d.getDay()])
    }
    const col = strip.addStack()
    col.layoutVertically()
    addWeekHeader(col, labels, 42, 9)
    const row = col.addStack()
    for (const d of dates) addDayCell(row, d, dateKey(d), map[dateKey(d)], { today, month: now.getMonth(), w: 42, h: 30, font: 13, dot: 5 })
    rows = note ? 2 : 3
  } else {
    const weeks = addMonthGrid(w, map, today, { w: 42, h: 30, font: 13, dot: 5 })
    rows = weeks >= 6 ? 3 : 4
  }

  w.addSpacer(6)
  if (!list.length) {
    const t = w.addText(hint || "接下來沒有安排 🎉")
    t.font = Font.systemFont(12)
    t.textColor = muted
  }
  for (const e of list.slice(0, rows)) {
    addEventRow(w, e, today, 12)
    w.addSpacer(3)
  }
  w.addSpacer()
  if (note) addNote(note)
}

const MODES = { today: "today", "今日": "today", tron: "tron", "作業": "tron", homework: "tron", cal: "cal", calendar: "cal", "月曆": "cal", "行事曆": "cal" }
const view = MODES[mode] || "memo"
if (view === "today") renderToday()
else if (view === "tron") renderTron()
else if (view === "cal") renderCal()
else renderMemos()

if (config.runsInApp) await (view === "cal" ? w.presentLarge() : w.presentMedium())
else Script.setWidget(w)
Script.complete()
`
