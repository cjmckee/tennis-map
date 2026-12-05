import { useEffect, useRef } from 'react'
import type { Borough } from '../lib/types'

/** "Manhattan", "Manhattan + Brooklyn", "3 boroughs", "All boroughs" */
export function boroughLabel(picked: Set<Borough>, all: Borough[]): string {
  const list = all.filter((b) => picked.has(b))
  if (!list.length || list.length === all.length) return 'All boroughs'
  if (list.length === 1) return list[0]
  if (list.length === 2) return `${list[0]} + ${list[1]}`
  return `${list.length} boroughs`
}

/** Multi-select borough dropdown. Bottom sheet on phones, dropdown under the button on desktop. */
export function BoroughPicker({
  all,
  counts,
  value,
  onChange,
  onClose,
  left,
}: {
  all: Borough[]
  counts: Map<Borough, number>
  value: Set<Borough>
  onChange: (next: Set<Borough>) => void
  onClose: () => void
  /** desktop: x position of the button, so the dropdown lines up under it */
  left?: number
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const everything = !value.size || value.size === all.length
  const toggle = (b: Borough) => {
    // From "all", tapping one borough narrows to just that one
    const next = everything ? new Set<Borough>() : new Set(value)
    if (next.has(b)) next.delete(b)
    else next.add(b)
    onChange(next)
  }

  return (
    <div className="picker-backdrop" onClick={onClose}>
      <div
        className="picker borough-picker"
        role="dialog"
        aria-modal="true"
        aria-label="Which boroughs?"
        style={left !== undefined ? { left } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <h2>Which boroughs?</h2>
          <button ref={closeRef} className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="picker-body">
          <ul className="check-list">
            {all.map((b) => {
              const on = !everything && value.has(b)
              return (
                <li key={b}>
                  <label className={`check${on ? ' on' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(b)} />
                    <span className="check-name">{b}</span>
                    <span className="muted num">{counts.get(b) ?? 0}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <div className="picker-actions">
            <button className={`btn${everything ? ' on' : ''}`} onClick={() => onChange(new Set())}>
              All boroughs
            </button>
            <button className="btn primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
