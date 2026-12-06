import { useEffect, useState } from 'react'
import { ColorPicker, Field, IconPicker, Modal, SubjectGlyph, cx } from './ui'
import { SUBJECT_SUGGESTIONS } from '../lib/palette'
import { createSubject } from '../lib/ops'
import { put } from '../lib/db'
import { useApp, useProfile } from '../store'
import type { Subject } from '../lib/types'

export function SubjectEditor({ open, onClose, subject, onCreated }: { open: boolean; onClose: () => void; subject?: Subject | null; onCreated?: (s: Subject) => void }) {
  const profile = useProfile()
  const { data, toast, checkBadges } = useApp()
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('BookMarked')
  const [color, setColor] = useState('cobalt')
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName(subject?.name ?? '')
    setIcon(subject?.icon ?? 'BookMarked')
    setColor(subject?.color ?? 'cobalt')
    setErr(null)
  }, [open, subject])

  const existing = new Set(data.subjects.filter((s) => s.id !== subject?.id).map((s) => s.name.toLowerCase()))
  const suggestions = SUBJECT_SUGGESTIONS.filter((s) => !existing.has(s.name.toLowerCase()))

  const save = async () => {
    const n = name.trim()
    if (!n) return setErr('Wpisz nazwę przedmiotu.')
    if (existing.has(n.toLowerCase())) return setErr('Taki przedmiot już istnieje.')
    try {
      if (subject) {
        await put('subjects', { ...subject, name: n, icon, color })
        toast({ kind: 'success', title: 'Zapisano zmiany' })
      } else {
        const s = await createSubject(profile.id, { name: n, icon, color })
        toast({ kind: 'success', title: `Dodano: ${n}` })
        checkBadges()
        onCreated?.(s)
      }
      onClose()
    } catch (e) {
      console.error(e)
      setErr('Nie udało się zapisać przedmiotu.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={subject ? 'Edytuj przedmiot' : 'Nowy przedmiot'}
      wide
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>
            Anuluj
          </button>
          <button className="btn btn-primary" onClick={save}>
            {subject ? 'Zapisz' : 'Dodaj przedmiot'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {!subject && suggestions.length > 0 && (
          <div>
            <div className="label">Szybki wybór</div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className={cx('chip h-8 cursor-pointer gap-1.5 border border-transparent hover:border-line-strong', name === s.name && '!bg-ink !text-paper')}
                  onClick={() => {
                    setName(s.name)
                    setIcon(s.icon)
                    setColor(s.color)
                    setErr(null)
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-end gap-3">
          <SubjectGlyph subject={{ icon, color }} size={46} />
          <div className="flex-1">
            <Field label="Nazwa przedmiotu">
              <input
                className="input"
                value={name}
                maxLength={40}
                placeholder="np. Wiedza o społeczeństwie"
                onChange={(e) => {
                  setName(e.target.value)
                  setErr(null)
                }}
                onKeyDown={(e) => e.key === 'Enter' && save()}
                autoFocus
              />
            </Field>
          </div>
        </div>
        <Field label="Kolor">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        <Field label="Ikona">
          <IconPicker value={icon} onChange={setIcon} color={color} />
        </Field>
        {err && <p className="rounded-xl bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">{err}</p>}
      </div>
    </Modal>
  )
}
