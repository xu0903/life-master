import { useState } from 'react'
import { Check, Download, Trash2 } from 'lucide-react'
import { TODOS_KEY } from '../data/todos'
import type { Todo } from '../data/todos'
import { WINTER_PREFIX, buildWinterPlan } from '../data/winterPlan'
import { useLocalStorage } from '../hooks/useLocalStorage'

/** 把寒假訓練計畫加進待辦。只新增還沒有的項目，已經有的（包含你改過或打勾的）不會被動到。 */
export default function WinterPlanImport() {
  const [todos, setTodos] = useLocalStorage<Todo[]>(TODOS_KEY, [])
  const [message, setMessage] = useState('')
  const existing = todos.filter(t => t.id.startsWith(WINTER_PREFIX)).length

  const add = () => {
    const have = new Set(todos.map(t => t.id))
    const fresh = buildWinterPlan().filter(t => !have.has(t.id))
    setTodos(prev => [...fresh, ...prev])
    setMessage(fresh.length ? `已新增 ${fresh.length} 則待辦（每天一則，另有國科會與多益的里程碑）` : '寒假計畫已經在待辦裡了')
  }

  const remove = () => {
    if (!confirm('會刪掉所有寒假計畫的待辦（含已打勾的），其他待辦不受影響。確定嗎？')) return
    setTodos(prev => prev.filter(t => !t.id.startsWith(WINTER_PREFIX)))
    setMessage('已移除寒假計畫的待辦')
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {existing ? `目前待辦裡有 ${existing} 則寒假計畫` : '2026/12/28–2027/2/21，每天早上 8 點提醒當天內容；多益與國科會的重要日期會提前一天提醒。'}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={add} className="flex items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 text-sm font-medium text-on-primary">
          <Download className="h-4 w-4" /> 匯入待辦
        </button>
        <button
          onClick={remove}
          disabled={!existing}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-surface-2 py-2.5 text-sm font-medium text-fg disabled:opacity-40"
        >
          <Trash2 className="h-4 w-4" /> 移除
        </button>
      </div>
      {message && (
        <p className="flex items-start gap-1 text-sm text-emerald-500">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          {message}
        </p>
      )}
    </div>
  )
}
