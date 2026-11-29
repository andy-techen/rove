import { useEffect } from 'react'

/**
 * Close `open` state on Escape or a click outside the wrapper. `close` gets what was
 * pressed (the document, for Escape), so it can leave alone what has a click of its own.
 */
export function useOutsideClose(
  wrapper: React.RefObject<HTMLElement | null>,
  open: boolean,
  close: (target: Node) => void
): void {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close(document)
    }
    const onClick = (e: MouseEvent): void => {
      if (!wrapper.current?.contains(e.target as Node)) close(e.target as Node)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open, close, wrapper])
}
