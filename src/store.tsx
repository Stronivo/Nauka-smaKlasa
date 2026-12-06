import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getAll, getOne, listProfiles, put, deleteProfileCascade, uid } from './lib/db'
import { useLive } from './hooks/useLive'
import {
  applyAnimations,
  applyTheme,
  getActiveProfileId,
  loadSettings,
  removeSettings,
  saveSettings,
  setActiveProfileId,
} from './lib/settings'
import { setSoundEnabled, play } from './lib/sound'
import { ACHIEVEMENTS, addXp, checkAchievements, type AchievementDef } from './lib/learning'
import { levelInfo } from './lib/stats'
import { ensureBuiltinPacks, forgetBuiltinPacks } from './lib/builtin'
import type {
  ExamSet,
  Material,
  Profile,
  Question,
  QuestionProgress,
  Section,
  Settings,
  StudySession,
  Subject,
  Topic,
  XpEvent,
} from './lib/types'

export interface ProfileData {
  subjects: Subject[]
  sections: Section[]
  topics: Topic[]
  materials: Material[]
  questions: Question[]
  progress: Map<string, QuestionProgress>
  sessions: StudySession[]
  examSets: ExamSet[]
  xp: XpEvent[]
}

const EMPTY: ProfileData = {
  subjects: [],
  sections: [],
  topics: [],
  materials: [],
  questions: [],
  progress: new Map(),
  sessions: [],
  examSets: [],
  xp: [],
}

export interface Toast {
  id: string
  kind: 'info' | 'success' | 'error' | 'xp' | 'badge'
  title: string
  body?: string
}

interface Ctx {
  ready: boolean
  activeId: string | null
  profiles: Profile[]
  profile: Profile | null
  data: ProfileData
  dataLoaded: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  switchProfile: (id: string | null) => void
  createProfile: (p: Pick<Profile, 'name' | 'avatar' | 'color'>) => Promise<Profile>
  updateProfile: (patch: Partial<Profile>) => Promise<void>
  deleteProfile: (id: string) => Promise<void>
  toast: (t: Omit<Toast, 'id'>) => void
  toasts: Toast[]
  dismissToast: (id: string) => void
  /** Adds XP + checks achievements, showing toasts. */
  reward: (amount: number, reason: string, opts?: { silent?: boolean }) => Promise<void>
  checkBadges: () => Promise<AchievementDef[]>
}

