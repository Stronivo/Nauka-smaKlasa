import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Award, Check, Info, Sparkles, X } from 'lucide-react'
import { colorOf, COLOR_KEYS, SUBJECT_ICONS } from '../lib/palette'
import { DynIcon } from './DynIcon'
import { useApp } from '../store'
import type { Profile, Subject } from '../lib/types'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/* ---------------- Avatar ---------------- */

export function Avatar({ profile, size = 40, ring = false }: { profile: Pick<Profile, 'name' | 'avatar' | 'color'>; size?: number; ring?: boolean }) {
  const c = colorOf(profile.color)
  const initials = profile.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?'
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white select-none', ring && 'ring-2 ring-paper ring-offset-2')}
      style={{
        width: size,
        height: size,
        background: c.hex,
        fontSize: size * 0.38,
        fontStretch: '110%',
        boxShadow: 'inset 0 -2px 0 rgb(0 0 0 / .12)',
        ['--tw-ring-offset-color' as any]: c.hex,
      }}
      aria-hidden
    >
      {profile.avatar === 'initials' || !profile.avatar ? initials : <DynIcon name={profile.avatar} size={size * 0.5} strokeWidth={2} />}
    </span>
  )
}

/* ---------------- Subject glyph ---------------- */

export function SubjectGlyph({ subject, size = 40 }: { subject: Pick<Subject, 'icon' | 'color'> | null | undefined; size?: number }) {
  const c = colorOf(subject?.color)
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[30%]"
      style={{ width: size, height: size, background: `color-mix(in oklab, ${c.hex} 14%, var(--surface))`, color: c.hex }}
    >
      <DynIcon name={subject?.icon ?? 'BookMarked'} size={size * 0.5} strokeWidth={1.9} />
    </span>
  )
}

/* ---------------- Progress ---------------- */

export function ProgressBar({ value, color, className, height = 6 }: { value: number; color?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value || 0))
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-surface-3', className)} style={{ height }}>
      <div className="bar-fill h-full rounded-full" style={{ width: `${v * 100}%`, background: color ?? 'var(--ink)' }} />
    </div>
  )
}

export function Ring({ value, size = 64, stroke = 6, color, children }: { value: number | null; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value ?? 0))
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color ?? 'var(--ink)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.7,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

/* ---------------- Layout bits ---------------- */

