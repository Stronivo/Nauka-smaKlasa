import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getOne, getVersion, subscribe } from '../lib/db'
import type { StoredFile } from '../lib/types'

export function useDbVersion() {
  return useSyncExternalStore(subscribe, getVersion)
}

/** Runs an async query and re-runs it whenever the database changes. */
export function useLive<T>(fn: () => Promise<T>, deps: unknown[], initial: T): [T, boolean] {
  const v = useDbVersion()
  const [state, setState] = useState<{ value: T; loaded: boolean }>({ value: initial, loaded: false })
  const fnRef = useRef(fn)
  fnRef.current = fn
  useEffect(() => {
    let alive = true
    fnRef
      .current()
      .then((value) => alive && setState({ value, loaded: true }))
      .catch((e) => {
        console.error(e)
        if (alive) setState((s) => ({ ...s, loaded: true }))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps])
  return [state.value, state.loaded]
}

/** Object URL for a stored file (revoked automatically). */
export function useFileUrl(fileId: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  const [file, setFile] = useState<StoredFile | null>(null)
  useEffect(() => {
    if (!fileId) {
      setUrl(null)
      setFile(null)
      return
    }
    let alive = true
    let created: string | null = null
    getOne<StoredFile>('files', fileId).then((f) => {
      if (!alive || !f) return
      created = URL.createObjectURL(f.blob)
      setUrl(created)
      setFile(f)
    })
    return () => {
      alive = false
      if (created) URL.revokeObjectURL(created)
    }
  }, [fileId])
  return { url, file }
}
