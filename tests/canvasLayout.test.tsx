// @vitest-environment happy-dom
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCanvasLayout, useIsMobile } from '../src/hooks/use-mobile'
import { ZoomControls } from '../src/components/ZoomControls'
import { Onboarding } from '../src/components/Onboarding'
import { useCamera } from '../src/lib/camera'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

interface MediaState {
  width: number
  coarse: boolean
}

function installMatchMedia(initial: MediaState) {
  let state = { ...initial }
  const lists = new Map<string, { matches: boolean; listeners: Set<(e: MediaQueryListEvent) => void> }>()

  const evaluate = (query: string): boolean => {
    if (query === '(pointer: coarse)') return state.coarse
    const minPx = query.match(/^\(min-width:\s*(\d+(?:\.\d+)?)px\)$/)
    if (minPx) return state.width >= Number(minPx[1])
    const maxPx = query.match(/^\(max-width:\s*(\d+(?:\.\d+)?)px\)$/)
    if (maxPx) return state.width <= Number(maxPx[1])
    const minRem = query.match(/^\(min-width:\s*(\d+(?:\.\d+)?)rem\)$/)
    if (minRem) return state.width >= Number(minRem[1]) * 16
    const ltRem = query.match(/^\(width\s*<\s*(\d+(?:\.\d+)?)rem\)$/)
    if (ltRem) return state.width < Number(ltRem[1]) * 16
    return false
  }

  const original = window.matchMedia
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => {
      let entry = lists.get(query)
      if (!entry) {
        entry = { matches: evaluate(query), listeners: new Set() }
        lists.set(query, entry)
      } else {
        entry.matches = evaluate(query)
      }
      return {
        media: query,
        get matches() {
          return evaluate(query)
        },
        addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => entry.listeners.add(cb),
        removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => entry.listeners.delete(cb),
      } as unknown as MediaQueryList
    },
  })

  return {
    update(next: MediaState) {
      state = { ...next }
      for (const [query, entry] of lists) {
        const matches = evaluate(query)
        if (matches === entry.matches) continue
        entry.matches = matches
        const event = { matches, media: query } as MediaQueryListEvent
        for (const cb of entry.listeners) cb(event)
      }
    },
    restore() {
      Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original })
    },
  }
}

let host: HTMLDivElement
let root: Root
let media: ReturnType<typeof installMatchMedia>

beforeEach(() => {
  localStorage.clear()
  useCamera.setState({ viewport: { x: 0, y: 0, zoom: 1 } })
  media = installMatchMedia({ width: 1200, coarse: false })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  media.restore()
  localStorage.clear()
})

function LayoutProbe() {
  const layout = useCanvasLayout()
  const mobile = useIsMobile()
  return <div data-layout={layout} data-mobile={String(mobile)} />
}

describe('useCanvasLayout and useIsMobile', () => {
  it('agrees on the exact 900px boundary and tracks pointer coarseness reactively', async () => {
    await act(async () => root.render(<LayoutProbe />))
    const probe = () => host.querySelector<HTMLElement>('[data-layout]')!

    expect(probe().dataset.layout).toBe('wide')
    expect(probe().dataset.mobile).toBe('false')

    // Exact 900px fine pointer: below --breakpoint-md (56.3125rem = 901px), canvas stays narrow desktop
    await act(async () => media.update({ width: 900, coarse: false }))
    expect(probe().dataset.layout).toBe('narrow')
    expect(probe().dataset.mobile).toBe('true')

    // Exact 900px coarse pointer: tablet touch UX -> canvas is phone
    await act(async () => media.update({ width: 900, coarse: true }))
    expect(probe().dataset.layout).toBe('phone')
    expect(probe().dataset.mobile).toBe('true')

    // 901px fine pointer: >= --breakpoint-md -> wide desktop
    await act(async () => media.update({ width: 901, coarse: false }))
    expect(probe().dataset.layout).toBe('wide')
    expect(probe().dataset.mobile).toBe('false')

    // 899px fine pointer: below md: -> global mobile is true, canvas stays narrow desktop
    await act(async () => media.update({ width: 899, coarse: false }))
    expect(probe().dataset.layout).toBe('narrow')
    expect(probe().dataset.mobile).toBe('true')

    // Below 640px fine pointer -> canvas switches to phone
    await act(async () => media.update({ width: 639, coarse: false }))
    expect(probe().dataset.layout).toBe('phone')
    expect(probe().dataset.mobile).toBe('true')

    // Above 900px coarse pointer (e.g. tablet landscape) -> wide
    await act(async () => media.update({ width: 901, coarse: true }))
    expect(probe().dataset.layout).toBe('wide')
    expect(probe().dataset.mobile).toBe('false')
  })
})

describe('canvas controls in narrow desktop vs phone', () => {
  it('keeps ZoomControls docked bottom-right with desktop menu items in narrow desktop, and centers it on phone', async () => {
    media.update({ width: 760, coarse: false })
    await act(async () =>
      root.render(
        <ZoomControls
          labelRef={createRef<HTMLSpanElement>()}
          hidden={false}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onZoomTo={vi.fn()}
          onFit={vi.fn()}
          onFitSelection={vi.fn()}
        />,
      ),
    )

    const bar = () => host.querySelector<HTMLElement>('[data-slot="toolbar"]')!
    expect(bar().className).toContain('right-[var(--chrome-right,12px)]')
    expect(bar().className).not.toContain('left-1/2')

    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="Zoom level"]')!
    await act(async () => {
      trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }))
    })
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent ?? '')
    expect(items.some((text) => text.startsWith('Show rulers'))).toBe(true)

    await act(async () => media.update({ width: 760, coarse: true }))
    expect(bar().className).toContain('left-1/2')
    expect(bar().className).not.toContain('right-[var(--chrome-right,12px)]')
  })

  it('keeps Onboarding as a desktop card in narrow desktop and collapses to a trigger on phone', async () => {
    media.update({ width: 760, coarse: false })
    await act(async () => root.render(<Onboarding canvasId="c1" />))
    expect(host.querySelector('aside[aria-label="Getting started"]')).not.toBeNull()

    await act(async () => media.update({ width: 500, coarse: false }))
    expect(host.querySelector('aside[aria-label="Getting started"]')).toBeNull()
    expect(host.querySelector('button')?.textContent).toContain('Getting started')
  })
})
