import { useEffect, useRef, useState } from 'react'
import { Camera, FileText, ImagePlus, Upload } from 'lucide-react'
import { cx } from './ui'

export function FileDrop({
  onFiles,
  accept = 'image/*,application/pdf',
  multiple = true,
  compact,
  label,
}: {
  onFiles: (files: File[]) => void
  accept?: string
  multiple?: boolean
  compact?: boolean
  label?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  // paste images from the clipboard (e.g. screenshots)
  useEffect(() => {
    const h = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => accepts(f, accept))
      if (files.length) {
        e.preventDefault()
        onFiles(multiple ? files : files.slice(0, 1))
      }
    }
    window.addEventListener('paste', h)
    return () => window.removeEventListener('paste', h)
  }, [onFiles, accept, multiple])

  const take = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => accepts(f, accept))
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(false)
        take(e.dataTransfer.files)
      }}
      className={cx(
        'rounded-2xl border-2 border-dashed text-center transition-colors',
        over ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface hover:bg-surface-2/60',
        compact ? 'px-4 py-5' : 'px-6 py-10',
      )}
    >
      <input ref={input} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => (take(e.target.files), (e.target.value = ''))} />
      <input ref={camera} type="file" hidden accept="image/*" capture="environment" onChange={(e) => (take(e.target.files), (e.target.value = ''))} />
      {!compact && (
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-paper">
          <Upload size={22} />
        </span>
      )}
      <div className={cx('font-bold', compact ? 'text-sm' : 'title text-lg')}>{label ?? 'Przeciągnij i upuść pliki tutaj'}</div>
      <div className="mt-1 text-sm text-ink-3">
        {accept.includes('pdf') ? 'Zdjęcia stron (możesz zaznaczyć wiele naraz) lub PDF' : 'Plik graficzny'} · możesz też wkleić Ctrl+V
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => input.current?.click()}>
          {accept.includes('pdf') ? <ImagePlus size={15} /> : <ImagePlus size={15} />} Wybierz pliki
        </button>
        {accept.includes('image') && (
          <button type="button" className="btn btn-outline btn-sm sm:hidden" onClick={() => camera.current?.click()}>
            <Camera size={15} /> Zrób zdjęcie
          </button>
        )}
      </div>
    </div>
  )
}

function accepts(f: File, accept: string) {
  return accept.split(',').some((a) => {
    a = a.trim()
    if (a.endsWith('/*')) return f.type.startsWith(a.slice(0, -1))
    if (a.startsWith('.')) return f.name.toLowerCase().endsWith(a)
    return f.type === a
  })
}

export function PdfBadge({ name }: { name: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-2 p-2 text-center">
      <FileText size={26} className="text-bad" />
      <span className="line-clamp-2 text-[0.68rem] font-semibold break-all text-ink-2">{name}</span>
    </div>
  )
}
