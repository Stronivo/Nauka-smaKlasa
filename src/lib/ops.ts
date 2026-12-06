import { del, delMany, getAll, getOne, put, putMany, uid } from './db'
import type { ExamSet, Material, Question, Section, StoredFile, Subject, Topic } from './types'

export const MAX_FILE_MB = 40

export async function saveFiles(profileId: string, files: File[]): Promise<string[]> {
  const ids: string[] = []
  const rows: StoredFile[] = []
  for (const f of files) {
    if (f.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Plik „${f.name}” jest większy niż ${MAX_FILE_MB} MB.`)
    const blob = f.type.startsWith('image/') ? await downscaleImage(f) : f
    const id = uid()
    rows.push({ id, profileId, name: f.name, mime: blob.type || f.type, size: blob.size, blob, createdAt: Date.now() })
    ids.push(id)
  }
  if (rows.length) await putMany('files', rows)
  return ids
}

/** Big phone photos are scaled to max 2400px so the library stays light; text stays sharp. */
async function downscaleImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file
  try {
    const bmp = await createImageBitmap(file)
    const max = 2400
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size < 2.5 * 1024 * 1024) {
      bmp.close()
      return file
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.86))
    return out && out.size < file.size ? out : file
  } catch {
    return file
  }
}

export async function deleteFiles(ids: string[]) {
  await delMany('files', ids)
}

/* ---------------- subjects ---------------- */

export async function createSubject(profileId: string, s: Pick<Subject, 'name' | 'icon' | 'color'>) {
  const subject: Subject = { id: uid(), profileId, ...s, name: s.name.trim(), createdAt: Date.now(), lastOpenedAt: 0 }
  await put('subjects', subject)
  return subject
}

export async function deleteSubject(profileId: string, subjectId: string) {
  const [sections, topics, materials, questions, sets] = await Promise.all([
    getAll<Section>('sections', profileId),
    getAll<Topic>('topics', profileId),
    getAll<Material>('materials', profileId),
    getAll<Question>('questions', profileId),
    getAll<ExamSet>('examSets', profileId),
  ])
  const mats = materials.filter((m) => m.subjectId === subjectId)
  const qs = questions.filter((q) => q.subjectId === subjectId)
  const qIds = new Set(qs.map((q) => q.id))
  await delMany('files', [...mats.flatMap((m) => m.fileIds), ...qs.map((q) => q.imageFileId).filter(Boolean) as string[]])
  await delMany('materials', mats.map((m) => m.id))
  await delMany('progress', qs.map((q) => q.id))
  await delMany('questions', qs.map((q) => q.id))
  await delMany('topics', topics.filter((t) => t.subjectId === subjectId).map((t) => t.id))
  await delMany('sections', sections.filter((t) => t.subjectId === subjectId).map((t) => t.id))
  const touched = sets.filter((s) => s.questionIds.some((id) => qIds.has(id)) || s.subjectId === subjectId)
  if (touched.length)
    await putMany(
      'examSets',
      touched.map((s) => ({ ...s, subjectId: s.subjectId === subjectId ? null : s.subjectId, questionIds: s.questionIds.filter((id) => !qIds.has(id)) })),
    )
  await del('subjects', subjectId)
}

/* ---------------- sections & topics ---------------- */

export async function createSection(profileId: string, subjectId: string, name: string, order: number) {
  const s: Section = { id: uid(), profileId, subjectId, name: name.trim(), order }
  await put('sections', s)
  return s
}

export async function deleteSection(profileId: string, sectionId: string) {
  const topics = await getAll<Topic>('topics', profileId)
  const affected = topics.filter((t) => t.sectionId === sectionId).map((t) => ({ ...t, sectionId: null }))
  if (affected.length) await putMany('topics', affected)
  await del('sections', sectionId)
}

export async function createTopic(profileId: string, subjectId: string, sectionId: string | null, name: string, order: number) {
  const t: Topic = { id: uid(), profileId, subjectId, sectionId, name: name.trim(), order }
  await put('topics', t)
  return t
}

/** Materials and questions of a removed topic stay in the subject, just without a topic. */
export async function deleteTopic(profileId: string, topicId: string) {
  const [materials, questions] = await Promise.all([getAll<Material>('materials', profileId), getAll<Question>('questions', profileId)])
  const m = materials.filter((x) => x.topicId === topicId).map((x) => ({ ...x, topicId: null }))
  const q = questions.filter((x) => x.topicId === topicId).map((x) => ({ ...x, topicId: null }))
  if (m.length) await putMany('materials', m)
  if (q.length) await putMany('questions', q)
  await del('topics', topicId)
}

/* ---------------- materials ---------------- */

export async function deleteMaterial(profileId: string, id: string) {
  const m = await getOne<Material>('materials', id)
  if (!m) return
  await deleteFiles(m.fileIds)
  const questions = await getAll<Question>('questions', profileId)
  const linked = questions.filter((q) => q.materialId === id).map((q) => ({ ...q, materialId: null }))
  if (linked.length) await putMany('questions', linked)
  await del('materials', id)
}

/* ---------------- questions ---------------- */

export function blankQuestion(profileId: string, partial?: Partial<Question>): Question {
  return {
    id: uid(),
    profileId,
    subjectId: null,
    topicId: null,
    materialId: null,
    type: 'single',
    prompt: '',
    imageFileId: null,
    options: ['', '', '', ''],
    correct: [],
    answers: [''],
    keywords: [],
    pairs: [
      { left: '', right: '' },
      { left: '', right: '' },
      { left: '', right: '' },
    ],
    hint: '',
    explanation: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...partial,
  }
}

/** Removes empty helper rows before saving, keeping indexes of correct answers aligned. */
export function cleanQuestion(q: Question): Question {
  const c = { ...q, prompt: q.prompt.trim(), hint: q.hint.trim(), explanation: q.explanation.trim(), updatedAt: Date.now() }
  if (q.type === 'single' || q.type === 'multi' || q.type === 'order') {
    const keep = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o)
    c.options = keep.map((x) => x.o)
    c.correct = q.type === 'order' ? [] : keep.map((x, newI) => (q.correct.includes(x.i) ? newI : -1)).filter((i) => i >= 0)
  } else if (q.type === 'truefalse') {
    c.options = []
    c.correct = [q.correct[0] ?? 1]
  } else {
    c.options = []
    c.correct = []
  }
  c.answers = q.type === 'open' ? q.answers.map((a) => a.trim()).filter(Boolean) : []
  c.keywords = q.type === 'open' ? q.keywords.map((a) => a.trim()).filter(Boolean) : []
  c.pairs = q.type === 'match' ? q.pairs.map((p) => ({ left: p.left.trim(), right: p.right.trim() })).filter((p) => p.left && p.right) : []
  return c
}

export async function deleteQuestion(profileId: string, id: string) {
  const q = await getOne<Question>('questions', id)
  if (q?.imageFileId) await del('files', q.imageFileId)
  await del('progress', id)
  const sets = await getAll<ExamSet>('examSets', profileId)
  const touched = sets.filter((s) => s.questionIds.includes(id))
  if (touched.length) await putMany('examSets', touched.map((s) => ({ ...s, questionIds: s.questionIds.filter((x) => x !== id) })))
  await del('questions', id)
}

export async function deleteExamSet(id: string) {
  const s = await getOne<ExamSet>('examSets', id)
  if (s) await deleteFiles(s.fileIds)
  await del('examSets', id)
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}
