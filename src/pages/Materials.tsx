import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookCopy, Plus, Search, Upload } from 'lucide-react'
import { useApp } from '../store'
import { EmptyState, PageHeader, Segmented, cx } from '../components/ui'
import { MaterialCard } from '../components/MaterialCard'
import { normalize } from '../lib/grading'
import { formatBytes } from '../lib/ops'
import type { MaterialKind } from '../lib/types'

export default function Materials() {
  const { data } = useApp()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [subject, setSubject] = useState<string>('')
  const [kind, setKind] = useState<'all' | MaterialKind>('all')
  const [drag, setDrag] = useState(false)

  const list = useMemo(() => {
    const nq = normalize(q)
    return data.materials.filter(
      (m) =>
        (!subject || (subject === 'none' ? !m.subjectId : m.subjectId === subject)) &&
        (kind === 'all' || m.kind === kind) &&
        (!nq || normalize(m.title + ' ' + m.note).includes(nq)),
    )
  }, [data.materials, q, subject, kind])

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDrag(false)
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf')
    if (files.length) navigate('/materialy/nowy', { state: { files } })
  }

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDrag(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDrag(false)
      }}
      onDrop={onDrop}
      className="relative"
    >
      <PageHeader
        kicker="Centrum materiałów"
        title="Materiały"
        subtitle="Zdjęcia stron z podręcznika, pliki PDF i Twoje notatki. Wszystko zapisane na tym urządzeniu."
        actions={
          <Link to="/materialy/nowy" className="btn btn-primary">
            <Plus size={17} /> Dodaj materiał
          </Link>
        }
      />

      {data.materials.length > 0 && (
        <div className="anim-rise mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
            <input className="input !pl-10" placeholder="Szukaj w tytułach i notatkach…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="select lg:!w-56" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">Wszystkie przedmioty</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="none">Bez przedmiotu</option>
          </select>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'Wszystkie' },
              { value: 'images', label: 'Zdjęcia' },
              { value: 'pdf', label: 'PDF' },
              { value: 'note', label: 'Notatki' },
            ]}
          />
        </div>
      )}

      {data.materials.length === 0 ? (
        <Link
          to="/materialy/nowy"
          className="anim-rise flex flex-col items-center rounded-3xl border-2 border-dashed border-line-strong px-6 py-16 text-center transition-colors hover:bg-surface-2"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-paper">
            <Upload size={24} />
          </span>
          <h3 className="title mt-5 text-xl">Dodaj pierwszy materiał</h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-2">
            Przeciągnij tu zdjęcia stron z podręcznika lub plik PDF — albo kliknij, żeby wybrać pliki, napisać notatkę i przypisać ją do przedmiotu.
          </p>
        </Link>
      ) : list.length ? (
        <>
          <div className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((m) => (
              <MaterialCard key={m.id} material={m} showSubject />
            ))}
          </div>
          <StorageNote />
        </>
      ) : (
        <EmptyState icon={<BookCopy size={22} />} title="Nic nie znaleziono" body="Zmień filtry lub wyszukiwaną frazę." />
      )}

      {drag && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-paper/80 backdrop-blur-sm">
          <div className={cx('anim-pop rounded-3xl border-2 border-dashed border-accent bg-surface px-12 py-10 text-center')}>
            <Upload size={32} className="mx-auto text-accent" />
            <div className="title mt-3 text-xl">Upuść, aby dodać materiał</div>
            <div className="mt-1 text-sm text-ink-3">Zdjęcia (JPG, PNG, HEIC*) lub PDF</div>
          </div>
        </div>
      )}
    </div>
  )
}

function StorageNote() {
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null)
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => e.usage !== undefined && e.quota && setEst({ usage: e.usage, quota: e.quota }))
  }, [])
  if (!est) return null
  return (
    <p className="mt-8 text-center text-xs text-ink-3">
      Zajęte miejsce na urządzeniu: {formatBytes(est.usage)} z dostępnych ~{formatBytes(est.quota)}
    </p>
  )
}
