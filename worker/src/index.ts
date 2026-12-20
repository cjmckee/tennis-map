import { venues } from '../../src/data/venues'
import { handle, verifyTurnstile, type Env } from './api'

const venueIds = new Set(venues.map((v) => v.id))

export default {
  fetch: (req: Request, env: Env) => handle(req, env, { venueIds, verify: verifyTurnstile, now: () => new Date(), newId: () => crypto.randomUUID() }),
}
