import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Check, CornerDownLeft, Lightbulb, RotateCcw, ThumbsUp, X } from 'lucide-react'
import { useFileUrl } from '../hooks/useLive'
import {
  correctAnswerText,
  emptyResponse,
  grade,
  isAnswered,
  parseFill,
  shuffledIndexes,
  type Response,
  type Verdict,
} from '../lib/grading'
import { play } from '../lib/sound'
import { cx } from './ui'
import { Inline } from './Note'
import type { Question } from '../lib/types'

export interface CardResult {
  correct: boolean
  secondTry: boolean
  response: Response
}

type Phase = 'answering' | 'retry' | 'final'

const PAIR_COLORS = ['#2f5fb3', '#d9531e', '#2f7d5b', '#8f3f8a', '#c08a1e', '#1f7c86', '#c23b5c', '#5a4fb0', '#6f8a2c', '#55524b']

/**
 * One question at a time.
 * mode 'quiz'  – feedback right away, hint + second try after a mistake.
 * mode 'test'  – one attempt, no feedback (shown in the summary).
 */
export function QuestionCard({
  question: q,
  mode,
  onResult,
  onDone,
  preview,
  previewImage,
  allowRetry = true,
}: {
  question: Question
  mode: 'quiz' | 'test'
  onResult?: (r: CardResult) => void
  onDone: (r: CardResult) => void
  preview?: boolean
  previewImage?: File | null
  allowRetry?: boolean
}) {
  const orderSeed = useMemo(() => shuffledIndexes(q.options.length), [q.id, q.options.length])
  const rightOrder = useMemo(() => shuffledIndexes(q.pairs.length), [q.id, q.pairs.length])
  const [response, setResponse] = useState<Response>(() => emptyResponse(q, orderSeed))
  const [phase, setPhase] = useState<Phase>('answering')
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [firstWrong, setFirstWrong] = useState(false)
  const [shake, setShake] = useState(0)
  const [selfAccepted, setSelfAccepted] = useState(false)
  const result = useRef<CardResult | null>(null)

  useEffect(() => {
    setResponse(emptyResponse(q, orderSeed))
    setPhase('answering')
    setVerdict(null)
    setFirstWrong(false)
    setSelfAccepted(false)
    result.current = null
  }, [q, orderSeed])

  const locked = phase === 'final'
  const answered = isAnswered(q, response)

  const finalize = (v: Verdict, secondTry: boolean, resp: Response) => {
    const r: CardResult = { correct: v.correct, secondTry, response: resp }
    result.current = r
    setVerdict(v)
    setPhase('final')
    if (!preview) onResult?.(r)
  }

  const check = () => {
    if (!answered || locked) return
    if (mode === 'test') {
      const v = grade(q, response)
      const r: CardResult = { correct: v.correct, secondTry: false, response }
      if (!preview) onResult?.(r)
      onDone(r)
      return
    }
    const v = grade(q, response)
    if (v.correct) {
      play('correct')
      finalize(v, phase === 'retry', response)
    } else {
      play('wrong')
      setShake((s) => s + 1)
      if (phase === 'answering' && allowRetry) {
        setVerdict(v)
        setFirstWrong(true)
        setPhase('retry')
      } else {
        finalize(v, phase === 'retry', response)
      }
    }
  }

  const giveUp = () => finalize(grade(q, response), true, response)

  const next = () => {
    if (result.current) onDone(selfAccepted ? { ...result.current, correct: true } : result.current)
  }

  const acceptOwn = () => {
    if (!result.current) return
    setSelfAccepted(true)
    play('correct')
    const r: CardResult = { ...result.current, correct: true, response: { ...(response as any), selfAccepted: true } }
    result.current = r
    setVerdict({ correct: true, note: 'Uznane samodzielnie — porównaj jeszcze raz ze wzorem.' })
    if (!preview) onResult?.(r)
  }

  // keyboard: Enter = check / next, 1–9 = choose option
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (e.key === 'Enter' && !e.shiftKey) {
        if (tag === 'TEXTAREA' && !(e.ctrlKey || e.metaKey)) return
        if ((e.target as HTMLElement)?.closest?.('[role="dialog"]') && !preview) return
        // Enter always means "check / next" – never re-click the last focused answer tile
        e.preventDefault()
        if (phase === 'final') next()
        else check()
        return
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || locked) return
      const n = Number(e.key)
      if (n >= 1 && n <= 9) {
        if (q.type === 'single' && n <= q.options.length) setResponse({ type: 'single', index: n - 1 })
        if (q.type === 'truefalse' && n <= 2) setResponse({ type: 'truefalse', value: n === 1 })
        if (q.type === 'multi' && n <= q.options.length && response.type === 'multi') {
          const i = n - 1
          setResponse({ type: 'multi', indexes: response.indexes.includes(i) ? response.indexes.filter((x) => x !== i) : [...response.indexes, i] })
        }
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  const showCorrect = phase === 'final'
  // during the second try only choice questions keep a soft mark; element-level colours would give the answer away
  const shownVerdict = phase === 'final' ? verdict : phase === 'retry' && ['single', 'multi', 'truefalse', 'open'].includes(q.type) ? verdict : null

  return (
    <div>
      <div className={cx(shake > 0 && 'anim-shake')} key={shake}>
        <Prompt q={q} response={response} setResponse={setResponse} locked={locked} verdict={shownVerdict} showCorrect={showCorrect} />
        <QuestionImage fileId={q.imageFileId} file={previewImage} />
        <div className="mt-6">
          <AnswerInput q={q} response={response} setResponse={setResponse} locked={locked} verdict={shownVerdict} showCorrect={showCorrect} rightOrder={rightOrder} />
        </div>
      </div>

      {/* feedback */}
      {phase === 'retry' && (
        <div className="anim-rise mt-6 rounded-2xl border border-warn/40 bg-warn-soft px-5 py-4">
          <div className="flex items-center gap-2 font-bold text-warn">
            <X size={18} strokeWidth={2.5} /> Jeszcze nie. Spróbuj ponownie.
          </div>
          <div className="mt-2 flex gap-2 text-[0.95rem] leading-relaxed text-ink">
            <Lightbulb size={17} className="mt-0.5 shrink-0 text-warn" />
            <span>{q.hint ? <Inline text={q.hint} /> : 'Przeczytaj pytanie jeszcze raz, powoli. Zastanów się, co dokładnie jest sprawdzane.'}</span>
          </div>
          {verdict?.detail && q.type !== 'single' && q.type !== 'truefalse' && (
            <div className="mt-2 text-sm text-ink-2">
              Poprawnych elementów: {verdict.detail.filter(Boolean).length} z {verdict.detail.length}.
            </div>
          )}
        </div>
      )}

      {phase === 'final' && verdict && (
        <div className={cx('anim-rise mt-6 rounded-2xl border px-5 py-4', verdict.correct ? 'border-good/40 bg-good-soft' : 'border-bad/40 bg-bad-soft')}>
          <div className={cx('flex items-center gap-2 text-lg font-bold', verdict.correct ? 'text-good' : 'text-bad')}>
            {verdict.correct ? <Check size={20} strokeWidth={3} /> : <X size={20} strokeWidth={3} />}
            {verdict.correct ? (firstWrong ? 'Dobrze — za drugim podejściem!' : 'Świetnie, poprawnie!') : 'Niestety, to nie to.'}
            {!preview && verdict.correct && (
              <span className="num ml-auto rounded-full bg-good px-2 py-0.5 text-xs text-white">+{firstWrong ? 5 : 10} XP</span>
            )}
          </div>
          {verdict.note && <div className="mt-1 text-sm text-ink-2">{verdict.note}</div>}
          {(!verdict.correct || q.type === 'open') && (
            <div className="mt-3">
              <div className="kicker mb-1">{q.type === 'open' ? 'Wzorcowa odpowiedź' : 'Poprawna odpowiedź'}</div>
              <div className="font-semibold whitespace-pre-line">{correctAnswerText(q)}</div>
            </div>
          )}
          {q.explanation && (
            <div className="mt-3 border-t border-line pt-3">
              <div className="kicker mb-1">Wyjaśnienie</div>
              <div className="leading-relaxed text-ink"><Inline text={q.explanation} /></div>
            </div>
          )}
          {!verdict.correct && q.type === 'open' && !selfAccepted && (
            <button className="btn btn-outline btn-sm mt-4" onClick={acceptOwn}>
              <ThumbsUp size={14} /> Moja odpowiedź znaczy to samo — zalicz
            </button>
          )}
        </div>
      )}

      {/* actions */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div className="hidden items-center gap-1.5 text-xs text-ink-3 sm:flex">
          <CornerDownLeft size={13} /> Enter {phase === 'final' ? '— dalej' : '— sprawdź'}
        </div>
        <div className="ml-auto flex gap-2">
          {phase === 'retry' && (
            <button className="btn btn-ghost" onClick={giveUp}>
              Pokaż odpowiedź
            </button>
          )}
          {phase !== 'final' ? (
            <button className="btn btn-primary btn-lg min-w-40" onClick={check} disabled={!answered}>
              {mode === 'test' ? (
                <>
                  Zatwierdź <ArrowRight size={17} />
                </>
              ) : phase === 'retry' ? (
                <>
                  <RotateCcw size={16} /> Sprawdź ponownie
                </>
              ) : (
                'Sprawdź'
              )}
            </button>
          ) : (
            <button className="btn btn-primary btn-lg min-w-40" onClick={next} autoFocus>
              {preview ? 'Zamknij podgląd' : 'Dalej'} <ArrowRight size={17} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function QuestionImage({ fileId, file }: { fileId: string | null; file?: File | null }) {
  const stored = useFileUrl(file ? null : fileId)
  const [local, setLocal] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return
    const u = URL.createObjectURL(file)
    setLocal(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  const url = local ?? stored.url
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-4 block overflow-hidden rounded-2xl border border-line bg-surface-2">
      <img src={url} alt="Ilustracja do pytania" className="mx-auto max-h-80 object-contain" />
    </a>
  )
}

interface InputProps {
  q: Question
  response: Response
  setResponse: (r: Response) => void
  locked: boolean
  verdict: Verdict | null
  showCorrect: boolean
}

function Prompt({ q, response, setResponse, locked, verdict, showCorrect }: InputProps) {
  if (q.type !== 'fill') {
    return (
      <h2 className="title text-[1.35rem] leading-snug whitespace-pre-line sm:text-[1.6rem]">
        <Inline text={q.prompt} />
      </h2>
    )
  }
  const parts = parseFill(q.prompt)
  const values = response.type === 'fill' ? response.values : []
  return (
    <div className="text-[1.2rem] leading-[2.4] font-semibold sm:text-[1.35rem]">
      {parts.map((p, i) => {
        if (p.kind === 'text') return <span key={i} className="whitespace-pre-line">{p.text}</span>
        const ok = verdict?.detail?.[p.index]
        return (
          <span key={i} className="inline-flex flex-col align-middle">
            <input
              className={cx(
                'mx-1 inline-block rounded-lg border-b-2 bg-surface-2 px-2 py-0.5 text-center font-semibold outline-none focus:border-accent',
                verdict ? (ok ? 'border-good text-good' : 'border-bad text-bad') : 'border-ink',
              )}
              style={{ width: `${Math.max(5, Math.max(...p.answers.map((a) => a.length)) + 2, (values[p.index]?.length ?? 0) + 2)}ch` }}
              value={values[p.index] ?? ''}
              disabled={locked}
              aria-label={`Luka ${p.index + 1}`}
              autoFocus={p.index === 0}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(e) => setResponse({ type: 'fill', values: values.map((v, j) => (j === p.index ? e.target.value : v)) })}
            />
            {showCorrect && !ok && <span className="text-center text-xs leading-tight font-bold text-good">{p.answers[0]}</span>}
          </span>
        )
      })}
      {!locked && <p className="mt-2 text-sm font-normal text-ink-3">Uzupełnij luki w tekście.</p>}
    </div>
  )
}

function AnswerInput(props: InputProps & { rightOrder: number[] }) {
  const { q, response, setResponse, locked, verdict, showCorrect, rightOrder } = props
  switch (q.type) {
    case 'single':
    case 'multi': {
      const sel = response.type === 'single' ? (response.index === null ? [] : [response.index]) : response.type === 'multi' ? response.indexes : []
      return (
        <div className="flex flex-col gap-2.5">
          {q.type === 'multi' && !locked && <p className="-mt-2 mb-1 text-sm text-ink-3">Zaznacz wszystkie poprawne odpowiedzi.</p>}
          {q.options.map((o, i) => {
            const chosen = sel.includes(i)
            const isCorrect = q.correct.includes(i)
            const state = showCorrect ? (isCorrect ? 'correct' : chosen ? 'wrong' : 'idle') : verdict && chosen ? 'wrongish' : chosen ? 'chosen' : 'idle'
            return (
              <button
                key={i}
                type="button"
                disabled={locked}
                onClick={() =>
                  q.type === 'single'
                    ? setResponse({ type: 'single', index: i })
                    : setResponse({ type: 'multi', indexes: chosen ? sel.filter((x) => x !== i) : [...sel, i] })
                }
                className={cx(
                  'group flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition-all',
                  state === 'idle' && 'border-line bg-surface hover:border-line-strong hover:bg-surface-2',
                  state === 'chosen' && 'border-ink bg-surface shadow-[0_0_0_1px_var(--ink)]',
                  state === 'wrongish' && 'border-warn bg-warn-soft',
                  state === 'correct' && 'border-good bg-good-soft',
                  state === 'wrong' && 'border-bad bg-bad-soft',
                  locked && 'cursor-default',
                )}
              >
                <span
                  className={cx(
                    'flex h-9 w-9 shrink-0 items-center justify-center text-sm font-bold transition-colors',
                    q.type === 'multi' ? 'rounded-lg' : 'rounded-full',
                    state === 'chosen' && 'bg-ink text-paper',
                    state === 'correct' && 'bg-good text-white',
                    state === 'wrong' && 'bg-bad text-white',
                    state === 'wrongish' && 'bg-warn text-white',
                    state === 'idle' && 'bg-surface-2 text-ink-2',
                  )}
                >
                  {state === 'correct' ? <Check size={16} strokeWidth={3} /> : state === 'wrong' ? <X size={16} strokeWidth={3} /> : q.type === 'multi' && chosen ? <Check size={16} strokeWidth={3} /> : String.fromCharCode(65 + i)}
                </span>
                <span className="flex-1 text-[1rem] font-medium"><Inline text={o} /></span>
              </button>
            )
          })}
        </div>
      )
    }
    case 'truefalse': {
      const v = response.type === 'truefalse' ? response.value : null
      const truth = (q.correct[0] ?? 1) === 1
      return (
        <div className="grid grid-cols-2 gap-3">
          {[true, false].map((val) => {
            const chosen = v === val
            const state = showCorrect ? (val === truth ? 'correct' : chosen ? 'wrong' : 'idle') : verdict && chosen ? 'wrongish' : chosen ? 'chosen' : 'idle'
            return (
              <button
                key={String(val)}
                type="button"
                disabled={locked}
                onClick={() => setResponse({ type: 'truefalse', value: val })}
                className={cx(
                  'rounded-2xl border py-6 text-lg font-bold transition-all',
                  state === 'idle' && 'border-line bg-surface hover:bg-surface-2',
                  state === 'chosen' && 'border-ink bg-ink text-paper',
                  state === 'wrongish' && 'border-warn bg-warn-soft text-warn',
                  state === 'correct' && 'border-good bg-good text-white',
                  state === 'wrong' && 'border-bad bg-bad text-white',
                )}
              >
                {val ? 'Prawda' : 'Fałsz'}
              </button>
            )
          })}
        </div>
      )
    }
    case 'open': {
      const text = response.type === 'open' ? response.text : ''
      return (
        <div>
          <textarea
            className={cx('textarea !text-[1.05rem]', verdict && (verdict.correct ? '!border-good' : '!border-warn'))}
            rows={3}
            value={text}
            disabled={locked}
            autoFocus
            placeholder="Napisz odpowiedź własnymi słowami…"
            onChange={(e) => setResponse({ type: 'open', text: e.target.value })}
          />
          {!locked && <p className="mt-1.5 text-xs text-ink-3">Nie musisz pisać słowo w słowo. Ctrl + Enter, aby sprawdzić.</p>}
        </div>
      )
    }
    case 'fill':
      return null
    case 'match': {
      const map = response.type === 'match' ? response.map : {}
      return <MatchInput q={q} map={map} setMap={(m) => setResponse({ type: 'match', map: m })} locked={locked} verdict={verdict} showCorrect={showCorrect} rightOrder={rightOrder} />
    }
    case 'order': {
      const order = response.type === 'order' ? response.order : []
      const move = (i: number, d: -1 | 1) => {
        const j = i + d
        if (j < 0 || j >= order.length) return
        const n = [...order]
        ;[n[i], n[j]] = [n[j], n[i]]
        setResponse({ type: 'order', order: n })
      }
      return (
        <div>
          {!locked && <p className="-mt-2 mb-3 text-sm text-ink-3">Ułóż od pierwszego do ostatniego. Użyj strzałek lub przeciągnij.</p>}
          <OrderList order={order} options={q.options} locked={locked} verdict={verdict} move={move} setOrder={(o) => setResponse({ type: 'order', order: o })} />
        </div>
      )
    }
  }
}

function OrderList({ order, options, locked, verdict, move, setOrder }: { order: number[]; options: string[]; locked: boolean; verdict: Verdict | null; move: (i: number, d: -1 | 1) => void; setOrder: (o: number[]) => void }) {
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  return (
    <ol className="flex flex-col gap-2">
      {order.map((orig, pos) => {
        const ok = verdict?.detail?.[pos]
        return (
          <li
            key={orig}
            draggable={!locked}
            onDragStart={() => setDragIdx(pos)}
            onDragOver={(e) => {
              e.preventDefault()
              if (dragIdx === null || dragIdx === pos) return
              const n = [...order]
              const [it] = n.splice(dragIdx, 1)
              n.splice(pos, 0, it)
              setOrder(n)
              setDragIdx(pos)
            }}
            onDragEnd={() => setDragIdx(null)}
            className={cx(
              'flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors',
              verdict ? (ok ? 'border-good bg-good-soft' : 'border-bad bg-bad-soft') : 'border-line bg-surface',
              !locked && 'cursor-grab active:cursor-grabbing',
              dragIdx === pos && 'opacity-50',
            )}
          >
            <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-bold">{pos + 1}</span>
            <span className="flex-1 font-medium"><Inline text={options[orig]} /></span>
            {verdict && !ok && <span className="num text-xs font-bold text-good">→ {orig + 1}.</span>}
            {!locked && (
              <span className="flex gap-1">
                <button type="button" className="btn btn-ghost btn-icon !h-8 !w-8" disabled={pos === 0} onClick={() => move(pos, -1)} aria-label="W górę">
                  <ArrowUp size={15} />
                </button>
                <button type="button" className="btn btn-ghost btn-icon !h-8 !w-8" disabled={pos === order.length - 1} onClick={() => move(pos, 1)} aria-label="W dół">
                  <ArrowDown size={15} />
                </button>
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function MatchInput({ q, map, setMap, locked, verdict, showCorrect, rightOrder }: { q: Question; map: Record<number, number>; setMap: (m: Record<number, number>) => void; locked: boolean; verdict: Verdict | null; showCorrect: boolean; rightOrder: number[] }) {
  const [active, setActive] = useState<number | null>(null)
  const leftOf = (right: number) => {
    const e = Object.entries(map).find(([, r]) => r === right)
    return e ? Number(e[0]) : null
  }
  const pickRight = (r: number) => {
    if (locked) return
    if (active === null) {
      const l = leftOf(r)
      if (l !== null) {
        const n = { ...map }
        delete n[l]
        setMap(n)
      }
      return
    }
    const n = { ...map }
    const prev = leftOf(r)
    if (prev !== null) delete n[prev]
    n[active] = r
    setMap(n)
    // jump to next unpaired left
    const nextLeft = q.pairs.findIndex((_, i) => i !== active && n[i] === undefined)
    setActive(nextLeft >= 0 ? nextLeft : null)
  }
  return (
    <div>
      {!locked && <p className="-mt-2 mb-3 text-sm text-ink-3">Kliknij pojęcie po lewej, a potem pasujące do niego po prawej.</p>}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <div className="flex flex-col gap-2">
          {q.pairs.map((p, i) => {
            const paired = map[i] !== undefined
            const color = paired ? PAIR_COLORS[i % PAIR_COLORS.length] : undefined
            const ok = verdict?.detail?.[i]
            return (
              <button
                key={i}
                type="button"
                disabled={locked}
                onClick={() => setActive(active === i ? null : i)}
                className={cx(
                  'flex min-h-14 items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-[0.95rem] font-semibold transition-all',
                  active === i ? 'border-ink bg-surface shadow-[0_0_0_1px_var(--ink)]' : 'border-line bg-surface hover:bg-surface-2',
                  verdict && (ok ? '!border-good !bg-good-soft' : '!border-bad !bg-bad-soft'),
                )}
              >
                <span className="h-3 w-3 shrink-0 rounded-full border-2" style={{ background: color, borderColor: color ?? 'var(--line-strong)' }} />
                <span className="flex-1"><Inline text={p.left} /></span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-col gap-2">
          {rightOrder.map((r) => {
            const l = leftOf(r)
            const color = l !== null ? PAIR_COLORS[l % PAIR_COLORS.length] : undefined
            return (
              <button
                key={r}
                type="button"
                disabled={locked}
                onClick={() => pickRight(r)}
                className={cx(
                  'flex min-h-14 items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-[0.95rem] font-medium transition-all',
                  active !== null && l === null ? 'border-dashed border-ink/50 bg-surface hover:bg-surface-2' : 'border-line bg-surface hover:bg-surface-2',
                )}
                style={color ? { borderColor: color, background: `color-mix(in oklab, ${color} 10%, var(--surface))` } : undefined}
              >
                <span className="h-3 w-3 shrink-0 rounded-full border-2" style={{ background: color, borderColor: color ?? 'var(--line-strong)' }} />
                <span className="flex-1"><Inline text={q.pairs[r].right} /></span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
