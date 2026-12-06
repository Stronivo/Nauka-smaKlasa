import { useApp } from '../store'

/** Subject + topic selects. Topic list follows the chosen subject. */
export function ScopePicker({
  subjectId,
  topicId,
  onChange,
  allowEmpty = true,
  compact,
}: {
  subjectId: string | null
  topicId: string | null
  onChange: (subjectId: string | null, topicId: string | null) => void
  allowEmpty?: boolean
  compact?: boolean
}) {
  const { data } = useApp()
  const topics = data.topics.filter((t) => t.subjectId === subjectId)
  const sections = data.sections.filter((s) => s.subjectId === subjectId)
  return (
    <div className={compact ? 'grid gap-2 sm:grid-cols-2' : 'grid gap-4 sm:grid-cols-2'}>
      <div>
        {!compact && <label className="label">Przedmiot</label>}
        <select className="select" value={subjectId ?? ''} onChange={(e) => onChange(e.target.value || null, null)} aria-label="Przedmiot">
          {allowEmpty && <option value="">{compact ? 'Wszystkie przedmioty' : 'Bez przedmiotu'}</option>}
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        {!compact && <label className="label">Temat</label>}
        <select className="select" value={topicId ?? ''} onChange={(e) => onChange(subjectId, e.target.value || null)} disabled={!subjectId} aria-label="Temat">
          <option value="">{compact ? 'Wszystkie tematy' : topics.length ? 'Bez tematu' : 'Brak tematów'}</option>
          {sections.map((sec) => (
            <optgroup key={sec.id} label={sec.name}>
              {topics
                .filter((t) => t.sectionId === sec.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </optgroup>
          ))}
          {topics
            .filter((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </select>
      </div>
    </div>
  )
}
