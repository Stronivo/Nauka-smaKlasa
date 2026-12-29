import genetyka from '../packs/genetyka.json'
import wos from '../packs/wos.json'
import geografia from '../packs/geografia.json'
import { importPack, type QuestionPack } from './pack'

/** Question packs shipped with the app. Every profile gets them once, automatically. */
export const BUILTIN_PACKS = [genetyka, wos, geografia].map((p) => p as unknown as QuestionPack & { id: string })

const inflight = new Set<string>()
const key = (profileId: string, packId: string) => `cn:pack:${profileId}:${packId}`

/**
 * Adds every built-in pack the profile has not received yet. Runs once per pack and
 * profile: if the user later deletes those questions, they do not come back.
 */
export async function ensureBuiltinPacks(profileId: string) {
  for (const pack of BUILTIN_PACKS) {
    const k = key(profileId, pack.id)
    if (localStorage.getItem(k) || inflight.has(k)) continue
    inflight.add(k)
    try {
      await importPack(profileId, pack)
      localStorage.setItem(k, String(Date.now()))
    } catch (e) {
      console.error('Nie udało się dodać pakietu', pack.id, e)
    } finally {
      inflight.delete(k)
    }
  }
}

export function forgetBuiltinPacks(profileId: string) {
  for (const pack of BUILTIN_PACKS) localStorage.removeItem(key(profileId, pack.id))
}
