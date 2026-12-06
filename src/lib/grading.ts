import type { Question } from './types'

/* ---------------- text normalisation ---------------- */

export function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function levenshtein(a: string, b: string) {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

export function similarity(a: string, b: string) {
  const max = Math.max(a.length, b.length)
  if (!max) return 1
  return 1 - levenshtein(a, b) / max
}

const STOP = new Set(
  'i w we z ze na do o od po za u a ale lub oraz czy to jest sa jak ktory ktora ktore ten ta te tego tej sie nie tak dla przez przy pod nad bez co by jego jej ich the a an of to in is are and or'.split(
    ' ',
  ),
)

function tokens(s: string) {
  return normalize(s)
    .split(' ')
    .filter((t) => t && !STOP.has(t))
}

/** Rough Polish stem: compare the first characters so that inflected forms still match. */
function stemEq(a: string, b: string) {
  if (a === b) return true
  const n = Math.min(a.length, b.length)
  if (n < 4) return false
  const k = Math.max(4, Math.ceil(n * 0.75))
  if (a.slice(0, k) === b.slice(0, k)) return true
  return a.length > 5 && b.length > 5 && similarity(a, b) >= 0.8
}

function containsPhrase(answerTokens: string[], phrase: string) {
  const pt = tokens(phrase)
  if (!pt.length) return true
  return pt.every((p) => answerTokens.some((t) => stemEq(t, p)))
}

export interface OpenVerdict {
  correct: boolean
  reason: 'exact' | 'typo' | 'keywords' | 'meaning' | 'none'
}

/** Accepts answers worded differently: exact, small typos, key words, or most content words of a model answer. */
export function gradeOpen(q: Pick<Question, 'answers' | 'keywords'>, raw: string): OpenVerdict {
  const given = normalize(raw)
  if (!given) return { correct: false, reason: 'none' }
  const accepted = q.answers.map(normalize).filter(Boolean)

  if (accepted.includes(given)) return { correct: true, reason: 'exact' }

  for (const a of accepted) {
    const tol = a.length <= 4 ? 0.75 : 0.82
    if (similarity(a, given) >= tol) return { correct: true, reason: 'typo' }
  }

  const gt = tokens(raw)

  const kws = q.keywords.map((k) => k.trim()).filter(Boolean)
  if (kws.length) {
    const hit = kws.filter((k) => containsPhrase(gt, k)).length
    const need = kws.length <= 2 ? kws.length : Math.ceil(kws.length * 0.7)
    if (hit >= need) return { correct: true, reason: 'keywords' }
  }

  for (const a of q.answers) {
    const at = tokens(a)
    if (at.length < 2) {
      // one-word answer contained in a longer sentence ("to jest fotosynteza")
      if (at.length === 1 && gt.some((t) => stemEq(t, at[0]))) return { correct: true, reason: 'meaning' }
      continue
    }
    const hit = at.filter((t) => gt.some((g) => stemEq(g, t))).length
    if (hit / at.length >= 0.75) return { correct: true, reason: 'meaning' }
  }

  return { correct: false, reason: 'none' }
}

/* ---------------- fill in the blanks ---------------- */

export type FillPart = { kind: 'text'; text: string } | { kind: 'blank'; index: number; answers: string[] }

/** "Stolicą Polski jest [[Warszawa|W-wa]]." -> parts */
export function parseFill(prompt: string): FillPart[] {
  const parts: FillPart[] = []
  const re = /\[\[(.+?)\]\]/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(prompt))) {
    if (m.index > last) parts.push({ kind: 'text', text: prompt.slice(last, m.index) })
    parts.push({
      kind: 'blank',
      index: i++,
      answers: m[1].split('|').map((s) => s.trim()).filter(Boolean),
    })
    last = m.index + m[0].length
  }
  if (last < prompt.length) parts.push({ kind: 'text', text: prompt.slice(last) })
  return parts
}

export function fillBlankCount(prompt: string) {
  return parseFill(prompt).filter((p) => p.kind === 'blank').length
}

export function gradeBlank(answers: string[], given: string) {
  const g = normalize(given)
  if (!g) return false
  return answers.some((a) => {
    const n = normalize(a)
    if (n === g) return true
    if (/^\d/.test(n)) return n.replace(/\s/g, '') === g.replace(/\s/g, '')
    return n.length > 3 && similarity(n, g) >= 0.8
  })
}

/* ---------------- generic grading ---------------- */

export type Response =
  | { type: 'single'; index: number | null }
  | { type: 'multi'; indexes: number[] }
  | { type: 'truefalse'; value: boolean | null }
  | { type: 'open'; text: string; selfAccepted?: boolean }
  | { type: 'fill'; values: string[] }
  | { type: 'match'; map: Record<number, number> } // leftIndex -> rightIndex (original indexes)
  | { type: 'order'; order: number[] } // displayed sequence of original indexes

export function isAnswered(q: Question, r: Response | null): boolean {
  if (!r) return false
  switch (r.type) {
    case 'single':
      return r.index !== null
    case 'multi':
      return r.indexes.length > 0
    case 'truefalse':
      return r.value !== null
    case 'open':
      return r.text.trim().length > 0
    case 'fill':
      return r.values.some((v) => v.trim())
    case 'match':
      return Object.keys(r.map).length === q.pairs.length
    case 'order':
      return true
  }
}

export interface Verdict {
  correct: boolean
  /** per-element correctness for detailed feedback */
  detail?: boolean[]
  note?: string
}

