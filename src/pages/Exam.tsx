import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Clock, FileStack, GraduationCap, Plus, Trophy } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { EmptyState, Field, Modal, PageHeader, SubjectGlyph } from '../components/ui'
import { put, uid } from '../lib/db'
import { relativeDay } from '../lib/stats'
import type { ExamSet } from '../lib/types'

export default function Exam() {
  const { data } = useApp()
  const [open, setOpen] = useState(false)
  const examSessions = data.sessions.filter((s) => s.mode === 'exam')

  return (
    <div>
      <PageHeader
        kicker="Egzamin ósmoklasisty"
        title="Egzamin"
        subtitle="Twoje zestawy egzaminacyjne: arkusze (PDF lub zdjęcia), zadania i próbne egzaminy z limitem czasu. Wszystkie materiały dodajesz sam."
        actions={
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            <Plus size={17} /> Nowy zestaw
          </button>
        }
      />

      {data.examSets.length === 0 ? (
        <EmptyState
          icon={<GraduationCap size={22} />}
          title="Zbuduj swój pierwszy zestaw egzaminacyjny"
          body="Np. „Matematyka — arkusz próbny 2026”. Wgraj arkusz, dopisz zadania z kluczem odpowiedzi i rozwiązuj go na czas, jak na prawdziwym egzaminie."
          action={
            <button className="btn btn-primary" onClick={() => setOpen(true)}>
              <Plus size={16} /> Utwórz zestaw
            </button>
          }
        />
      ) : (
        <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.examSets.map((set) => {
            const subject = data.subjects.find((s) => s.id === set.subjectId)
            const attempts = examSessions.filter((s) => s.examSetId === set.id)
            const best = attempts.reduce((a, s) => Math.max(a, s.total ? s.correctCount / s.total : 0), 0)
            return (
              <Link key={set.id} to={`/egzamin/${set.id}`} className="card group flex flex-col p-5 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-3">
                  {subject ? <SubjectGlyph subject={subject} size={40} /> : <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2"><GraduationCap size={20} /></span>}
                  <div className="min-w-0">
                    <div className="kicker truncate">{subject?.name ?? 'Zestaw ogólny'}</div>
                    <h3 className="title truncate text-lg">{set.name}</h3>
                  </div>
                </div>
                {set.description && <p className="mt-3 line-clamp-2 text-sm text-ink-2">{set.description}</p>}
                <div className="num mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-5 text-xs font-semibold text-ink-3">
                  <span>{set.questionIds.length} zadań</span>
                  <span className="flex items-center gap-1"><FileStack size={12} /> {set.fileIds.length} arkuszy</span>
                  {set.timeLimitMin > 0 && <span className="flex items-center gap-1"><Clock size={12} /> {set.timeLimitMin} min</span>}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm">
                  <span className="text-ink-3">{attempts.length ? `${attempts.length} podejść · ostatnio ${relativeDay(attempts[0].startedAt)}` : 'Jeszcze nie rozwiązywany'}</span>
                  {attempts.length > 0 && (
                    <span className="num flex items-center gap-1 font-bold">
                      <Trophy size={14} className="text-warn" /> {Math.round(best * 100)}%
                    </span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
      <ExamSetModal open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

export function ExamSetModal({ open, onClose, set }: { open: boolean; onClose: () => void; set?: ExamSet }) {
  const profile = useProfile()
  const { data, toast } = useApp()
  const navigate = useNavigate()
  const [name, setName] = useState(set?.name ?? '')
  const [description, setDescription] = useState(set?.description ?? '')
  const [subjectId, setSubjectId] = useState<string>(set?.subjectId ?? '')
  const [time, setTime] = useState(set?.timeLimitMin ?? 0)
  const [lastOpen, setLastOpen] = useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setName(set?.name ?? '')
      setDescription(set?.description ?? '')
      setSubjectId(set?.subjectId ?? '')
      setTime(set?.timeLimitMin ?? 0)
    }
  }
  const save = async () => {
    if (!name.trim()) return
    const now = Date.now()
    if (set) {
      await put('examSets', { ...set, name: name.trim(), description: description.trim(), subjectId: subjectId || null, timeLimitMin: time, updatedAt: now })
      toast({ kind: 'success', title: 'Zapisano zestaw' })
      onClose()
    } else {
      const s: ExamSet = {
        id: uid(),
        profileId: profile.id,
        name: name.trim(),
        description: description.trim(),
        subjectId: subjectId || null,
        timeLimitMin: time,
        questionIds: [],
        fileIds: [],
        note: '',
        createdAt: now,
        updatedAt: now,
      }
      await put('examSets', s)
      onClose()
      navigate(`/egzamin/${s.id}`)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={set ? 'Edytuj zestaw' : 'Nowy zestaw egzaminacyjny'}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Anuluj</button>
          <button className="btn btn-primary" onClick={save} disabled={!name.trim()}>{set ? 'Zapisz' : 'Utwórz'}</button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nazwa zestawu">
          <input className="input" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="np. Matematyka — arkusz próbny, grudzień" />
        </Field>
        <Field label="Przedmiot">
          <select className="select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Różne przedmioty</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Limit czasu" hint="Na egzaminie ósmoklasisty: polski 120 min, matematyka 100 min, język obcy 90 min.">
          <select className="select" value={time} onChange={(e) => setTime(Number(e.target.value))}>
            <option value={0}>Bez limitu</option>
            {[15, 30, 45, 60, 90, 100, 120, 150].map((m) => (
              <option key={m} value={m}>{m} minut</option>
            ))}
          </select>
        </Field>
        <Field label="Opis (opcjonalnie)">
          <textarea className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Skąd pochodzi arkusz, na co zwrócić uwagę…" />
        </Field>
      </div>
    </Modal>
  )
}
