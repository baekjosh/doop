import { describe, expect, it } from 'vitest'
import { classifyCanvasLayout, readCanvasLayout } from '../src/hooks/use-mobile'
import { AGENTS_MIN, LAYERS_MIN, enforceSingleCanvasPanel, fitPanelWidths } from '../src/lib/panelWidths'

function mediaFor(width: number, coarse: boolean) {
  return (query: string) => {
    if (query === '(pointer: coarse)') return { matches: coarse }
    const min = query.match(/^\(min-width:\s*(\d+(?:\.\d+)?)px\)$/)
    if (min) return { matches: width >= Number(min[1]) }
    const max = query.match(/^\(max-width:\s*(\d+(?:\.\d+)?)px\)$/)
    if (max) return { matches: width <= Number(max[1]) }
    const ltRem = query.match(/^\(width\s*<\s*(\d+(?:\.\d+)?)rem\)$/)
    if (ltRem) return { matches: width < Number(ltRem[1]) * 16 }
    return { matches: false }
  }
}

describe('canvas layout tier classification', () => {
  it('classifies phones, narrow desktop split panes, and wide desktop consistently', () => {
    const cases: { width: number; coarse: boolean; expected: 'phone' | 'narrow' | 'wide' }[] = [
      { width: 390, coarse: true, expected: 'phone' },
      { width: 390, coarse: false, expected: 'phone' },
      { width: 639, coarse: false, expected: 'phone' },
      { width: 640, coarse: false, expected: 'narrow' },
      { width: 640, coarse: true, expected: 'phone' },
      { width: 768, coarse: false, expected: 'narrow' },
      { width: 768, coarse: true, expected: 'phone' },
      { width: 900, coarse: false, expected: 'narrow' },
      { width: 900, coarse: true, expected: 'phone' },
      { width: 901, coarse: false, expected: 'wide' },
      { width: 901, coarse: true, expected: 'wide' },
      { width: 1440, coarse: false, expected: 'wide' },
    ]

    for (const c of cases) {
      expect(classifyCanvasLayout({ width: c.width, coarse: c.coarse })).toBe(c.expected)
      expect(readCanvasLayout(mediaFor(c.width, c.coarse))).toBe(c.expected)
    }
  })
})

describe('enforceSingleCanvasPanel', () => {
  it('closes the other two slots whenever a panel opens in narrow mode', () => {
    expect(
      enforceSingleCanvasPanel(
        { layers: true, agents: false, inspector: false },
        { layers: true, agents: true, inspector: false },
      ),
    ).toEqual({ layers: false, agents: true, inspector: false })

    expect(
      enforceSingleCanvasPanel(
        { layers: false, agents: true, inspector: false },
        { layers: false, agents: true, inspector: true },
      ),
    ).toEqual({ layers: false, agents: false, inspector: true })

    expect(
      enforceSingleCanvasPanel(
        { layers: false, agents: false, inspector: true },
        { layers: true, agents: false, inspector: true },
      ),
    ).toEqual({ layers: true, agents: false, inspector: false })
  })

  it('collapses multiple open panels to one when entering narrow from wide', () => {
    expect(
      enforceSingleCanvasPanel(
        { layers: true, agents: true, inspector: false },
        { layers: true, agents: true, inspector: false },
      ),
    ).toEqual({ layers: false, agents: true, inspector: false })

    expect(
      enforceSingleCanvasPanel(
        { layers: true, agents: true, inspector: true },
        { layers: true, agents: true, inspector: true },
      ),
    ).toEqual({ layers: false, agents: false, inspector: true })
  })

  it('keeps single-panel and zero-panel states unchanged', () => {
    expect(
      enforceSingleCanvasPanel(
        { layers: true, agents: false, inspector: false },
        { layers: true, agents: false, inspector: false },
      ),
    ).toEqual({ layers: true, agents: false, inspector: false })

    expect(
      enforceSingleCanvasPanel(
        { layers: true, agents: false, inspector: false },
        { layers: false, agents: false, inspector: false },
      ),
    ).toEqual({ layers: false, agents: false, inspector: false })
  })
})

describe('narrow panel width fitting without mutating saved wide widths', () => {
  it('leaves positive canvas room at 640px for each lone panel and restores saved widths at wide', () => {
    const saved = { layers: 360, agents: 380 }
    const snapshot = { ...saved }

    // 640px floating with only Layers open (fixed left 70 + right 64 = 134)
    const narrowLayers = fitPanelWidths({
      saved,
      viewport: 640,
      reserved: 134,
      layersOpen: true,
      agentsOpen: false,
    })
    expect(narrowLayers.layers).toBeGreaterThanOrEqual(LAYERS_MIN)
    expect(640 - (14 + narrowLayers.layers + 12 + 40 + 16) - 64).toBeGreaterThan(200)

    // 640px floating with only Agents open (fixed left 70 + right 74 = 144)
    const narrowAgents = fitPanelWidths({
      saved,
      viewport: 640,
      reserved: 144,
      layersOpen: false,
      agentsOpen: true,
    })
    expect(narrowAgents.agents).toBeGreaterThanOrEqual(AGENTS_MIN)
    expect(640 - 70 - (14 + narrowAgents.agents + 10 + 40 + 10)).toBeGreaterThan(200)

    // Saved wide widths were never mutated and restore cleanly when returning to 1440px
    expect(saved).toEqual(snapshot)
    expect(
      fitPanelWidths({
        saved,
        viewport: 1440,
        reserved: 408,
        layersOpen: true,
        agentsOpen: true,
      }),
    ).toMatchObject({ layers: 360, agents: 380 })
  })
})
