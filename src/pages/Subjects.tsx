import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookCopy, FileQuestion, Library, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { confirmDialog, EmptyState, Menu, MenuItem, PageHeader, ProgressBar, SubjectGlyph } from '../components/ui'
import { SubjectEditor } from '../components/SubjectEditor'
import { deleteSubject } from '../lib/ops'
import { isDue, masteryOf, pct, relativeDay } from '../lib/stats'
import { colorOf } from '../lib/palette'
import type { Subject } from '../lib/types'

export default function Subjects() {
  const profile = useProfile()
  const { data, toast } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState<Subject | null>(null)
  const [open, setOpen] = useState(false)

  const remove = async (s: Subject) => {
    const mats = data.materials.filter((m) => m.subjectId === s.id).length
    const qs = data.questions.filter((q) => q.subjectId === s.id).length
    const ok = await confirmDialog({
      title: `Usunąć przedmiot „${s.name}”?`,
      body: `Razem z nim usuniesz ${mats} materiałów, ${qs} pytań oraz wszystkie działy, tematy i postępy w tym przedmiocie. Tej operacji nie można cofnąć.`,
      confirmLabel: 'Usuń przedmiot',
      danger: true,
    })
    if (!ok) return
    await deleteSubject(profile.id, s.id)
    toast({ kind: 'info', title: 'Przedmiot usunięty' })
  }

  return (
    <div>
      <PageHeader
        kicker="Twoje przedmioty"
        title="Przedmioty"
        subtitle="Każdy przedmiot to osobna przestrzeń: działy, tematy, materiały i pytania."
        actions={
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
          >
            <Plus size={17} /> Dodaj przedmiot
          </button>
        }
      />

      {data.subjects.length === 0 ? (
        <EmptyState
          icon={<Library size={22} />}
          title="Nie masz jeszcze przedmiotów"
          body="Dodaj przedmioty, których się uczysz — np. matematykę, biologię czy język angielski. Możesz wybrać ikonę i kolor."
          action={
            <button className="btn btn-primary" onClick={() => setOpen(true)}>
              <Plus size={17} /> Dodaj pierwszy przedmiot
            </button>
          }
        />
      ) : (
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.subjects.map((s) => {
            const qs = data.questions.filter((q) => q.subjectId === s.id)
            const mats = data.materials.filter((m) => m.subjectId === s.id)
            const topics = data.topics.filter((t) => t.subjectId === s.id)
            const m = masteryOf(qs, data.progress)
            const due = qs.filter((q) => isDue(data.progress.get(q.id))).length
            const c = colorOf(s.color)
            return (
              <div key={s.id} className="card group relative flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5">
                <div className="h-1.5" style={{ background: c.hex }} />
                <Link to={`/przedmioty/${s.id}`} className="flex flex-1 flex-col p-5">
                  <div className="flex items-start gap-3 pr-8">
                    <SubjectGlyph subject={s} size={48} />
                    <div className="min-w-0">
                      <h3 className="title truncate text-lg">{s.name}</h3>
                      <div className="text-xs text-ink-3">{s.lastOpenedAt ? `otwierany ${relativeDay(s.lastOpenedAt)}` : 'jeszcze nie otwierany'}</div>
                    </div>
                  </div>
                  <div className="num mt-5 grid grid-cols-3 gap-2 text-center">
                    {[
                      { v: topics.length, l: 'tematów' },
                      { v: mats.length, l: 'materiałów' },
                      { v: qs.length, l: 'pytań' },
                    ].map((x) => (
                      <div key={x.l} className="rounded-xl bg-surface-2 py-2">
                        <div className="font-bold">{x.v}</div>
                        <div className="text-[0.68rem] text-ink-3">{x.l}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-auto pt-5">
                    <div className="mb-1.5 flex justify-between text-xs font-semibold">
                      <span className="text-ink-3">Opanowanie</span>
                      <span className="num">{pct(m)}</span>
                    </div>
                    <ProgressBar value={m ?? 0} color={c.hex} />
                    {due > 0 && <div className="mt-2 text-xs font-semibold text-accent">{due} do powtórki</div>}
                  </div>
                </Link>
                <div className="absolute top-4 right-3">
                  <Menu
                    trigger={(t) => (
                      <button className="btn btn-ghost btn-icon" onClick={t} aria-label="Opcje">
                        <MoreHorizontal size={18} />
                      </button>
                    )}
                  >
                    {(close) => (
                      <>
                        <MenuItem icon={<Pencil size={15} />} onClick={() => (close(), setEditing(s), setOpen(true))}>
                          Edytuj
                        </MenuItem>
                        <MenuItem icon={<BookCopy size={15} />} onClick={() => (close(), navigate(`/materialy/nowy?subject=${s.id}`))}>
                          Dodaj materiał
                        </MenuItem>
                        <MenuItem icon={<FileQuestion size={15} />} onClick={() => (close(), navigate(`/pytania/nowe?subject=${s.id}`))}>
                          Dodaj pytanie
                        </MenuItem>
                        <MenuItem icon={<Trash2 size={15} />} danger onClick={() => (close(), remove(s))}>
                          Usuń
                        </MenuItem>
                      </>
                    )}
                  </Menu>
                </div>
              </div>
            )
          })}
          <button
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
            className="flex min-h-60 flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-line-strong text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Plus size={24} />
            <span className="font-semibold">Nowy przedmiot</span>
          </button>
        </div>
      )}
      <SubjectEditor open={open} onClose={() => setOpen(false)} subject={editing} onCreated={(s) => navigate(`/przedmioty/${s.id}`)} />
    </div>
  )
}
