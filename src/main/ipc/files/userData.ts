import { app } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'

type Clears = 'cache' | 'data' | 'kept'

/**
 * Every file Rove keeps under userData, and which Settings action clears it: `cache` is
 * rebuilt without the singer losing anything, `data` is their choices (gone when they
 * start fresh), and `kept` survives both. Songs never live here.
 */
export const USER_DATA_FILES = {
  // Where songs and exports go, so the Songbook still finds the singer's songs.
  settings: { name: 'settings.json', clears: 'kept' },
  // A purchase isn't taken away by starting fresh.
  license: { name: 'license.json', clears: 'kept' },
  keymap: { name: 'keymap.json', clears: 'data' },
  appearance: { name: 'appearance.json', clears: 'data' },
  recording: { name: 'recording.json', clears: 'data' },
  exportPrefs: { name: 'exportPrefs.json', clears: 'data' },
  wishlist: { name: 'wishlist.json', clears: 'data' },
  window: { name: 'window.json', clears: 'data' },
  openSongs: { name: 'state.json', clears: 'data' },
  // The singer's exports, like their songs, stay when they start fresh.
  exports: { name: 'exports.json', clears: 'kept' },
  // Summaries of each take; Rove listens to the takes again when it next needs them.
  voice: { name: 'voice.json', clears: 'cache' }
} as const satisfies Record<string, { name: string; clears: Clears }>

export const userDataFile = (name: string): string => path.join(app.getPath('userData'), name)

/** Removes the cache files, or with `all` the singer's choices too. */
export async function clearUserDataFiles(what: 'cache' | 'all'): Promise<void> {
  const cleared = Object.values(USER_DATA_FILES).filter(
    ({ clears }) => clears === 'cache' || (what === 'all' && clears === 'data')
  )
  await Promise.all(cleared.map(({ name }) => fs.rm(userDataFile(name), { force: true })))
}
