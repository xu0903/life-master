import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { ArrowDown, ArrowUp, Check, Download, Monitor, Pencil, Plus, Share, Trash2, Upload, Volume2, X } from 'lucide-react'
import {
  ACTIVITY_LINKS,
  HABIT_COLORS,
  HABIT_ICONS,
  HABIT_KINDS,
  VOCAB_HABIT,
  habitColor,
  habitIcon,
  habitKind,
  habitSummary,
  habitPlanLink,
} from '../data/habits'
import type { ActivityLink, Habit, HabitKind, HabitSettings } from '../data/habits'
import { LEVELS, WORD_INFO } from '../data/toeicWords'
import { useVocabReady, useWordLevel, useWordSource } from '../hooks/useDailyWords'
import { ADV_LEVELS, CEEC_LEVELS, GEPT_LEVELS, VOCAB_CREDIT, hasGept, sourceLabel, vocabEntries, vocabPool } from '../data/vocab'
import { useHabits } from '../hooks/useHabits'
import { useExams } from '../hooks/useExams'
import { CHECKIN_REMIND_KEY } from '../hooks/useReminders'
import { APP_BADGE_KEY, BADGE_OPTIONS, badgeSupported } from '../hooks/useAppBadge'
import type { BadgeMode } from '../hooks/useAppBadge'
import { WORD_PUSH_KEY, WORD_PUSH_TIMES } from '../utils/wordPush'
import Guide from './Guide'
import AccountPanel from './AccountPanel'
import { APP_VERSION, formatBuildTime } from '../version'
import { AutoNextToggle, DifficultyPicker } from './Practice'
import Diagnostics from './Diagnostics'
import WinterPlanImport from './WinterPlanImport'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { useSpeechSettings } from '../hooks/useSpeechSettings'
import type { AutoSpeak } from '../hooks/useSpeechSettings'
import { APP_ICONS, APP_ICON_KEY, DEFAULT_APP_ICON, appIconUrl, applyAppIcon } from '../utils/appIcon'
import { cloudEnabled } from '../utils/cloud'
import {
  CLOUD_BACKUP_EVENT,
  backupNow,
  disableCloudBackup,
  enableCloudBackup,
  formatCode,
  isCloudBackupEnabled,
  lastCloudBackup,
  normalizeCode,
  recoveryCode,
  resetRecoveryCode,
  restoreFromCode,
} from '../utils/cloudBackup'
import { PUSH_EVENT, isPushEnabled } from '../utils/push'
import { notificationPermission, requestNotificationPermission, showNotification } from '../utils/reminders'
import { speak } from '../utils/speech'
import type { Accent } from '../utils/speech'
import { THEMES } from '../themes'
import { downloadBackup, restoreBackup } from '../utils/backup'
import { diffDays, toDateKey } from '../utils/date'

