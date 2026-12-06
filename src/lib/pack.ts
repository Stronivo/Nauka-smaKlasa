import { getAll, putMany } from './db'
import { blankQuestion, cleanQuestion, createSection, createSubject, createTopic } from './ops'
import { validateQuestion } from './grading'
import type { Question, QuestionType, Section, Subject, Topic } from './types'

/**
 * A question pack: a JSON file with ready questions that is ADDED to the active
 * profile (nothing is overwritten). Subject, section and topics are matched by name
 * and created when missing; questions already present in a topic are skipped.
 */
export interface PackQuestion {
  type: QuestionType
  prompt: string
  options?: string[]
  correct?: number[]
  answers?: string[]
  keywords?: string[]
  pairs?: { left: string; right: string }[]
  hint?: string
  explanation?: string
}

export interface QuestionPack {
  format: 'centrum-nauki-pack'
  version: number
  title: string
  subject: { name: string; icon?: string; color?: string }
  section?: string
  topics: { name: string; questions: PackQuestion[] }[]
}

const TYPES: QuestionType[] = ['single', 'multi', 'truefalse', 'open', 'fill', 'match', 'order']

export async function readPack(file: File): Promise<QuestionPack> {
  let data: any
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('To nie jest prawidłowy plik JSON.')
  }
  if (data?.format !== 'centrum-nauki-pack' || !data.subject?.name || !Array.isArray(data.topics))
    throw new Error('Ten plik nie jest pakietem pytań Centrum Nauki.')
  for (const t of data.topics) {
    if (!t?.name || !Array.isArray(t.questions)) throw new Error('Pakiet ma uszkodzony temat.')
    for (const q of t.questions) if (!TYPES.includes(q?.type) || typeof q.prompt !== 'string') throw new Error('Pakiet zawiera nieznany typ pytania.')
  }
  return data as QuestionPack
}

export function packCount(p: QuestionPack) {
  return p.topics.reduce((n, t) => n + t.questions.length, 0)
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export async function importPack(profileId: string, pack: QuestionPack) {
  const [subjects, sections, topics, questions] = await Promise.all([
    getAll<Subject>('subjects', profileId),
    getAll<Section>('sections', profileId),
    getAll<Topic>('topics', profileId),
    getAll<Question>('questions', profileId),
  ])

  const subject =
    subjects.find((s) => same(s.name, pack.subject.name)) ??
    (await createSubject(profileId, { name: pack.subject.name, icon: pack.subject.icon || 'BookOpen', color: pack.subject.color || 'forest' }))

  let section: Section | null = null
  if (pack.section) {
    const own = sections.filter((s) => s.subjectId === subject.id)
    section = own.find((s) => same(s.name, pack.section!)) ?? (await createSection(profileId, subject.id, pack.section, own.length))
  }

  const subjectTopics = topics.filter((t) => t.subjectId === subject.id)
  let order = subjectTopics.length
  const now = Date.now()
  const fresh: Question[] = []
  let skipped = 0
  let invalid = 0

  for (const t of pack.topics) {
    const topic =
      subjectTopics.find((x) => same(x.name, t.name)) ?? (await createTopic(profileId, subject.id, section?.id ?? null, t.name, order++))
    const existing = new Set(questions.filter((q) => q.topicId === topic.id).map((q) => q.prompt.trim().toLowerCase()))

    t.questions.forEach((pq) => {
      if (existing.has(pq.prompt.trim().toLowerCase())) return void skipped++
      const q = cleanQuestion(
        blankQuestion(profileId, {
          subjectId: subject.id,
          topicId: topic.id,
          type: pq.type,
          prompt: pq.prompt,
          options: pq.options ?? [],
          correct: pq.correct ?? (pq.type === 'truefalse' ? [1] : []),
          answers: pq.answers ?? [],
          keywords: pq.keywords ?? [],
          pairs: pq.pairs ?? [],
          hint: pq.hint ?? '',
          explanation: pq.explanation ?? '',
          createdAt: now + fresh.length,
        }),
      )
      if (validateQuestion(q)) return void invalid++
      fresh.push(q)
    })
  }

  if (fresh.length) await putMany('questions', fresh)
  return { subject, added: fresh.length, skipped, invalid }
}
