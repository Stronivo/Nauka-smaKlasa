import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Check, ShieldCheck, WifiOff } from 'lucide-react'
import { useApp } from '../store'
import { AVATARS, colorOf, COLOR_KEYS } from '../lib/palette'
import { Avatar, cx } from '../components/ui'
import { DynIcon } from '../components/DynIcon'

export default function Welcome() {
  const { createProfile, switchProfile, profiles, profile: active } = useApp()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<string>('initials')
  const [color, setColor] = useState('vermilion')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return setError('Wpisz swoją nazwę.')
    if (n.length > 30) return setError('Nazwa może mieć maksymalnie 30 znaków.')
    if (profiles.some((p) => p.name.toLowerCase() === n.toLowerCase())) return setError('Profil o tej nazwie już istnieje.')
    setBusy(true)
    try {
      const p = await createProfile({ name: n, avatar, color })
      switchProfile(p.id)
      navigate('/')
    } catch (err) {
      console.error(err)
      setError('Nie udało się zapisać profilu. Sprawdź, czy przeglądarka pozwala na zapis danych.')
      setBusy(false)
    }
  }

  return (
    <div className="grain min-h-dvh">
      <div className="mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:px-10">
        <section className="anim-rise">
          {(profiles.length > 0 || active) && (
            <button className="btn btn-ghost btn-sm -ml-3 mb-8" onClick={() => navigate(active ? '/' : '/profile')}>
              <ArrowLeft size={15} /> Wróć
            </button>
          )}
          <div className="mb-8 flex items-center gap-3">
            <img src="/icon.svg" alt="" className="h-10 w-10 rounded-xl" />
            <span className="kicker">Centrum Nauki</span>
          </div>
          <h1 className="display text-[2.9rem] sm:text-[4.2rem]">
            Witaj w swoim
            <br />
            centrum <span className="text-accent">nauki</span>
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-2">Stwórz swój profil i rozpocznij naukę.</p>
          <ul className="mt-10 hidden max-w-md space-y-4 border-t border-line pt-6 lg:block">
            {[
              { icon: BookOpen, t: 'Twoje materiały', d: 'Zdjęcia z podręcznika, PDF-y, notatki i własne pytania — w jednym miejscu.' },
              { icon: ShieldCheck, t: 'Prywatnie', d: 'Bez konta, e-maila i hasła. Wszystko zostaje na tym urządzeniu.' },
              { icon: WifiOff, t: 'Także offline', d: 'Zainstaluj na telefonie i ucz się bez internetu.' },
            ].map((f) => (
              <li key={f.t} className="flex gap-3">
                <f.icon size={18} className="mt-0.5 shrink-0 text-accent" />
                <div>
                  <div className="text-sm font-bold">{f.t}</div>
                  <div className="text-sm text-ink-2">{f.d}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <form onSubmit={submit} className="card anim-rise p-6 sm:p-8" style={{ animationDelay: '.08s' }}>
          <div className="flex items-center gap-4 border-b border-line pb-6">
            <Avatar profile={{ name: name || '?', avatar, color }} size={64} />
            <div className="min-w-0">
              <div className="kicker">Podgląd profilu</div>
              <div className="title mt-1 truncate text-xl">{name.trim() || 'Twoja nazwa'}</div>
              <div className="text-sm text-ink-3">Poziom 1 · 0 XP</div>
            </div>
          </div>

          <div className="mt-6">
            <label className="label" htmlFor="name">
              Jak masz na imię?
            </label>
            <input
              id="name"
              className="input !py-3 !text-lg"
              placeholder="np. Olaf"
              value={name}
              maxLength={30}
              autoFocus
              autoComplete="off"
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
            />
          </div>

          <div className="mt-6">
            <div className="label">Avatar</div>
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
              {AVATARS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAvatar(a)}
                  className={cx(
                    'flex aspect-square items-center justify-center rounded-xl border text-sm font-bold transition-all',
                    avatar === a ? 'border-transparent text-white' : 'border-line text-ink-2 hover:bg-surface-2',
                  )}
                  style={avatar === a ? { background: colorOf(color).hex } : undefined}
                  aria-label={a}
                >
                  {a === 'initials' ? (name.trim()[0]?.toUpperCase() ?? 'Aa') : <DynIcon name={a} size={18} />}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <div className="label">Kolor profilu</div>
            <div className="flex flex-wrap gap-2">
              {COLOR_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setColor(k)}
                  title={colorOf(k).name}
                  className={cx('flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-110', color === k && 'ring-2 ring-ink ring-offset-2 ring-offset-surface')}
                  style={{ background: colorOf(k).hex }}
                >
                  {color === k && <Check size={16} strokeWidth={3} className="text-white" />}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="mt-5 rounded-xl bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">{error}</p>}

          <button type="submit" className="btn btn-primary btn-lg mt-8 w-full" disabled={busy}>
            Utwórz profil <ArrowRight size={18} />
          </button>
          <p className="mt-3 text-center text-xs text-ink-3">Bez e-maila, hasła i rejestracji. Dane zostają na tym urządzeniu.</p>
        </form>
      </div>
    </div>
  )
}
