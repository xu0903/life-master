import { ensureUser, supabase } from './cloud'

/**
 * TronClass 作業（Tron-Do）：電腦 Chrome 的 Tron-Do 擴充功能每次同步後，用「連結碼」把作業清單上傳到 Supabase，
 * LifeMaster 和 iPhone 小工具再讀出來顯示。TronClass 登入要驗證碼，手機自己抓不到，所以借電腦那一份。
 */

/** 這台裝置複製過連結碼（只當作「已連線」的提示，不跟帳號同步：sync.ts 的 LOCAL_ONLY 以 lifemaster.memoWidget 開頭） */
export const TRON_LINKED_KEY = 'lifemaster.memoWidgetTron'

/** 幾天內出的作業標「新」（和 Tron-Do 擴充功能一致） */
export const NEW_DAYS = 3

export interface TronItem {
  /** type:id */
  k: string
  /** homework / exam / questionnaire … */
  ty: string
  /** 課程名稱 */
  c: string
  /** 標題 */
  t: string
  /** 截止時間（ISO）；沒有期限為 null */
  e: string | null
  /** 作業出現的時間（開放時間或 Tron-Do 第一次看到）；不知道為 null */
  a: string | null
  /** TronClass 作業頁網址 */
  u: string
}

export interface TronData {
  v: number
  /** login = 電腦上的 TronClass 登入過期了 */
  status: 'ok' | 'login'
  syncedAt: string | null
  items: TronItem[]
}

export const TYPE_LABEL: Record<string, string> = {
  homework: '作業',
  exam: '測驗',
  questionnaire: '問卷',
  feedback: '回饋',
  vote: '投票',
  classroom: '課堂互動',
}

export function isNewItem(item: Pick<TronItem, 'a'>, now = Date.now()): boolean {
  if (!item.a) return false
  const t = Date.parse(item.a)
  return !Number.isNaN(t) && now - t <= NEW_DAYS * 86400000 && t <= now + 60000
}

/** 還沒截止的作業，依截止時間排序（沒有期限的排最後） */
export function openItems(items: TronItem[], now = Date.now()): TronItem[] {
  const due = (i: TronItem) => (i.e ? Date.parse(i.e) : Infinity)
  return items.filter(i => due(i) > now).sort((a, b) => due(a) - due(b))
}

/** 連結碼：TRONDO1. + base64url(JSON)，貼到 Tron-Do 的設定裡 */
export function encodeLinkCode(url: string, anonKey: string, key: string): string {
  const json = JSON.stringify({ u: url.replace(/\/+$/, ''), a: anonKey, k: key })
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
  return `TRONDO1.${b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

function codeFor(key: unknown): string | null {
  const url: string = import.meta.env.VITE_SUPABASE_URL ?? ''
  const anon: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
  if (typeof key !== 'string' || !url || !anon) return null
  return encodeLinkCode(url, anon, key)
}

/** 取得連結碼（第一次會建立）；失敗回傳 null */
export async function getLinkCode(): Promise<string | null> {
  if (!supabase || !(await ensureUser())) return null
  const { data, error } = await supabase.rpc('get_tron_push_key')
  return error ? null : codeFor(data)
}

/** 換一組連結碼：電腦上舊的設定立刻失效 */
export async function rotateLinkCode(): Promise<string | null> {
  if (!supabase || !(await ensureUser())) return null
  const { data, error } = await supabase.rpc('rotate_tron_push_key')
  return error ? null : codeFor(data)
}

/** 中斷連線：雲端的作業清單一起刪掉 */
export async function disconnectTron(): Promise<boolean> {
  if (!supabase || !(await ensureUser())) return false
  const { error } = await supabase.rpc('delete_tron_widget')
  return !error
}

/** 讀自己的作業清單；還沒連線或讀不到回傳 null */
export async function fetchMyTron(): Promise<{ data: TronData; updatedAt: string } | null> {
  if (!supabase || !(await ensureUser())) return null
  const { data, error } = await supabase.rpc('get_my_tron')
  if (error || !data || typeof data !== 'object') return null
  const d = data as { data: TronData | null; updatedAt: string }
  if (!d.data || !Array.isArray(d.data.items)) return null
  return { data: d.data, updatedAt: d.updatedAt }
}

/** 「剩 2 天 3 小時」 */
export function fmtLeft(ms: number): string {
  if (ms <= 0) return '已截止'
  const m = Math.floor(ms / 60000)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  if (d >= 1) return `剩 ${d} 天${h ? ` ${h} 小時` : ''}`
  if (h >= 1) return `剩 ${h} 小時`
  return `剩 ${m % 60} 分鐘`
}
