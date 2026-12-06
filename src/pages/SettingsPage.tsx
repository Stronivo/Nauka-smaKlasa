import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Download, FileJson, HardDrive, Laptop, Loader2, Moon, Smartphone, Sun, Trash2, Upload } from 'lucide-react'
import { useApp, useProfile } from '../store'
import { confirmDialog, Modal, PageHeader, SectionTitle, Segmented, Toggle } from '../components/ui'
import { backupFilename, downloadBlob, exportBackup, readBackup, restoreBackup, type ParsedBackup } from '../lib/backup'
import { formatBytes } from '../lib/ops'
import { importPack, packCount, readPack } from '../lib/pack'
import { play } from '../lib/sound'
import { clearInstallEvent, getInstallEvent, onInstallChange, type BIPEvent } from '../lib/install'


export default function SettingsPage() {
  const profile = useProfile()
  const { settings, updateSettings, deleteProfile, toast, profiles, switchProfile } = useApp()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, setPending] = useState<ParsedBackup | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const packInput = useRef<HTMLInputElement>(null)
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null)
  const [installEvt, setInstallEvt] = useState<BIPEvent | null>(getInstallEvent())
  const standalone = window.matchMedia('(display-mode: standalone)').matches

  useEffect(() => {
    ;(async () => {
      const e = await navigator.storage?.estimate?.()
      const persisted = (await navigator.storage?.persisted?.()) ?? false
      if (e) setStorage({ usage: e.usage ?? 0, quota: e.quota ?? 0, persisted })
    })()
  }, [busy])
  useEffect(() => onInstallChange(() => setInstallEvt(getInstallEvent())), [])

  const doExport = async () => {
    setBusy('Przygotowywanie kopii…')
    try {
      const blob = await exportBackup((m) => setBusy(m))
      downloadBlob(blob, backupFilename())
      localStorage.setItem('cn:lastBackup', String(Date.now()))
      toast({ kind: 'success', title: 'Kopia zapasowa gotowa', body: `${formatBytes(blob.size)} — zachowaj plik w bezpiecznym miejscu.` })
    } catch (e) {
      console.error(e)
      toast({ kind: 'error', title: 'Nie udało się utworzyć kopii' })
    } finally {
      setBusy(null)
    }
  }

  const pickImport = async (file: File) => {
    try {
      const parsed = await readBackup(file)
      setPending(parsed)
    } catch (e) {
      toast({ kind: 'error', title: 'Nie można wczytać kopii', body: e instanceof Error ? e.message : undefined })
    }
  }

  const doImport = async () => {
    if (!pending) return
    const p = pending
    setPending(null)
    setBusy('Przywracanie danych…')
    try {
      const restored = await restoreBackup(p, (m) => setBusy(m))
      toast({ kind: 'success', title: 'Dane przywrócone', body: `Odtworzono profile: ${restored.map((r) => r.name).join(', ')}` })
      switchProfile(restored[0]?.id ?? null)
      navigate('/profile')
    } catch (e) {
      console.error(e)
      toast({ kind: 'error', title: 'Przywracanie nie powiodło się', body: 'Plik może być uszkodzony.' })
    } finally {
      setBusy(null)
    }
  }

  const pickPack = async (file: File) => {
    try {
      const pack = await readPack(file)
      const ok = await confirmDialog({
        title: `Dodać pakiet „${pack.title}”?`,
        body: `${packCount(pack)} pytań trafi do przedmiotu „${pack.subject.name}”${pack.section ? ` (dział „${pack.section}”)` : ''}, podzielonych na ${pack.topics.length} tematów. Twoje obecne dane zostaną bez zmian. Pytania, które już masz, zostaną pominięte.`,
        confirmLabel: 'Dodaj pytania',
      })
      if (!ok) return
      setBusy('Dodawanie pytań…')
      const r = await importPack(profile.id, pack)
      play('badge')
      const notes = [r.skipped ? `pominięto ${r.skipped} (już były)` : '', r.invalid ? `${r.invalid} błędnych pominięto` : ''].filter(Boolean)
      toast({
        kind: 'success',
        title: r.added ? `Dodano ${r.added} pytań` : 'Nic nowego do dodania',
        body: notes.join(', ') || `Przedmiot: ${r.subject.name}`,
      })
      navigate(`/przedmioty/${r.subject.id}`)
    } catch (e) {
      toast({ kind: 'error', title: 'Nie można wczytać pakietu', body: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  const lastBackup =Number(localStorage.getItem('cn:lastBackup') || 0)

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader kicker={`Profil: ${profile.name}`} title="Ustawienia" />

      <section className="mb-8">
        <SectionTitle>Wygląd</SectionTitle>
        <div className="card-flat divide-y divide-line px-5">
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <div className="font-semibold">Motyw</div>
              <div className="text-sm text-ink-3">Jasny, ciemny lub zgodny z systemem</div>
            </div>
            <Segmented
              value={settings.theme}
              onChange={(theme) => updateSettings({ theme })}
              options={[
                { value: 'light', label: <span className="flex items-center gap-1.5"><Sun size={14} /> Jasny</span> },
                { value: 'dark', label: <span className="flex items-center gap-1.5"><Moon size={14} /> Ciemny</span> },
                { value: 'system', label: <span className="flex items-center gap-1.5"><Laptop size={14} /> System</span> },
              ]}
            />
          </div>
          <Toggle label="Animacje" description="Płynne przejścia i efekty" checked={settings.animations} onChange={(animations) => updateSettings({ animations })} />
          <Toggle
            label="Dźwięki"
            description="Krótkie sygnały przy odpowiedziach i odznakach"
            checked={settings.sounds}
            onChange={(sounds) => {
              updateSettings({ sounds })
              if (sounds) setTimeout(() => play('correct'), 50)
            }}
          />
        </div>
      </section>

      <section className="mb-8">
        <SectionTitle>Nauka</SectionTitle>
        <div className="card-flat divide-y divide-line px-5">
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <div className="font-semibold">Dzienny cel XP</div>
              <div className="text-sm text-ink-3">Ile XP chcesz zdobywać każdego dnia</div>
            </div>
            <Segmented value={settings.dailyGoalXp} onChange={(dailyGoalXp) => updateSettings({ dailyGoalXp })} options={[50, 100, 150, 250].map((v) => ({ value: v, label: String(v) }))} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <div className="font-semibold">Domyślna długość testu</div>
              <div className="text-sm text-ink-3">Liczba pytań wybrana na starcie</div>
            </div>
            <Segmented value={settings.defaultTestSize} onChange={(defaultTestSize) => updateSettings({ defaultTestSize })} options={[5, 10, 20, 30].map((v) => ({ value: v, label: String(v) }))} />
          </div>
          <Toggle label="Pytaj przed przerwaniem sesji" description="Ochrona przed przypadkowym zamknięciem quizu" checked={settings.confirmBeforeLeave} onChange={(confirmBeforeLeave) => updateSettings({ confirmBeforeLeave })} />
        </div>
      </section>

      <section className="mb-8">
        <SectionTitle>Kopia zapasowa</SectionTitle>
        <div className="card-flat p-5">
          <p className="text-sm leading-relaxed text-ink-2">
            Wszystkie dane są zapisane tylko na tym urządzeniu. Kopia zapasowa to jeden plik <b>.zip</b> ze <b>wszystkimi profilami</b>: zdjęciami, PDF-ami, notatkami, pytaniami, XP, odznakami i historią nauki. Zrób ją regularnie albo przed zmianą telefonu.
          </p>
          <div className="mt-2 text-xs text-ink-3">{lastBackup ? `Ostatnia kopia na tym urządzeniu: ${new Date(lastBackup).toLocaleString('pl-PL')}` : 'Nie zrobiono jeszcze kopii na tym urządzeniu.'}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={doExport} disabled={!!busy}>
              <Download size={16} /> Eksportuj dane
            </button>
            <button className="btn btn-outline" onClick={() => fileInput.current?.click()} disabled={!!busy}>
              <Upload size={16} /> Importuj dane
            </button>
            <input ref={fileInput} type="file" accept=".zip,application/zip" hidden onChange={(e) => (e.target.files?.[0] && pickImport(e.target.files[0]), (e.target.value = ''))} />
          </div>
          {busy && (
            <div className="mt-4 flex items-center gap-2 text-sm font-medium text-ink-2">
              <Loader2 size={16} className="animate-spin" /> {busy}
            </div>
          )}
        </div>
      </section>

      <section className="mb-8">
        <SectionTitle>Pakiety pytań</SectionTitle>
        <div className="card-flat p-5">
          <p className="text-sm leading-relaxed text-ink-2">
            Pakiet to plik <b>.json</b> z gotowymi pytaniami, np. do jednego działu. Pytania <b>dopisują się</b> do profilu „{profile.name}”. Nic nie jest nadpisywane, a brakujący przedmiot i tematy powstają same.
          </p>
          <div className="mt-4">
            <button className="btn btn-outline" onClick={() => packInput.current?.click()} disabled={!!busy}>
              <FileJson size={16} /> Importuj pakiet pytań
            </button>
            <input ref={packInput} type="file" accept=".json,application/json" hidden onChange={(e) => (e.target.files?.[0] && pickPack(e.target.files[0]), (e.target.value = ''))} />
          </div>
        </div>
      </section>

      <section className="mb-8">
        <SectionTitle>Urządzenie i offline</SectionTitle>
        <div className="card-flat divide-y divide-line px-5">
          <div className="flex items-start gap-4 py-4">
            <HardDrive size={18} className="mt-0.5 text-ink-3" />
            <div className="flex-1 text-sm">
              <div className="font-semibold">Pamięć</div>
              {storage ? (
                <div className="text-ink-3">
                  Zajęte {formatBytes(storage.usage)} z ok. {formatBytes(storage.quota)}.{' '}
                  {storage.persisted ? 'Przeglądarka nie usunie danych automatycznie.' : 'Przeglądarka może zwolnić miejsce przy jego braku — rób kopie zapasowe.'}
                </div>
              ) : (
                <div className="text-ink-3">Brak informacji.</div>
              )}
            </div>
          </div>
          <div className="flex items-start gap-4 py-4">
            <Smartphone size={18} className="mt-0.5 text-ink-3" />
            <div className="flex-1 text-sm">
              <div className="font-semibold">Aplikacja na ekranie głównym</div>
              <div className="text-ink-3">
                {standalone
                  ? 'Działasz w zainstalowanej aplikacji. Materiały, quizy i postępy są dostępne bez internetu.'
                  : 'Zainstaluj, aby uruchamiać jak zwykłą aplikację i uczyć się offline. Na iPhonie: Udostępnij → „Do ekranu początkowego”.'}
              </div>
              {installEvt && !standalone && (
                <button
                  className="btn btn-primary btn-sm mt-3"
                  onClick={async () => {
                    await installEvt.prompt()
                    clearInstallEvent()
                  }}
                >
                  Zainstaluj aplikację
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle>Strefa niebezpieczna</SectionTitle>
        <div className="card-flat flex flex-wrap items-center justify-between gap-4 border-bad/30 p-5">
          <div className="text-sm">
            <div className="font-semibold">Usuń profil „{profile.name}”</div>
            <div className="text-ink-3">Trwale usuwa materiały, pytania i postępy tylko tego profilu. {profiles.length > 1 ? 'Pozostałe profile zostaną.' : ''}</div>
          </div>
          <button
            className="btn btn-danger"
            onClick={async () => {
              const ok = await confirmDialog({
                title: `Usunąć profil „${profile.name}”?`,
                body: 'Wszystkie dane tego profilu zostaną trwale usunięte. Jeśli chcesz je zachować, najpierw wyeksportuj kopię zapasową.',
                confirmLabel: 'Usuń na zawsze',
                danger: true,
              })
              if (!ok) return
              await deleteProfile(profile.id)
              navigate('/')
            }}
          >
            <Trash2 size={16} /> Usuń profil
          </button>
        </div>
      </section>

      <Modal
        open={!!pending}
        onClose={() => setPending(null)}
        title={<span className="flex items-center gap-2"><AlertTriangle size={18} className="text-bad" /> Przywrócić kopię zapasową?</span>}
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setPending(null)}>Anuluj</button>
            <button className="btn btn-outline" onClick={() => (setPending(null), doExport())}>Najpierw zapisz obecne dane</button>
            <button className="btn btn-danger" onClick={doImport}>Zastąp i przywróć</button>
          </>
        }
      >
        {pending && (
          <div className="text-sm leading-relaxed">
            <p className="rounded-xl bg-bad-soft px-4 py-3 font-medium text-bad">
              Uwaga: wszystkie obecne dane na tym urządzeniu (wszystkie profile, materiały i postępy) zostaną zastąpione zawartością kopii.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-ink-2">
              <span>Data kopii</span>
              <b className="text-ink">{new Date(pending.summary.exportedAt).toLocaleString('pl-PL')}</b>
              <span>Profile</span>
              <b className="text-ink">{pending.summary.profiles.map((p) => p.name).join(', ') || '—'}</b>
              <span>Materiały</span>
              <b className="num text-ink">{pending.summary.counts.materials ?? 0}</b>
              <span>Pytania</span>
              <b className="num text-ink">{pending.summary.counts.questions ?? 0}</b>
              <span>Pliki (zdjęcia, PDF)</span>
              <b className="num text-ink">{pending.summary.fileCount}</b>
              <span>Sesje nauki</span>
              <b className="num text-ink">{pending.summary.counts.sessions ?? 0}</b>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

