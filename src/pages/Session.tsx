import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, Clock, Flame, GraduationCap, Home, Play, RotateCcw, Sparkles, ThumbsUp, Timer, Trophy, X } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { QuestionCard, type CardResult } from '../components/QuestionCard'
import { confirmDialog, cx, EmptyState, ProgressBar, Ring, SubjectGlyph } from '../components/ui'
import { Inline } from '../components/Note'
import { getOne, notify, put } from '../lib/db'
import { COMPLETION_XP, nextProgress, saveSession, XP } from '../lib/learning'
import { correctAnswerText, shuffle, type Response } from '../lib/grading'
import { difficulty, formatDuration, isDue, questionMastery } from '../lib/stats'
import { play } from '../lib/sound'
import type { Question, QuestionProgress, SessionMode, StudySession } from '../lib/types'

const MODE_LABEL: Record<SessionMode, string> = { learn: 'Nauka', quiz: 'Quiz', test: 'Test', review: 'Powtórka', exam: 'Egzamin' }

interface Slot {
  result: CardResult | null
  snapshot: QuestionProgress | undefined | null // null = not yet captured
  xp: number
}

export default function Session() {
  const [params] = useSearchParams()
  const { data, dataLoaded } = useApp()
  const mode = (params.get('mode') ?? 'quiz') as SessionMode
  const key = params.toString()

  // build the question list once per URL (not on every data change)
  const built = useRef<{ key: string; list: Question[]; title: string; timeLimitMin: number; subjectId: string | null; topicId: string | null; examSetId: string | null; materialId: string | null } | null>(null)
  if (dataLoaded && built.current?.key !== key) {
    built.current = { key, ...buildSession(params, data) }
  }
  if (!dataLoaded || !built.current) return <div className="min-h-dvh bg-paper" />
  const { key: _k, ...cfg } = built.current
  return <Runner key={key} mode={mode} {...cfg} />
}

function buildSession(params: URLSearchParams, data: ReturnType<typeof useApp>['data']) {
  const mode = (params.get('mode') ?? 'quiz') as SessionMode
  const subjectId = params.get('subject') || null
  const topicId = params.get('topic') || null
  const materialId = params.get('material') || null
  const setId = params.get('set') || null
  const ids = params.get('ids')?.split(',').filter(Boolean)
  const countParam = params.get('count')
  const count = countParam === 'all' ? Infinity : Number(countParam) || 0
  const now = Date.now()

  let list = data.questions
  let title = MODE_LABEL[mode]
  let timeLimitMin = Number(params.get('time')) || 0

  if (setId) {
    const set = data.examSets.find((s) => s.id === setId)
    const byId = new Map(data.questions.map((q) => [q.id, q]))
    list = (set?.questionIds ?? []).map((id) => byId.get(id)).filter(Boolean) as Question[]
    title = set?.name ?? 'Zestaw egzaminacyjny'
    timeLimitMin = set?.timeLimitMin ?? 0
    return { list, title, timeLimitMin, subjectId: set?.subjectId ?? null, topicId: null, examSetId: setId, materialId: null }
  }
  if (ids?.length) {
    const s = new Set(ids)
    list = list.filter((q) => s.has(q.id))
    title = `${MODE_LABEL[mode]}: wybrane pytania`
  }
  if (materialId) {
    list = list.filter((q) => q.materialId === materialId)
    const m = data.materials.find((x) => x.id === materialId)
    if (m) title = m.title
  }
  if (subjectId) {
    list = list.filter((q) => q.subjectId === subjectId)
    if (!materialId) title = data.subjects.find((s) => s.id === subjectId)?.name ?? title
  }
  if (topicId) {
    list = list.filter((q) => q.topicId === topicId)
    if (!materialId) title = data.topics.find((t) => t.id === topicId)?.name ?? title
  }
  if (!subjectId && !topicId && !materialId && !ids) title = mode === 'review' ? 'Powtórka' : `${MODE_LABEL[mode]}: wszystkie przedmioty`

  if (mode === 'review') {
    list = list
      .filter((q) => isDue(data.progress.get(q.id), now))
      .sort((a, b) => difficulty(data.progress.get(b.id)!) - difficulty(data.progress.get(a.id)!))
    list = list.slice(0, count || 25)
    title = subjectId || topicId ? `Powtórka: ${title}` : 'Powtórka'
  } else if (mode === 'test') {
    list = shuffle(list)
    if (count && count !== Infinity) list = list.slice(0, count)
  } else {
    // quiz: weakest first, then a bit of randomness
    if (params.get('order') !== 'seq') {
      list = shuffle(list).sort((a, b) => questionMastery(data.progress.get(a.id)) - questionMastery(data.progress.get(b.id)))
    }
    const limit = count || 20
    if (limit !== Infinity) list = list.slice(0, limit)
    if (params.get('order') !== 'seq') list = shuffle(list)
  }
  return { list, title, timeLimitMin, subjectId, topicId, examSetId: null, materialId }
}

