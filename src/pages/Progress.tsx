import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, BookOpen, ChevronDown, Clock, Flame, GraduationCap, Play, RotateCcw, Target, Timer, Trophy } from 'lucide-react'
import { useApp } from '../store'
import { BarChart, Heatmap, LineChart } from '../components/charts'
import { cx, EmptyState, PageHeader, ProgressBar, Segmented, SectionTitle, Stat, SubjectGlyph } from '../components/ui'
import { bestStreak, dayKey, difficulty, formatDuration, lastDays, masteryOf, pct, relativeDay, streak, totalSeconds } from '../lib/stats'
import { colorOf } from '../lib/palette'
import type { SessionMode } from '../lib/types'

const MODE_ICON: Record<SessionMode, typeof Play> = { learn: BookOpen, quiz: Play, test: Timer, review: RotateCcw, exam: GraduationCap }
const MODE_LABEL: Record<SessionMode, string> = { learn: 'Nauka', quiz: 'Quiz', test: 'Test', review: 'Powtórka', exam: 'Egzamin' }

export default function Progress() {
  const { data } = useApp()
  const [range, setRange] = useState<14 | 30 | 90>(30)
  const [open, setOpen] = useState<string | null>(null)
  const [historyLimit, setHistoryLimit] = useState(15)

  const v = useMemo(() => {
    const answers = data.sessions.flatMap((s) => s.answers)
    const correct = answers.filter((a) => a.correct).length
    const wrong = answers.length - correct
    const days = lastDays(range, data.sessions, data.xp)
    // cumulative XP over the range (starting from XP earned before the range)
    const firstDay = days[0].date.getTime()
    let acc = data.xp.filter((e) => e.at < firstDay).reduce((a, e) => a + e.amount, 0)
    const cumXp = days.map((d) => (acc += d.xp))
    // accuracy per day (only days with answers)
    const subjects = data.subjects.map((s) => {
      const qs = data.questions.filter((q) => q.subjectId === s.id)
      const topics = data.topics
        .filter((t) => t.subjectId === s.id)
        .map((t) => {
          const tq = qs.filter((q) => q.topicId === t.id)
          return { t, mastery: masteryOf(tq, data.progress), count: tq.length, attempted: tq.filter((q) => data.progress.get(q.id)?.attempts).length }
        })
      const time = data.sessions.filter((x) => x.subjectId === s.id).reduce((a, x) => a + x.durationSec, 0)
      const sAnswers = data.sessions.filter((x) => x.subjectId === s.id).flatMap((x) => x.answers)
      return { s, mastery: masteryOf(qs, data.progress), count: qs.length, topics, time, correct: sAnswers.filter((a) => a.correct).length, wrong: sAnswers.filter((a) => !a.correct).length }
    })
    const hardTopics = data.topics
      .map((t) => {
        const tq = data.questions.filter((q) => q.topicId === t.id && data.progress.get(q.id)?.attempts)
        if (!tq.length) return null
        return { t, score: tq.reduce((a, q) => a + difficulty(data.progress.get(q.id)!), 0) / tq.length, mastery: masteryOf(tq, data.progress) ?? 0 }
      })
      .filter((x): x is NonNullable<typeof x> => !!x && x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
    const best = data.sessions
      .filter((s) => s.mode !== 'learn' && s.total >= 3)
      .sort((a, b) => b.correctCount / b.total - a.correctCount / a.total || b.total - a.total)
      .slice(0, 5)
    const heat = new Map<string, number>()
    data.sessions.forEach((s) => heat.set(dayKey(s.startedAt), (heat.get(dayKey(s.startedAt)) ?? 0) + s.durationSec))
    return { correct, wrong, total: answers.length, days, cumXp, subjects, hardTopics, best, heat }
  }, [data, range])

  if (!data.sessions.length && !data.questions.length) {
    return (
      <div>
        <PageHeader kicker="Analiza" title="Postępy" />
        <EmptyState icon={<BarChart3 size={22} />} title="Brak danych do analizy" body="Statystyki pojawią się po pierwszej nauce. Pokazuję tylko Twoje prawdziwe wyniki." action={<Link to="/cwicz" className="btn btn-primary">Zacznij ćwiczyć</Link>} />
      </div>
    )
  }

  const acc = v.total ? v.correct / v.total : null

  return (
    <div>
      <PageHeader kicker="Analiza" title="Postępy" subtitle="Tylko Twoje rzeczywiste wyniki — z każdej odpowiedzi, quizu i minuty nauki." />

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Poprawne" value={<span className="text-good">{v.correct}</span>} sub={`skuteczność ${pct(acc)}`} icon={<Target size={16} />} />
        <Stat label="Błędne" value={<span className="text-bad">{v.wrong}</span>} sub={`${v.total} odpowiedzi łącznie`} />
        <Stat label="Czas nauki" value={formatDuration(totalSeconds(data.sessions))} sub={`${data.sessions.length} sesji`} icon={<Clock size={16} />} />
        <Stat label="Seria" value={`${streak(data.sessions)} dni`} sub={`rekord: ${bestStreak(data.sessions)} dni`} icon={<Flame size={16} />} />
      </div>

      <section className="card anim-rise mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="kicker">Rozwój wiedzy w czasie</div>
            <div className="title mt-1 text-xl">Zdobyte XP</div>
          </div>
          <Segmented size="sm" value={range} onChange={setRange} options={[{ value: 14, label: '14 dni' }, { value: 30, label: '30 dni' }, { value: 90, label: '90 dni' }]} />
        </div>
        <div className="mt-6">
          <LineChart points={v.cumXp} labels={v.days.map((d) => d.date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }))} format={(x) => `${x} XP`} />
        </div>
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div>
            <div className="kicker mb-3">Minuty nauki dziennie</div>
            <BarChart
              height={110}
              data={v.days.slice(-14).map((d, i, arr) => ({ label: i % 2 === arr.length % 2 ? '' : String(d.date.getDate()), value: Math.round(d.seconds / 60), highlight: i === arr.length - 1, tooltip: `${d.date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}: ${formatDuration(d.seconds)}` }))}
            />
          </div>
          <div>
            <div className="kicker mb-3">Poprawne vs błędne (14 dni)</div>
            <div className="flex items-end gap-[3px] sm:gap-1.5" style={{ height: 110 }}>
              {v.days.slice(-14).map((d) => {
                const max = Math.max(1, ...v.days.slice(-14).map((x) => x.correct + x.wrong))
                return (
                  <div key={d.key} className="flex h-full flex-1 flex-col justify-end gap-[2px]" title={`${d.date.toLocaleDateString('pl-PL')}: ${d.correct} dobrze, ${d.wrong} źle`}>
                    <div className="bar-fill rounded-t-[4px]" style={{ height: `${(d.wrong / max) * 100}%`, background: 'var(--bad)', opacity: 0.75 }} />
                    <div className={cx('bar-fill', d.wrong ? '' : 'rounded-t-[4px]')} style={{ height: d.correct ? `${(d.correct / max) * 100}%` : 2, background: d.correct ? 'var(--good)' : 'var(--surface-3)' }} />
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex gap-4 text-xs text-ink-3">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-good" /> poprawne</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-bad" /> błędne</span>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <SectionTitle>Opanowanie przedmiotów</SectionTitle>
          <div className="card-flat divide-y divide-line">
            {v.subjects.length === 0 && <p className="p-5 text-sm text-ink-3">Dodaj przedmioty, aby śledzić ich opanowanie.</p>}
            {v.subjects.map(({ s, mastery, count, topics, time, correct, wrong }) => {
              const c = colorOf(s.color)
              const isOpen = open === s.id
              return (
                <div key={s.id}>
                  <button className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-surface-2/50" onClick={() => setOpen(isOpen ? null : s.id)}>
                    <SubjectGlyph subject={s} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-bold">{s.name}</span>
                        <span className="num text-sm font-bold">{pct(mastery)}</span>
                      </div>
                      <ProgressBar className="mt-2" value={mastery ?? 0} color={c.hex} />
                      <div className="num mt-1.5 flex flex-wrap gap-x-3 text-xs text-ink-3">
                        <span>{count} pytań</span>
                        <span className="text-good">{correct} ✓</span>
                        <span className="text-bad">{wrong} ✗</span>
                        <span>{formatDuration(time)}</span>
                      </div>
                    </div>
                    <ChevronDown size={16} className={cx('shrink-0 text-ink-3 transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="anim-fade bg-surface-2/40 px-4 pt-1 pb-4 sm:pl-[4.25rem]">
                      {topics.length ? (
                        topics.map(({ t, mastery: tm, count: tc, attempted }) => (
                          <div key={t.id} className="py-2">
                            <div className="flex justify-between gap-2 text-sm">
                              <span className="truncate font-medium">{t.name}</span>
                              <span className="num shrink-0 text-ink-3">{tc ? `${attempted}/${tc} · ${pct(tm)}` : 'brak pytań'}</span>
                            </div>
                            <ProgressBar className="mt-1.5" value={tm ?? 0} height={4} color={c.hex} />
                          </div>
                        ))
                      ) : (
                        <p className="py-2 text-sm text-ink-3">Brak tematów w tym przedmiocie.</p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="mt-6">
            <SectionTitle>Aktywność</SectionTitle>
            <div className="card-flat p-5">
              <Heatmap values={v.heat} weeks={20} />
              <p className="mt-3 text-xs text-ink-3">Każdy kwadrat to jeden dzień. Im ciemniejszy, tym dłużej się uczyłeś.</p>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section>
            <SectionTitle>Najtrudniejsze zagadnienia</SectionTitle>
            <div className="card-flat divide-y divide-line">
              {v.hardTopics.length ? (
                v.hardTopics.map(({ t, mastery }) => {
                  const s = data.subjects.find((x) => x.id === t.subjectId)
                  return (
                    <Link key={t.id} to={`/sesja?mode=quiz&subject=${t.subjectId}&topic=${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/50">
                      <SubjectGlyph subject={s} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{t.name}</div>
                        <div className="truncate text-xs text-ink-3">{s?.name}</div>
                      </div>
                      <span className="num text-sm font-bold text-bad">{pct(mastery)}</span>
                    </Link>
                  )
                })
              ) : (
                <p className="p-5 text-sm text-ink-3">Brak — albo jeszcze nie ćwiczyłeś, albo wszystko idzie świetnie.</p>
              )}
            </div>
          </section>
          <section>
            <SectionTitle>Najlepsze wyniki</SectionTitle>
            <div className="card-flat divide-y divide-line">
              {v.best.length ? (
                v.best.map((s, i) => (
                  <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                    <span className={cx('num flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold', i === 0 ? 'bg-warn text-white' : 'bg-surface-2 text-ink-2')}>{i === 0 ? <Trophy size={13} /> : i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{s.title}</div>
                      <div className="text-xs text-ink-3">{MODE_LABEL[s.mode]} · {relativeDay(s.startedAt)}</div>
                    </div>
                    <span className="num text-sm font-bold">{Math.round((s.correctCount / s.total) * 100)}%</span>
                  </div>
                ))
              ) : (
                <p className="p-5 text-sm text-ink-3">Rozwiąż quiz lub test (min. 3 pytania), aby zobaczyć tu wyniki.</p>
              )}
            </div>
          </section>
        </div>
      </div>

      <section className="mt-6">
        <SectionTitle>Historia nauki</SectionTitle>
        {data.sessions.length ? (
          <div className="card-flat divide-y divide-line">
            {data.sessions.slice(0, historyLimit).map((s) => {
              const Icon = MODE_ICON[s.mode]
              const sub = data.subjects.find((x) => x.id === s.subjectId)
              return (
                <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-2" style={sub ? { color: colorOf(sub.color).hex } : undefined}>
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{s.title}</div>
                    <div className="text-xs text-ink-3">
                      {MODE_LABEL[s.mode]} · {new Date(s.startedAt).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {formatDuration(s.durationSec)}
                    </div>
                  </div>
                  {s.mode !== 'learn' && (
                    <div className="num text-right text-sm">
                      <div className="font-bold">{s.correctCount}/{s.total}</div>
                      <div className="text-xs text-accent">+{s.xpEarned} XP</div>
                    </div>
                  )}
                </div>
              )
            })}
            {data.sessions.length > historyLimit && (
              <button className="w-full py-3 text-sm font-semibold text-ink-2 hover:bg-surface-2" onClick={() => setHistoryLimit((n) => n + 30)}>
                Pokaż więcej
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-ink-3">Brak sesji.</p>
        )}
      </section>
    </div>
  )
}
