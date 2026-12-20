import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ASPECTS, LIMITS, fmtStars, type Aspects, type Review, type VenueSummary } from '../lib/reviews'
import { deleteReview, loadReviews, reportReview, saveReview } from '../lib/reviewsApi'
import type { Venue } from '../lib/types'
import { Sheet } from './Sheet'
import { Turnstile } from './Turnstile'

/** Five stars filled to `value` (can be fractional) */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="stars" style={{ fontSize: size }} role="img" aria-label={`${fmtStars(value)} out of 5 stars`}>
      <span className="stars-bg" aria-hidden="true">
        ★★★★★
      </span>
      <span className="stars-fg" style={{ width: `${(value / 5) * 100}%` }} aria-hidden="true">
        ★★★★★
      </span>
    </span>
  )
}

/** Tap a star to rate. With `optional`, tapping the chosen star again clears it. */
function StarInput({ label, hint, value, onChange, optional }: { label: string; hint?: string; value?: number; onChange: (n?: number) => void; optional?: boolean }) {
  return (
    <div className="star-input">
      <div className="star-label">
        <strong>{label}</strong>
        {hint && <span className="muted">{hint}</span>}
      </div>
      <div role="radiogroup" aria-label={label} className="star-buttons">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={value && n <= value ? 'on' : ''}
            onClick={() => onChange(optional && value === n ? undefined : n)}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  )
}

const fmtMonth = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

