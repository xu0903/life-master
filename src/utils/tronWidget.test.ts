import { describe, expect, it, vi } from 'vitest'
vi.mock('./cloud', () => ({ supabase: null, ensureUser: async () => false }))
import { encodeLinkCode, isNewItem, openItems } from './tronWidget'
import type { TronItem } from './tronWidget'
import { buildCalendarItems } from './todayWidget'
import type { Todo } from '../data/todos'

const item = (k: string, e: string | null, a: string | null = null): TronItem => ({ k, ty: 'homework', c: '作業系統', t: k, e, a, u: '' })

describe('tronWidget', () => {
  const now = Date.parse('2026-12-08T09:00:00Z')

  it('3 天內出的作業標新', () => {
    expect(isNewItem(item('a', null, '2026-12-06T09:00:00Z'), now)).toBe(true)
    expect(isNewItem(item('b', null, '2026-12-05T08:00:00Z'), now)).toBe(false)
    expect(isNewItem(item('c', null, null), now)).toBe(false)
  })

  it('只留還沒截止的，依截止時間排序，沒有期限的排最後', () => {
    const r = openItems([item('none', null), item('late', '2026-12-07T00:00:00Z'), item('far', '2026-12-20T00:00:00Z'), item('soon', '2026-12-09T00:00:00Z')], now)
    expect(r.map(i => i.k)).toEqual(['soon', 'far', 'none'])
  })

  it('連結碼可以還原成網址、金鑰和上傳碼（中文也不會壞）', () => {
    const code = encodeLinkCode('https://abc.supabase.co/', 'anon.key-測試', '0f8fad5b-d9cb-469f-a165-70867728950e')
    expect(code).toMatch(/^TRONDO1\.[A-Za-z0-9_-]+$/)
    const b64 = code.slice(8).replace(/-/g, '+').replace(/_/g, '/')
    const json = new TextDecoder().decode(Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), c => c.charCodeAt(0)))
    expect(JSON.parse(json)).toEqual({ u: 'https://abc.supabase.co', a: 'anon.key-測試', k: '0f8fad5b-d9cb-469f-a165-70867728950e' })
  })
})

describe('buildCalendarItems', () => {
  const todo = (text: string, dueDate: string | undefined, extra: Partial<Todo> = {}): Todo =>
    ({ id: text, text, priority: 'q2', category: '', done: false, createdDate: '2026-12-01', dueDate, ...extra }) as Todo

  it('本月 1 號到 6 週後的未完成待辦，重複任務展開', () => {
    const r = buildCalendarItems(
      [
        todo('上個月', '2026-11-30'),
        todo('本月逾期', '2026-12-02'),
        todo('明天', '2026-12-09', { dueTime: '09:00' }),
        todo('完成了', '2026-12-09', { done: true }),
        todo('太遠', '2027-02-01'),
        todo('沒日期', undefined),
        todo('每週', '2026-12-10', { repeat: 'weekly' }),
      ],
      '2026-12-08',
    )
    expect(r.filter(t => t.t !== '每週').map(t => t.t)).toEqual(['本月逾期', '明天'])
    expect(r.find(t => t.t === '明天')?.time).toBe('09:00')
    expect(r.filter(t => t.t === '每週').map(t => t.d)).toEqual(['2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31', '2027-01-07', '2027-01-14'])
  })
})