function Runner({ mode, list, title, timeLimitMin, subjectId, topicId, examSetId, materialId }: { mode: SessionMode; list: Question[]; title: string; timeLimitMin: number; subjectId: string | null; topicId: string | null; examSetId: string | null; materialId: string | null }) {
  const profile = useProfile()
  const { data, reward, checkBadges, settings } = useApp()
  const navigate = useNavigate()
  const isTestLike = mode === 'test' || mode === 'exam'
  const [started, setStarted] = useState(!isTestLike)
  const [idx, setIdx] = useState(0)
  const [slots, setSlots] = useState<Slot[]>(() => list.map(() => ({ result: null, snapshot: null, xp: 0 })))
  const slotsRef = useRef(slots)
  slotsRef.current = slots
  const [finished, setFinished] = useState<StudySession | null>(null)
  const startedAt = useRef(Date.now())
  const [now, setNow] = useState(Date.now())
  const savingRef = useRef(false)

  useEffect(() => {
    if (!started || finished) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [started, finished])

  useEffect(() => {
    if (started) startedAt.current = Date.now()
  }, [started])

  const elapsed = Math.max(0, Math.round((now - startedAt.current) / 1000))
  const remaining = timeLimitMin ? timeLimitMin * 60 - elapsed : null
  const sessionXp = slots.reduce((a, s) => a + s.xp, 0)
  const answeredCount = slots.filter((s) => s.result).length
  const correctCount = slots.filter((s) => s.result?.correct).length

  /** Records (or re-records) the answer for a question, computing progress from the pre-session snapshot. */
  const handleResult = useCallback(
    async (i: number, r: CardResult) => {
      const q = list[i]
      let snap = slotsRef.current[i].snapshot
      if (snap === null) snap = (await getOne<QuestionProgress>('progress', q.id)) ?? undefined
      const progress = nextProgress(snap ?? undefined, q, r.correct, r.secondTry)
      await put('progress', progress, true)
      const xpFor = r.correct ? (r.secondTry ? XP.correctSecondTry : XP.correct) : 0
      const diff = xpFor - slotsRef.current[i].xp
      const next = slotsRef.current.map((s, j) => (j === i ? { result: r, snapshot: snap as QuestionProgress | undefined, xp: xpFor } : s))
      slotsRef.current = next
      setSlots(next)
      if (diff > 0) await reward(diff, `Poprawna odpowiedź`, { silent: true })
      notify()
    },
    [list, reward],
  )

  const finish = useCallback(
    async (completed: boolean) => {
      if (savingRef.current) return null
      const cur = slotsRef.current
      const answers = cur
        .map((s, i) => (s.result ? { questionId: list[i].id, correct: s.result.correct, secondTry: s.result.secondTry, response: s.result.response } : null))
        .filter(Boolean) as StudySession['answers']
      if (!answers.length && !completed) return null
      savingRef.current = true
      const bonus = completed ? COMPLETION_XP[mode] : 0
      const xpEarned = cur.reduce((a, s) => a + s.xp, 0) + bonus
      const session = await saveSession({
        profileId: profile.id,
        mode,
        subjectId,
        topicId,
        examSetId,
        materialId,
        title,
        startedAt: startedAt.current,
        endedAt: Date.now(),
        durationSec: Math.round((Date.now() - startedAt.current) / 1000),
        total: completed ? list.length : answers.length,
        correctCount: answers.filter((a) => a.correct).length,
        xpEarned,
        answers,
      })
      if (bonus) await reward(bonus, `Ukończono: ${MODE_LABEL[mode].toLowerCase()}`)
      else await checkBadges()
      notify()
      return session
    },
    [list, mode, profile.id, subjectId, topicId, examSetId, materialId, title, reward, checkBadges],
  )

  const complete = useCallback(async () => {
    const s = await finish(true)
    if (s) {
      play('finish')
      setFinished(s)
    }
  }, [finish])

  // exam timer
  useEffect(() => {
    if (remaining !== null && remaining <= 0 && started && !finished) complete()
  }, [remaining, started, finished, complete])

  const leave = async () => {
    if (finished || answeredCount === 0) return navigate(-1)
    if (settings.confirmBeforeLeave) {
      const ok = await confirmDialog({
        title: 'Przerwać sesję?',
        body: `Odpowiedziałeś na ${answeredCount} z ${list.length} pytań. Te odpowiedzi i zdobyte XP zostaną zapisane, ale bez bonusu za ukończenie.`,
        confirmLabel: 'Przerwij',
      })
      if (!ok) return
    }
    await finish(false)
    navigate(-1)
  }

  // save partial progress if the tab is closed mid-session
  useEffect(() => {
    const h = () => {
      if (!finished && slotsRef.current.some((s) => s.result)) finish(false)
    }
    window.addEventListener('pagehide', h)
    return () => window.removeEventListener('pagehide', h)
  }, [finish, finished])

  // leaving the screen any other way (back button, link) also keeps partial progress
  const finishRef = useRef(finish)
  finishRef.current = finish
  useEffect(() => () => void finishRef.current(false), [])

  if (!list.length) {
    return (
      <Shell title={title} mode={mode} onClose={() => navigate(-1)}>
        <EmptyState
          title={mode === 'review' ? 'Nic do powtórzenia' : 'Brak pytań'}
          body={
            mode === 'review'
              ? 'Wszystkie pytania są na bieżąco. Rozwiązuj quizy — pytania, z którymi masz kłopot, same tu trafią.'
              : 'W wybranym zakresie nie ma jeszcze pytań. Dodaj je ręcznie na podstawie swoich materiałów.'
          }
          action={
            <>
              <button className="btn btn-outline" onClick={() => navigate(-1)}>
                Wróć
              </button>
              {mode !== 'review' && (
                <Link className="btn btn-primary" to={`/pytania/nowe${subjectId ? `?subject=${subjectId}${topicId ? `&topic=${topicId}` : ''}` : ''}`}>
                  Dodaj pytanie
                </Link>
              )}
            </>
          }
        />
      </Shell>
    )
  }

  if (finished) {
    return (
      <Summary
        session={finished}
        list={list}
        slots={slots}
        mode={mode}
        onAccept={async (i) => {
          const s = slots[i]
          if (!s.result) return
          const r: CardResult = { ...s.result, correct: true, response: { ...(s.result.response as any), selfAccepted: true } as Response }
          await handleResult(i, r)
          const answers = finished.answers.map((a) => (a.questionId === list[i].id ? { ...a, correct: true } : a))
          const upd = { ...finished, answers, correctCount: answers.filter((a) => a.correct).length, xpEarned: finished.xpEarned + XP.correct }
          await put('sessions', upd)
          setFinished(upd)
        }}
        onRetryWrong={(ids) => navigate(`/sesja?mode=quiz&ids=${ids.join(',')}&order=seq`, { replace: true })}
        onAgain={() => navigate(0)}
        onHome={() => navigate('/', { replace: true })}
      />
    )
  }

  if (!started) {
    return (
      <Shell title={title} mode={mode} onClose={() => navigate(-1)}>
        <div className="card anim-rise mx-auto max-w-xl p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-paper">{mode === 'exam' ? <GraduationCap size={26} /> : <Timer size={26} />}</span>
          <div className="kicker mt-6">{MODE_LABEL[mode]}</div>
          <h1 className="display mt-2 text-[2.2rem]">{title}</h1>
          <div className="num mt-6 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line py-4">
            <div>
              <div className="title text-2xl">{list.length}</div>
              <div className="text-xs text-ink-3">pytań</div>
            </div>
            <div>
              <div className="title text-2xl">{timeLimitMin ? `${timeLimitMin} min` : '—'}</div>
              <div className="text-xs text-ink-3">limit czasu</div>
            </div>
            <div>
              <div className="title text-2xl">+{COMPLETION_XP[mode]}</div>
              <div className="text-xs text-ink-3">XP za ukończenie</div>
            </div>
          </div>
          <ul className="mx-auto mt-6 max-w-sm space-y-1.5 text-left text-sm text-ink-2">
            <li>• Każde pytanie ma jedną próbę.</li>
            <li>• Wyniki i wyjaśnienia zobaczysz na końcu.</li>
            <li>• Za każdą poprawną odpowiedź: +{XP.correct} XP.</li>
          </ul>
          <button className="btn btn-primary btn-lg mt-8 w-full" onClick={() => setStarted(true)}>
            <Play size={17} fill="currentColor" /> Rozpocznij
          </button>
        </div>
      </Shell>
    )
  }

  const q = list[idx]
  const subject = data.subjects.find((s) => s.id === q.subjectId)
  const topic = data.topics.find((t) => t.id === q.topicId)

  return (
    <Shell
      title={title}
      mode={mode}
      onClose={leave}
      progress={(idx + (slots[idx].result && !isTestLike ? 1 : 0)) / list.length}
      right={
        <div className="num flex items-center gap-3 text-sm font-semibold">
          {remaining !== null ? (
            <span className={cx('flex items-center gap-1.5 rounded-full px-2.5 py-1', remaining < 60 ? 'bg-bad-soft text-bad' : 'bg-surface-2')}>
              <Clock size={14} /> {Math.floor(Math.max(0, remaining) / 60)}:{String(Math.max(0, remaining) % 60).padStart(2, '0')}
            </span>
          ) : (
            <span className="hidden items-center gap-1.5 text-ink-3 sm:flex">
              <Clock size={14} /> {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
            </span>
          )}
          {!isTestLike && (
            <span className="flex items-center gap-1 text-accent">
              <Sparkles size={14} /> {sessionXp}
            </span>
          )}
        </div>
      }
    >
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
          <span className="num font-bold">
            Pytanie {idx + 1} <span className="text-ink-3">z {list.length}</span>
          </span>
          {subject && (
            <span className="ml-auto flex items-center gap-1.5 text-ink-3">
              <SubjectGlyph subject={subject} size={20} /> {subject.name}
              {topic && ` · ${topic.name}`}
            </span>
          )}
          {!isTestLike && correctCount > 0 && (
            <span className="flex items-center gap-1 text-good">
              <Flame size={14} /> {correctCount}
            </span>
          )}
        </div>
        <div key={q.id} className="anim-rise">
          <QuestionCard
            question={q}
            mode={isTestLike ? 'test' : 'quiz'}
            onResult={(r) => handleResult(idx, r)}
            onDone={async () => {
              if (idx + 1 >= list.length) await complete()
              else setIdx(idx + 1)
            }}
          />
        </div>
        {isTestLike && (
          <div className="mt-10 flex flex-wrap justify-center gap-1.5">
            {list.map((_, i) => (
              <span key={i} className={cx('h-2 w-2 rounded-full', i === idx ? 'bg-ink' : slots[i].result ? 'bg-ink-3' : 'bg-surface-3')} />
            ))}
          </div>
        )}
      </div>
    </Shell>
  )
}

function Shell({ title, mode, onClose, children, progress, right }: { title: string; mode: SessionMode; onClose: () => void; children: React.ReactNode; progress?: number; right?: React.ReactNode }) {
  return (
    <div className="grain min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3 sm:px-6">
          <button className="btn btn-ghost btn-icon -ml-2" onClick={onClose} aria-label="Zakończ sesję">
            <X size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="kicker">{MODE_LABEL[mode]}</div>
            <div className="truncate text-sm font-bold">{title}</div>
          </div>
          {right}
        </div>
        {progress !== undefined && <ProgressBar value={progress} height={3} color="var(--accent)" className="!rounded-none" />}
      </header>
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">{children}</main>
    </div>
  )
}

function Summary({
  session,
  list,
  slots,
  mode,
  onAccept,
  onRetryWrong,
  onAgain,
  onHome,
}: {
  session: StudySession
  list: Question[]
  slots: Slot[]
  mode: SessionMode
  onAccept: (i: number) => void
  onRetryWrong: (ids: string[]) => void
  onAgain: () => void
  onHome: () => void
}) {
  const total = session.total || 1
  const score = session.correctCount / total
  const wrongIds = list.filter((_, i) => slots[i].result && !slots[i].result!.correct).map((q) => q.id)
  const unanswered = list.filter((_, i) => !slots[i].result).length
  const verdict = score === 1 ? 'Perfekcyjnie!' : score >= 0.85 ? 'Świetny wynik!' : score >= 0.6 ? 'Dobra robota' : score >= 0.4 ? 'Jest postęp' : 'Warto powtórzyć'
  const showDetails = mode === 'test' || mode === 'exam' || wrongIds.length > 0
  return (
    <Shell title={session.title} mode={mode} onClose={onHome}>
      <div className="mx-auto max-w-2xl">
        <section className="card anim-pop p-7 text-center sm:p-10">
          <Ring value={score} size={132} stroke={10} color={score >= 0.6 ? 'var(--good)' : score >= 0.4 ? 'var(--warn)' : 'var(--bad)'}>
            <div>
              <div className="num display text-4xl">{Math.round(score * 100)}%</div>
            </div>
          </Ring>
          <h1 className="display mt-6 text-[2.2rem]">{verdict}</h1>
          <p className="mt-2 text-ink-2">
            {session.correctCount} z {session.total} poprawnie
            {unanswered > 0 && ` · ${unanswered} bez odpowiedzi`}
          </p>
          <div className="num mt-7 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line py-4">
            <div>
              <div className="title flex items-center justify-center gap-1 text-2xl text-accent">
                <Sparkles size={18} /> {session.xpEarned}
              </div>
              <div className="text-xs text-ink-3">XP zdobyte</div>
            </div>
            <div>
              <div className="title text-2xl">{formatDuration(session.durationSec)}</div>
              <div className="text-xs text-ink-3">czas</div>
            </div>
            <div>
              <div className="title flex items-center justify-center gap-1 text-2xl">
                {score === 1 ? <Trophy size={18} className="text-warn" /> : null}
                {session.correctCount}/{session.total}
              </div>
              <div className="text-xs text-ink-3">wynik</div>
            </div>
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {wrongIds.length > 0 && (
              <button className="btn btn-primary" onClick={() => onRetryWrong(wrongIds)}>
                <RotateCcw size={16} /> Powtórz błędne ({wrongIds.length})
              </button>
            )}
            <button className="btn btn-outline" onClick={onAgain}>
              <ArrowRight size={16} /> Jeszcze raz
            </button>
            <button className="btn btn-ghost" onClick={onHome}>
              <Home size={16} /> Pulpit
            </button>
          </div>
        </section>

        {showDetails && (
          <section className="mt-8">
            <h2 className="kicker mb-3 !text-ink-2">Twoje odpowiedzi</h2>
            <ol className="flex flex-col gap-3">
              {list.map((q, i) => {
                const r = slots[i].result
                const ok = r?.correct
                return (
                  <li key={q.id} className="card-flat p-5">
                    <div className="flex items-start gap-3">
                      <span className={cx('num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white', !r ? 'bg-ink-3' : ok ? 'bg-good' : 'bg-bad')}>
                        {!r ? i + 1 : ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold leading-snug">
                          <Inline text={q.prompt.replace(/\[\[(.+?)\]\]/g, '____')} />
                        </div>
                        {r && <div className="mt-2 text-sm text-ink-2">Twoja odpowiedź: <span className={ok ? 'text-good' : 'text-bad'}>{describeResponse(q, r.response)}</span></div>}
                        {!r && <div className="mt-2 text-sm text-ink-3">Brak odpowiedzi</div>}
                        {(!ok || q.type === 'open') && (
                          <div className="mt-1 text-sm whitespace-pre-line text-ink-2">
                            Poprawnie: <span className="font-semibold text-ink">{correctAnswerText(q)}</span>
                          </div>
                        )}
                        {q.explanation && !ok && <div className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm leading-relaxed"><Inline text={q.explanation} /></div>}
                        {r && !ok && q.type === 'open' && (
                          <button className="btn btn-outline btn-sm mt-3" onClick={() => onAccept(i)}>
                            <ThumbsUp size={14} /> Moja odpowiedź znaczy to samo — zalicz
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        )}
      </div>
    </Shell>
  )
}

function describeResponse(q: Question, r: Response): string {
  switch (r.type) {
    case 'single':
      return r.index === null ? '—' : `${String.fromCharCode(65 + r.index)}. ${q.options[r.index]}`
    case 'multi':
      return r.indexes.length ? r.indexes.sort().map((i) => String.fromCharCode(65 + i)).join(', ') : '—'
    case 'truefalse':
      return r.value === null ? '—' : r.value ? 'Prawda' : 'Fałsz'
    case 'open':
      return r.text || '—'
    case 'fill':
      return r.values.map((v) => v || '…').join(' · ')
    case 'match':
      return q.pairs.map((p, i) => `${p.left} → ${r.map[i] !== undefined ? q.pairs[r.map[i]].right : '?'}`).join('; ')
    case 'order':
      return r.order.map((i) => q.options[i]).join(' → ')
  }
}
