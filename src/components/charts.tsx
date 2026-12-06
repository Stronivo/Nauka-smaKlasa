import { useState } from 'react'
import { cx } from './ui'

export interface BarDatum {
  label: string
  sub?: string
  value: number
  highlight?: boolean
  tooltip?: string
}

/** Vertical bars with hover read-out. */
export function BarChart({ data, height = 140, format = (v: number) => String(v), color = 'var(--ink)' }: { data: BarDatum[]; height?: number; format?: (v: number) => string; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div>
      <div className="relative flex items-end gap-[3px] sm:gap-1.5" style={{ height }}>
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(4, (d.value / max) * (height - 22)) : 2
          return (
            <div
              key={i}
              className="group relative flex h-full flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {hover === i && (
                <div className="num pointer-events-none absolute -top-1 z-10 -translate-y-full rounded-lg bg-ink px-2 py-1 text-[0.7rem] font-semibold whitespace-nowrap text-paper">
                  {d.tooltip ?? format(d.value)}
                </div>
              )}
              <div
                className="bar-fill w-full max-w-9 rounded-t-[5px] rounded-b-[2px]"
                style={{
                  height: h,
                  background: d.value > 0 ? (d.highlight ? 'var(--accent)' : color) : 'var(--surface-3)',
                  opacity: hover === null || hover === i ? 1 : 0.55,
                  transition: 'height .7s cubic-bezier(.2,.7,.2,1), opacity .15s',
                }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-[3px] sm:gap-1.5">
        {data.map((d, i) => (
          <div key={i} className={cx('flex-1 text-center text-[0.65rem] font-semibold', d.highlight ? 'text-ink' : 'text-ink-3')}>
            {d.label}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Simple line/area chart for cumulative values. */
export function LineChart({ points, height = 160, format = (v: number) => String(v), labels }: { points: number[]; height?: number; format?: (v: number) => string; labels?: string[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const w = 600
  const pad = 6
  const max = Math.max(1, ...points)
  const min = Math.min(0, ...points)
  const x = (i: number) => (points.length <= 1 ? w / 2 : pad + (i / (points.length - 1)) * (w - pad * 2))
  const y = (v: number) => pad + (1 - (v - min) / (max - min || 1)) * (height - pad * 2)
  const path = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = points.length ? `${path} L${x(points.length - 1)},${height} L${x(0)},${height} Z` : ''
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${w} ${height}`}
        preserveAspectRatio="none"
        className="block w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGElement).getBoundingClientRect()
          const rel = (e.clientX - r.left) / r.width
          setHover(Math.max(0, Math.min(points.length - 1, Math.round(rel * (points.length - 1)))))
        }}
      >
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1={0} x2={w} y1={height * g} y2={height * g} stroke="var(--line)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={area} fill="var(--accent)" opacity={0.1} />
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.25} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={height} stroke="var(--line-strong)" vectorEffect="non-scaling-stroke" />}
      </svg>
      {hover !== null && points[hover] !== undefined && (
        <div
          className="num pointer-events-none absolute top-0 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2 py-1 text-[0.7rem] font-semibold whitespace-nowrap text-paper"
          style={{ left: `${(x(hover) / w) * 100}%` }}
        >
          {labels?.[hover] ? `${labels[hover]} · ` : ''}
          {format(points[hover])}
        </div>
      )}
    </div>
  )
}

/** GitHub-like activity heatmap for the last N weeks. */
export function Heatmap({ values, weeks = 18 }: { values: Map<string, number>; weeks?: number }) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dow = (today.getDay() + 6) % 7 // monday = 0
  const start = new Date(today)
  start.setDate(start.getDate() - dow - (weeks - 1) * 7)
  const max = Math.max(1, ...values.values())
  const cols: { key: string; v: number; future: boolean; date: Date }[][] = []
  for (let w = 0; w < weeks; w++) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const date = new Date(start)
      date.setDate(start.getDate() + w * 7 + d)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      col.push({ key, v: values.get(key) ?? 0, future: date > today, date })
    }
    cols.push(col)
  }
  return (
    <div className="flex gap-[3px] overflow-x-auto scrollbar-none">
      {cols.map((col, i) => (
        <div key={i} className="flex flex-col gap-[3px]">
          {col.map((c) => (
            <div
              key={c.key}
              title={`${c.date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })}: ${Math.round(c.v / 60)} min`}
              className="h-3 w-3 rounded-[3px] sm:h-3.5 sm:w-3.5"
              style={{
                background: c.future
                  ? 'transparent'
                  : c.v === 0
                    ? 'var(--surface-3)'
                    : `color-mix(in oklab, var(--accent) ${Math.round(25 + (c.v / max) * 75)}%, var(--surface-2))`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
