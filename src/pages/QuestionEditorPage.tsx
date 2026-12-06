import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Eye, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { useFileUrl } from '../hooks/useLive'
import { ScopePicker } from '../components/ScopePicker'
import { FileDrop } from '../components/FileDrop'
import { QuestionCard } from '../components/QuestionCard'
import { confirmDialog, cx, EmptyState, Field, Modal } from '../components/ui'
import { blankQuestion, cleanQuestion, deleteQuestion, saveFiles } from '../lib/ops'
import { del, getOne, put } from '../lib/db'
import { fillBlankCount, parseFill, QUESTION_TYPE_LABEL, validateQuestion } from '../lib/grading'
import type { ExamSet, Question, QuestionType } from '../lib/types'

const TYPES: QuestionType[] = ['single', 'multi', 'truefalse', 'open', 'fill', 'match', 'order']
const TYPE_HINT: Record<QuestionType, string> = {
  single: 'Jedna poprawna odpowiedź spośród kilku.',
  multi: 'Kilka odpowiedzi może być poprawnych.',
  truefalse: 'Stwierdzenie, które jest prawdziwe lub fałszywe.',
  open: 'Odpowiedź własnymi słowami. Zaliczę ją, jeśli zawiera sens lub słowa kluczowe.',
  fill: 'Tekst z lukami do uzupełnienia.',
  match: 'Połącz pojęcia w pary.',
  order: 'Ułóż elementy we właściwej kolejności.',
}

