import { getAll, getOne, notify, put, putMany, uid } from './db'
import { bestStreak, DAY, masteryOf, MAX_BOX, totalSeconds } from './stats'
import type {
  Material,
  Profile,
  Question,
  QuestionProgress,
  SessionAnswer,
  SessionMode,
  StudySession,
  Subject,
  XpEvent,
} from './types'

export const XP = {
  correct: 10,
  correctSecondTry: 5,
  quizDone: 20,
  testDone: 30,
  reviewDone: 15,
  examDone: 40,
} as const

/* intervals (days) for each mastery box – a simple Leitner system */
const INTERVALS = [0, 1, 2, 4, 8, 16]

export function nextProgress(
  prev: QuestionProgress | undefined,
  q: Question,
  correct: boolean,
  secondTry: boolean,
  now = Date.now(),
): QuestionProgress {
  const p: QuestionProgress = prev
    ? { ...prev }
    : {
        questionId: q.id,
        profileId: q.profileId,
        attempts: 0,
        correct: 0,
        wrong: 0,
        lastAnsweredAt: 0,
        lastResult: null,
        box: 0,
        nextReviewAt: 0,
      }
  p.attempts++
  p.lastAnsweredAt = now
  if (correct && !secondTry) {
    p.correct++
    p.box = Math.min(MAX_BOX, p.box + 1)
    p.lastResult = 'correct'
  } else if (correct && secondTry) {
    // got there with a hint: counts as correct, but mastery does not grow
    p.correct++
    p.wrong++
    p.box = Math.max(0, p.box - 1)
    p.lastResult = 'correct'
  } else {
    p.wrong++
    p.box = Math.max(0, p.box - 2)
    p.lastResult = 'wrong'
  }
  p.nextReviewAt = now + INTERVALS[p.box] * DAY
  return p
}

export async function recordAnswer(q: Question, correct: boolean, secondTry: boolean) {
  const prev = await getOne<QuestionProgress>('progress', q.id)
  const next = nextProgress(prev, q, correct, secondTry)
  await put('progress', next, true)
  return next
}

export async function addXp(profileId: string, amount: number, reason: string) {
  if (amount <= 0) return null
  const profile = await getOne<Profile>('profiles', profileId)
  if (!profile) return null
  const ev: XpEvent = { id: uid(), profileId, amount, reason, at: Date.now() }
  await put('xp', ev, true)
  await put('profiles', { ...profile, xp: profile.xp + amount, lastActiveAt: Date.now() }, true)
  return ev
}

export const COMPLETION_XP: Record<SessionMode, number> = {
  learn: 0,
  quiz: XP.quizDone,
  test: XP.testDone,
  review: XP.reviewDone,
  exam: XP.examDone,
}

export async function saveSession(s: Omit<StudySession, 'id'>) {
  const session: StudySession = { ...s, id: uid() }
  await put('sessions', session, true)
  return session
}

/* ---------------- achievements ---------------- */

export interface AchievementDef {
  id: string
  title: string
  description: string
  icon: string // lucide icon name
  tier: 'bronze' | 'silver' | 'gold'
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_quiz', title: 'Pierwszy quiz', description: 'Ukończ swój pierwszy quiz.', icon: 'Sparkles', tier: 'bronze' },
  { id: 'first_material', title: 'Własna biblioteka', description: 'Dodaj pierwszy materiał.', icon: 'BookOpen', tier: 'bronze' },
  { id: 'author_25', title: 'Autor pytań', description: 'Dodaj 25 własnych pytań.', icon: 'PenLine', tier: 'silver' },
  { id: 'correct_10', title: '10 poprawnych', description: 'Udziel 10 poprawnych odpowiedzi.', icon: 'Check', tier: 'bronze' },
  { id: 'correct_50', title: '50 poprawnych', description: 'Udziel 50 poprawnych odpowiedzi.', icon: 'CheckCheck', tier: 'silver' },
  { id: 'correct_100', title: '100 poprawnych', description: 'Udziel 100 poprawnych odpowiedzi.', icon: 'Medal', tier: 'gold' },
  { id: 'correct_500', title: '500 poprawnych', description: 'Udziel 500 poprawnych odpowiedzi.', icon: 'Crown', tier: 'gold' },
  { id: 'review_master', title: 'Mistrz powtórek', description: 'Ukończ 10 sesji powtórkowych.', icon: 'RotateCcw', tier: 'silver' },
  { id: 'streak_3', title: 'Rozgrzewka', description: 'Ucz się 3 dni z rzędu.', icon: 'Flame', tier: 'bronze' },
  { id: 'regular', title: 'Regularny uczeń', description: 'Ucz się 7 dni z rzędu.', icon: 'CalendarCheck', tier: 'silver' },
  { id: 'streak_30', title: 'Żelazna seria', description: 'Ucz się 30 dni z rzędu.', icon: 'Mountain', tier: 'gold' },
  { id: 'subject_master', title: 'Mistrz przedmiotu', description: 'Opanuj przedmiot w 90% (min. 10 pytań).', icon: 'GraduationCap', tier: 'gold' },
  { id: 'perfect_test', title: 'Perfekcyjny test', description: 'Rozwiąż test na 100% (min. 5 pytań).', icon: 'Target', tier: 'silver' },
  { id: 'exam_first', title: 'Próba generalna', description: 'Ukończ pierwszy zestaw egzaminacyjny.', icon: 'FileCheck', tier: 'silver' },
  { id: 'time_5h', title: '5 godzin nauki', description: 'Spędź łącznie 5 godzin na nauce.', icon: 'Clock', tier: 'silver' },
  { id: 'level_5', title: 'Poziom 5', description: 'Osiągnij 5. poziom.', icon: 'TrendingUp', tier: 'bronze' },
  { id: 'level_10', title: 'Poziom 10', description: 'Osiągnij 10. poziom.', icon: 'Rocket', tier: 'gold' },
]

