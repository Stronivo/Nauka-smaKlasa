import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Lock, Pencil, Settings, Users } from 'lucide-react'
import { useApp, useProfile, ACHIEVEMENTS } from '../store'
import { Avatar, cx, Modal, ProgressBar, SectionTitle, Stat } from '../components/ui'
import { DynIcon } from '../components/DynIcon'
import { AVATARS, colorOf, COLOR_KEYS } from '../lib/palette'
import { bestStreak, formatDuration, levelInfo, levelTitle, streak, totalSeconds } from '../lib/stats'

const TIER: Record<string, { bg: string; fg: string; label: string }> = {
  bronze: { bg: 'color-mix(in oklab, #b0703a 16%, var(--surface))', fg: '#b0703a', label: 'Brąz' },
  silver: { bg: 'color-mix(in oklab, #7d8590 18%, var(--surface))', fg: '#7d8590', label: 'Srebro' },
  gold: { bg: 'color-mix(in oklab, #c9971c 18%, var(--surface))', fg: '#c9971c', label: 'Złoto' },
}

export default function ProfilePage() {
  const profile = useProfile()
  const { data } = useApp()
  const navigate = useNavigate()
  const [edit, setEdit] = useState(false)
  const lv = levelInfo(profile.xp)
  const answers = data.sessions.flatMap((s) => s.answers)
  const correct = answers.filter((a) => a.correct).length
  const unlocked = ACHIEVEMENTS.filter((a) => profile.badges[a.id])

  return (
    <div>
      <section className="card anim-rise relative overflow-hidden p-6 sm:p-8">
        <div className="absolute inset-x-0 top-0 h-24" style={{ background: `color-mix(in oklab, ${colorOf(profile.color).hex} 16%, var(--surface))` }} />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end">
          <Avatar profile={profile} size={104} />
          <div className="min-w-0 flex-1">
            <div className="kicker">Profil</div>
            <h1 className="display mt-1 truncate text-[2.4rem] sm:text-[3rem]">{profile.name}</h1>
            <div className="mt-1 text-ink-2">
              Poziom {lv.level} · {levelTitle(lv.level)} · w aplikacji od {new Date(profile.createdAt).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-outline" onClick={() => setEdit(true)}>
              <Pencil size={15} /> Edytuj profil
            </button>
            <button className="btn btn-ghost" onClick={() => navigate('/profile')}>
              <Users size={15} /> Zmień profil
            </button>
          </div>
        </div>
        <div className="relative mt-7">
          <div className="mb-2 flex justify-between text-sm font-semibold">
            <span>Poziom {lv.level}</span>
            <span className="num text-ink-3">{lv.into} / {lv.need} XP</span>
          </div>
          <ProgressBar value={lv.pct} height={10} color="var(--accent)" />
        </div>
      </section>

      <div className="stagger mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Całkowite XP" value={profile.xp.toLocaleString('pl-PL')} />
        <Stat label="Poprawne odpowiedzi" value={correct} sub={`z ${answers.length}`} />
        <Stat label="Czas nauki" value={formatDuration(totalSeconds(data.sessions))} />
        <Stat label="Seria" value={`${streak(data.sessions)} dni`} sub={`rekord ${bestStreak(data.sessions)}`} />
      </div>

      <section className="mt-8">
        <SectionTitle action={<span className="num text-sm font-semibold text-ink-3">{unlocked.length} / {ACHIEVEMENTS.length}</span>}>Odznaki</SectionTitle>
        <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {ACHIEVEMENTS.map((a) => {
            const at = profile.badges[a.id]
            const t = TIER[a.tier]
            return (
              <div key={a.id} className={cx('card-flat relative flex flex-col items-center px-4 py-6 text-center', !at && 'opacity-60')}>
                <span
                  className="flex h-16 w-16 items-center justify-center rounded-full"
                  style={at ? { background: t.bg, color: t.fg, boxShadow: `inset 0 0 0 2px ${t.fg}` } : { background: 'var(--surface-2)', color: 'var(--ink-3)' }}
                >
                  {at ? <DynIcon name={a.icon} size={26} strokeWidth={2} /> : <Lock size={22} />}
                </span>
                <div className="mt-3 font-bold">{a.title}</div>
                <div className="mt-1 text-xs leading-snug text-ink-3">{a.description}</div>
                {at ? (
                  <div className="mt-2 flex items-center gap-1 text-[0.7rem] font-semibold" style={{ color: t.fg }}>
                    <Check size={12} /> {t.label} · {new Date(at).toLocaleDateString('pl-PL')}
                  </div>
                ) : (
                  <div className="mt-2 text-[0.7rem] font-semibold text-ink-3">{t.label}</div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <Link to="/ustawienia" className="card-flat mt-8 flex items-center gap-4 p-5 transition-colors hover:bg-surface-2">
        <Settings size={20} className="text-ink-2" />
        <div className="flex-1">
          <div className="font-bold">Ustawienia aplikacji</div>
          <div className="text-sm text-ink-3">Motyw, dźwięki, animacje, cel dzienny, kopia zapasowa</div>
        </div>
      </Link>

      <EditProfile open={edit} onClose={() => setEdit(false)} />
    </div>
  )
}

function EditProfile({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile()
  const { profiles, updateProfile, toast } = useApp()
  const [name, setName] = useState(profile.name)
  const [avatar, setAvatar] = useState(profile.avatar)
  const [color, setColor] = useState(profile.color)
  const [err, setErr] = useState<string | null>(null)
  const [was, setWas] = useState(false)
  if (open !== was) {
    setWas(open)
    if (open) {
      setName(profile.name)
      setAvatar(profile.avatar)
      setColor(profile.color)
      setErr(null)
    }
  }
  const save = async () => {
    const n = name.trim()
    if (!n) return setErr('Nazwa nie może być pusta.')
    if (profiles.some((p) => p.id !== profile.id && p.name.toLowerCase() === n.toLowerCase())) return setErr('Inny profil ma już tę nazwę.')
    await updateProfile({ name: n, avatar, color })
    toast({ kind: 'success', title: 'Profil zaktualizowany' })
    onClose()
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edytuj profil"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Anuluj</button>
          <button className="btn btn-primary" onClick={save}>Zapisz</button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <Avatar profile={{ name: name || '?', avatar, color }} size={64} />
          <div className="flex-1">
            <label className="label">Nazwa</label>
            <input className="input" value={name} maxLength={30} onChange={(e) => (setName(e.target.value), setErr(null))} />
          </div>
        </div>
        <div>
          <div className="label">Avatar</div>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAvatar(a)}
                className={cx('flex aspect-square items-center justify-center rounded-xl border text-sm font-bold', avatar === a ? 'border-transparent text-white' : 'border-line text-ink-2 hover:bg-surface-2')}
                style={avatar === a ? { background: colorOf(color).hex } : undefined}
              >
                {a === 'initials' ? (name.trim()[0]?.toUpperCase() ?? 'Aa') : <DynIcon name={a} size={18} />}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="label">Kolor</div>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((k) => (
              <button key={k} type="button" onClick={() => setColor(k)} title={colorOf(k).name} className={cx('flex h-8 w-8 items-center justify-center rounded-full', color === k && 'ring-2 ring-ink ring-offset-2 ring-offset-surface')} style={{ background: colorOf(k).hex }}>
                {color === k && <Check size={14} strokeWidth={3} className="text-white" />}
              </button>
            ))}
          </div>
        </div>
        {err && <p className="rounded-xl bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">{err}</p>}
      </div>
    </Modal>
  )
}
