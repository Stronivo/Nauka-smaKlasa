import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  BookCopy,
  ChevronsUpDown,
  FileQuestion,
  GraduationCap,
  LayoutGrid,
  Library,
  Menu as MenuIcon,
  Moon,
  Play,
  RotateCcw,
  Settings,
  Sun,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useApp } from '../store'
import { Avatar, cx, ProgressBar } from './ui'
import { isDue, levelInfo } from '../lib/stats'

const NAV = [
  { to: '/', label: 'Pulpit', icon: LayoutGrid, end: true },
  { to: '/przedmioty', label: 'Przedmioty', icon: Library },
  { to: '/materialy', label: 'Materiały', icon: BookCopy },
  { to: '/pytania', label: 'Pytania', icon: FileQuestion },
  { to: '/cwicz', label: 'Ćwicz', icon: Play },
  { to: '/powtorki', label: 'Powtórki', icon: RotateCcw, badge: 'due' as const },
  { to: '/egzamin', label: 'Egzamin', icon: GraduationCap },
  { to: '/postepy', label: 'Postępy', icon: BarChart3 },
]
const NAV_BOTTOM = [
  { to: '/profil', label: 'Profil', icon: UserRound },
  { to: '/ustawienia', label: 'Ustawienia', icon: Settings },
]

function useDueCount() {
  const { data } = useApp()
  const now = Date.now()
  return data.questions.filter((q) => isDue(data.progress.get(q.id), now)).length
}

function ThemeButton() {
  const { settings, updateSettings } = useApp()
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  return (
    <button
      className="btn btn-ghost btn-icon"
      aria-label="Przełącz motyw"
      title="Przełącz motyw"
      onClick={() => updateSettings({ theme: dark ? 'light' : 'dark' })}
      data-theme={settings.theme}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  )
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { profile } = useApp()
  const due = useDueCount()
  const navigate = useNavigate()
  const lv = levelInfo(profile?.xp ?? 0)
  const item = (n: (typeof NAV)[number] | (typeof NAV_BOTTOM)[number]) => (
    <NavLink
      key={n.to}
      to={n.to}
      end={'end' in n ? n.end : undefined}
      onClick={onNavigate}
      className={({ isActive }) =>
        cx(
          'group flex items-center gap-3 rounded-xl px-3 py-2 text-[0.9rem] font-semibold transition-colors',
          isActive ? 'bg-surface text-ink shadow-[var(--shadow)]' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
        )
      }
    >
      <n.icon size={18} strokeWidth={1.85} />
      <span className="flex-1">{n.label}</span>
      {'badge' in n && n.badge === 'due' && due > 0 && (
        <span className="num rounded-full bg-accent px-1.5 py-0.5 text-[0.7rem] font-bold text-white">{due}</span>
      )}
    </NavLink>
  )
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-3 pt-1 pb-6">
        <img src="/icon.svg" alt="" className="h-8 w-8 rounded-[9px]" />
        <div className="leading-none">
          <div className="display text-[1.05rem]">Centrum</div>
          <div className="display text-[1.05rem] text-accent">Nauki</div>
        </div>
      </div>
      <nav className="flex flex-col gap-0.5">{NAV.map(item)}</nav>
      <div className="mt-auto flex flex-col gap-0.5 pt-6">{NAV_BOTTOM.map(item)}</div>
      {profile && (
        <button
          onClick={() => {
            onNavigate?.()
            navigate('/profile')
          }}
          className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 text-left transition-colors hover:bg-surface-2"
          title="Zmień profil"
        >
          <Avatar profile={profile} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{profile.name}</div>
            <div className="mt-1 flex items-center gap-2">
              <ProgressBar value={lv.pct} height={4} color="var(--accent)" />
              <span className="num shrink-0 text-[0.7rem] font-semibold text-ink-3">Poz. {lv.level}</span>
            </div>
          </div>
          <ChevronsUpDown size={15} className="shrink-0 text-ink-3" />
        </button>
      )}
    </div>
  )
}

const MOBILE_TABS = [
  { to: '/', label: 'Pulpit', icon: LayoutGrid, end: true },
  { to: '/przedmioty', label: 'Przedmioty', icon: Library },
  { to: '/cwicz', label: 'Ćwicz', icon: Play },
  { to: '/postepy', label: 'Postępy', icon: BarChart3 },
]

export default function Layout() {
  const [drawer, setDrawer] = useState(false)
  const loc = useLocation()
  const { profile } = useApp()
  const navigate = useNavigate()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [loc.pathname])

  return (
    <div className="grain min-h-dvh">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-paper px-4 py-5 lg:block">
        <SideNav />
      </aside>

      {/* mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <button className="btn btn-ghost btn-icon -ml-2" onClick={() => setDrawer(true)} aria-label="Menu">
          <MenuIcon size={20} />
        </button>
        <div className="display text-base">
          Centrum <span className="text-accent">Nauki</span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeButton />
          {profile && (
            <button onClick={() => navigate('/profil')} aria-label="Profil">
              <Avatar profile={profile} size={30} />
            </button>
          )}
        </div>
      </header>

      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="anim-fade absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <div className="anim-rise absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-paper px-4 py-5">
            <button className="btn btn-ghost btn-icon absolute top-4 right-3" onClick={() => setDrawer(false)} aria-label="Zamknij menu">
              <X size={18} />
            </button>
            <SideNav onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <div className="hidden justify-end gap-1 px-8 pt-5 lg:flex">
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/profile')}>
            <Users size={15} /> Profile
          </button>
          <ThemeButton />
        </div>
        <main key={loc.pathname} className="anim-fade mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-4 lg:pb-16">
          <Outlet />
        </main>
      </div>

      {/* mobile tab bar */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {MOBILE_TABS.slice(0, 2).map((t) => (
            <TabLink key={t.to} {...t} />
          ))}
          <NavLink to="/cwicz" className="flex items-center justify-center">
            {({ isActive }) => (
              <span className={cx('-mt-5 flex h-13 w-13 items-center justify-center rounded-2xl text-paper shadow-lg transition-transform active:scale-95', isActive ? 'bg-accent' : 'bg-ink')}>
                <Play size={20} fill="currentColor" />
              </span>
            )}
          </NavLink>
          <TabLink {...MOBILE_TABS[3]} />
          <TabLink to="/powtorki" label="Powtórki" icon={RotateCcw} />
        </div>
      </nav>
    </div>
  )
}

function TabLink({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof Play; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cx('flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-semibold', isActive ? 'text-ink' : 'text-ink-3')}
    >
      <Icon size={20} strokeWidth={1.85} />
      {label}
    </NavLink>
  )
}
