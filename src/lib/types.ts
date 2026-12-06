export type ID = string

export interface Profile {
  id: ID
  name: string
  avatar: string // emoji-free key of an avatar glyph
  color: string // palette key
  xp: number
  badges: Record<string, number> // achievementId -> unlockedAt
  createdAt: number
  lastActiveAt: number
}

export interface Subject {
  id: ID
  profileId: ID
  name: string
  icon: string
  color: string
  createdAt: number
  lastOpenedAt: number
}

export interface Section {
  id: ID
  profileId: ID
  subjectId: ID
  name: string
  order: number
}

export interface Topic {
  id: ID
  profileId: ID
  subjectId: ID
  sectionId: ID | null
  name: string
  order: number
}

export type MaterialKind = 'images' | 'pdf' | 'note'

export interface Material {
  id: ID
  profileId: ID
  subjectId: ID | null
  topicId: ID | null
  kind: MaterialKind
  title: string
  note: string // markdown-like text (for every kind; for images/pdf it is the user's own notes)
  fileIds: ID[]
  masteredKeys: string[] // keys of note blocks marked as mastered
  createdAt: number
  updatedAt: number
  lastOpenedAt: number
}

export interface StoredFile {
  id: ID
  profileId: ID
  name: string
  mime: string
  size: number
  blob: Blob
  createdAt: number
}

export type QuestionType = 'single' | 'multi' | 'truefalse' | 'open' | 'fill' | 'match' | 'order'

export interface Question {
  id: ID
  profileId: ID
  subjectId: ID | null
  topicId: ID | null
  materialId: ID | null
  type: QuestionType
  prompt: string
  imageFileId: ID | null
  /** single / multi: options; order: items in the correct order */
  options: string[]
  /** single: [index]; multi: indexes; truefalse: [1]=true [0]=false */
  correct: number[]
  /** open: accepted answers; fill: unused (answers live in prompt [[...]]) */
  answers: string[]
  /** open: key words/phrases, an answer containing most of them is accepted */
  keywords: string[]
  /** match: pairs */
  pairs: { left: string; right: string }[]
  hint: string
  explanation: string
  createdAt: number
  updatedAt: number
}

export interface QuestionProgress {
  questionId: ID
  profileId: ID
  attempts: number
  correct: number
  wrong: number
  lastAnsweredAt: number
  lastResult: 'correct' | 'wrong' | null
  box: number // 0..5 mastery
  nextReviewAt: number
}

export type SessionMode = 'learn' | 'quiz' | 'test' | 'review' | 'exam'

export interface SessionAnswer {
  questionId: ID
  correct: boolean
  secondTry: boolean
  response: unknown
}

export interface StudySession {
  id: ID
  profileId: ID
  mode: SessionMode
  subjectId: ID | null
  topicId: ID | null
  examSetId: ID | null
  materialId: ID | null
  title: string
  startedAt: number
  endedAt: number
  durationSec: number
  total: number
  correctCount: number
  xpEarned: number
  answers: SessionAnswer[]
}

export interface ExamSet {
  id: ID
  profileId: ID
  name: string
  description: string
  subjectId: ID | null
  timeLimitMin: number // 0 = no limit
  questionIds: ID[]
  fileIds: ID[] // arkusze (PDF / zdjęcia)
  note: string
  createdAt: number
  updatedAt: number
}

export interface XpEvent {
  id: ID
  profileId: ID
  amount: number
  reason: string
  at: number
}

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  sounds: boolean
  animations: boolean
  dailyGoalXp: number
  defaultTestSize: number
  confirmBeforeLeave: boolean
}