export function grade(q: Question, r: Response): Verdict {
  switch (r.type) {
    case 'single':
      return { correct: r.index !== null && q.correct.includes(r.index) }
    case 'multi': {
      const want = new Set(q.correct)
      const got = new Set(r.indexes)
      const ok = want.size === got.size && [...want].every((i) => got.has(i))
      return { correct: ok, detail: q.options.map((_, i) => want.has(i) === got.has(i)) }
    }
    case 'truefalse':
      return { correct: r.value !== null && (r.value ? 1 : 0) === (q.correct[0] ?? 1) }
    case 'open': {
      if (r.selfAccepted) return { correct: true, note: 'Uznane samodzielnie' }
      const v = gradeOpen(q, r.text)
      const notes: Record<OpenVerdict['reason'], string | undefined> = {
        exact: undefined,
        typo: 'Zaliczone mimo drobnej literówki.',
        keywords: 'Zaliczone — odpowiedź zawiera kluczowe pojęcia.',
        meaning: 'Zaliczone — sens odpowiedzi się zgadza.',
        none: undefined,
      }
      return { correct: v.correct, note: notes[v.reason] }
    }
    case 'fill': {
      const blanks = parseFill(q.prompt).filter((p): p is Extract<FillPart, { kind: 'blank' }> => p.kind === 'blank')
      const detail = blanks.map((b, i) => gradeBlank(b.answers, r.values[i] ?? ''))
      return { correct: detail.length > 0 && detail.every(Boolean), detail }
    }
    case 'match': {
      const detail = q.pairs.map((_, i) => r.map[i] === i)
      return { correct: detail.every(Boolean), detail }
    }
    case 'order': {
      const detail = r.order.map((orig, pos) => orig === pos)
      return { correct: detail.every(Boolean), detail }
    }
  }
}

export function emptyResponse(q: Question, orderSeed?: number[]): Response {
  switch (q.type) {
    case 'single':
      return { type: 'single', index: null }
    case 'multi':
      return { type: 'multi', indexes: [] }
    case 'truefalse':
      return { type: 'truefalse', value: null }
    case 'open':
      return { type: 'open', text: '' }
    case 'fill':
      return { type: 'fill', values: Array(fillBlankCount(q.prompt)).fill('') }
    case 'match':
      return { type: 'match', map: {} }
    case 'order':
      return { type: 'order', order: orderSeed ?? q.options.map((_, i) => i) }
  }
}

/** Human-readable correct answer, shown only after an attempt. */
export function correctAnswerText(q: Question): string {
  switch (q.type) {
    case 'single':
    case 'multi':
      return q.correct.map((i) => `${String.fromCharCode(65 + i)}. ${q.options[i]}`).join('\n')
    case 'truefalse':
      return (q.correct[0] ?? 1) ? 'Prawda' : 'Fałsz'
    case 'open':
      return q.answers.join(' / ')
    case 'fill':
      return parseFill(q.prompt)
        .map((p) => (p.kind === 'text' ? p.text : `[${p.answers[0]}]`))
        .join('')
    case 'match':
      return q.pairs.map((p) => `${p.left} → ${p.right}`).join('\n')
    case 'order':
      return q.options.map((o, i) => `${i + 1}. ${o}`).join('\n')
  }
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Shuffle that is guaranteed to differ from identity when possible. */
export function shuffledIndexes(n: number) {
  const base = Array.from({ length: n }, (_, i) => i)
  if (n < 2) return base
  for (let tries = 0; tries < 10; tries++) {
    const s = shuffle(base)
    if (s.some((v, i) => v !== i)) return s
  }
  return base.reverse()
}

export const QUESTION_TYPE_LABEL: Record<Question['type'], string> = {
  single: 'Jednokrotny wybór (ABCD)',
  multi: 'Wielokrotny wybór',
  truefalse: 'Prawda / fałsz',
  open: 'Odpowiedź otwarta',
  fill: 'Uzupełnianie luk',
  match: 'Dopasowywanie pojęć',
  order: 'Układanie kolejności',
}

export const QUESTION_TYPE_SHORT: Record<Question['type'], string> = {
  single: 'ABCD',
  multi: 'Wiele odp.',
  truefalse: 'P/F',
  open: 'Otwarte',
  fill: 'Luki',
  match: 'Dopasuj',
  order: 'Kolejność',
}

export function validateQuestion(q: Question): string | null {
  if (!q.prompt.trim()) return 'Wpisz treść pytania.'
  switch (q.type) {
    case 'single':
      if (q.options.filter((o) => o.trim()).length < 2) return 'Dodaj co najmniej dwie odpowiedzi.'
      if (q.correct.length !== 1) return 'Zaznacz poprawną odpowiedź.'
      break
    case 'multi':
      if (q.options.filter((o) => o.trim()).length < 2) return 'Dodaj co najmniej dwie odpowiedzi.'
      if (q.correct.length < 1) return 'Zaznacz co najmniej jedną poprawną odpowiedź.'
      break
    case 'open':
      if (!q.answers.some((a) => a.trim()) && !q.keywords.some((k) => k.trim()))
        return 'Wpisz wzorcową odpowiedź lub słowa kluczowe.'
      break
    case 'fill':
      if (fillBlankCount(q.prompt) === 0) return 'Oznacz luki podwójnymi nawiasami, np. [[odpowiedź]].'
      break
    case 'match':
      if (q.pairs.filter((p) => p.left.trim() && p.right.trim()).length < 2) return 'Dodaj co najmniej dwie pary.'
      break
    case 'order':
      if (q.options.filter((o) => o.trim()).length < 2) return 'Dodaj co najmniej dwa elementy.'
      break
  }
  return null
}
