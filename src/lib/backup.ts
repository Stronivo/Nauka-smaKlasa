import JSZip from 'jszip'
import { clearEverything, dumpStore, getDB, notify, PROFILE_STORES, type StoreName } from './db'
import { allSettings, saveSettings, setActiveProfileId } from './settings'
import type { Profile, Settings, StoredFile } from './types'

const FORMAT = 'centrum-nauki-backup'
const FORMAT_VERSION = 1

export interface BackupSummary {
  exportedAt: number
  profiles: { id: string; name: string; xp: number }[]
  counts: Record<string, number>
  fileCount: number
}

export async function exportBackup(onProgress?: (msg: string) => void): Promise<Blob> {
  const zip = new JSZip()
  const data: Record<string, unknown[]> = {}
  const stores: StoreName[] = ['profiles', ...PROFILE_STORES]
  let fileCount = 0
  for (const s of stores) {
    onProgress?.(`Zbieranie: ${s}`)
    const rows = await dumpStore(s)
    if (s === 'files') {
      data.files = rows.map((f: StoredFile) => {
        const { blob, ...meta } = f
        zip.file(`files/${f.id}`, blob)
        fileCount++
        return meta
      })
    } else {
      data[s] = rows
    }
  }
  const profiles = data.profiles as Profile[]
  const summary: BackupSummary = {
    exportedAt: Date.now(),
    profiles: profiles.map((p) => ({ id: p.id, name: p.name, xp: p.xp })),
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
    fileCount,
  }
  zip.file(
    'manifest.json',
    JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, ...summary }, null, 2),
  )
  zip.file('data.json', JSON.stringify(data))
  zip.file('settings.json', JSON.stringify(allSettings()))
  onProgress?.('Kompresja archiwum…')
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

export interface ParsedBackup {
  summary: BackupSummary
  zip: JSZip
}

export async function readBackup(file: File): Promise<ParsedBackup> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(file)
  } catch {
    throw new Error('To nie jest prawidłowy plik kopii zapasowej (.zip).')
  }
  const manifestFile = zip.file('manifest.json')
  const dataFile = zip.file('data.json')
  if (!manifestFile || !dataFile) throw new Error('W archiwum brakuje plików kopii zapasowej.')
  const manifest = JSON.parse(await manifestFile.async('string'))
  if (manifest.format !== FORMAT) throw new Error('Ten plik nie pochodzi z Centrum Nauki.')
  if (manifest.version > FORMAT_VERSION) throw new Error('Kopia pochodzi z nowszej wersji aplikacji.')
  return { summary: manifest as BackupSummary, zip }
}

export async function restoreBackup(parsed: ParsedBackup, onProgress?: (msg: string) => void) {
  const { zip } = parsed
  const data = JSON.parse(await zip.file('data.json')!.async('string')) as Record<string, any[]>

  // Load every binary first so that a broken archive never leaves us with half the data.
  onProgress?.('Odczyt plików…')
  const files: StoredFile[] = []
  for (const meta of data.files ?? []) {
    const entry = zip.file(`files/${meta.id}`)
    if (!entry) continue
    const buf = await entry.async('arraybuffer')
    files.push({ ...meta, blob: new Blob([buf], { type: meta.mime }) })
  }

  onProgress?.('Zapisywanie danych…')
  await clearEverything()
  const db = await getDB()
  const stores: StoreName[] = ['profiles', ...PROFILE_STORES]
  const tx = db.transaction(stores as any, 'readwrite')
  for (const s of stores) {
    const rows = s === 'files' ? files : (data[s] ?? [])
    const store = tx.objectStore(s as any)
    for (const r of rows) await store.put(r)
  }
  await tx.done

  const settingsFile = zip.file('settings.json')
  if (settingsFile) {
    try {
      const s = JSON.parse(await settingsFile.async('string')) as Record<string, Settings>
      Object.entries(s).forEach(([pid, val]) => saveSettings(pid, val))
    } catch {
      /* settings are optional */
    }
  }
  const profiles = (data.profiles ?? []) as Profile[]
  setActiveProfileId(profiles[0]?.id ?? null)
  notify()
  return profiles
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function backupFilename() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `centrum-nauki-kopia-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.zip`
}
