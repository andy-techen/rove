import { app, ipcMain, session } from 'electron'
import { APP_DATA_CHANNELS } from '@shared/preferences/appData'
import { clearUserDataFiles } from '../files/userData'

// Chromium's own caches: downloaded resources, compiled scripts and shaders.
async function clearChromiumCaches(): Promise<void> {
  const { defaultSession } = session
  await Promise.all([
    defaultSession.clearCache(),
    defaultSession.clearCodeCaches({}),
    defaultSession.clearStorageData({ storages: ['shadercache', 'cachestorage'] })
  ])
}

/**
 * Clear cache keeps everything the singer chose. Clear all data also forgets their
 * choices and the window's storage (onboarding, the sound check, layout), then restarts
 * Rove as on its first launch. Neither takes arguments, and neither touches song folders.
 */
export function registerAppDataIpc(): void {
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
