import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Download, ExternalLink, Maximize2, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useFileUrl } from '../hooks/useLive'
import { cx } from './ui'
import { PdfBadge } from './FileDrop'

function Img({ fileId, className, rotate = 0, zoom = 1 }: { fileId: string; className?: string; rotate?: number; zoom?: number }) {
  const { url, file } = useFileUrl(fileId)
  if (!url) return <div className={cx('animate-pulse bg-surface-2', className)} />
  if (file && !file.mime.startsWith('image/')) return <PdfBadge name={file.name} />
  return (
    <img
      src={url}
      alt={file?.name ?? ''}
      className={className}
      style={{ transform: `rotate(${rotate}deg) scale(${zoom})`, transformOrigin: 'center', transition: 'transform .25s' }}
      draggable={false}
    />
  )
}

/** Page-by-page viewer for textbook photos, with zoom, rotation and fullscreen. */
export function ImageViewer({ fileIds, index, onIndex }: { fileIds: string[]; index: number; onIndex: (i: number) => void }) {
  const [full, setFull] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [rotate, setRotate] = useState(0)
  const n = fileIds.length
  const go = (d: number) => {
    onIndex(Math.max(0, Math.min(n - 1, index + d)))
    setZoom(1)
    setRotate(0)
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
  if (!n) return null
  const id = fileIds[index]

  const toolbar = (dark?: boolean) => (
    <div className={cx('flex items-center gap-1', dark && 'text-white')}>
      <button className={cx('btn btn-icon', dark ? 'hover:bg-white/10' : 'btn-ghost')} onClick={() => setZoom((z) => Math.max(1, z - 0.5))} disabled={zoom <= 1} aria-label="Pomniejsz">
        <ZoomOut size={17} />
      </button>
      <span className="num w-11 text-center text-xs font-semibold">{Math.round(zoom * 100)}%</span>
      <button className={cx('btn btn-icon', dark ? 'hover:bg-white/10' : 'btn-ghost')} onClick={() => setZoom((z) => Math.min(4, z + 0.5))} aria-label="Powiększ">
        <ZoomIn size={17} />
      </button>
      <button className={cx('btn btn-icon', dark ? 'hover:bg-white/10' : 'btn-ghost')} onClick={() => setRotate((r) => (r + 90) % 360)} aria-label="Obróć">
        <RotateCw size={17} />
      </button>
      {!dark && (
        <button className="btn btn-ghost btn-icon" onClick={() => setFull(true)} aria-label="Pełny ekran">
          <Maximize2 size={17} />
        </button>
      )}
    </div>
  )

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="num text-sm font-semibold text-ink-2">
          Strona {index + 1} / {n}
        </span>
        {toolbar()}
      </div>
      <div className="relative overflow-auto rounded-2xl border border-line bg-surface-2" style={{ maxHeight: '75vh' }}>
        <button className="block w-full cursor-zoom-in" onClick={() => setFull(true)} aria-label="Otwórz na pełnym ekranie">
          <Img fileId={id} rotate={rotate} zoom={zoom} className="mx-auto max-h-[75vh] w-auto max-w-full object-contain" />
        </button>
        {n > 1 && (
          <>
            <button onClick={() => go(-1)} disabled={index === 0} className="absolute top-1/2 left-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 shadow disabled:opacity-0" aria-label="Poprzednia strona">
              <ChevronLeft size={20} />
            </button>
            <button onClick={() => go(1)} disabled={index === n - 1} className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 shadow disabled:opacity-0" aria-label="Następna strona">
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto pb-1">
          {fileIds.map((f, i) => (
            <button
              key={f}
              onClick={() => (onIndex(i), setZoom(1), setRotate(0))}
              className={cx('relative h-20 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity', i === index ? 'border-ink' : 'border-transparent opacity-60 hover:opacity-100')}
            >
              <Img fileId={f} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {full &&
        createPortal(
          <div className="anim-fade fixed inset-0 z-[70] flex flex-col bg-black/95">
            <div className="flex items-center justify-between px-4 py-3 text-white">
              <span className="num text-sm font-semibold">
                {index + 1} / {n}
              </span>
              {toolbar(true)}
              <button className="btn btn-icon text-white hover:bg-white/10" onClick={() => setFull(false)} aria-label="Zamknij">
                <X size={20} />
              </button>
            </div>
            <div className="relative flex flex-1 items-center justify-center overflow-auto p-2">
              <Img fileId={id} rotate={rotate} zoom={zoom} className="max-h-full max-w-full object-contain" />
              {n > 1 && (
                <>
                  <button onClick={() => go(-1)} disabled={index === 0} className="absolute top-1/2 left-3 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-0" aria-label="Poprzednia">
                    <ChevronLeft size={24} />
                  </button>
                  <button onClick={() => go(1)} disabled={index === n - 1} className="absolute top-1/2 right-3 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-0" aria-label="Następna">
                    <ChevronRight size={24} />
                  </button>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

export function PdfViewer({ fileId }: { fileId: string }) {
  const { url, file } = useFileUrl(fileId)
  if (!url || !file) return <div className="h-[70vh] animate-pulse rounded-2xl bg-surface-2" />
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-ink-2">{file.name}</span>
        <div className="flex gap-1">
          <a className="btn btn-ghost btn-sm" href={url} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> Otwórz
          </a>
          <a className="btn btn-ghost btn-sm" href={url} download={file.name}>
            <Download size={15} /> Pobierz
          </a>
        </div>
      </div>
      <object data={url} type="application/pdf" className="h-[75vh] w-full rounded-2xl border border-line bg-surface-2">
        <div className="flex h-60 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-ink-2">
          Ta przeglądarka nie wyświetla PDF wewnątrz strony.
          <a className="btn btn-primary btn-sm" href={url} target="_blank" rel="noreferrer">
            Otwórz PDF
          </a>
        </div>
      </object>
    </div>
  )
}

export { Img }
