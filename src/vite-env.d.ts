/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_BASEMAP?: 'inline'
  /** Reviews Worker URL, e.g. https://tennis-map-reviews.<account>.workers.dev. Unset: no reviews. */
  readonly VITE_REVIEWS_API?: string
  /** Cloudflare Turnstile site key (public) */
  readonly VITE_TURNSTILE_SITE_KEY?: string
}
