import { SURFACE_INFO } from '../lib/info'
import type { SurfaceType } from '../lib/types'
import { Sheet } from './Sheet'
import { reviewsEnabled } from '../lib/reviewsApi'

export type SheetKind = { kind: 'glossary'; focus?: SurfaceType } | { kind: 'permit' } | { kind: 'about' }

export function InfoSheet({ sheet, onClose }: { sheet: SheetKind; onClose: () => void }) {
  if (sheet.kind === 'glossary') {
    return (
      <Sheet title="Court surfaces" onClose={onClose}>
        <ul className="glossary">
          {(Object.keys(SURFACE_INFO) as SurfaceType[]).map((t) => (
            <li key={t} className={sheet.focus === t ? 'focus' : ''}>
              <span className="swatch" style={{ background: SURFACE_INFO[t].color }} />
              <div>
                <strong>{SURFACE_INFO[t].label}</strong>
                <p>{SURFACE_INFO[t].blurb}</p>
              </div>
            </li>
          ))}
        </ul>
      </Sheet>
    )
  }
  if (sheet.kind === 'permit') {
    return (
      <Sheet title="NYC Parks tennis permit" onClose={onClose}>
        <p>City courts need a permit, and the permit only covers the outdoor season, roughly early April to late November.</p>
        <table className="permit-table">
          <tbody>
            <tr>
              <td>Adults, 18–61</td>
              <td className="num">$100 a season</td>
            </tr>
            <tr>
              <td>Seniors, 62 and up</td>
              <td className="num">$20 a season</td>
            </tr>
            <tr>
              <td>Under 18</td>
              <td className="num">$10 a season</td>
            </tr>
            <tr>
              <td>Single play</td>
              <td className="num">$15 a visit</td>
            </tr>
          </tbody>
        </table>
        <p className="muted">IDNYC holders get 10% off the adult season permit. A season permit pays for itself after about 7 visits.</p>
        <p className="muted">Outside the season, outdoor city courts close or get bubbled and run by private clubs at club prices.</p>
        <a className="btn primary" href="https://www.nycgovparks.org/permits/tennis-permits" target="_blank" rel="noreferrer">
          Get a permit on NYC Parks
        </a>
      </Sheet>
    )
  }
  return (
    <Sheet title="About tennis-map" onClose={onClose}>
      <p>A map of every place in Manhattan where you can book a tennis court by the hour, plus the free public courts.</p>
      <p>We checked every venue in December 2026. Prices change, so confirm with the venue before you go.</p>
      <ul className="plain">
        <li>Pins are close to the courts but not exact</li>
        <li>Walk times from the subway are our estimates</li>
        <li>Season dates marked with ~ are rough</li>
        <li>Live court availability for NYC Parks is coming in the spring</li>
      </ul>
      {reviewsEnabled && (
        <p className="muted">Ratings need no account. We keep the stars, comment and name you post, never an email or IP address.</p>
      )}
      <p className="muted">Powered by NYC tennis fans. Spot something wrong? Let us know.</p>
    </Sheet>
  )
}
