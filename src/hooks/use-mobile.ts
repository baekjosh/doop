import { useSyncExternalStore } from 'react'

/* `max-md:` in JS, written as Tailwind writes it from --breakpoint-md in
   styles.css: below this the dashboard hides its sidebar and touch canvases
   swap rails for sheets. Change both together, and keep the rem and the `<`. */
export const MOBILE_QUERY = '(width < 56.3125rem)'

/* Canvas layout tiers:
   - phone:  viewport < 640px, OR touch/coarse pointer below --breakpoint-md (<= 900px)
   - narrow: 640px..=900px with fine pointer (desktop split pane)
   - wide:   viewport >= --breakpoint-md (> 900px) */
const CANVAS_DESKTOP_MIN_PX = 640
const CANVAS_WIDE_MIN_EXCLUSIVE_PX = 900
const CANVAS_DESKTOP_MIN_QUERY = `(min-width: ${CANVAS_DESKTOP_MIN_PX}px)`
const COARSE_POINTER_QUERY = '(pointer: coarse)'

export type CanvasLayout = 'phone' | 'narrow' | 'wide'

type MediaMatcher = (query: string) => Pick<MediaQueryList, 'matches'>

/** Classify the canvas layout tier from viewport width and pointer coarseness. */
export function classifyCanvasLayout({ width, coarse }: { width: number; coarse: boolean }): CanvasLayout {
  if (width > CANVAS_WIDE_MIN_EXCLUSIVE_PX) return 'wide'
  if (width < CANVAS_DESKTOP_MIN_PX || coarse) return 'phone'
  return 'narrow'
}

/** Read the current canvas layout tier from media queries (defaults to `wide` outside a browser). */
export function readCanvasLayout(matchMedia: MediaMatcher = (query) => window.matchMedia(query)): CanvasLayout {
  try {
    if (!matchMedia(MOBILE_QUERY).matches) return 'wide'
    const atLeastDesktopMin = matchMedia(CANVAS_DESKTOP_MIN_QUERY).matches
    const coarse = matchMedia(COARSE_POINTER_QUERY).matches
    if (!atLeastDesktopMin || coarse) return 'phone'
    return 'narrow'
  } catch {
    return 'wide'
  }
}

/** Subscribe to canvas layout tier transitions; returns an unsubscribe callback. */
export function subscribeCanvasLayout(onChange: (layout: CanvasLayout) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const queries = [
    window.matchMedia(CANVAS_DESKTOP_MIN_QUERY),
    window.matchMedia(MOBILE_QUERY),
    window.matchMedia(COARSE_POINTER_QUERY),
  ]
  let current = readCanvasLayout()
  const sync = () => {
    const next = readCanvasLayout()
    if (next === current) return
    current = next
    onChange(next)
  }
  for (const query of queries) query.addEventListener('change', sync)
  return () => {
    for (const query of queries) query.removeEventListener('change', sync)
  }
}

/** Canvas-scoped layout tier: phone touch UI, narrow desktop split pane, or wide desktop. */
export function useCanvasLayout(): CanvasLayout {
  return useSyncExternalStore(subscribeCanvasLayout, readCanvasLayout, () => 'wide')
}

function readIsMobile(): boolean {
  try {
    return window.matchMedia(MOBILE_QUERY).matches
  } catch {
    return false
  }
}

function subscribeIsMobile(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(MOBILE_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** App-wide mobile breakpoint matching --breakpoint-md (56.25rem) in styles.css. */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribeIsMobile, readIsMobile, () => false)
}