function ReviewForm({ venue, existing, onClose, onSaved }: { venue: Venue; existing?: Review; onClose: () => void; onSaved: () => void }) {
  const [overall, setOverall] = useState<number | undefined>(existing?.overall)
  const [aspects, setAspects] = useState<Aspects>(existing?.aspects ?? {})
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [name, setName] = useState(existing?.name ?? '')
  const [token, setToken] = useState('')
  const [checkFailed, setCheckFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!overall) return setError('Pick an overall rating first')
    if (!token || busy) return
    setBusy(true)
    setError('')
    try {
      await saveReview({ venueId: venue.id, overall, aspects, comment, name }, token)
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
      // tokens are single use: get a fresh check
      setToken('')
      setTries((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={existing ? 'Edit your rating' : `Rate ${venue.name}`} onClose={onClose}>
      <form className="review-form" onSubmit={submit}>
        <StarInput
          label="Overall"
          value={overall}
          onChange={(n) => {
            setOverall(n)
            setError('')
          }}
        />
        <div className="eyebrow muted-eyebrow">Optional</div>
        {ASPECTS.map((a) => (
          <StarInput key={a.key} label={a.label} hint={a.hint} optional value={aspects[a.key]} onChange={(n) => setAspects((s) => ({ ...s, [a.key]: n }))} />
        ))}
        <label className="field">
          <strong>Comment</strong>
          <textarea
            rows={4}
            maxLength={LIMITS.comment}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Court condition, crowds, booking tips"
          />
          {comment.length > LIMITS.comment - 100 && (
            <span className="fine count">
              {comment.length}/{LIMITS.comment}
            </span>
          )}
        </label>
        <label className="field">
          <span>
            <strong>Name</strong> <span className="muted">Shown with your rating</span>
          </span>
          <input type="text" maxLength={LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
        </label>
        <p className="fine">No account needed · only this device can edit or delete it</p>
        <Turnstile key={tries} onToken={setToken} onError={() => setCheckFailed(true)} />
        {checkFailed && !token && <p className="form-error">The spam check didn't load. Turn off blockers for this page or try again later.</p>}
        {error && <p className="form-error">{error}</p>}
        <div className="btn-row">
          <button type="submit" className="btn primary" disabled={!token || busy}>
            {!token ? 'Checking…' : busy ? 'Saving…' : existing ? 'Save' : 'Post'}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  )
}

function ReportSheet({ review, onClose }: { review: Review; onClose: () => void }) {
  const [token, setToken] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  const send = async () => {
    setState('busy')
    setError('')
    try {
      await reportReview(review.id, token)
      setState('done')
    } catch (err) {
      setError((err as Error).message)
      setToken('')
      setTries((n) => n + 1)
      setState('idle')
    }
  }
  return (
    <Sheet title="Report this rating" onClose={onClose}>
      {state === 'done' ? (
        <>
          <p>Thanks, we'll take a look</p>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </>
      ) : (
        <>
          <p>For spam, insults or anything that isn't about the courts</p>
          <p className="fine">After a few reports it's hidden until we check it</p>
          <Turnstile key={tries} onToken={setToken} />
          {error && <p className="form-error">{error}</p>}
          <div className="btn-row">
            <button className="btn primary" disabled={!token || state === 'busy'} onClick={send}>
              {!token ? 'Checking…' : 'Report'}
            </button>
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function SummaryBlock({ s }: { s: VenueSummary }) {
  return (
    <div className="review-summary">
      <div className="review-score">
        <b>{fmtStars(s.overall)}</b>
        <Stars value={s.overall} />
        <span className="muted">
          {s.count} rating{s.count > 1 ? 's' : ''}
        </span>
      </div>
      {ASPECTS.some((a) => s.aspects[a.key]) && (
        <dl className="aspect-bars">
          {ASPECTS.filter((a) => s.aspects[a.key]).map((a) => {
            const x = s.aspects[a.key]!
            return (
              <div key={a.key}>
                <dt>{a.label}</dt>
                <dd>
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${(x.avg / 5) * 100}%` }} />
                  </span>
                  <span className="num">{fmtStars(x.avg)}</span>
                </dd>
              </div>
            )
          })}
        </dl>
      )}
    </div>
  )
}

/** One rating in the list, with Edit/Delete for your own and Report for others' */
function ReviewItem({ r, onEdit, onDeleted, onReport }: { r: Review; onEdit: () => void; onDeleted: () => void; onReport: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => {
    setBusy(true)
    setError('')
    try {
      await deleteReview(r.id)
      onDeleted()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <li className={r.mine ? 'mine' : ''}>
      <div className="review-head">
        <Stars value={r.overall} size={14} />
        <span className="review-by">
          <strong>{r.name ?? 'A player'}</strong>
          <span className="muted">
            {' '}
            · {fmtMonth(r.createdAt)}
            {r.updatedAt !== r.createdAt && ' · edited'}
          </span>
        </span>
        {r.mine && <span className="badge green sm">You</span>}
      </div>
      {r.hidden && (
        <div>
          <span className="badge amber sm">Hidden after reports · only you can see it</span>
        </div>
      )}
      {r.comment && <p className="review-text">{r.comment}</p>}
      {error && <p className="form-error">{error}</p>}
      <div className="review-actions">
        {!r.mine ? (
          <button className="link quiet" onClick={onReport}>
            Report
          </button>
        ) : confirming ? (
          <>
            <span>Delete your rating?</span>
            <button className="link danger" disabled={busy} onClick={remove}>
              {busy ? 'Deleting…' : 'Delete'}
            </button>
            <button className="link" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button className="link" onClick={onEdit}>
              Edit
            </button>
            <button className="link" onClick={() => setConfirming(true)}>
              Delete
            </button>
          </>
        )}
      </div>
    </li>
  )
}

/** Ratings section on a venue card */
export function Reviews({ venue, onChanged }: { venue: Venue; onChanged: () => void }) {
  const [data, setData] = useState<{ summary: VenueSummary | null; reviews: Review[] } | 'loading' | 'error'>('loading')
  const [editing, setEditing] = useState<Review | 'new' | null>(null)
  const [reporting, setReporting] = useState<Review | null>(null)

  const fetchReviews = useCallback(() => loadReviews(venue.id).then(setData, () => setData('error')), [venue.id])
  useEffect(() => {
    fetchReviews()
  }, [fetchReviews])
  const load = () => {
    setData('loading')
    fetchReviews()
  }

  const changed = () => {
    load()
    onChanged()
  }

  // your own rating first, then the server's order (comments first, newest first)
  const reviews = typeof data === 'object' ? [...data.reviews].sort((a, b) => Number(!!b.mine) - Number(!!a.mine)) : []
  const mine = reviews.find((r) => r.mine)

  return (
    <section className="reviews">
      <h3>Ratings</h3>
      {data === 'loading' && <p className="muted">Loading ratings…</p>}
      {data === 'error' && (
        <p className="muted">
          Ratings didn't load ·{' '}
          <button className="link" onClick={load}>
            Try again
          </button>
        </p>
      )}
      {typeof data === 'object' && (
        <>
          {data.summary ? <SummaryBlock s={data.summary} /> : <p className="muted">No ratings yet</p>}
          {reviews.length > 0 && (
            <ul className="review-list">
              {reviews.map((r) => (
                <ReviewItem key={r.id} r={r} onEdit={() => setEditing(r)} onDeleted={changed} onReport={() => setReporting(r)} />
              ))}
            </ul>
          )}
          {!mine && (
            <button className="btn" onClick={() => setEditing('new')}>
              Rate these courts
            </button>
          )}
        </>
      )}
      {editing && <ReviewForm venue={venue} existing={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={changed} />}
      {reporting && <ReportSheet review={reporting} onClose={() => setReporting(null)} />}
    </section>
  )
}
