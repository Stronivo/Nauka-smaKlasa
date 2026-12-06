import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type {
  ExamSet,
  Material,
  Profile,
  Question,
  QuestionProgress,
  Section,
  StoredFile,
  StudySession,
  Subject,
  Topic,
  XpEvent,
} from './types'

interface CNSchema extends DBSchema {
  profiles: { key: string; value: Profile }
  subjects: { key: string; value: Subject; indexes: { profileId: string } }
  sections: { key: string; value: Section; indexes: { profileId: string; subjectId: string } }
  topics: { key: string; value: Topic; indexes: { profileId: string; subjectId: string } }
  materials: { key: string; value: Material; indexes: { profileId: string } }
  files: { key: string; value: StoredFile; indexes: { profileId: string } }
  questions: { key: string; value: Question; indexes: { profileId: string } }
  progress: { key: string; value: QuestionProgress; indexes: { profileId: string } }
  sessions: { key: string; value: StudySession; indexes: { profileId: string } }
  examSets: { key: string; value: ExamSet; indexes: { profileId: string } }
  xp: { key: string; value: XpEvent; indexes: { profileId: string } }
}

export type StoreName =
  | 'profiles'
  | 'subjects'
  | 'sections'
  | 'topics'
  | 'materials'
  | 'files'
  | 'questions'
  | 'progress'
  | 'sessions'
  | 'examSets'
  | 'xp'

export const PROFILE_STORES = [
  'subjects',
  'sections',
  'topics',
  'materials',
  'files',
  'questions',
  'progress',
  'sessions',
  'examSets',
  'xp',
] as const
export type ProfileStore = (typeof PROFILE_STORES)[number]

const KEY_PATH: Record<StoreName, string> = {
  profiles: 'id',
  subjects: 'id',
  sections: 'id',
  topics: 'id',
  materials: 'id',
  files: 'id',
  questions: 'id',
  progress: 'questionId',
  sessions: 'id',
  examSets: 'id',
  xp: 'id',
}

let dbPromise: Promise<IDBPDatabase<CNSchema>> | null = null

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<CNSchema>('centrum-nauki', 1, {
      upgrade(db) {
        db.createObjectStore('profiles', { keyPath: 'id' })
        for (const name of PROFILE_STORES) {
          const store = db.createObjectStore(name as any, { keyPath: KEY_PATH[name] })
          store.createIndex('profileId' as never, 'profileId')
          if (name === 'sections' || name === 'topics') store.createIndex('subjectId' as never, 'subjectId')
        }
      },
      blocked() {
        console.warn('Baza danych zablokowana przez inną kartę.')
      },
    })
    // Ask the browser to keep our data (not evict it under storage pressure).
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {})
  }
  return dbPromise
}

/* ------------------------------------------------------------------ */
/* Change notification: every write bumps a version, hooks re-query.  */
/* ------------------------------------------------------------------ */

type Listener = () => void
const listeners = new Set<Listener>()
let version = 0
export function subscribe(l: Listener) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export function getVersion() {
  return version
}
export function notify() {
  version++
  listeners.forEach((l) => l())
}

/* ------------------------------------------------------------------ */
/* Generic helpers                                                     */
/* ------------------------------------------------------------------ */

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export async function getAll<T>(store: ProfileStore, profileId: string): Promise<T[]> {
  const db = await getDB()
  return (await (db as any).getAllFromIndex(store, 'profileId', profileId)) as T[]
}

export async function getOne<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await getDB()
  return (await db.get(store as any, key)) as T | undefined
}

export async function put<T>(store: StoreName, value: T, silent = false) {
  const db = await getDB()
  await db.put(store as any, value as any)
  if (!silent) notify()
  return value
}

export async function putMany(store: StoreName, values: unknown[]) {
  const db = await getDB()
  const tx = db.transaction(store as any, 'readwrite')
  await Promise.all([...values.map((v) => tx.store.put(v as any)), tx.done])
  notify()
}

export async function del(store: StoreName, key: string) {
  const db = await getDB()
  await db.delete(store as any, key)
  notify()
}

export async function delMany(store: StoreName, keys: string[]) {
  if (!keys.length) return
  const db = await getDB()
  const tx = db.transaction(store as any, 'readwrite')
  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done])
  notify()
}

export async function listProfiles(): Promise<Profile[]> {
  const db = await getDB()
  const all = await db.getAll('profiles')
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

/** Removes a profile together with every record that belongs to it. */
export async function deleteProfileCascade(profileId: string) {
  const db = await getDB()
  const tx = db.transaction(['profiles', ...PROFILE_STORES] as any, 'readwrite')
  for (const name of PROFILE_STORES) {
    const store = tx.objectStore(name as any)
    const keys = await store.index('profileId' as never).getAllKeys(profileId as never)
    for (const k of keys) await store.delete(k as any)
  }
  await tx.objectStore('profiles').delete(profileId)
  await tx.done
  notify()
}

/** Wipes every store (used before restoring a backup). */
export async function clearEverything() {
  const db = await getDB()
  const names = ['profiles', ...PROFILE_STORES] as StoreName[]
  const tx = db.transaction(names as any, 'readwrite')
  for (const n of names) await tx.objectStore(n as any).clear()
  await tx.done
}

export async function dumpStore(store: StoreName): Promise<any[]> {
  const db = await getDB()
  return db.getAll(store as any)
}
