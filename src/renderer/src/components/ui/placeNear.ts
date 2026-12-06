import { EDGE_PX, GAP_PX } from './Tooltip/constants'

interface Size {
  width: number
  height: number
}

/**
 * Where a floating box (a tooltip, a picker) sits by the control it belongs to: under it,
 * or over it when there's no room below, and never past the window's edges. `start` lines
 * it up with the control's left edge; `centre` centres it under the control.
 */
export function placeNear(
  anchor: Pick<DOMRect, 'left' | 'top' | 'bottom' | 'width'>,
  box: Size,
  align: 'start' | 'centre',
  view: Size
): { left: number; top: number } {
  const below = anchor.bottom + GAP_PX
  const top = below + box.height + EDGE_PX > view.height ? anchor.top - GAP_PX - box.height : below
  const wanted = align === 'start' ? anchor.left : anchor.left + anchor.width / 2 - box.width / 2
  const left = Math.max(EDGE_PX, Math.min(wanted, view.width - box.width - EDGE_PX))
  return { left, top }
}
