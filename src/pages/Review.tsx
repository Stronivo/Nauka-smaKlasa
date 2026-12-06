import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarClock, CheckCircle2, Play, RotateCcw } from 'lucide-react'
import { useApp } from '../store'
import { EmptyState, PageHeader, ProgressBar, SectionTitle, Stat, SubjectGlyph } from '../components/ui'
import { masteryLabel, stripFill } from '../components/QuestionRow'
import { DAY, difficulty, isDue, relativeDay, startOfDay } from '../lib/stats'
import { colorOf } from '../lib/palette'

export default function Review() {
  const { data } = useApp()
  const navigate = useNavigate()
  const now = Date.now()

  const v = useMemo(() => {
    const attempted = data.questions.filter((q) => data.progress.get(q.id)?.attempts)
    const due = attempted.filter((q) => isDue(data.progress.get(q.id), now))
    const hardest = [...attempted]
      .filter((q) => (data.progress.get(q.id)?.wrong ?? 0) > 0)
      .sort((a, b) => difficulty(data.progress.get(b.id)!) - difficulty(data.progress.get(a.id)!))
      .slice(0, 12)
    const bySubject = data.subjects
      .map((s) => ({ s, n: due.filter((q) => q.subjectId === s.id).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
    const upcoming = Array.from({ length: 7 }, (_, i) => {
      const from = startOfDay(now) + (i + 1) * DAY
      return {
        date: new Date(from),
        n: attempted.filter((q) => {
          const p = data.progress.get(q.id)!
          return p.lastResult !== 'wrong' && p.nextReviewAt >= from && p.nextReviewAt < from + DAY
        }).length,
      }
    })
    const mastered = attempted.filter((q) => (data.progress.get(q.id)?.box ?? 0) >= 4).length
    const reviewsDone = data.sessions.filter((s) => s.mode === 'review').length
    return { attempted, due, hardest, bySubject, upcoming, mastered, reviewsDone }
  }, [data, now])

  return (
    <div>
      <PageHeader
        kicker="Inteligentne powtórki"
        title="Powtórki"
        subtitle="Zapamiętuję każdą Twoją odpowiedź. Pytania z błędami wracają szybciej, opanowane — coraz rzadziej."
        actions={
          <button className="btn btn-primary" disabled={!v.due.length} onClick={() => navigate('/sesja?mode=review')}>
            <Play size={16} fill="currentColor" /> Powtórz teraz ({v.due.length})
          </button>
        }
      />

      <div className="stagger mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Do powtórki" value={v.due.length} sub="czeka teraz" icon={<RotateCcw size={16} />} />
        <Stat label="Opanowane" value={v.mastered} sub={`z ${v.attempted.length} ćwiczonych`} icon={<CheckCircle2 size={16} />} />
        <Stat label="Sesje powtórek" value={v.reviewsDone} sub={v.reviewsDone >= 10 ? 'Mistrz powtórek!' : `${10 - v.reviewsDone} do odznaki`} />
        <Stat label="Jutro" value={v.upcoming[0].n} sub="pytań zaplanowanych" icon={<CalendarClock size={16} />} />
      </div>

      {v.attempted.length === 0 ? (
        <EmptyState
          icon={<RotateCcw size={22} />}
          title="Powtórki pojawią się po pierwszym quizie"
          body="Rozwiązuj quizy i testy. Pytania, na które odpowiesz błędnie, automatycznie trafią tutaj."
          action={<Link className="btn btn-primary" to="/cwicz">Przejdź do ćwiczeń</Link>}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section>
            <SectionTitle>Najtrudniejsze pytania</SectionTitle>
            {v.hardest.length ? (
              <div className="card-flat divide-y divide-line">
                {v.hardest.map((q) => {
                  const p = data.progress.get(q.id)!
                  const subject = data.subjects.find((s) => s.id === q.subjectId)
                  const ml = masteryLabel(p.box, p.attempts)
                  return (
                    <Link key={q.id} to={`/pytania/${q.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60">
                      <SubjectGlyph subject={subject} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 text-sm font-semibold">{stripFill(q.prompt)}</div>
                        <div className="num mt-1 flex flex-wrap gap-x-3 text-xs text-ink-3">
                          <span>prób: {p.attempts}</span>
                          <span className="text-good">dobrze: {p.correct}</span>
                          <span className="text-bad">źle: {p.wrong}</span>
                          <span>ostatnio {relativeDay(p.lastAnsweredAt)}</span>
                        </div>
                      </div>
                      <div className="w-20 shrink-0 text-right">
                        <div className="text-xs font-bold" style={{ color: ml.color }}>{ml.text}</div>
                        <ProgressBar className="mt-1.5" value={p.box / 5} height={4} color={ml.color} />
                      </div>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <div className="card-flat p-6 text-sm text-ink-3">Brak błędnych odpowiedzi. Tak trzymaj!</div>
            )}
          </section>

          <div className="flex flex-col gap-6">
            <section>
              <SectionTitle>Według przedmiotu</SectionTitle>
              {v.bySubject.length ? (
                <div className="card-flat divide-y divide-line">
                  {v.bySubject.map(({ s, n }) => (
                    <button key={s.id} onClick={() => navigate(`/sesja?mode=review&subject=${s.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60">
                      <SubjectGlyph subject={s} size={34} />
                      <span className="flex-1 font-semibold">{s.name}</span>
                      <span className="num chip" style={{ background: `color-mix(in oklab, ${colorOf(s.color).hex} 14%, var(--surface))`, color: colorOf(s.color).hex }}>
                        {n}
                      </span>
                      <Play size={14} className="text-ink-3" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="card-flat p-5 text-sm text-ink-3">Wszystko powtórzone na dziś.</div>
              )}
            </section>
            <section>
              <SectionTitle>Plan na najbliższe dni</SectionTitle>
              <div className="card-flat p-5">
                <div className="flex items-end gap-2" style={{ height: 96 }}>
                  {v.upcoming.map((d, i) => {
                    const max = Math.max(1, ...v.upcoming.map((x) => x.n))
                    return (
                      <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                        <span className="num text-[0.68rem] font-bold text-ink-2">{d.n || ''}</span>
                        <div className="bar-fill w-full rounded-md" style={{ height: d.n ? `${(d.n / max) * 70}%` : 3, background: d.n ? 'var(--ink)' : 'var(--surface-3)' }} />
                      </div>
                    )
                  })}
                </div>
                <div className="mt-2 flex gap-2">
                  {v.upcoming.map((d, i) => (
                    <div key={i} className="flex-1 text-center text-[0.65rem] font-semibold text-ink-3">
                      {d.date.toLocaleDateString('pl-PL', { weekday: 'short' }).replace('.', '')}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
