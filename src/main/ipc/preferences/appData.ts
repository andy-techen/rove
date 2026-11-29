import { app, ipcMain, session } from 'electron'
import { promises as fs } from 'node:fs'
import { APP_DATA_CHANNELS } from '@shared/preferences/appData'
import { folderSize } from '../files/folderSize'
import { USER_DATA_FILES, clearUserDataFiles, userDataFile } from '../files/userData'
import { CHROMIUM_CACHE_DIRS } from './constants'

// Chromium's own caches: downloaded resources, compiled scripts and shaders.
async function clearChromiumCaches(): Promise<void> {
  const { defaultSession } = session
  await Promise.all([
    defaultSession.clearCache(),
    defaultSession.clearCodeCaches({}),
    defaultSession.clearStorageData({ storages: ['shadercache', 'cachestorage'] })
  ])
}

// A path under userData, file or folder, in bytes; 0 when it isn't there.
async function sizeOf(name: string): Promise<number> {
  const full = userDataFile(name)
  const stat = await fs.stat(full).catch(() => null)
  if (!stat) return 0
  return stat.isDirectory() ? folderSize(full) : stat.size
}

/** What Clear cache would free: Rove's cache files and Chromium's cache folders. */
async function cacheSize(): Promise<number> {
  const names = [
    ...Object.values(USER_DATA_FILES)
      .filter(({ clears }) => clears === 'cache')
      .map(({ name }) => name),
    ...CHROMIUM_CACHE_DIRS
  ]
  return (await Promise.all(names.map(sizeOf))).reduce((sum, size) => sum + size, 0)
}

/**
 * Clear cache keeps everything the singer chose. Clear all data also forgets their
 * choices and the window's storage (onboarding, the sound check, layout), then restarts
 * Rove as on its first launch. Neither takes arguments, and neither touches song folders.
 */
export function registerAppDataIpc(): void {
  ipcMain.handle(APP_DATA_CHANNELS.cacheSize, cacheSize)
  ipcMain.handle(APP_DATA_CHANNELS.clearCache, async () => {
    await clearUserDataFiles('cache')
    await clearChromiumCaches()
  })
  ipcMain.handle(APP_DATA_CHANNELS.clearAll, async () => {
    await clearUserDataFiles('all')
    await session.defaultSession.clearStorageData()
    await clearChromiumCaches()
    app.relaunch()
    // exit, not quit: closing the window as usual would save its size and place again.
    app.exit()
  })
}