const AppCtx = createContext<Ctx | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(() => getActiveProfileId())
  const [profiles, profilesLoaded] = useLive(listProfiles, [], [] as Profile[])
  const profile = profiles.find((p) => p.id === activeId) ?? null

  // if the stored active id no longer exists, forget it
  useEffect(() => {
    if (profilesLoaded && activeId && !profiles.some((p) => p.id === activeId)) {
      // the list may simply be stale (profile just created) – check the database itself
      getOne<Profile>('profiles', activeId).then((p) => {
        if (!p) {
          setActiveId(null)
          setActiveProfileId(null)
        }
      })
    }
  }, [profilesLoaded, profiles, activeId])

  const [data, dataLoaded] = useLive<ProfileData>(
    async () => {
      if (!activeId) return EMPTY
      const [subjects, sections, topics, materials, questions, progress, sessions, examSets, xp] = await Promise.all([
        getAll<Subject>('subjects', activeId),
        getAll<Section>('sections', activeId),
        getAll<Topic>('topics', activeId),
        getAll<Material>('materials', activeId),
        getAll<Question>('questions', activeId),
        getAll<QuestionProgress>('progress', activeId),
        getAll<StudySession>('sessions', activeId),
        getAll<ExamSet>('examSets', activeId),
        getAll<XpEvent>('xp', activeId),
      ])
      return {
        subjects: subjects.sort((a, b) => a.createdAt - b.createdAt),
        sections: sections.sort((a, b) => a.order - b.order),
        topics: topics.sort((a, b) => a.order - b.order),
        materials: materials.sort((a, b) => b.updatedAt - a.updatedAt),
        questions: questions.sort((a, b) => a.createdAt - b.createdAt),
        progress: new Map(progress.map((p) => [p.questionId, p])),
        sessions: sessions.sort((a, b) => b.startedAt - a.startedAt),
        examSets: examSets.sort((a, b) => b.updatedAt - a.updatedAt),
        xp: xp.sort((a, b) => a.at - b.at),
      }
    },
    [activeId],
    EMPTY,
  )

  // ready-made question packs shipped with the app land in every profile once
  const hasProfile = !!profile
  useEffect(() => {
    if (activeId && hasProfile) ensureBuiltinPacks(activeId)
  }, [activeId, hasProfile])

  const [settings, setSettings] = useState<Settings>(() => loadSettings(activeId))
  useEffect(() => setSettings(loadSettings(activeId)), [activeId])
  useEffect(() => {
    applyTheme(settings.theme)
    applyAnimations(settings.animations)
    setSoundEnabled(settings.sounds)
    if (settings.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const h = () => applyTheme('system')
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [settings])

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch }
        if (activeId) saveSettings(activeId, next)
        return next
      })
    },
    [activeId],
  )

  const switchProfile = useCallback((id: string | null) => {
    setActiveProfileId(id)
    setActiveId(id)
    if (id) getOne<Profile>('profiles', id).then((p) => p && put('profiles', { ...p, lastActiveAt: Date.now() }))
  }, [])

  const createProfile = useCallback(async (p: Pick<Profile, 'name' | 'avatar' | 'color'>) => {
    const profile: Profile = {
      id: uid(),
      name: p.name.trim(),
      avatar: p.avatar,
      color: p.color,
      xp: 0,
      badges: {},
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    }
    await put('profiles', profile)
    return profile
  }, [])

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!activeId) return
      const cur = await getOne<Profile>('profiles', activeId)
      if (cur) await put('profiles', { ...cur, ...patch, id: cur.id })
    },
    [activeId],
  )

  const deleteProfile = useCallback(
    async (id: string) => {
      await deleteProfileCascade(id)
      removeSettings(id)
      forgetBuiltinPacks(id)
      if (id === activeId) switchProfile(null)
    },
    [activeId, switchProfile],
  )

  const [toasts, setToasts] = useState<Toast[]>([])
  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = uid()
      setToasts((list) => [...list.slice(-3), { ...t, id }])
      setTimeout(() => dismissToast(id), t.kind === 'badge' ? 6000 : 3800)
    },
    [dismissToast],
  )

  const checkBadges = useCallback(async () => {
    if (!activeId) return []
    const fresh = await checkAchievements(activeId, (xp) => levelInfo(xp).level)
    fresh.forEach((a, i) =>
      setTimeout(() => {
        play('badge')
        toast({ kind: 'badge', title: `Nowa odznaka: ${a.title}`, body: a.description })
      }, 400 + i * 700),
    )
    return fresh
  }, [activeId, toast])

  const reward = useCallback(
    async (amount: number, reason: string, opts?: { silent?: boolean }) => {
      if (!activeId || amount <= 0) return
      const before = (await getOne<Profile>('profiles', activeId))?.xp ?? 0
      await addXp(activeId, amount, reason)
      const lvBefore = levelInfo(before).level
      const lvAfter = levelInfo(before + amount).level
      if (!opts?.silent) toast({ kind: 'xp', title: `+${amount} XP`, body: reason })
      if (lvAfter > lvBefore) {
        play('badge')
        toast({ kind: 'success', title: `Poziom ${lvAfter}!`, body: 'Awansujesz na wyższy poziom. Tak trzymaj.' })
      }
      await checkBadges()
    },
    [activeId, toast, checkBadges],
  )

  const value = useMemo<Ctx>(
    () => ({
      ready: profilesLoaded,
      activeId,
      profiles,
      profile,
      data: activeId ? data : EMPTY,
      dataLoaded,
      settings,
      updateSettings,
      switchProfile,
      createProfile,
      updateProfile,
      deleteProfile,
      toast,
      toasts,
      dismissToast,
      reward,
      checkBadges,
    }),
    [
      profilesLoaded, profiles, profile, data, dataLoaded, activeId, settings, updateSettings, switchProfile,
      createProfile, updateProfile, deleteProfile, toast, toasts, dismissToast, reward, checkBadges,
    ],
  )
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}

export function useApp() {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp outside provider')
  return c
}

/** Convenience: the active profile, asserted (only used inside the authenticated layout). */
export function useProfile() {
  const { profile } = useApp()
  if (!profile) throw new Error('No active profile')
  return profile
}

export { ACHIEVEMENTS }
