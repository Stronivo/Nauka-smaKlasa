import type { Question, QuestionProgress, StudySession, XpEvent } from './types'

export const DAY = 86_400_000

export function dayKey(ts: number) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function startOfDay(ts = Date.now()) {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/* ---------------- levels ---------------- */

export function xpToNext(level: number) {
  return 100 + (level - 1) * 40
}

export function levelInfo(xp: number) {
  let level = 1
  let floor = 0
  while (xp >= floor + xpToNext(level)) {
    floor += xpToNext(level)
    level++
  }
  const need = xpToNext(level)
  const into = xp - floor
  return { level, into, need, pct: Math.min(1, into / need), floor }
}

export function levelTitle(level: number) {
  if (level >= 30) return 'Mistrz wiedzy'
  if (level >= 20) return 'Ekspert'
  if (level >= 14) return 'Znawca'
  if (level >= 9) return 'Ambitny uczeń'
  if (level >= 5) return 'Systematyczny'
  if (level >= 3) return 'Rozkręcony'
  return 'Początkujący'
}

/* ---------------- streaks & time ---------------- */

export function activeDays(sessions: StudySession[]) {
  return new Set(sessions.map((s) => dayKey(s.startedAt)))
}

export function streak(sessions: StudySession[], now = Date.now()) {
  const days = activeDays(sessions)
  let count = 0
  let cursor = startOfDay(now)
  if (!days.has(dayKey(cursor))) cursor -= DAY // yesterday still keeps the streak alive
  while (days.has(dayKey(cursor))) {
    count++
    cursor -= DAY
  }
  return count
}

export function bestStreak(sessions: StudySession[]) {
  const days = [...activeDays(sessions)].sort()
  let best = 0
  let cur = 0
  let prev: number | null = null
  for (const k of days) {
    const [y, m, d] = k.split('-').map(Number)
    const t = new Date(y, m - 1, d).getTime()
    cur = prev !== null && Math.round((t - prev) / DAY) === 1 ? cur + 1 : 1
    best = Math.max(best, cur)
    prev = t
  }
  return best
}

export function totalSeconds(sessions: StudySession[]) {
  return sessions.reduce((a, s) => a + (s.durationSec || 0), 0)
}

export function formatDuration(sec: number) {
  if (sec < 60) return `${Math.round(sec)} s`
  const m = Math.round(sec / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${r} min` : `${h} h`
}

export interface DayStat {
  key: string
  date: Date
  xp: number
  seconds: number
  correct: number
  wrong: number
  sessions: number
}

export function lastDays(n: number, sessions: StudySession[], xp: XpEvent[], now = Date.now()): DayStat[] {
  const map = new Map<string, DayStat>()
  const out: DayStat[] = []
  for (let i = n - 1; i >= 0; i--) {
    const t = startOfDay(now) - i * DAY
    const st: DayStat = { key: dayKey(t), date: new Date(t), xp: 0, seconds: 0, correct: 0, wrong: 0, sessions: 0 }
    map.set(st.key, st)
    out.push(st)
  }
  for (const s of sessions) {
    const st = map.get(dayKey(s.startedAt))
    if (!st) continue
    st.seconds += s.durationSec
    st.sessions++
    st.correct += s.answers.filter((a) => a.correct).length
    st.wrong += s.answers.filter((a) => !a.correct).length
  }
  for (const e of xp) {
    const st = map.get(dayKey(e.at))
    if (st) st.xp += e.amount
  }
  return out
}

export function xpToday(xp: XpEvent[], now = Date.now()) {
  const k = dayKey(now)
  return xp.filter((e) => dayKey(e.at) === k).reduce((a, e) => a + e.amount, 0)
}

/* ---------------- mastery ---------------- */

export const MAX_BOX = 5

export function questionMastery(p: QuestionProgress | undefined) {
  if (!p || !p.attempts) return 0
  return p.box / MAX_BOX
}

export function masteryOf(questions: Question[], progress: Map<string, QuestionProgress>) {
  if (!questions.length) return null
  const sum = questions.reduce((a, q) => a + questionMastery(progress.get(q.id)), 0)
  return sum / questions.length
}

export function isDue(p: QuestionProgress | undefined, now = Date.now()) {
  if (!p || !p.attempts) return false
  return p.lastResult === 'wrong' || p.nextReviewAt <= now
}

export function difficulty(p: QuestionProgress) {
  // higher = harder; wrong ratio weighted by number of attempts
  const ratio = p.wrong / Math.max(1, p.attempts)
  return ratio * Math.log2(1 + p.attempts) + (p.lastResult === 'wrong' ? 0.5 : 0)
}

export function pct(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return `${Math.round(v * 100)}%`
}

export function relativeDay(ts: number) {
  const diff = Math.round((startOfDay() - startOfDay(ts)) / DAY)
  if (diff === 0) return 'dziś'
  if (diff === 1) return 'wczoraj'
  if (diff < 7) return `${diff} dni temu`
  return new Date(ts).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })
}
