import { useEffect, useRef } from 'react'
import { saveSession } from '../lib/learning'
import { notify } from '../lib/db'

/** Measures visible time spent on a learning screen and stores it as a 'learn' session (≥ 20 s). */
export function useStudyTimer(opts: { profileId: string; subjectId: string | null; topicId: string | null; materialId: string; title: string } | null) {
  const optsRef = useRef(opts)
  optsRef.current = opts
  const key = opts?.materialId
  useEffect(() => {
    if (!key) return
    let visibleSince: number | null = document.visibilityState === 'visible' ? Date.now() : null
    let acc = 0
    const startedAt = Date.now()
    const onVis = () => {
      if (document.visibilityState === 'visible') visibleSince = Date.now()
      else if (visibleSince) {
        acc += Date.now() - visibleSince
        visibleSince = null
      }
    }
    const flush = () => {
      if (visibleSince) acc += Date.now() - visibleSince
      visibleSince = null
      const o = optsRef.current
      const sec = Math.round(acc / 1000)
      acc = 0
      if (!o || sec < 20) return
      saveSession({
        profileId: o.profileId,
        mode: 'learn',
        subjectId: o.subjectId,
        topicId: o.topicId,
        examSetId: null,
        materialId: o.materialId,
        title: o.title,
        startedAt,
        endedAt: Date.now(),
        durationSec: Math.min(sec, 4 * 3600),
        total: 0,
        correctCount: 0,
        xpEarned: 0,
        answers: [],
      }).then(() => notify())
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [key])
}
