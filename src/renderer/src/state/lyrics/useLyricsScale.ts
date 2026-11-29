import { useEffect, useState } from 'react'
import { PERCENT } from '@shared/units'
import { recall, remember } from '../ui/sidePanels'

const KEY = 'rove.lyrics.scale'

/** A step through `scales` for the lyrics' size, remembered on this computer for every song. */
export function useLyricsScale(scales: readonly number[]): {
  scale: number
  canShrink: boolean
  canGrow: boolean
  step(by: 1 | -1): void
} {
  const [index, setIndex] = useState(() => {
    const saved = scales.indexOf((recall(KEY) ?? PERCENT) / PERCENT)
    return Math.max(0, saved)
  })
  useEffect(() => remember(KEY, scales[index] * PERCENT), [scales, index])
  return {
    scale: scales[index],
    canShrink: index > 0,
    canGrow: index < scales.length - 1,
    step: (by) => setIndex((i) => Math.max(0, Math.min(scales.length - 1, i + by)))
  }
}