export async function checkAchievements(profileId: string, levelOf: (xp: number) => number): Promise<AchievementDef[]> {
  const profile = await getOne<Profile>('profiles', profileId)
  if (!profile) return []
  const [sessions, questions, materials, progress, subjects] = await Promise.all([
    getAll<StudySession>('sessions', profileId),
    getAll<Question>('questions', profileId),
    getAll<Material>('materials', profileId),
    getAll<QuestionProgress>('progress', profileId),
    getAll<Subject>('subjects', profileId),
  ])
  const correct = sessions.reduce((a, s) => a + s.answers.filter((x: SessionAnswer) => x.correct).length, 0)
  const quizzes = sessions.filter((s) => s.mode === 'quiz' || s.mode === 'test').length
  const reviews = sessions.filter((s) => s.mode === 'review').length
  const best = bestStreak(sessions)
  const progressMap = new Map(progress.map((p) => [p.questionId, p]))
  const subjectMastered = subjects.some((sub) => {
    const qs = questions.filter((q) => q.subjectId === sub.id)
    return qs.length >= 10 && (masteryOf(qs, progressMap) ?? 0) >= 0.9
  })
  const perfect = sessions.some(
    (s) => (s.mode === 'test' || s.mode === 'exam') && s.total >= 5 && s.correctCount === s.total,
  )
  const level = levelOf(profile.xp)

  const cond: Record<string, boolean> = {
    first_quiz: quizzes >= 1,
    first_material: materials.length >= 1,
    author_25: questions.length >= 25,
    correct_10: correct >= 10,
    correct_50: correct >= 50,
    correct_100: correct >= 100,
    correct_500: correct >= 500,
    review_master: reviews >= 10,
    streak_3: best >= 3,
    regular: best >= 7,
    streak_30: best >= 30,
    subject_master: subjectMastered,
    perfect_test: perfect,
    exam_first: sessions.some((s) => s.mode === 'exam'),
    time_5h: totalSeconds(sessions) >= 5 * 3600,
    level_5: level >= 5,
    level_10: level >= 10,
  }
  const fresh = ACHIEVEMENTS.filter((a) => cond[a.id] && !profile.badges[a.id])
  if (fresh.length) {
    const badges = { ...profile.badges }
    const now = Date.now()
    fresh.forEach((a) => (badges[a.id] = now))
    await put('profiles', { ...profile, badges }, true)
  }
  notify()
  return fresh
}

export async function touchSubject(subjectId: string) {
  const s = await getOne<Subject>('subjects', subjectId)
  if (s) await put('subjects', { ...s, lastOpenedAt: Date.now() })
}

export async function touchMaterial(m: Material) {
  await put('materials', { ...m, lastOpenedAt: Date.now() }, true)
  if (m.subjectId) {
    const s = await getOne<Subject>('subjects', m.subjectId)
    if (s) await put('subjects', { ...s, lastOpenedAt: Date.now() }, true)
  }
}

export { putMany }