export default function QuestionEditorPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const profile = useProfile()
  const { data, dataLoaded, toast, checkBadges } = useApp()
  const existing = id ? data.questions.find((q) => q.id === id) : undefined
  const [q, setQ] = useState<Question | null>(null)
  const [newImage, setNewImage] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const [savedCount, setSavedCount] = useState(0)

  useEffect(() => {
    if (q) return
    if (id) {
      if (existing) setQ({ ...existing, options: existing.options.length ? existing.options : ['', '', '', ''], answers: existing.answers.length ? existing.answers : [''], pairs: existing.pairs.length ? existing.pairs : [{ left: '', right: '' }, { left: '', right: '' }] })
    } else {
      const material = params.get('material') ? data.materials.find((m) => m.id === params.get('material')) : undefined
      setQ(
        blankQuestion(profile.id, {
          subjectId: params.get('subject') ?? material?.subjectId ?? null,
          topicId: params.get('topic') ?? material?.topicId ?? null,
          materialId: material?.id ?? null,
        }),
      )
    }
  }, [id, existing, q, params, profile.id, data.materials])

  if (id && !existing && dataLoaded && !q) {
    return <EmptyState title="Nie znaleziono pytania" action={<Link to="/pytania" className="btn btn-primary">Wróć</Link>} />
  }
  if (!q) return null

  const set = (patch: Partial<Question>) => {
    setQ({ ...q, ...patch })
    setError(null)
  }

  const save = async (andNext: boolean) => {
    const clean = cleanQuestion(q)
    const err = validateQuestion(clean)
    if (err) return setError(err)
    setSaving(true)
    try {
      let imageFileId = removeImage ? null : clean.imageFileId
      if (removeImage && q.imageFileId) await del('files', q.imageFileId)
      if (newImage) {
        if (q.imageFileId && !removeImage) await del('files', q.imageFileId)
        ;[imageFileId] = await saveFiles(profile.id, [newImage])
      }
      await put('questions', { ...clean, imageFileId })
      const setId = params.get('set')
      if (setId && !existing) {
        const set = await getOne<ExamSet>('examSets', setId)
        if (set && !set.questionIds.includes(clean.id)) await put('examSets', { ...set, questionIds: [...set.questionIds, clean.id], updatedAt: Date.now() })
      }
      checkBadges()
      if (andNext) {
        toast({ kind: 'success', title: 'Pytanie zapisane', body: 'Możesz dodać kolejne.' })
        setSavedCount((n) => n + 1)
        setQ(blankQuestion(profile.id, { subjectId: q.subjectId, topicId: q.topicId, materialId: q.materialId, type: q.type }))
        setNewImage(null)
        setRemoveImage(false)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        toast({ kind: 'success', title: existing ? 'Zapisano zmiany' : 'Pytanie zapisane' })
        navigate(-1)
      }
    } catch (e) {
      console.error(e)
      setError('Nie udało się zapisać pytania.')
    } finally {
      setSaving(false)
    }
  }

  const material = data.materials.find((m) => m.id === q.materialId)
  const materialsForScope = data.materials.filter((m) => !q.subjectId || m.subjectId === q.subjectId)

  return (
    <div className="mx-auto max-w-3xl">
      <button onClick={() => navigate(-1)} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={15} /> Wróć
      </button>
      <div className="anim-rise mb-7 flex items-end justify-between gap-4">
        <div>
          <div className="kicker mb-2">{existing ? 'Edycja pytania' : savedCount ? `Dodano już ${savedCount} · kolejne pytanie` : 'Nowe pytanie'}</div>
          <h1 className="display text-[2rem] sm:text-[2.5rem]">{existing ? 'Edytuj pytanie' : 'Dodaj pytanie'}</h1>
        </div>
        <button className="btn btn-outline" onClick={() => {
          const clean = cleanQuestion(q)
          const err = validateQuestion(clean)
          if (err) return setError(err)
          setPreview(true)
        }}>
          <Eye size={16} /> Podgląd
        </button>
      </div>

      <div className="flex flex-col gap-6">
        <section className="card p-5 sm:p-6">
          <div className="kicker mb-4">Rodzaj pytania</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => set({ type: t, correct: t === 'truefalse' ? [1] : t === q.type ? q.correct : [] })}
                className={cx(
                  'rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors',
                  q.type === t ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-surface-2',
                )}
              >
                {QUESTION_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-ink-3">{TYPE_HINT[q.type]}</p>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="kicker mb-4">Treść</div>
          {q.type === 'fill' ? (
            <Field
              label="Tekst z lukami"
              hint={
                <>
                  Luki oznacz podwójnymi nawiasami: <code className="rounded bg-surface-2 px-1">[[odpowiedź]]</code>. Inne poprawne warianty oddziel kreską:{' '}
                  <code className="rounded bg-surface-2 px-1">[[1918|tysiąc dziewięćset osiemnaście]]</code>. Luk: <b>{fillBlankCount(q.prompt)}</b>
                </>
              }
            >
              <textarea className="textarea" rows={4} value={q.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder="Polska odzyskała niepodległość w roku [[1918]]." />
            </Field>
          ) : (
            <Field label={q.type === 'truefalse' ? 'Stwierdzenie' : 'Pytanie'}>
              <textarea
                className="textarea"
                rows={3}
                value={q.prompt}
                onChange={(e) => set({ prompt: e.target.value })}
                placeholder={q.type === 'truefalse' ? 'Mitochondria wytwarzają energię w komórce.' : 'Wpisz treść pytania…'}
                autoFocus={!existing}
              />
            </Field>
          )}
          {q.type === 'fill' && fillBlankCount(q.prompt) > 0 && (
            <div className="mt-3 rounded-xl bg-surface-2 px-4 py-3 text-[0.95rem] leading-relaxed">
              {parseFill(q.prompt).map((p, i) =>
                p.kind === 'text' ? <span key={i}>{p.text}</span> : <span key={i} className="mx-0.5 inline-block min-w-14 border-b-2 border-ink px-1 text-center font-semibold text-accent">{p.answers[0]}</span>,
              )}
            </div>
          )}

          <div className="mt-5">
            <QuestionImage q={q} newImage={newImage} removed={removeImage} onPick={(f) => (setNewImage(f), setRemoveImage(false))} onRemove={() => (setNewImage(null), setRemoveImage(true))} />
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="kicker mb-4">Odpowiedzi</div>
          <AnswerEditor q={q} set={set} />
        </section>

        <section className="card p-5 sm:p-6">
          <div className="kicker mb-4">Pomoc w nauce</div>
          <div className="flex flex-col gap-4">
            <Field label="Wskazówka" hint="Pojawi się po błędnej odpowiedzi — naprowadza, ale nie zdradza wyniku.">
              <input className="input" value={q.hint} onChange={(e) => set({ hint: e.target.value })} placeholder="np. Pomyśl, gdzie w komórce zachodzi oddychanie." />
            </Field>
            <Field label="Wyjaśnienie" hint="Pokazywane po udzieleniu odpowiedzi. Najlepiej przepisz je z podręcznika.">
              <textarea className="textarea" rows={3} value={q.explanation} onChange={(e) => set({ explanation: e.target.value })} placeholder="Dlaczego ta odpowiedź jest poprawna?" />
            </Field>
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="kicker mb-4">Przypisanie</div>
          <ScopePicker subjectId={q.subjectId} topicId={q.topicId} onChange={(s, t) => set({ subjectId: s, topicId: t })} />
          <div className="mt-4">
            <Field label="Materiał źródłowy" hint="Powiąż pytanie ze stroną podręcznika, z której pochodzi.">
              <select className="select" value={q.materialId ?? ''} onChange={(e) => set({ materialId: e.target.value || null })}>
                <option value="">Brak</option>
                {material && !materialsForScope.includes(material) && <option value={material.id}>{material.title}</option>}
                {materialsForScope.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </section>

        {error && <p className="anim-shake rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{error}</p>}

        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface/95 p-3 backdrop-blur lg:bottom-4" style={{ boxShadow: 'var(--shadow-lg)' }}>
          <div>
            {existing && (
              <button
                className="btn btn-ghost text-bad"
                onClick={async () => {
                  const ok = await confirmDialog({ title: 'Usunąć pytanie?', body: 'Zostanie usunięte razem z historią odpowiedzi.', confirmLabel: 'Usuń', danger: true })
                  if (!ok) return
                  await deleteQuestion(profile.id, existing.id)
                  toast({ kind: 'info', title: 'Pytanie usunięte' })
                  navigate(-1)
                }}
              >
                <Trash2 size={16} /> Usuń
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {!existing && (
              <button className="btn btn-outline" onClick={() => save(true)} disabled={saving}>
                <Plus size={16} /> Zapisz i dodaj kolejne
              </button>
            )}
            <button className="btn btn-primary" onClick={() => save(false)} disabled={saving}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Zapisz
            </button>
          </div>
        </div>
      </div>

      <Modal open={preview} onClose={() => setPreview(false)} title="Podgląd pytania" wide>
        {preview && <QuestionCard question={cleanQuestion(q)} mode="quiz" preview previewImage={newImage} onDone={() => setPreview(false)} />}
      </Modal>
    </div>
  )
}

function QuestionImage({ q, newImage, removed, onPick, onRemove }: { q: Question; newImage: File | null; removed: boolean; onPick: (f: File) => void; onRemove: () => void }) {
  const stored = useFileUrl(removed ? null : q.imageFileId)
  const [local, setLocal] = useState<string | null>(null)
  useEffect(() => {
    if (!newImage) return setLocal(null)
    const u = URL.createObjectURL(newImage)
    setLocal(u)
    return () => URL.revokeObjectURL(u)
  }, [newImage])
  const url = local ?? stored.url
  if (url)
    return (
      <div>
        <div className="label">Ilustracja do pytania</div>
        <div className="relative inline-block">
          <img src={url} alt="" className="max-h-64 rounded-xl border border-line" />
          <button type="button" onClick={onRemove} className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-bad" aria-label="Usuń ilustrację">
            <X size={15} />
          </button>
        </div>
      </div>
    )
  return (
    <details>
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-2 select-none">
        <ImagePlus size={16} /> Dodaj ilustrację (np. wykres, mapa, rysunek z podręcznika)
      </summary>
      <div className="mt-3">
        <FileDrop accept="image/*" multiple={false} compact onFiles={(f) => onPick(f[0])} label="Przeciągnij obraz lub wybierz plik" />
      </div>
    </details>
  )
}

function ListEditor({ items, onChange, placeholder, min = 2, renderLead }: { items: string[]; onChange: (v: string[]) => void; placeholder: (i: number) => string; min?: number; renderLead?: (i: number) => React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-2">
          {renderLead?.(i)}
          <input className="input" value={it} placeholder={placeholder(i)} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className="btn btn-ghost btn-icon shrink-0" disabled={items.length <= min} onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Usuń">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  )
}

function AnswerEditor({ q, set }: { q: Question; set: (p: Partial<Question>) => void }) {
  switch (q.type) {
    case 'single':
    case 'multi': {
      const multi = q.type === 'multi'
      const toggle = (i: number) => set({ correct: multi ? (q.correct.includes(i) ? q.correct.filter((x) => x !== i) : [...q.correct, i]) : [i] })
      return (
        <div>
          <p className="mb-3 text-sm text-ink-3">{multi ? 'Zaznacz wszystkie poprawne odpowiedzi.' : 'Kliknij literę przy poprawnej odpowiedzi.'}</p>
          <ListEditor
            items={q.options}
            min={2}
            placeholder={(i) => `Odpowiedź ${String.fromCharCode(65 + i)}`}
            onChange={(options) => set({ options, correct: q.correct.filter((c) => c < options.length) })}
            renderLead={(i) => (
              <button
                type="button"
                onClick={() => toggle(i)}
                className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm font-bold transition-colors', q.correct.includes(i) ? 'border-good bg-good text-white' : 'border-line-strong text-ink-2 hover:bg-surface-2')}
                aria-label={`Oznacz ${String.fromCharCode(65 + i)} jako poprawną`}
              >
                {q.correct.includes(i) ? <Check size={16} strokeWidth={3} /> : String.fromCharCode(65 + i)}
              </button>
            )}
          />
          {q.options.length < 8 && (
            <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set({ options: [...q.options, ''] })}>
              <Plus size={15} /> Dodaj odpowiedź
            </button>
          )}
        </div>
      )
    }
    case 'truefalse':
      return (
        <div className="grid grid-cols-2 gap-3">
          {[
            { v: 1, l: 'Prawda' },
            { v: 0, l: 'Fałsz' },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              onClick={() => set({ correct: [o.v] })}
              className={cx('rounded-2xl border py-4 text-base font-bold transition-colors', (q.correct[0] ?? 1) === o.v ? 'border-good bg-good text-white' : 'border-line hover:bg-surface-2')}
            >
              {o.l}
            </button>
          ))}
          <p className="col-span-2 text-sm text-ink-3">Wybierz, czy stwierdzenie jest prawdziwe.</p>
        </div>
      )
    case 'open':
      return (
        <div className="flex flex-col gap-5">
          <div>
            <div className="label">Wzorcowe odpowiedzi</div>
            <p className="mb-2 text-xs text-ink-3">Możesz podać kilka poprawnych wersji. Drobne literówki i inna odmiana słów są akceptowane.</p>
            <ListEditor items={q.answers} min={1} placeholder={(i) => (i ? 'Inna poprawna wersja' : 'np. Mitochondrium')} onChange={(answers) => set({ answers })} />
            <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set({ answers: [...q.answers, ''] })}>
              <Plus size={15} /> Dodaj wersję
            </button>
          </div>
          <div>
            <div className="label">Słowa kluczowe (opcjonalnie)</div>
            <p className="mb-2 text-xs text-ink-3">
              Dla dłuższych odpowiedzi: jeśli odpowiedź zawiera większość tych słów, zostanie zaliczona — nawet gdy jest sformułowana inaczej.
            </p>
            <input
              className="input"
              value={q.keywords.join(', ')}
              onChange={(e) => set({ keywords: e.target.value.split(',').map((s) => s.trimStart()) })}
              placeholder="np. chloroplasty, światło, glukoza"
            />
          </div>
        </div>
      )
    case 'fill':
      return <p className="text-sm text-ink-3">Odpowiedzi do luk wpisujesz bezpośrednio w treści, w podwójnych nawiasach kwadratowych.</p>
    case 'match':
      return (
        <div>
          <p className="mb-3 text-sm text-ink-3">Wpisz pary, które do siebie pasują. W quizie prawa kolumna zostanie wymieszana.</p>
          <div className="flex flex-col gap-2">
            {q.pairs.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                <input className="input" value={p.left} placeholder={`Pojęcie ${i + 1}`} onChange={(e) => set({ pairs: q.pairs.map((x, j) => (j === i ? { ...x, left: e.target.value } : x)) })} />
                <span className="text-ink-3">→</span>
                <input className="input" value={p.right} placeholder="Pasujące do niego" onChange={(e) => set({ pairs: q.pairs.map((x, j) => (j === i ? { ...x, right: e.target.value } : x)) })} />
                <button type="button" className="btn btn-ghost btn-icon" disabled={q.pairs.length <= 2} onClick={() => set({ pairs: q.pairs.filter((_, j) => j !== i) })} aria-label="Usuń parę">
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
          {q.pairs.length < 10 && (
            <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set({ pairs: [...q.pairs, { left: '', right: '' }] })}>
              <Plus size={15} /> Dodaj parę
            </button>
          )}
        </div>
      )
    case 'order':
      return (
        <div>
          <p className="mb-3 text-sm text-ink-3">Wpisz elementy w poprawnej kolejności. W quizie zostaną wymieszane.</p>
          <div className="flex flex-col gap-2">
            {q.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="num flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-sm font-bold">{i + 1}</span>
                <input className="input" value={o} placeholder={`Krok ${i + 1}`} onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                <button type="button" className="btn btn-ghost btn-icon" disabled={i === 0} onClick={() => { const n = [...q.options]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; set({ options: n }) }} aria-label="W górę"><ArrowUp size={15} /></button>
                <button type="button" className="btn btn-ghost btn-icon" disabled={i === q.options.length - 1} onClick={() => { const n = [...q.options]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; set({ options: n }) }} aria-label="W dół"><ArrowDown size={15} /></button>
                <button type="button" className="btn btn-ghost btn-icon" disabled={q.options.length <= 2} onClick={() => set({ options: q.options.filter((_, j) => j !== i) })} aria-label="Usuń"><X size={16} /></button>
              </div>
            ))}
          </div>
          {q.options.length < 10 && (
            <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set({ options: [...q.options, ''] })}>
              <Plus size={15} /> Dodaj element
            </button>
          )}
        </div>
      )
  }
}
