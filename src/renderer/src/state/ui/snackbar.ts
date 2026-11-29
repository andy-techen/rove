import { useSyncExternalStore } from 'react'

/**
 * How a message reads: `done` (Rove did what was asked, or did something on its own),
 * `note` (nothing changed, and here's why), or `problem` (it didn't work; it stays until
 * closed, so the singer has time to read what to do).
 */
export type SnackTone = 'done' | 'note' | 'problem'

/** A one-off message at the bottom of the window. */
export interface Snack {
  id: number
  text: string
  tone: SnackTone
}

let current: Snack | null = null
let nextId = 1
const listeners = new Set<() => void>()
const changed = (): void => listeners.forEach((listener) => listener())

/** Shows a message at the bottom of the window; a newer one replaces it. */
export function showSnack(text: string, tone: SnackTone = 'done'): void {
  current = { id: nextId++, text, tone }
  changed()
}

/** Hides this message, unless a newer one has already taken its place. */
export function dismissSnack(id: number): void {
  if (current?.id !== id) return
  current = null
  changed()
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useSnack = (): Snack | null => useSyncExternalStore(subscribe, () => current)
