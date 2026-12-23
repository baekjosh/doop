import { useSyncExternalStore } from 'react'

/* Mirrors --breakpoint-md (56.25rem = 900px at default root size) in styles.css.
   Negating min-width keeps exact 900px on the desktop side of md:, matching Tailwind's
   `md:` (`width >= 56.25rem`) and `max-md:` (`width < 56.25rem`) without a 900px gap. */
const DESKTOP_BREAKPOINT_QUERY = '(min-width: 56.25rem)'

/* Canvas layout tiers:
   - phone:  viewport < 640px, OR touch/coarse pointer at <= 900px
   - narrow: 640px..=900px with fine pointer (desktop split pane)
   - wide:   viewport > 900px */
const CANVAS_DESKTOP_MIN_PX = 640
const CANVAS_WIDE_MIN_EXCLUSIVE_PX = 900
const CANVAS_DESKTOP_MIN_QUERY = `(min-width: ${CANVAS_DESKTOP_MIN_PX}px)`
const CANVAS_NARROW_MAX_QUERY = `(max-width: ${CANVAS_WIDE_MIN_EXCLUSIVE_PX}px)`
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
    if (!matchMedia(CANVAS_NARROW_MAX_QUERY).matches) return 'wide'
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
    window.matchMedia(CANVAS_NARROW_MAX_QUERY),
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
    return !window.matchMedia(DESKTOP_BREAKPOINT_QUERY).matches
  } catch {
    return false
  }
}

function subscribeIsMobile(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(DESKTOP_BREAKPOINT_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** App-wide mobile breakpoint matching --breakpoint-md (56.25rem) in styles.css. */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribeIsMobile, readIsMobile, () => false)
}
