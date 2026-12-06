import { BUILTIN_PACKS } from '../lib/builtin'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BookCopy, Check, Clock, FileQuestion, Flame, Library, Play, RotateCcw, Sparkles, Target, Trophy } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { BarChart } from '../components/charts'
import { cx, ProgressBar, Ring, SectionTitle, SubjectGlyph } from '../components/ui'
import {
  difficulty,
  formatDuration,
  isDue,
  lastDays,
  levelInfo,
  levelTitle,
  masteryOf,
  pct,
  relativeDay,
  streak,
  totalSeconds,
  xpToday,
} from '../lib/stats'
import { colorOf } from '../lib/palette'

function greeting() {
  const h = new Date().getHours()
  if (h < 5) return 'Dobranoc'
  if (h < 12) return 'Dzień dobry'
  if (h < 18) return 'Cześć'
  return 'Dobry wieczór'
}

export default function Dashboard() {
  const profile = useProfile()
  const { data, settings } = useApp()
  const navigate = useNavigate()
  const lv = levelInfo(profile.xp)
  const now = Date.now()

  const view = useMemo(() => {
    const doneSessions = data.sessions.filter((s) => s.mode !== 'learn')
    const due = data.questions.filter((q) => isDue(data.progress.get(q.id), now))
    const days = lastDays(7, data.sessions, data.xp, now)
    const todayXp = xpToday(data.xp, now)

    // weak topics: lowest mastery among topics that have attempted questions
    const weak = data.topics
      .map((t) => {
        const qs = data.questions.filter((q) => q.topicId === t.id)
        const attempted = qs.filter((q) => data.progress.get(q.id)?.attempts)
        if (!attempted.length) return null
        const hard = attempted.reduce((a, q) => a + difficulty(data.progress.get(q.id)!), 0)
        return { topic: t, mastery: masteryOf(qs, data.progress) ?? 0, hard, dueCount: qs.filter((q) => isDue(data.progress.get(q.id), now)).length }
      })
      .filter(Boolean)
      .sort((a, b) => a!.mastery - b!.mastery || b!.hard - a!.hard)
      .slice(0, 4) as { topic: (typeof data.topics)[number]; mastery: number; hard: number; dueCount: number }[]

    const recentSubjects = [...data.subjects].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt).filter((s) => s.lastOpenedAt).slice(0, 4)

    // continue learning target
    const lastMaterial = [...data.materials].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0]
    const lastSession = data.sessions[0]
    let cont: { to: string; label: string; sub: string } | null = null
    if (lastMaterial?.lastOpenedAt && (!lastSession || lastMaterial.lastOpenedAt > lastSession.endedAt)) {
      cont = { to: `/materialy/${lastMaterial.id}`, label: lastMaterial.title, sub: 'Wróć do materiału' }
    } else if (lastSession) {
      const params = new URLSearchParams({ mode: lastSession.mode === 'learn' ? 'quiz' : lastSession.mode === 'exam' ? 'quiz' : lastSession.mode })
      if (lastSession.subjectId) params.set('subject', lastSession.subjectId)
      if (lastSession.topicId) params.set('topic', lastSession.topicId)
      if (lastSession.mode === 'learn' && lastSession.materialId) cont = { to: `/materialy/${lastSession.materialId}`, label: lastSession.title, sub: 'Wróć do materiału' }
      else cont = { to: `/sesja?${params}`, label: lastSession.title, sub: 'Kolejna runda' }
    }

    return {
      doneSessions,
      due,
      days,
      todayXp,
      weak,
      recentSubjects,
      cont,
      streak: streak(data.sessions, now),
      time: totalSeconds(data.sessions),
      weekTime: days.reduce((a, d) => a + d.seconds, 0),
      weekCorrect: days.reduce((a, d) => a + d.correct, 0),
      weekWrong: days.reduce((a, d) => a + d.wrong, 0),
    }
  }, [data, now])

  const goal = settings.dailyGoalXp
  const goalPct = Math.min(1, view.todayXp / goal)
  const empty = data.subjects.length === 0 || data.questions.length === 0

  // the ready-made pack, offered until the first finished session
  const starter = (() => {
    if (view.doneSessions.length > 0) return null
    const pack = BUILTIN_PACKS[0]
    const subject = data.subjects.find((s) => s.name.toLowerCase() === pack.subject.name.toLowerCase())
    if (!subject) return null
    const count = data.questions.filter((q) => q.subjectId === subject.id).length
    if (!count) return null
    const topics = data.topics.filter((t) => t.subjectId === subject.id).length
    return { subject, count, topics, section: pack.section ?? pack.title }
  })()

  const steps = [
    { done: data.subjects.length > 0, label: 'Dodaj pierwszy przedmiot', to: '/przedmioty', icon: Library },
    { done: data.materials.length > 0, label: 'Dodaj materiał — zdjęcia, PDF lub notatkę', to: '/materialy/nowy', icon: BookCopy },
    { done: data.questions.length > 0, label: 'Napisz kilka pytań do materiału', to: '/pytania/nowe', icon: FileQuestion },
    { done: view.doneSessions.length > 0, label: 'Rozwiąż swój pierwszy quiz', to: '/cwicz', icon: Play },
  ]

  return (
    <div>
      {/* hero */}
      <section className="anim-rise mb-8 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <div className="kicker mb-3">
            {new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          <h1 className="display text-[2.4rem] sm:text-[3.4rem]">
            {greeting()}, <span className="text-accent">{profile.name}</span>.
          </h1>
          <p className="mt-3 max-w-xl text-ink-2">
            {view.due.length > 0
              ? `Masz ${view.due.length} ${view.due.length === 1 ? 'pytanie' : 'pytań'} do powtórzenia. Zacznij od nich — to najszybsza droga do opanowania materiału.`
              : view.todayXp >= goal
                ? 'Dzisiejszy cel zaliczony. Każda kolejna runda to bonus.'
                : 'Gotowy na kolejną porcję nauki? Wybierz, od czego zaczniesz.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {view.cont ? (
            <button className="btn btn-primary btn-lg" onClick={() => navigate(view.cont!.to)}>
              <Play size={17} fill="currentColor" /> Kontynuuj naukę
            </button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={() => navigate(empty ? steps.find((s) => !s.done)!.to : '/cwicz')}>
              <Play size={17} fill="currentColor" /> Kontynuuj naukę
            </button>
          )}
          {view.due.length > 0 && (
            <button className="btn btn-outline btn-lg" onClick={() => navigate('/sesja?mode=review')}>
              <RotateCcw size={17} /> Powtórka
            </button>
          )}
        </div>
      </section>

      {/* level + stats */}
      <section className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card relative overflow-hidden p-5 sm:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="kicker">Poziom</div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="display num text-5xl">{lv.level}</span>
                <span className="text-sm font-semibold text-ink-2">{levelTitle(lv.level)}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="kicker">Zdobyte XP</div>
              <div className="num title mt-1 text-2xl">{profile.xp.toLocaleString('pl-PL')}</div>
            </div>
          </div>
          <div className="mt-5">
            <ProgressBar value={lv.pct} height={10} color="var(--accent)" />
            <div className="num mt-2 flex justify-between text-xs font-medium text-ink-3">
              <span>
                {lv.into} / {lv.need} XP
              </span>
              <span>{lv.need - lv.into} XP do poziomu {lv.level + 1}</span>
            </div>
          </div>
        </div>
        <MiniStat icon={<Flame size={17} />} label="Seria nauki" value={`${view.streak} ${view.streak === 1 ? 'dzień' : 'dni'}`} sub={view.streak ? 'Nie przerywaj jej!' : 'Zacznij dziś'} accent={view.streak > 0} />
        <MiniStat icon={<Clock size={17} />} label="Czas nauki" value={formatDuration(view.time)} sub={`${view.doneSessions.length} ukończonych sesji`} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="flex flex-col gap-6">
          {empty && (
            <section className="card anim-rise p-6">
              <div className="kicker mb-2">Pierwsze kroki</div>
              <h2 className="title text-xl">Zbuduj swoje centrum nauki</h2>
              <p className="mt-1 text-sm text-ink-2">Dodaj własne przedmioty, materiały i pytania. Cztery kroki i ruszasz.</p>
              <ol className="mt-5 divide-y divide-line border-y border-line">
                {steps.map((s, i) => (
                  <li key={s.label}>
                    <Link to={s.to} className="group flex items-center gap-4 py-3.5">
                      <span className={cx('num flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold', s.done ? 'bg-good text-white' : 'bg-surface-2 text-ink-2')}>
                        {s.done ? <Check size={16} strokeWidth={3} /> : i + 1}
                      </span>
                      <span className={cx('flex-1 font-semibold', s.done && 'text-ink-3 line-through')}>{s.label}</span>
                      <ArrowRight size={16} className="text-ink-3 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {starter && (
            <section className="card anim-rise p-6">
              <div className="kicker mb-2">Gotowe do nauki</div>
              <h2 className="title text-xl">
                {starter.subject.name} · {starter.section}
              </h2>
              <p className="mt-1 text-sm text-ink-2">
                {starter.count} pytań i zadań w {starter.topics} tematach, prosto z podręcznika. Rozwiąż pierwszy quiz albo wybierz temat.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button className="btn btn-primary" onClick={() => navigate(`/sesja?mode=quiz&subject=${starter.subject.id}&count=10`)}>
                  <Play size={16} fill="currentColor" /> Zacznij quiz
                </button>
                <Link to={`/przedmioty/${starter.subject.id}`} className="btn btn-outline">
                  Zobacz tematy <ArrowRight size={16} />
                </Link>
              </div>
            </section>
          )}

          {/* last days */}
          <section className="card anim-rise p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="kicker">Ostatnie 7 dni</div>
                <div className="num title mt-1 text-2xl">{view.days.reduce((a, d) => a + d.xp, 0)} XP</div>
              </div>
              <div className="num flex gap-5 text-right text-sm">
                <div>
                  <div className="font-bold">{formatDuration(view.weekTime)}</div>
                  <div className="text-xs text-ink-3">czas</div>
                </div>
                <div>
                  <div className="font-bold text-good">{view.weekCorrect}</div>
                  <div className="text-xs text-ink-3">dobrze</div>
                </div>
                <div>
                  <div className="font-bold text-bad">{view.weekWrong}</div>
                  <div className="text-xs text-ink-3">źle</div>
                </div>
              </div>
            </div>
            <div className="mt-6">
              <BarChart
                data={view.days.map((d, i) => ({
                  label: d.date.toLocaleDateString('pl-PL', { weekday: 'short' }).replace('.', ''),
                  value: d.xp,
                  highlight: i === view.days.length - 1,
                  tooltip: `${d.xp} XP · ${formatDuration(d.seconds)}`,
                }))}
                format={(v) => `${v} XP`}
              />
            </div>
          </section>

          {/* recent subjects */}
          <section className="anim-rise">
            <SectionTitle action={<Link to="/przedmioty" className="link-draw text-sm font-semibold text-ink-2">Wszystkie</Link>}>
              Ostatnio otwierane
            </SectionTitle>
            {view.recentSubjects.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {view.recentSubjects.map((s) => {
                  const qs = data.questions.filter((q) => q.subjectId === s.id)
                  const m = masteryOf(qs, data.progress)
                  return (
                    <Link key={s.id} to={`/przedmioty/${s.id}`} className="card-flat group flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
                      <SubjectGlyph subject={s} size={44} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">{s.name}</div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <ProgressBar value={m ?? 0} height={4} color={colorOf(s.color).hex} />
                          <span className="num shrink-0 text-xs font-semibold text-ink-3">{pct(m)}</span>
                        </div>
                        <div className="mt-1 text-xs text-ink-3">{relativeDay(s.lastOpenedAt)}</div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <div className="card-flat p-5 text-sm text-ink-3">Tu pojawią się przedmioty, z których ostatnio się uczysz.</div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          {/* daily goal */}
          <section className="card anim-rise p-6">
            <div className="flex items-center gap-5">
              <Ring value={goalPct} size={92} stroke={8} color={goalPct >= 1 ? 'var(--good)' : 'var(--accent)'}>
                {goalPct >= 1 ? <Trophy size={26} className="text-good" /> : <span className="num title text-lg">{Math.round(goalPct * 100)}%</span>}
              </Ring>
              <div className="min-w-0">
                <div className="kicker flex items-center gap-1.5">
                  <Target size={13} /> Dzisiejszy cel
                </div>
                <div className="num title mt-1 text-2xl">
                  {view.todayXp} <span className="text-ink-3">/ {goal} XP</span>
                </div>
                <p className="mt-1 text-sm text-ink-2">
                  {goalPct >= 1 ? 'Cel osiągnięty — świetna robota!' : `Brakuje ${goal - view.todayXp} XP. To ok. ${Math.ceil((goal - view.todayXp) / 10)} poprawnych odpowiedzi.`}
                </p>
              </div>
            </div>
            <Link to="/ustawienia" className="mt-4 inline-block text-xs font-semibold text-ink-3 hover:text-ink">
              Zmień cel dzienny
            </Link>
          </section>

          {/* to review */}
          <section className="card anim-rise p-6">
            <div className="flex items-center justify-between">
              <div className="kicker flex items-center gap-1.5">
                <RotateCcw size={13} /> Do powtórzenia
              </div>
              <span className={cx('num chip', view.due.length > 0 && '!bg-accent-soft !text-accent')}>{view.due.length} pytań</span>
            </div>
            {view.weak.length ? (
              <ul className="mt-4 divide-y divide-line">
                {view.weak.map(({ topic, mastery, dueCount }) => {
                  const subject = data.subjects.find((s) => s.id === topic.subjectId)
                  return (
                    <li key={topic.id}>
                      <Link to={`/sesja?mode=quiz&subject=${topic.subjectId}&topic=${topic.id}`} className="group flex items-center gap-3 py-3">
                        <SubjectGlyph subject={subject} size={32} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold">{topic.name}</div>
                          <div className="truncate text-xs text-ink-3">
                            {subject?.name}
                            {dueCount ? ` · ${dueCount} do powtórki` : ''}
                          </div>
                        </div>
                        <span className="num text-sm font-bold" style={{ color: mastery < 0.4 ? 'var(--bad)' : mastery < 0.75 ? 'var(--warn)' : 'var(--good)' }}>
                          {pct(mastery)}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-ink-3">
                Gdy zaczniesz rozwiązywać quizy, zapamiętam pytania sprawiające trudność i pokażę tu tematy do powtórki.
              </p>
            )}
            <button className="btn btn-outline mt-4 w-full" disabled={!view.due.length} onClick={() => navigate('/sesja?mode=review')}>
              Rozpocznij powtórkę
            </button>
          </section>

          {/* badges teaser */}
          <Link to="/profil" className="card-flat anim-rise group flex items-center gap-4 p-5 transition-colors hover:bg-surface-2">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-warn-soft text-warn">
              <Sparkles size={20} />
            </span>
            <div className="flex-1">
              <div className="font-bold">Odznaki</div>
              <div className="text-sm text-ink-3">{Object.keys(profile.badges).length} zdobytych — zobacz wszystkie</div>
            </div>
            <ArrowRight size={16} className="text-ink-3 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </div>
  )
}

function MiniStat({ icon, label, value, sub, accent }: { icon: React.ReactNode; label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="kicker">{label}</span>
        <span className={accent ? 'text-accent' : 'text-ink-3'}>{icon}</span>
      </div>
      <div className="num title mt-3 text-[1.7rem]">{value}</div>
      <div className="mt-1 text-xs text-ink-3">{sub}</div>
    </div>
  )
}
