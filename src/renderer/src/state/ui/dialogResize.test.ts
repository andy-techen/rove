import { describe, expect, it } from 'vitest'
import { edgeAt, resizedBy } from './dialogResize'

const rect = { left: 100, top: 100, right: 500, bottom: 400 }
const grab = { band: 8, corner: 24 }

describe('edgeAt', () => {
  it.each([
    [300, 95, 'n'],
    [505, 95, 'ne'],
    [505, 250, 'e'],
    [480, 95, 'ne'],
    [505, 120, 'ne'],
    [95, 385, 'sw'],
    [95, 405, 'sw'],
    [95, 250, 'w']
  ])('finds the edge just outside the dialog at (%i, %i)', (x, y, edge) => {
    expect(edgeAt(rect, x, y, grab)).toBe(edge)
  })

  it.each([
    [300, 250],
    [300, 80],
    [520, 250]
  ])('is no edge inside the dialog or past the band at (%i, %i)', (x, y) => {
    expect(edgeAt(rect, x, y, grab)).toBeNull()
  })

  it('has no edges before the dialog is laid out', () => {
    expect(edgeAt({ left: 0, top: 0, right: 0, bottom: 0 }, 0, 0, grab)).toBeNull()
  })
})

describe('resizedBy', () => {
  const start = { width: 400, height: 300 }

  it('grows on both sides, so the dragged edge stays under the pointer', () => {
    expect(resizedBy(start, 'e', 20, 50)).toEqual({ width: 440, height: null })
    expect(resizedBy(start, 'nw', -10, -10)).toEqual({ width: 420, height: 320 })
    expect(resizedBy(start, 's', 0, -25)).toEqual({ width: null, height: 250 })
  })
})
