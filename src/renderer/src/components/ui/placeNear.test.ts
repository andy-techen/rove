import { describe, expect, it } from 'vitest'
import { EDGE_PX, GAP_PX } from './Tooltip/constants'
import { placeNear } from './placeNear'

const view = { width: 800, height: 600 }
const box = { width: 200, height: 100 }
const at = (left: number, top: number) => ({ left, top, bottom: top + 20, width: 40 })

describe('placeNear', () => {
  it.each([
    ['under the control, from its left edge', at(100, 100), 'start', 100, 120 + GAP_PX],
    ['centred under the control', at(100, 100), 'centre', 20, 120 + GAP_PX],
    ['over the control near the bottom', at(100, 550), 'start', 100, 550 - GAP_PX - 100],
    ['inside the right edge', at(700, 100), 'start', 800 - 200 - EDGE_PX, 120 + GAP_PX],
    ['inside the left edge', at(0, 100), 'centre', EDGE_PX, 120 + GAP_PX]
  ] as const)('sits %s', (_, anchor, align, left, top) => {
    expect(placeNear(anchor, box, align, view)).toEqual({ left, top })
  })
})
