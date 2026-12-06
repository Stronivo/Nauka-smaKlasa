import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowLeftRight, Bold, BookA, ChevronLeft, ChevronRight, Eye, Heading2, Highlighter, Lightbulb, List, Loader2, PenLine, Siren, Trash2, X } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { useFileUrl } from '../hooks/useLive'
import { FileDrop, PdfBadge } from '../components/FileDrop'
import { NOTE_HELP, NotePreview } from '../components/Note'
import { ScopePicker } from '../components/ScopePicker'
import { confirmDialog, cx, EmptyState, Segmented } from '../components/ui'
import { deleteFiles, deleteMaterial, formatBytes, saveFiles } from '../lib/ops'
import { getOne, put, uid } from '../lib/db'
import type { Material, MaterialKind, StoredFile } from '../lib/types'

type Item = { key: string; stored?: string; file?: File; name: string; mime: string; size: number }

export default function MaterialEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const profile = useProfile()
  const { data, dataLoaded, toast, checkBadges } = useApp()
  const existing = id ? data.materials.find((m) => m.id === id) : undefined

  const [title, setTitle] = useState('')
  const [subjectId, setSubjectId] = useState<string | null>(params.get('subject'))
  const [topicId, setTopicId] = useState<string | null>(params.get('topic'))
  const [note, setNote] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [noteMode, setNoteMode] = useState<'write' | 'preview'>('write')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [initialised, setInitialised] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)

  // load existing material once
  useEffect(() => {
    if (initialised) return
    if (id) {
      if (!existing) return
      setTitle(existing.title)
      setSubjectId(existing.subjectId)
      setTopicId(existing.topicId)
      setNote(existing.note)
      Promise.all(existing.fileIds.map((fid) => getOne<StoredFile>('files', fid))).then((files) => {
        setItems(files.filter((f): f is StoredFile => !!f).map((f) => ({ key: f.id, stored: f.id, name: f.name, mime: f.mime, size: f.size })))
      })
      setInitialised(true)
    } else {
      const dropped = (location.state as { files?: File[] } | null)?.files
      if (dropped?.length) addFiles(dropped)
      setInitialised(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, existing, initialised])

  const addFiles = useCallback((files: File[]) => {
    setError(null)
    setItems((cur) => [...cur, ...files.map((f) => ({ key: uid(), file: f, name: f.name, mime: f.type, size: f.size }))])
    setTitle((t) => t || (files[0] ? files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') : t))
  }, [])

  const kind: MaterialKind = items.some((i) => i.mime === 'application/pdf') ? 'pdf' : items.length ? 'images' : 'note'
  const totalSize = items.reduce((a, i) => a + i.size, 0)

  const move = (i: number, d: -1 | 1) =>
    setItems((cur) => {
      const n = [...cur]
      const j = i + d
      if (j < 0 || j >= n.length) return cur
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  const wrap = (before: string, after = before, placeholder = 'tekst') => {
    const ta = textarea.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = note.slice(s, e) || placeholder
    const next = note.slice(0, s) + before + sel + after + note.slice(e)
    setNote(next)
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(s + before.length, s + before.length + sel.length)
    })
  }
  const linePrefix = (prefix: string) => {
    const ta = textarea.current
    if (!ta) return
    const s = ta.selectionStart
    const lineStart = note.lastIndexOf('\n', s - 1) + 1
    const next = note.slice(0, lineStart) + prefix + note.slice(lineStart)
    setNote(next)
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(s + prefix.length, s + prefix.length)
    })
  }

  const save = async () => {
    setError(null)
    if (!title.trim()) return setError('Nadaj materiałowi tytuł.')
    if (!items.length && !note.trim()) return setError('Dodaj zdjęcia, plik PDF lub wpisz notatkę.')
    setSaving(true)
    try {
      const newFiles = items.filter((i) => i.file)
      const newIds = await saveFiles(profile.id, newFiles.map((i) => i.file!))
      const idMap = new Map(newFiles.map((i, n) => [i.key, newIds[n]]))
      const fileIds = items.map((i) => i.stored ?? idMap.get(i.key)!)
      const now = Date.now()
      if (existing) {
        const removed = existing.fileIds.filter((f) => !fileIds.includes(f))
        await deleteFiles(removed)
        await put('materials', { ...existing, title: title.trim(), subjectId, topicId, note, fileIds, kind, updatedAt: now })
        toast({ kind: 'success', title: 'Zapisano zmiany' })
        navigate(`/materialy/${existing.id}`, { replace: true })
      } else {
        const m: Material = {
          id: uid(),
          profileId: profile.id,
          subjectId,
          topicId,
          kind,
          title: title.trim(),
          note,
          fileIds,
          masteredKeys: [],
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: 0,
        }
        await put('materials', m)
        toast({ kind: 'success', title: 'Materiał dodany', body: 'Teraz możesz dopisać do niego pytania.' })
        checkBadges()
        navigate(`/materialy/${m.id}`, { replace: true })
      }
    } catch (e) {
      console.error(e)
      setError(e instanceof Error && e.message ? e.message : 'Nie udało się zapisać materiału. Możliwe, że brakuje miejsca na urządzeniu.')
      setSaving(false)
    }
  }

  if (id && !existing) {
    if (!dataLoaded) return null
    return <EmptyState title="Nie znaleziono materiału" action={<Link className="btn btn-primary" to="/materialy">Wróć</Link>} />
  }

  const subjectName = data.subjects.find((s) => s.id === subjectId)?.name

  return (
    <div className="mx-auto max-w-4xl">
      <button onClick={() => navigate(-1)} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={15} /> Wróć
      </button>
      <div className="anim-rise mb-7">
        <div className="kicker mb-2">{existing ? 'Edycja materiału' : subjectName ? `Nowy materiał · ${subjectName}` : 'Nowy materiał'}</div>
        <input
          className="display w-full bg-transparent text-[2rem] outline-none placeholder:text-ink-3/60 sm:text-[2.5rem]"
          placeholder="Tytuł materiału"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus={!existing}
        />
      </div>

      <div className="flex flex-col gap-6">
        <section className="card p-5 sm:p-6">
          <div className="kicker mb-4">Przypisanie</div>
          <ScopePicker
            subjectId={subjectId}
            topicId={topicId}
            onChange={(s, t) => {
              setSubjectId(s)
              setTopicId(t)
            }}
          />
          {subjectId && !data.topics.some((t) => t.subjectId === subjectId) && (
            <p className="mt-2 text-xs text-ink-3">
              Ten przedmiot nie ma jeszcze tematów. Możesz je dodać na stronie przedmiotu.
            </p>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="kicker">Zdjęcia i pliki</div>
            {items.length > 0 && (
              <span className="num text-xs text-ink-3">
                {items.length} plików · {formatBytes(totalSize)}
              </span>
            )}
          </div>
          {items.length > 0 && (
            <div className="mb-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {items.map((it, i) => (
                <Thumb key={it.key} item={it} index={i} count={items.length} onMove={move} onRemove={() => setItems((c) => c.filter((x) => x.key !== it.key))} />
              ))}
            </div>
          )}
          <FileDrop onFiles={addFiles} compact={items.length > 0} label={items.length ? 'Dodaj kolejne strony' : undefined} />
          {items.length > 1 && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
              <ArrowLeftRight size={13} /> Kolejność stron zmienisz strzałkami na miniaturach.
            </p>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="kicker">Notatka</div>
              <p className="mt-1 text-sm text-ink-3">Przepisz najważniejsze informacje własnymi słowami — tak uczysz się najlepiej.</p>
            </div>
            <Segmented
              size="sm"
              value={noteMode}
              onChange={setNoteMode}
              options={[
                { value: 'write', label: <span className="flex items-center gap-1"><PenLine size={13} /> Pisz</span> },
                { value: 'preview', label: <span className="flex items-center gap-1"><Eye size={13} /> Podgląd</span> },
              ]}
            />
          </div>
          {noteMode === 'write' ? (
            <>
              <div className="mb-2 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
                <ToolBtn title="Nagłówek sekcji" onClick={() => linePrefix('## ')}><Heading2 size={16} /></ToolBtn>
                <ToolBtn title="Pogrubienie" onClick={() => wrap('**')}><Bold size={16} /></ToolBtn>
                <ToolBtn title="Wyróżnione pojęcie" onClick={() => wrap('==', '==', 'pojęcie')}><Highlighter size={16} /></ToolBtn>
                <ToolBtn title="Lista" onClick={() => linePrefix('- ')}><List size={16} /></ToolBtn>
                <span className="mx-1 w-px self-stretch bg-line-strong" />
                <ToolBtn title="Definicja" onClick={() => linePrefix('> ')} label="Definicja"><BookA size={16} /></ToolBtn>
                <ToolBtn title="Ważne" onClick={() => linePrefix('! ')} label="Ważne"><Siren size={16} /></ToolBtn>
                <ToolBtn title="Przykład" onClick={() => linePrefix('Przykład: ')} label="Przykład"><Lightbulb size={16} /></ToolBtn>
              </div>
              <textarea
                ref={textarea}
                className="textarea min-h-72 font-[450]"
                placeholder={'## Fotosynteza\n> Fotosynteza to proces, w którym rośliny wytwarzają glukozę z dwutlenku węgla i wody.\n! Zachodzi w chloroplastach, potrzebuje światła.\nPrzykład: liście drzew latem\n- substraty: ==woda==, ==dwutlenek węgla==\n- produkty: glukoza, tlen'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-ink-2 select-none">Jak formatować notatkę?</summary>
                <div className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {NOTE_HELP.map((h) => (
                    <div key={h.syntax} className="flex items-baseline gap-3">
                      <code className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs">{h.syntax}</code>
                      <span className="text-xs text-ink-3">{h.label}</span>
                    </div>
                  ))}
                </div>
              </details>
            </>
          ) : (
            <div className="min-h-72 rounded-xl border border-line px-5 py-3">
              {note.trim() ? <NotePreview text={note} fileIds={items.map((i) => i.stored ?? '')} /> : <p className="py-8 text-center text-sm text-ink-3">Notatka jest pusta.</p>}
            </div>
          )}
        </section>

        {error && <p className="rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{error}</p>}

        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-3 backdrop-blur lg:bottom-4" style={{ boxShadow: 'var(--shadow-lg)' }}>
          <div>
            {existing && (
              <button
                className="btn btn-ghost text-bad"
                onClick={async () => {
                  const ok = await confirmDialog({
                    title: 'Usunąć materiał?',
                    body: 'Zostaną usunięte zdjęcia, pliki i notatka. Pytania powiązane z materiałem pozostaną.',
                    confirmLabel: 'Usuń',
                    danger: true,
                  })
                  if (!ok) return
                  await deleteMaterial(profile.id, existing.id)
                  toast({ kind: 'info', title: 'Materiał usunięty' })
                  navigate('/materialy', { replace: true })
                }}
              >
                <Trash2 size={16} /> Usuń
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button className="btn btn-outline" onClick={() => navigate(-1)}>
              Anuluj
            </button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              {existing ? 'Zapisz zmiany' : 'Zapisz materiał'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ToolBtn({ children, onClick, title, label }: { children: React.ReactNode; onClick: () => void; title: string; label?: string }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-ink-2 hover:bg-surface hover:text-ink">
      {children}
      {label && <span className="hidden text-xs font-semibold sm:inline">{label}</span>}
    </button>
  )
}

function Thumb({ item, index, count, onMove, onRemove }: { item: Item; index: number; count: number; onMove: (i: number, d: -1 | 1) => void; onRemove: () => void }) {
  const stored = useFileUrl(item.stored)
  const localUrl = useMemo(() => (item.file && item.mime.startsWith('image/') ? URL.createObjectURL(item.file) : null), [item.file, item.mime])
  useEffect(() => () => void (localUrl && URL.revokeObjectURL(localUrl)), [localUrl])
  const url = item.mime.startsWith('image/') ? (localUrl ?? stored.url) : null
  return (
    <div className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-surface-2">
      {url ? <img src={url} alt={item.name} className="h-full w-full object-cover" /> : <PdfBadge name={item.name} />}
      <span className="num absolute top-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[0.65rem] font-bold text-white">{index + 1}</span>
      <button type="button" onClick={onRemove} className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-bad" aria-label="Usuń plik">
        <X size={14} />
      </button>
      {count > 1 && (
        <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
          <button type="button" disabled={index === 0} onClick={() => onMove(index, -1)} className={cx('flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white disabled:opacity-0')} aria-label="Przesuń w lewo">
            <ChevronLeft size={15} />
          </button>
          <button type="button" disabled={index === count - 1} onClick={() => onMove(index, 1)} className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white disabled:opacity-0" aria-label="Przesuń w prawo">
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

