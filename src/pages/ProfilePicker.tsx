import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { useApp } from '../store'
import { Avatar, confirmDialog } from '../components/ui'
import { levelInfo, relativeDay } from '../lib/stats'

export default function ProfilePicker() {
  const { profiles, profile: active, switchProfile, deleteProfile, toast } = useApp()
  const navigate = useNavigate()

  return (
    <div className="grain flex min-h-dvh flex-col items-center justify-center px-5 py-12">
      <div className="w-full max-w-3xl">
        {active && (
          <button className="btn btn-ghost btn-sm -ml-3 mb-6" onClick={() => navigate('/')}>
            <ArrowLeft size={15} /> Wróć do nauki
          </button>
        )}
        <div className="anim-rise text-center">
          <div className="kicker">Centrum Nauki</div>
          <h1 className="display mt-3 text-[2.6rem] sm:text-[3.4rem]">Kto się dziś uczy?</h1>
          <p className="mt-3 text-ink-2">Każdy profil ma własne przedmioty, materiały i postępy.</p>
        </div>

        <div className="stagger mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {profiles.map((p) => {
            const lv = levelInfo(p.xp)
            return (
              <div key={p.id} className="group relative">
                <button
                  onClick={() => {
                    switchProfile(p.id)
                    navigate('/')
                  }}
                  className="card flex w-full flex-col items-center px-4 py-7 text-center transition-transform hover:-translate-y-0.5"
                  style={active?.id === p.id ? { outline: '2px solid var(--ink)', outlineOffset: 2 } : undefined}
                >
                  <Avatar profile={p} size={72} />
                  <div className="title mt-4 w-full truncate text-lg">{p.name}</div>
                  <div className="mt-1 text-sm text-ink-3">
                    Poziom {lv.level} · {p.xp} XP
                  </div>
                  <div className="mt-0.5 text-xs text-ink-3">ostatnio {relativeDay(p.lastActiveAt)}</div>
                </button>
                <button
                  className="btn btn-ghost btn-icon absolute top-2 right-2 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 max-sm:opacity-60"
                  aria-label={`Usuń profil ${p.name}`}
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: `Usunąć profil „${p.name}”?`,
                      body: (
                        <>
                          Zostaną trwale usunięte wszystkie przedmioty, materiały, zdjęcia, pytania i postępy tego profilu. Tej operacji nie da się cofnąć.
                          Jeśli chcesz zachować dane, najpierw zrób kopię zapasową w Ustawieniach.
                        </>
                      ),
                      confirmLabel: 'Usuń profil',
                      danger: true,
                    })
                    if (!ok) return
                    await deleteProfile(p.id)
                    toast({ kind: 'info', title: 'Profil usunięty' })
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )
          })}
          <button
            onClick={() => navigate('/nowy-profil')}
            className="flex min-h-52 flex-col items-center justify-center rounded-[18px] border border-dashed border-line-strong px-4 py-7 text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-surface-2">
              <Plus size={26} />
            </span>
            <span className="title mt-4 text-lg">Nowy profil</span>
          </button>
        </div>
      </div>
    </div>
  )
}