function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-4 shadow-sm">
      <h2 className="font-semibold text-fg">{title}</h2>
      {desc && <p className="mt-0.5 text-xs text-muted">{desc}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** 目前版本與手動檢查更新（App 會自動更新，這裡讓使用者確認是不是最新版） */
function VersionInfo() {
  const [status, setStatus] = useState('')
  const [latest, setLatest] = useState('')
  const check = async () => {
    setStatus('檢查中…')
    try {
      // 先直接問伺服器最新版本號，一秒內就知道有沒有新版
      const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
      const { version } = (await res.json()) as { version: string }
      if (version === APP_VERSION) return setStatus('已經是最新版')
      setLatest(version)
      setStatus(`發現 v${version}，下載中…`)
      const reg = await navigator.serviceWorker?.getRegistration()
      // 新版裝好會自動接手並重新載入（main.tsx）；沒有離線快取的瀏覽器直接重新整理
      if (!reg) return window.location.reload()
      await reg.update()
      // 等太久（例如網路慢）就讓使用者自己按重新載入
      window.setTimeout(() => setStatus('還在下載，可以先按「立即重新載入」'), 8000)
    } catch {
      setStatus('檢查失敗，請確認網路')
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-surface px-4 py-3 text-sm shadow-sm">
      <span className="text-muted">
        目前版本 <span className="font-semibold text-fg">v{APP_VERSION}</span>
        <span className="ml-1 text-xs text-faint">（{formatBuildTime()} 發佈）</span>
      </span>
      <span className="flex-1" />
      {status && <span className="text-xs text-faint">{status}</span>}
      {latest ? (
        <button onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-xs text-on-primary">
          立即重新載入
        </button>
      ) : (
        <button onClick={check} className="shrink-0 rounded-lg bg-surface-2 px-2.5 py-1 text-xs text-primary-ink">
          檢查更新
        </button>
      )}
    </div>
  )
}

function ThemePicker({ themeId, onChange }: { themeId: string; onChange: (id: string) => void }) {
  const option = (id: string, name: string, preview: ReactNode) => (
    <button
      key={id}
      onClick={() => onChange(id)}
      className={`relative flex flex-col items-center gap-1.5 rounded-xl p-2 text-xs transition ${
        themeId === id ? 'bg-primary-soft font-semibold text-primary-ink ring-2 ring-primary' : 'text-muted hover:bg-surface-2'
      }`}
    >
      {preview}
      {name}
      {themeId === id && <Check className="absolute top-1 right-1 h-3.5 w-3.5" />}
    </button>
  )

  return (
    <div className="space-y-3">
      {(['light', 'dark'] as const).map(mode => (
        <div key={mode}>
          <p className="mb-1.5 text-xs font-medium text-faint">{mode === 'light' ? '☀️ 清新淺色' : '🌙 高級深色'}</p>
          <div className="grid grid-cols-4 gap-2">
            {mode === 'light' &&
              option(
                'auto',
                '跟隨系統',
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-gradient-to-br from-white from-50% to-slate-900 to-50%">
                  <Monitor className="h-4 w-4 text-slate-500" />
                </span>,
              )}
            {THEMES.filter(t => t.mode === mode).map(t =>
              option(
                t.id,
                t.name,
                <span
                  className="h-10 w-10 rounded-full border border-line"
                  style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 0 45%, ${t.swatch[1]} 45% 75%, ${t.swatch[2]} 75%)` }}
                />,
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function HabitEditor({ initial, onSave, onCancel }: { initial?: Habit; onSave: (settings: HabitSettings) => void; onCancel: () => void }) {
  const isVocab = initial?.id === VOCAB_HABIT.id
  const [kind, setKind] = useState<HabitKind>(initial ? habitKind(initial) : 'check')
  const [weekly, setWeekly] = useState(initial?.weeklyTarget ?? 0)
  const [target, setTarget] = useState(initial?.target ? String(initial.target) : '')
  const [unit, setUnit] = useState(initial?.unit ?? '')
  const [step, setStep] = useState(initial?.step ?? 1)
  const [bottle, setBottle] = useState(String(initial?.bottleMl ?? 500))
  const [perSet, setPerSet] = useState(String(initial?.perSet ?? ''))
  const [link, setLink] = useState<ActivityLink | ''>(initial?.link ?? '')
  const [remindTime, setRemindTime] = useState(initial?.remindTime ?? '')
  const [planLink, setPlanLink] = useState<'toeic' | 'none'>(initial && habitPlanLink(initial) === 'toeic' ? 'toeic' : 'none')
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon ?? 'health')
  const [color, setColor] = useState(initial ? (Object.keys(HABIT_COLORS).find(k => HABIT_COLORS[k] === habitColor(initial)) ?? 'indigo') : 'indigo')

  const num = (v: string, min: number, max: number, fallback: number) => {
    const n = Number(v)
    return Number.isFinite(n) && n >= min ? Math.min(max, n) : fallback
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const base: HabitSettings = {
      name: name.trim(),
      icon,
      color,
      remindTime: remindTime || undefined,
      planLink,
      weeklyTarget: !isVocab && weekly > 0 ? weekly : undefined,
      kind: undefined,
      target: undefined,
      unit: undefined,
      step: undefined,
      bottleMl: undefined,
      perSet: undefined,
      link: undefined,
    }
    if (isVocab || kind === 'check') return onSave({ ...base, kind: isVocab ? undefined : 'check' })
    if (kind === 'count') return onSave({ ...base, kind, target: num(target, 0.5, 999, 2), unit: unit.trim() || undefined, step })
    if (kind === 'water') return onSave({ ...base, kind, bottleMl: num(bottle, 50, 5000, 500), target: num(target, 100, 10000, 2000) })
    if (kind === 'duration') return onSave({ ...base, kind, target: num(target, 1, 1440, 30) })
    const linkInfo = ACTIVITY_LINKS.find(l => l.value === link)
    onSave({
      ...base,
      kind,
      perSet: num(perSet, 1, 9999, 1),
      target: num(target, 1, 99, 3),
      unit: unit.trim() || linkInfo?.unit || undefined,
      link: link || undefined,
    })
  }

  const fieldClass = 'rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-fg outline-none focus:border-primary'
  const numberField = (value: string, set: (v: string) => void, placeholder: string, width = 'w-20') => (
    <input
      type="number"
      inputMode="decimal"
      value={value}
      onChange={e => set(e.target.value)}
      placeholder={placeholder}
      className={`${fieldClass} ${width} text-center`}
    />
  )
  const row = (label: string, children: ReactNode) => (
    <label className="flex items-center justify-between gap-2">
      {label}
      <span className="flex items-center gap-1.5">{children}</span>
    </label>
  )

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-surface-2 p-3">
      <input
        autoFocus
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="習慣名稱，例如：早睡、伏地挺身、閱讀練習"
        maxLength={12}
        className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-fg outline-none placeholder:text-faint focus:border-primary"
      />
      {!isVocab && (
        <div className="grid grid-cols-8 gap-1.5">
          {Object.entries(HABIT_ICONS)
            .filter(([key]) => key !== 'vocab')
            .map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setIcon(key)}
                className={`flex aspect-square items-center justify-center rounded-lg transition ${
                  icon === key ? `${HABIT_COLORS[color].chip} ring-2 ring-current` : 'text-muted hover:bg-surface'
                }`}
                aria-label={key}
              >
                <Icon className="h-5 w-5" />
              </button>
            ))}
        </div>
      )}
      <div className="flex gap-2">
        {Object.entries(HABIT_COLORS).map(([key, c]) => (
          <button
            key={key}
            type="button"
            onClick={() => setColor(key)}
            className={`h-7 w-7 rounded-full ${c.dot} ${color === key ? 'ring-2 ring-fg ring-offset-2 ring-offset-surface-2' : ''}`}
            aria-label={key}
          />
        ))}
      </div>

      {!isVocab && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-faint">記錄方式</p>
          <div className="grid grid-cols-5 gap-1.5">
            {HABIT_KINDS.map(k => (
              <button
                key={k.value}
                type="button"
                onClick={() => setKind(k.value)}
                className={`rounded-lg py-1.5 text-sm transition ${kind === k.value ? 'bg-primary font-semibold text-on-primary' : 'bg-surface text-muted'}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-faint">{HABIT_KINDS.find(k => k.value === kind)?.desc}</p>
        </div>
      )}

      <div className="space-y-2 text-sm text-muted">
        {!isVocab && kind === 'count' && (
          <>
            {row(
              '每日目標',
              <>
                {numberField(target, setTarget, '2', 'w-16')}
                <input value={unit} onChange={e => setUnit(e.target.value)} maxLength={4} placeholder="單位" className={`${fieldClass} w-16 text-center`} />
              </>,
            )}
            {row(
              '每按一次',
              <select value={step} onChange={e => setStep(Number(e.target.value))} className={fieldClass}>
                <option value={1}>+1</option>
                <option value={0.5}>+0.5</option>
              </select>,
            )}
          </>
        )}
        {!isVocab && kind === 'water' && (
          <>
            {row('水壺 / 杯子容量', <>{numberField(bottle, setBottle, '500')} ml</>)}
            {row('每日目標', <>{numberField(target, setTarget, '2000')} ml</>)}
            <p className="text-xs text-faint">首頁可以按「+1 瓶」或「+½」，自動換算成毫升</p>
          </>
        )}
        {!isVocab && kind === 'duration' && (
          <>
            {row('每日目標', <>{numberField(target, setTarget, '30')} 分鐘</>)}
            <p className="text-xs text-faint">首頁可以按「計時」開始 / 結束，也能在番茄鐘選這個習慣，專注完自動記入</p>
          </>
        )}
        {!isVocab && kind === 'sets' && (
          <>
            {row(
              '自動計算來源',
              <select value={link} onChange={e => setLink(e.target.value as ActivityLink | '')} className={fieldClass}>
                <option value="">不自動（自己按）</option>
                {ACTIVITY_LINKS.map(l => (
                  <option key={l.value} value={l.value}>
                    App 內的{l.label}
                  </option>
                ))}
              </select>,
            )}
            {row(
              '每組',
              <>
                {numberField(perSet, setPerSet, link ? '2' : '15', 'w-16')}
                <input
                  value={unit}
                  onChange={e => setUnit(e.target.value)}
                  maxLength={4}
                  placeholder={ACTIVITY_LINKS.find(l => l.value === link)?.unit ?? '下'}
                  className={`${fieldClass} w-16 text-center`}
                />
              </>,
            )}
            {row('每日組數', <>{numberField(target, setTarget, '3', 'w-16')} 組</>)}
            <p className="text-xs text-faint">
              {link ? '例如每組 2 題 × 2 組：今天在 App 裡寫完 4 題就自動完成' : '例如伏地挺身每組 15 下 × 3 組，做完一組按一下'}
            </p>
          </>
        )}
        {!isVocab &&
          row(
            '頻率',
            <select value={weekly} onChange={e => setWeekly(Number(e.target.value))} className={fieldClass}>
              <option value={0}>每天</option>
              {[1, 2, 3, 4, 5, 6].map(n => (
                <option key={n} value={n}>
                  每週 {n} 次
                </option>
              ))}
            </select>,
          )}
        {!isVocab &&
          row(
            '連動菜單',
            <select value={planLink} onChange={e => setPlanLink(e.target.value as 'toeic' | 'none')} className={fieldClass}>
              <option value="none">不連動</option>
              <option value="toeic">多益菜單</option>
            </select>,
          )}
        {row(
          '每天提醒時間',
          <>
            {remindTime && (
              <button type="button" onClick={() => setRemindTime('')} className="text-xs text-faint underline">
                清除
              </button>
            )}
            <input type="time" value={remindTime} onChange={e => setRemindTime(e.target.value)} className={fieldClass} />
          </>,
        )}
        {remindTime && !isPushEnabled() && <p className="text-xs text-amber-600 dark:text-amber-400">要先在「通知」開啟通知，提醒才會送出</p>}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm text-muted">
          取消
        </button>
        <button type="submit" className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-on-primary">
          儲存
        </button>
      </div>
    </form>
  )
}

function HabitManager() {
  const { habits, add, update, remove, move } = useHabits()
  const [editing, setEditing] = useState<string | null>(null)

  return (
    <div className="space-y-2">
      {habits.map((h, i) => {
        const Icon = habitIcon(h)
        if (editing === h.id) {
          return (
            <HabitEditor
              key={h.id}
              initial={h}
              onSave={settings => {
                update(h.id, h.id === VOCAB_HABIT.id ? { name: settings.name, color: settings.color, remindTime: settings.remindTime } : settings)
                setEditing(null)
              }}
              onCancel={() => setEditing(null)}
            />
          )
        }
        return (
          <div key={h.id} className="flex items-center gap-2 rounded-xl bg-surface-2 p-2">
            <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${habitColor(h).chip}`}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-fg">
              {h.name}
              {h.id === VOCAB_HABIT.id && <span className="ml-1 text-xs text-faint">（自動打卡）</span>}
              <span className="block text-xs text-faint">
                {[habitSummary(h), h.weeklyTarget ? `每週 ${h.weeklyTarget} 次` : ''].filter(Boolean).join('・')}
              </span>
            </span>
            <button onClick={() => move(h.id, -1)} disabled={i === 0} className="p-1.5 text-faint disabled:opacity-30" aria-label="上移">
              <ArrowUp className="h-4 w-4" />
            </button>
            <button onClick={() => move(h.id, 1)} disabled={i === habits.length - 1} className="p-1.5 text-faint disabled:opacity-30" aria-label="下移">
              <ArrowDown className="h-4 w-4" />
            </button>
            <button onClick={() => setEditing(h.id)} className="p-1.5 text-muted" aria-label="編輯">
              <Pencil className="h-4 w-4" />
            </button>
            {h.id !== VOCAB_HABIT.id && (
              <button
                onClick={() => confirm(`確定刪除「${h.name}」？打卡紀錄也會一起刪除。`) && remove(h.id)}
                className="p-1.5 text-faint hover:text-rose-500"
                aria-label="刪除"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )
      })}
      {editing === 'new' ? (
        <HabitEditor
          onSave={settings => {
            add(settings)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button
          onClick={() => setEditing('new')}
          className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-line py-2.5 text-sm text-muted"
        >
          <Plus className="h-4 w-4" /> 新增習慣
        </button>
      )}
    </div>
  )
}

function AppIconPicker() {
  const [iconId, setIconId] = useLocalStorage(APP_ICON_KEY, DEFAULT_APP_ICON)
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

  const choose = (id: number) => {
    setIconId(id)
    applyAppIcon(id)
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        {APP_ICONS.map(icon => (
          <button key={icon.id} onClick={() => choose(icon.id)} className="flex flex-col items-center gap-1.5 text-xs">
            <span className={`relative block rounded-[22%] ${iconId === icon.id ? 'ring-3 ring-primary ring-offset-2 ring-offset-surface' : ''}`}>
              <img src={appIconUrl(icon.id)} alt={icon.name} className="aspect-square w-full rounded-[22%] shadow-md" loading="lazy" />
              {iconId === icon.id && (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-on-primary">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </span>
            <span className={iconId === icon.id ? 'font-semibold text-primary-ink' : 'text-muted'}>{icon.name}</span>
          </button>
        ))}
      </div>

      <div className="space-y-1.5 rounded-xl bg-amber-400/15 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
        <p className="font-semibold">換圖示前請先看這裡</p>
        <ul className="list-disc space-y-1 pl-4">
          <li>主畫面上的圖示是在「加入主畫面」的那一刻決定的，在這裡選了不會自動更新已經加好的圖示。</li>
          <li>
            要換圖示：用 <span className="font-semibold">Safari</span> 打開這個網站 → 在這裡選好圖示 → 刪掉主畫面上舊的 LifeMaster → 再「加入主畫面」一次。
          </li>
          <li>主畫面 App 和 Safari 的資料是分開的，所以一定要在 Safari 裡選，在主畫面 App 裡選的不會帶過去。</li>
          <li>刪掉舊的主畫面 App 會一併清掉裡面的資料。請先在下方「資料備份」開啟雲端備份並記下還原碼（或匯出備份檔），重新加入後再還原。</li>
          <li>重新加入後要再開一次通知，推播才會恢復。</li>
          <li>通知裡顯示的小圖示固定是預設那一張。</li>
        </ul>
        {standalone && <p className="font-semibold">你現在是從主畫面 App 開啟的，在這裡選的圖示只會影響 App 內的顯示。</p>}
      </div>
    </div>
  )
}

function WordSourcePicker() {
  const [source, setSource] = useWordSource()
  const [level, setLevel] = useWordLevel()
  const vocabReady = useVocabReady(true)
  const entries = vocabReady ? vocabEntries() : null

  const allLists = [
    { value: 'toeic', label: '多益' },
    { value: 'ceec', label: '學測 7000' },
    { value: 'adv', label: '進階字彙' },
    { value: 'gept', label: '全民英檢' },
  ] as const
  // 英檢字表要等 LTTC 授權才會放進資料；資料裡沒有英檢字表時不顯示這個選項
  const lists = allLists.filter(l => l.value !== 'gept' || hasGept())
  const levels = source.list === 'ceec' ? CEEC_LEVELS : source.list === 'adv' ? ADV_LEVELS : GEPT_LEVELS
  const count = (min: number, max: number) =>
    entries?.filter(e => {
      const lv = source.list === 'ceec' ? e.ceec : source.list === 'adv' ? e.adv : e.gept
      return lv >= min && lv <= max
    }).length

  const pickList = (list: (typeof lists)[number]['value']) =>
    setSource(list === 'toeic' ? { list } : { list, min: 1, max: list === 'ceec' ? 6 : list === 'adv' ? 2 : 3 })

  return (
    <div className="space-y-3">
      <Segmented value={source.list} options={[...lists]} onChange={pickList} />

      {source.list === 'toeic' ? (
        <div className="space-y-2">
          {LEVELS.map(l => (
            <button
              key={l.value}
              onClick={() => setLevel(l.value)}
              className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition ${
                level === l.value ? 'bg-primary-soft ring-2 ring-primary' : 'bg-surface-2'
              }`}
            >
              <span>
                <span className={`font-semibold ${level === l.value ? 'text-primary-ink' : 'text-fg'}`}>{l.label}</span>
                <span className="ml-2 text-xs text-muted">{l.desc}</span>
              </span>
              <span className="text-xs text-muted">{(vocabPool(source, l.value) ?? WORD_INFO.filter(w => w.level <= l.value)).length} 字</span>
            </button>
          ))}
          <p className="text-xs text-faint">每日單字會先抽最常考的字；多益擴充字表由 AI 依主題整理，解釋可能有誤</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted">點選要練的級別範圍（點起點再點終點）</p>
          <div className={`grid gap-2 ${levels.length === 6 ? 'grid-cols-6' : 'grid-cols-3'}`}>
            {levels.map(l => {
              const inRange = l.value >= source.min && l.value <= source.max
              return (
                <button
                  key={l.value}
                  onClick={() => {
                    // 點在範圍外 → 擴大範圍；點範圍的端點 → 只留這一級
                    if (l.value < source.min) setSource({ ...source, min: l.value })
                    else if (l.value > source.max) setSource({ ...source, max: l.value })
                    else setSource({ ...source, min: l.value, max: l.value })
                  }}
                  className={`rounded-xl py-2.5 text-sm transition ${inRange ? 'bg-primary font-semibold text-on-primary' : 'bg-surface-2 text-muted'}`}
                >
                  {l.label}
                </button>
              )
            })}
          </div>
          <p className="text-sm text-fg">
            {sourceLabel(source)}：{entries ? `${count(source.min, source.max)} 字` : '字表載入中…'}
          </p>
          <p className="text-[11px] leading-relaxed text-faint">{VOCAB_CREDIT}</p>
        </div>
      )}
    </div>
  )
}

function ExamManager() {
  const { exams, add, remove } = useExams()
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const today = toDateKey()
  const sorted = [...exams].sort((a, b) => a.date.localeCompare(b.date))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !date) return
    add(name.trim().slice(0, 12), date)
    setName('')
    setDate('')
  }

  return (
    <div className="space-y-3">
      {sorted.length > 0 && (
        <ul className="space-y-1.5">
          {sorted.map(e => {
            const days = diffDays(today, e.date)
            return (
              <li key={e.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-fg">{e.name}</span>
                <span className="text-xs text-muted tabular-nums">{e.date}</span>
                <span className={`w-16 text-right text-xs tabular-nums ${days < 0 ? 'text-faint' : 'text-primary-ink'}`}>
                  {days < 0 ? '已結束' : days === 0 ? '今天' : `${days} 天後`}
                </span>
                <button onClick={() => remove(e.id)} className="p-1 text-faint hover:text-rose-500" aria-label="刪除考試">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          maxLength={12}
          placeholder="考試名稱，例如：學測、英檢中級、期中考"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-fg outline-none placeholder:text-faint focus:border-primary"
        />
        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          className="w-36 rounded-xl border border-line bg-surface px-2 py-2 text-sm text-fg outline-none focus:border-primary"
        />
        <button type="submit" disabled={!name.trim() || !date} className="rounded-xl bg-primary px-3 text-on-primary disabled:opacity-40" aria-label="新增考試">
          <Plus className="h-4 w-4" />
        </button>
      </form>
      <p className="text-xs text-faint">每天要練多少，可以到「管理習慣」新增「組數」習慣，例如閱讀 2 題 × 2 組，會依你在 App 裡的練習自動完成</p>
    </div>
  )
}

function CloudBackup() {
  const read = () => ({ enabled: isCloudBackupEnabled(), last: lastCloudBackup(), code: recoveryCode() })
  const [state, setState] = useState(read)
  const [busy, setBusy] = useState(false)
  const [showCode, setShowCode] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [input, setInput] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const onChange = () => setState(read())
    window.addEventListener(CLOUD_BACKUP_EVENT, onChange)
    return () => window.removeEventListener(CLOUD_BACKUP_EVENT, onChange)
  }, [])

  if (!cloudEnabled) return null

  const run = async (task: () => Promise<boolean>, okText: string) => {
    setBusy(true)
    const ok = await task()
    setBusy(false)
    setMessage(ok ? { ok: true, text: okText } : { ok: false, text: '連線失敗，請確認網路後再試一次' })
    return ok
  }

  const enable = async () => {
    if (await run(enableCloudBackup, '已開啟自動備份，請把還原碼抄下來或截圖保存')) setShowCode(true)
  }

  const resetCode = async () => {
    if (!confirm('換一組新的還原碼？舊的還原碼會立刻失效。')) return
    await run(resetRecoveryCode, '已換成新的還原碼')
  }

  const restore = async (e: FormEvent) => {
    e.preventDefault()
    if (!confirm('還原會用雲端備份覆蓋這台裝置目前的資料，確定要繼續嗎？')) return
    setBusy(true)
    const result = await restoreFromCode(input)
    setBusy(false)
    if (result === 'invalid') setMessage({ ok: false, text: '還原碼不正確，請再確認一次' })
    else if (result === 'offline') setMessage({ ok: false, text: '連線失敗，請確認網路後再試一次' })
    else {
      setMessage({ ok: true, text: `已還原 ${result} 個項目，重新載入中…` })
      setTimeout(() => location.reload(), 800)
    }
  }

  return (
    <div className="mb-4 space-y-3 border-b border-line pb-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-fg">雲端自動備份</p>
          <p className="text-xs text-muted">
            {state.enabled
              ? state.last
                ? `上次備份：${new Date(state.last).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                : '尚未備份'
              : '換手機或清除 Safari 資料後，用還原碼就能把資料和房間找回來'}
          </p>
        </div>
        <button
          disabled={busy}
          onClick={state.enabled ? disableCloudBackup : enable}
          className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium disabled:opacity-40 ${
            state.enabled ? 'bg-surface-2 text-muted' : 'bg-primary text-on-primary'
          }`}
        >
          {state.enabled ? '關閉' : '開啟'}
        </button>
      </div>

      {state.enabled && state.code && (
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="text-xs text-muted">還原碼（請抄下來或截圖，遺失就無法還原）</p>
          <p className="mt-1 font-mono text-lg font-semibold tracking-wider text-fg">{showCode ? formatCode(state.code) : '••••-••••-••••-••••'}</p>
          <div className="mt-2 flex gap-4 text-sm text-primary-ink">
            <button onClick={() => setShowCode(v => !v)}>{showCode ? '隱藏' : '顯示'}</button>
            <button disabled={busy} onClick={() => run(backupNow, '已備份到雲端')}>
              立即備份
            </button>
            <button disabled={busy} onClick={resetCode}>
              換一組
            </button>
          </div>
        </div>
      )}

      {restoring ? (
        <form onSubmit={restore} className="space-y-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value.toUpperCase())}
            placeholder="輸入還原碼"
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-center font-mono text-base tracking-wider text-fg outline-none placeholder:text-faint focus:border-primary"
          />
          <button
            type="submit"
            disabled={busy || normalizeCode(input).length < 16}
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-medium text-on-primary disabled:opacity-40"
          >
            從雲端還原
          </button>
        </form>
      ) : (
        <button onClick={() => setRestoring(true)} className="text-sm text-primary-ink">
          我有還原碼，要把資料還原到這台裝置
        </button>
      )}

      {message && (
        <p className={`flex items-start gap-1 text-sm ${message.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
          {message.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <X className="mt-0.5 h-4 w-4 shrink-0" />}
          {message.text}
        </p>
      )}
    </div>
  )
}

function Backup() {
  const [lastBackup, setLastBackup] = useLocalStorage<string>('lifemaster.lastBackup', '')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const today = toDateKey()
  const daysSince = lastBackup ? diffDays(lastBackup, today) : null

  const exportData = () => {
    downloadBackup(`lifemaster-backup-${today}.json`)
    setLastBackup(today)
    setMessage({ ok: true, text: '已匯出備份檔，建議存到 iCloud 雲碟或傳給自己。' })
  }

  const importData = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!confirm('匯入會用備份檔覆蓋目前的資料，確定要繼續嗎？')) return
    try {
      const count = await restoreBackup(file)
      setMessage({ ok: true, text: `已還原 ${count} 個項目，重新載入中…` })
      setTimeout(() => location.reload(), 800)
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error && err.message.includes('LifeMaster') ? err.message : '檔案格式錯誤，無法匯入' })
    }
  }

  return (
    <div className="space-y-3">
      <p className={`text-sm ${daysSince === null || daysSince > 7 ? 'text-amber-600 dark:text-amber-400' : 'text-muted'}`}>
        {daysSince === null ? '⚠️ 還沒有備份過' : daysSince === 0 ? '✅ 今天已備份' : `上次備份：${daysSince} 天前`}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={exportData} className="flex items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 text-sm font-medium text-on-primary">
          <Download className="h-4 w-4" /> 匯出備份
        </button>
        <button
          onClick={() => fileInput.current?.click()}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-surface-2 py-2.5 text-sm font-medium text-fg"
        >
          <Upload className="h-4 w-4" /> 匯入備份
        </button>
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" onChange={importData} className="hidden" />
      {message && (
        <p className={`flex items-start gap-1 text-sm ${message.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
          {message.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <X className="mt-0.5 h-4 w-4 shrink-0" />}
          {message.text}
        </p>
      )}
    </div>
  )
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-surface-2 p-1">
      {options.map(o => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-lg py-2 text-sm transition ${value === o.value ? 'bg-surface font-semibold text-primary-ink shadow-sm' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function SpeechSettingsPanel() {
  const [settings, setSettings] = useSpeechSettings()

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-xs font-medium text-faint">預設口音</p>
        <Segmented<Accent>
          value={settings.accent}
          onChange={accent => setSettings(s => ({ ...s, accent }))}
          options={[
            { value: 'en-US', label: '🇺🇸 美式' },
            { value: 'en-GB', label: '🇬🇧 英式' },
            { value: 'en-AU', label: '🇦🇺 澳式' },
          ]}
        />
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-faint">翻卡朗讀</p>
        <Segmented<AutoSpeak>
          value={settings.autoSpeak}
          onChange={autoSpeak => setSettings(s => ({ ...s, autoSpeak }))}
          options={[
            { value: 'every', label: '每次翻卡' },
            { value: 'first', label: '第一次翻' },
            { value: 'off', label: '不朗讀' },
          ]}
        />
      </div>
      <button onClick={() => speak('Welcome to LifeMaster', settings.accent)} className="flex items-center gap-1.5 text-sm text-primary-ink">
        <Volume2 className="h-4 w-4" /> 試聽
      </button>
    </div>
  )
}

function NotificationPanel() {
  const [permission, setPermission] = useState(notificationPermission())
  const [tested, setTested] = useState<boolean | null>(null)
  const [pushOn, setPushOn] = useState(isPushEnabled)

  useEffect(() => {
    const onChange = () => setPushOn(isPushEnabled())
    window.addEventListener(PUSH_EVENT, onChange)
    return () => window.removeEventListener(PUSH_EVENT, onChange)
  }, [])

  const status = {
    granted: '✅ 已開啟',
    denied: '⛔ 已被關閉，請到 iPhone 設定 → 通知 → LifeMaster 開啟',
    default: '尚未開啟',
    unsupported: '⚠️ 目前無法使用：iPhone 需先「加入主畫面」並從主畫面打開 App（iOS 16.4 以上）',
  }[permission]

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">狀態：{status}</p>
      {permission === 'granted' && (
        <p className={`text-xs ${pushOn ? 'text-emerald-500' : 'text-faint'}`}>
          {pushOn
            ? '背景推播已啟用：App 關著也會準時提醒'
            : cloudEnabled
              ? '背景推播尚未啟用，目前只有 App 開著時會提醒（請確認是從主畫面開啟且有網路）'
              : '尚未設定雲端服務，目前只有 App 開著時會提醒'}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          disabled={permission !== 'default'}
          onClick={async () => setPermission(await requestNotificationPermission())}
          className="rounded-xl bg-primary py-2.5 text-sm font-medium text-on-primary disabled:opacity-40"
        >
          開啟通知
        </button>
        <button
          disabled={permission !== 'granted'}
          onClick={async () => setTested(await showNotification('LifeMaster 測試通知', '看到這則通知代表提醒功能正常 🎉'))}
          className="rounded-xl bg-surface-2 py-2.5 text-sm font-medium text-fg disabled:opacity-40"
        >
          發送測試通知
        </button>
      </div>
      {tested === false && <p className="text-xs text-rose-500">測試通知發送失敗，請確認權限設定</p>}
      <CheckinReminder pushOn={pushOn} />
      <WordPushSettings pushOn={pushOn} />
      <BadgeSettings granted={permission === 'granted'} />
    </div>
  )
}

/** 推播單字卡：預設關閉，自己選時段才會發 */
function WordPushSettings({ pushOn }: { pushOn: boolean }) {
  const [times, setTimes] = useLocalStorage<string[]>(WORD_PUSH_KEY, [])
  const toggle = (t: string) => setTimes(prev => (prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t].sort()))
  return (
    <div className="border-t border-line pt-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-fg">📘 推播單字卡</p>
          <p className="text-xs text-muted">
            {times.length ? `每天 ${times.join('、')} 推一個還不熟的字，點開翻答案` : '目前關閉，不會收到任何單字推播'}
          </p>
        </div>
        {times.length ? (
          <button onClick={() => setTimes([])} className="shrink-0 rounded-full bg-surface-2 px-3.5 py-1.5 text-sm text-muted">
            關閉
          </button>
        ) : (
          <button onClick={() => setTimes(['12:30'])} className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-on-primary">
            開啟
          </button>
        )}
      </div>
      {times.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {WORD_PUSH_TIMES.map(t => (
            <button
              key={t}
              onClick={() => toggle(t)}
              className={`rounded-full px-3 py-1.5 text-sm tabular-nums ${times.includes(t) ? 'bg-primary font-semibold text-on-primary' : 'bg-surface-2 text-muted'}`}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {times.length > 0 && !pushOn && <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">需要先開啟上方的通知，單字卡才會送出</p>}
    </div>
  )
}

/** 主畫面圖示上的數字：預設關閉 */
function BadgeSettings({ granted }: { granted: boolean }) {
  const [mode, setMode] = useLocalStorage<BadgeMode>(APP_BADGE_KEY, 'off')
  return (
    <div className="border-t border-line pt-3">
      <p className="text-sm font-medium text-fg">🔴 圖示上的數字</p>
      <p className="text-xs text-muted">在主畫面的 App 圖示右上角顯示待辦數量，打開 App 時更新</p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {BADGE_OPTIONS.map(o => (
          <button
            key={o.value}
            onClick={() => setMode(o.value)}
            className={`rounded-xl py-2 text-xs ${mode === o.value ? 'bg-primary font-semibold text-on-primary' : 'bg-surface-2 text-muted'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {mode !== 'off' && !badgeSupported && <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">這個環境不支援，iPhone 需要從主畫面打開 App（iOS 16.4 以上）</p>}
      {mode !== 'off' && badgeSupported && !granted && <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">iPhone 要先開啟上方的通知，圖示才會顯示數字</p>}
    </div>
  )
}

/** 每日打卡提醒：自己選時間，預設關閉 */
function CheckinReminder({ pushOn }: { pushOn: boolean }) {
  const [time, setTime] = useLocalStorage(CHECKIN_REMIND_KEY, '')
  return (
    <div className="border-t border-line pt-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-fg">每日打卡提醒</p>
          <p className="text-xs text-muted">{time ? `每天 ${time}，當天習慣還沒全部完成時提醒你` : '目前關閉'}</p>
        </div>
        {time ? (
          <button onClick={() => setTime('')} className="shrink-0 rounded-full bg-surface-2 px-3.5 py-1.5 text-sm text-muted">
            關閉
          </button>
        ) : (
          <button onClick={() => setTime('21:00')} className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-on-primary">
            開啟
          </button>
        )}
      </div>
      {time && (
        <input
          type="time"
          value={time}
          onChange={e => e.target.value && setTime(e.target.value)}
          className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base text-fg outline-none focus:border-primary"
        />
      )}
      {time && !pushOn && <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">需要先開啟上方的通知，提醒才會送出</p>}
    </div>
  )
}

export default function Settings({ themeId, onThemeChange }: { themeId: string; onThemeChange: (id: string) => void }) {
  return (
    <div className="space-y-4">
      <VersionInfo />
      <Section title="👤 帳號" desc="手機、平板登入同一個帳號，資料自動同步">
        <AccountPanel />
      </Section>
      <Section title="📖 使用指南" desc="用截圖一步一步介紹每個功能">
        <Guide />
      </Section>
      <Section title="🎨 主題配色">
        <ThemePicker themeId={themeId} onChange={onThemeChange} />
      </Section>

      <Section title="🌱 App 圖示" desc="選一個喜歡的圖示，加入主畫面時會用這一張">
        <AppIconPicker />
      </Section>

      <Section title="🔊 發音" desc="翻卡時自動念出單字；卡片上的喇叭按鈕也會把預設口音排在前面">
        <SpeechSettingsPanel />
      </Section>

      <Section title="🔔 通知" desc="開啟後 App 關著也會收到待辦提醒、習慣提醒與夥伴的督促；也可以在任務裡用「加到 iPhone 行事曆」">
        <NotificationPanel />
      </Section>

      <Section title="🃏 刷題" desc="和刷題頁的開關同步，在哪邊改都一樣">
        <div className="space-y-3">
          <AutoNextToggle />
          <DifficultyPicker />
        </div>
      </Section>
      <Section title="🎯 每日單字" desc="選擇每日 10 字與刷題題庫的範圍，明天抽題起生效">
        <WordSourcePicker />
      </Section>

      <Section title="📅 我的考試" desc="可以加好幾個考試，習慣打卡頁會顯示最近三個的倒數天數">
        <ExamManager />
      </Section>

      <Section title="✅ 管理習慣" desc="新增、改名、換圖示顏色、調整順序；也能設定每週次數、每日目標與提醒時間">
        <HabitManager />
      </Section>

      <Section title="寒假訓練計畫" desc="把寒假每日練習、國科會與多益的里程碑加進待辦，由待辦提醒通知你">
        <WinterPlanImport />
      </Section>

      <Section title="💾 資料備份" desc="資料存在這台裝置的瀏覽器裡；開啟雲端備份，或定期匯出檔案，清除 Safari 資料或換手機時才不會遺失">
        <CloudBackup />
        <Backup />
      </Section>

      <Section title="📄 來源與授權">
        <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted">
          <li>TOEIC® is a registered trademark of ETS. This product is not endorsed or approved by ETS. 本 App 為非官方的多益練習工具。</li>
          <li>閱讀、聽力、文法題目與解析皆為原創，非 ETS 官方試題；部分內容以 AI 輔助編寫，若發現錯誤歡迎回報。</li>
          <li>聽力語音為 AI 合成，非真人錄音。</li>
          <li>{VOCAB_CREDIT}</li>
          <li>App 圖示以 AI 影像工具生成。</li>
        </ul>
      </Section>

      <Section title="🩺 環境檢查" desc="收不到通知或資料一直消失時，看這裡哪一項是紅字；也可以複製結果傳給開發者">
        <Diagnostics />
      </Section>

      <Section title="📱 加到 iPhone 主畫面">
        <ol className="list-inside list-decimal space-y-1 text-sm text-muted">
          <li>用 Safari 打開這個網站</li>
          <li>
            點下方的分享按鈕 <Share className="inline h-4 w-4" />
          </li>
          <li>選「加入主畫面」</li>
        </ol>
        <p className="mt-2 text-xs text-faint">加入後會全螢幕開啟，也能在沒有網路時使用。</p>
      </Section>
    </div>
  )
}
