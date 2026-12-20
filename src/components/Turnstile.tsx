import { useEffect, useRef } from 'react'
import { TURNSTILE_SITE_KEY } from '../lib/reviewsApi'

// Cloudflare Turnstile: the "are you a person" check, loaded only when a form opens.

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string
  remove(id: string): void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let loading: Promise<TurnstileApi> | undefined

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing')))
    s.onerror = () => {
      loading = undefined
      reject(new Error('Turnstile failed to load'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Calls onToken with a fresh token, or '' when it expires or fails */
export function Turnstile({ onToken, onError }: { onToken: (t: string) => void; onError?: () => void }) {
  const el = useRef<HTMLDivElement>(null)
  const cb = useRef({ onToken, onError })
  useEffect(() => {
    cb.current = { onToken, onError }
  })
  useEffect(() => {
    let id: string | undefined
    let live = true
    loadTurnstile()
      .then((t) => {
        if (!live || !el.current) return
        id = t.render(el.current, {
          sitekey: TURNSTILE_SITE_KEY,
          size: 'flexible',
          appearance: 'interaction-only',
          callback: (token: string) => cb.current.onToken(token),
          'expired-callback': () => cb.current.onToken(''),
          'error-callback': () => {
            cb.current.onToken('')
            cb.current.onError?.()
          },
        })
      })
      .catch(() => cb.current.onError?.())
    return () => {
      live = false
      if (id) window.turnstile?.remove(id)
    }
  }, [])
  return <div ref={el} className="turnstile" />
}