export function PageHeader({ kicker, title, subtitle, actions }: { kicker?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="anim-rise mb-7 flex flex-col gap-4 sm:mb-9 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {kicker && <div className="kicker mb-2">{kicker}</div>}
        <h1 className="display text-[2.1rem] sm:text-[2.75rem]">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="kicker !text-ink-2">{children}</h2>
      {action}
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="anim-rise flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center">
      {icon && <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-ink-2">{icon}</div>}
      <h3 className="title text-lg">{title}</h3>
      {body && <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-2">{body}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card-flat p-4">
      <div className="flex items-center justify-between">
        <span className="kicker">{label}</span>
        {icon && <span className="text-ink-3">{icon}</span>}
      </div>
      <div className="num title mt-2 text-2xl">{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-3">{sub}</div>}
    </div>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-lg font-semibold transition-colors',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-3">
      <span>
        <span className="block text-[0.95rem] font-semibold">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-ink-3">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-ink' : 'bg-surface-3')}
      >
        <span className={cx('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-paper shadow transition-transform', checked && 'translate-x-5')} />
      </button>
    </label>
  )
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {COLOR_KEYS.map((k) => {
        const c = colorOf(k)
        return (
          <button
            key={k}
            type="button"
            title={c.name}
            aria-label={c.name}
            onClick={() => onChange(k)}
            className={cx('flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110', value === k && 'ring-2 ring-ink ring-offset-2 ring-offset-surface')}
            style={{ background: c.hex }}
          >
            {value === k && <Check size={15} className="text-white" strokeWidth={3} />}
          </button>
        )
      })}
    </div>
  )
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (v: string) => void; color: string }) {
  const c = colorOf(color)
  return (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
      {SUBJECT_ICONS.map((name) => (
        <button
          key={name}
          type="button"
          onClick={() => onChange(name)}
          className={cx('flex aspect-square items-center justify-center rounded-xl border transition-colors', value === name ? 'border-transparent' : 'border-line hover:bg-surface-2')}
          style={value === name ? { background: c.hex, color: '#fff' } : undefined}
          aria-label={name}
        >
          <DynIcon name={name} size={18} />
        </button>
      ))}
    </div>
  )
}

/* ---------------- Modal ---------------- */

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', h)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal>
      <div className="anim-fade absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cx(
          'anim-rise relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-surface sm:rounded-3xl',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
        style={{ boxShadow: 'var(--shadow-lg)' }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <h2 className="title text-lg">{title}</h2>
          <button className="btn btn-ghost btn-icon -mr-2" onClick={onClose} aria-label="Zamknij">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-6 py-4 safe-bottom">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ---------------- Confirm (imperative) ---------------- */

interface ConfirmReq {
  title: string
  body?: ReactNode
  confirmLabel?: string
  danger?: boolean
  resolve: (v: boolean) => void
}
let confirmState: ConfirmReq | null = null
const confirmListeners = new Set<() => void>()
const setConfirm = (s: ConfirmReq | null) => {
  confirmState = s
  confirmListeners.forEach((l) => l())
}

export function confirmDialog(opts: Omit<ConfirmReq, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => setConfirm({ ...opts, resolve }))
}

export function ConfirmHost() {
  const req = useSyncExternalStore(
    (l) => {
      confirmListeners.add(l)
      return () => confirmListeners.delete(l)
    },
    () => confirmState,
  )
  const close = (v: boolean) => {
    req?.resolve(v)
    setConfirm(null)
  }
  return (
    <Modal
      open={!!req}
      onClose={() => close(false)}
      title={
        <span className="flex items-center gap-2">
          {req?.danger && <AlertTriangle size={18} className="text-bad" />}
          {req?.title}
        </span>
      }
      footer={
        <>
          <button className="btn btn-outline" onClick={() => close(false)}>
            Anuluj
          </button>
          <button className={cx('btn', req?.danger ? 'btn-danger' : 'btn-primary')} onClick={() => close(true)} autoFocus>
            {req?.confirmLabel ?? 'Potwierdź'}
          </button>
        </>
      }
    >
      <div className="text-[0.95rem] leading-relaxed text-ink-2">{req?.body}</div>
    </Modal>
  )
}

/* ---------------- Toasts ---------------- */

export function Toasts() {
  const { toasts, dismissToast } = useApp()
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:top-auto sm:right-5 sm:bottom-5 sm:left-auto sm:items-end">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="anim-pop pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3"
          style={{ boxShadow: 'var(--shadow-lg)' }}
          role="status"
        >
          <span
            className={cx(
              'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
              t.kind === 'error' && 'bg-bad-soft text-bad',
              t.kind === 'success' && 'bg-good-soft text-good',
              t.kind === 'xp' && 'bg-accent-soft text-accent',
              t.kind === 'badge' && 'bg-warn-soft text-warn',
              t.kind === 'info' && 'bg-surface-2 text-ink-2',
            )}
          >
            {t.kind === 'error' ? <AlertTriangle size={15} /> : t.kind === 'success' ? <Check size={15} /> : t.kind === 'xp' ? <Sparkles size={15} /> : t.kind === 'badge' ? <Award size={15} /> : <Info size={15} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">{t.title}</div>
            {t.body && <div className="mt-0.5 text-[0.8125rem] leading-snug text-ink-2">{t.body}</div>}
          </div>
          <button className="text-ink-3 hover:text-ink" onClick={() => dismissToast(t.id)} aria-label="Zamknij">
            <X size={15} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  )
}

/* ---------------- Misc ---------------- */

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{hint}</p>}
    </div>
  )
}

export function Menu({ trigger, children }: { trigger: (open: () => void) => ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="relative" ref={ref}>
      {trigger(() => setOpen((o) => !o))}
      {open && (
        <div className="anim-pop absolute right-0 z-40 mt-1 min-w-48 rounded-xl border border-line bg-surface p-1" style={{ boxShadow: 'var(--shadow-lg)' }}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function MenuItem({ onClick, children, danger, icon }: { onClick: () => void; children: ReactNode; danger?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-surface-2', danger ? 'text-bad' : 'text-ink')}
    >
      {icon}
      {children}
    </button>
  )
}
