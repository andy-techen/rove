import { RefObject, useEffect } from 'react'

/** Which edge or corner of a dialog the pointer is on: n, ne, e, se, s, sw, w, nw. */
export type Edge = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/**
 * The edge the point is on, or null. The grab band sits just outside the dialog, so it
 * never competes with the scroll bar or the content for a click. A corner reaches `corner`
 * along both its edges, so it's as easy to catch as a side.
 */
export function edgeAt(
  rect: Rect,
  x: number,
  y: number,
  { band, corner }: { band: number; corner: number }
): Edge | null {
  // Not laid out (still opening, or in a test): nothing to grab.
  if (rect.right <= rect.left || rect.bottom <= rect.top) return null
  const inX = x > rect.left - band && x < rect.right + band
  const inY = y > rect.top - band && y < rect.bottom + band
  if (!inX || !inY) return null
  // Beside a side, a corner reaches `corner` along it; past the top or bottom, likewise.
  const reachY = x <= rect.left || x >= rect.right ? corner : 0
  const reachX = y <= rect.top || y >= rect.bottom ? corner : 0
  const vertical = y <= rect.top + reachY ? 'n' : y >= rect.bottom - reachY ? 's' : ''
  const horizontal = x <= rect.left + reachX ? 'w' : x >= rect.right - reachX ? 'e' : ''
  return ((vertical + horizontal) as Edge) || null
}

/**
 * The size after dragging `edge` by (dx, dy) from `start`. The dialog stays centred, so it
 * grows on both sides at once: twice the drag keeps the edge under the pointer.
 */
export function resizedBy(
  start: { width: number; height: number },
  edge: Edge,
  dx: number,
  dy: number
): { width: number | null; height: number | null } {
  const sideways = edge.includes('e') ? dx : edge.includes('w') ? -dx : null
  const upDown = edge.includes('s') ? dy : edge.includes('n') ? -dy : null
  return {
    width: sideways === null ? null : start.width + 2 * sideways,
    height: upDown === null ? null : start.height + 2 * upDown
  }
}

/**
 * Lets the dialog be dragged bigger or smaller from any edge or corner. It sets the size
 * on the element itself, as the browser's own resize corner would, so useDialogSize
 * remembers it; the dialog's min and max sizes still hold. Sizes are in pixels.
 */
export function useEdgeResize(
  dialog: RefObject<HTMLElement | null>,
  grab: { band: number; corner: number }
): void {
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    const edgeOf = (e: PointerEvent): Edge | null =>
      edgeAt(el.getBoundingClientRect(), e.clientX, e.clientY, grab)
    const hover = (e: PointerEvent): void => {
      const edge = edgeOf(e)
      if (edge) el.dataset.edge = edge
      else delete el.dataset.edge
    }
    const press = (e: PointerEvent): void => {
      const edge = edgeOf(e)
      if (!edge || e.button !== 0) return
      e.preventDefault()
      const start = { width: el.offsetWidth, height: el.offsetHeight }
      const [x, y] = [e.clientX, e.clientY]
      const move = (m: PointerEvent): void => {
        const { width, height } = resizedBy(start, edge, m.clientX - x, m.clientY - y)
        if (width !== null) el.style.width = `${width}px`
        if (height !== null) el.style.height = `${height}px`
      }
      const release = (): void => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', release)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', release)
    }
    el.addEventListener('pointermove', hover)
    el.addEventListener('pointerdown', press)
    return () => {
      el.removeEventListener('pointermove', hover)
      el.removeEventListener('pointerdown', press)
    }
  }, [dialog, grab])
}
