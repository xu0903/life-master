import type { RemindOption, Todo } from './todos'
import { toDateKey } from '../utils/date'

/** 寒假訓練計畫（2026/12/28–2027/2/21）：每天一則待辦＋里程碑，匯入時以固定 id 合併，不會重複 */
export const WINTER_PREFIX = 'winter26-'

interface Week {
  start: string
  toeic: string
  algebra: string
  tech: string
  nstc: string
}

const WEEKS: Week[] = [
  { start: '2026-12-28', toeic: '週六診斷模考，記錄聽力／閱讀分數與弱項', algebra: '聯立方程、高斯消去、矩陣運算、LU 分解', tech: 'Linux 與 Shell 腳本、Git 分支流程（EVENTOU）', nstc: '學術倫理 6 小時課、確認校內截止日、更新成績單' },
  { start: '2027-01-04', toeic: 'Part 5/6 文法與高頻單字', algebra: '向量空間、基底與維度、四個基本子空間', tech: 'Python 自動化腳本、pytest；為 EVENTOU 補單元測試', nstc: '與蔡宇軒討論；文獻回顧、研究問題與方法修訂' },
  { start: '2027-01-11', toeic: 'Part 7 閱讀速度（限時練習）', algebra: '正交性、投影、最小平方、Gram-Schmidt', tech: 'EVENTOU 容器化（Docker、docker compose）', nstc: '公開煙霧資料集跑 baseline，初步結果放進計畫書' },
  { start: '2027-01-18', toeic: '聽力 Part 3/4；週六全真模考', algebra: '行列式、特徵值與特徵向量、對角化', tech: 'GitHub Actions CI（跑測試與建置映像）', nstc: '初稿給蔡宇軒審閱；修訂經費表與時程' },
  { start: '2027-01-25', toeic: '衝刺：全真模考、整理錯題；1/30 輕量複習', algebra: '對稱矩陣與譜定理（每天 1 小時，不追進度）', tech: '每天 1 小時：Kubernetes 概念閱讀', nstc: '依意見修訂，1/28 完成定稿 v1' },
  { start: '2027-02-01', toeic: '成績公布後申請抵免進階英文；此時段改做資工所考古題', algebra: 'SVD、正定矩陣、PCA 與影像應用', tech: 'kind 或 minikube 跑 K8s 部署同一個專案', nstc: '最終檢查並送件（目標 2/7 前）' },
  { start: '2027-02-08', toeic: '資工所考古題', algebra: '線代總複習；離散：邏輯、證明、計數', tech: 'Prometheus 與 Grafana 監控；整理 GitHub 作品', nstc: '緩衝：退件補件；改做資料結構與演算法複習' },
  { start: '2027-02-15', toeic: '資工所考古題', algebra: '離散：關係、圖論基礎、遞迴', tech: '履歷與專案 README、練習面試題', nstc: '資料結構與演算法複習' },
]

const MOCKS: Record<string, string> = {
  '2027-01-02': '今天是診斷模考（約 2 小時），取代當日多益時段',
  '2027-01-09': '今天是全真模考（約 2 小時），取代當日多益時段',
  '2027-01-16': '今天是全真模考（約 2 小時），取代當日多益時段',
  '2027-01-23': '今天是全真模考（約 2 小時），取代當日多益時段',
  '2027-01-26': '今天加一次全真模考（約 2 小時）',
  '2027-01-29': '今天加一次全真模考（約 2 小時）',
  '2027-01-30': '今天只做輕量複習，明天考試，晚上確認證件與考場',
}

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

interface Milestone {
  id: string
  text: string
  date: string
  time: string
  remind: RemindOption
  note?: string
}

const MILESTONES: Milestone[] = [
  { id: 'nstc-ethics', text: '國科會：學術倫理 6 小時課＋確認校內截止日＋申請含 115-1 的成績單', date: '2026-12-31', time: '20:00', remind: 'morning', note: '送件前必須取得 6 小時學術倫理修課證明' },
  { id: 'nstc-mail', text: '寄國科會正式稿給蔡宇軒、約討論時間', date: '2027-01-03', time: '10:00', remind: 'at' },
  { id: 'nstc-v1', text: '國科會：研究問題與方法修訂版完成', date: '2027-01-10', time: '20:00', remind: '1d' },
  { id: 'nstc-draft', text: '國科會：含初步實驗結果的完整初稿', date: '2027-01-17', time: '20:00', remind: '1d' },
  { id: 'nstc-review', text: '國科會：蔡宇軒審閱後修訂版（含經費表、時程）', date: '2027-01-24', time: '20:00', remind: '1d' },
  { id: 'nstc-final', text: '國科會：定稿 v1', date: '2027-01-28', time: '20:00', remind: '1d' },
  { id: 'toeic-eve', text: '明天多益：確認證件與考場', date: '2027-01-30', time: '20:00', remind: 'at' },
  { id: 'toeic-exam', text: '多益考試（目標 850）', date: '2027-01-31', time: '08:00', remind: '1d', note: '成績公布後向應用英語研究所申請抵免進階英文' },
  { id: 'nstc-submit', text: '國科會送件目標（依研發處公告調整）', date: '2027-02-07', time: '20:00', remind: '1d' },
]

function dayNote(week: Week, dateKey: string): string {
  const toeicLabel = dateKey >= '2027-02-01' ? '資工所考古題' : '多益'
  const lines = [
    `09:00 ${toeicLabel}：${week.toeic}`,
    `10:45 線性代數／離散：${week.algebra}`,
    `14:00 技術：${week.tech}`,
    `16:15 ${dateKey >= '2027-02-08' ? '複習' : '國科會'}：${week.nstc}`,
    '20:00 演算法 1 題＋三行當日紀錄',
  ]
  if (MOCKS[dateKey]) lines.unshift(MOCKS[dateKey])
  return lines.join('\n')
}

export function buildWinterPlan(): Todo[] {
  const today = toDateKey()
  const todos: Todo[] = []
  const base = { priority: 'q2' as const, category: 'sapphire', done: false, createdDate: today }

  for (let day = parse('2026-12-28'); keyOf(day) <= '2027-02-21'; day.setDate(day.getDate() + 1)) {
    const key = keyOf(day)
    const week = [...WEEKS].reverse().find(w => w.start <= key)!
    const weekNo = WEEKS.indexOf(week) + 1
    if (day.getDay() === 0) {
      todos.push({
        ...base,
        id: `${WINTER_PREFIX}check-${key}`,
        text: `寒假週日檢查（第 ${weekNo} 週）`,
        dueDate: key,
        dueTime: '20:00',
        remind: 'at',
        note: '15 分鐘：多益模考分數、線代完成章節、國科會版本、專案 commit。落後 3 天就從技術區塊借時間；落後兩週先砍 K8s 與監控。',
      })
      continue
    }
    todos.push({
      ...base,
      id: `${WINTER_PREFIX}day-${key}`,
      text: `寒假訓練 第 ${weekNo} 週 ${day.getMonth() + 1}/${day.getDate()}`,
      dueDate: key,
      dueTime: '09:00',
      remind: 'morning',
      note: dayNote(week, key),
    })
  }

  for (const m of MILESTONES) {
    todos.push({ ...base, priority: 'q1', category: 'rose', id: `${WINTER_PREFIX}ms-${m.id}`, text: m.text, dueDate: m.date, dueTime: m.time, remind: m.remind, note: m.note })
  }
  return todos
}
