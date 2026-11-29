import { BrowserWindow, ipcMain } from 'electron'
import {
  EXPORT_DEFAULTS,
  EXPORT_PREFS_CHANNELS,
  ExportPrefs,
  parseExportPrefs
} from '@shared/preferences/exporting'
import { jsonStore } from '../files/jsonStore'
import { USER_DATA_FILES } from '../files/userData'

const store = jsonStore<ExportPrefs>(
  USER_DATA_FILES.exportPrefs.name,
  parseExportPrefs,
  EXPORT_DEFAULTS
)

let prefs: ExportPrefs = EXPORT_DEFAULTS

/** Tells a window how exports come out. */
export function reportExportPrefs(win: BrowserWindow): void {
  win.webContents.send(EXPORT_PREFS_CHANNELS.changed, prefs)
}

/** Takes whichever choices `raw` makes sensibly, keeping the rest. */
async function setPrefs(raw: unknown): Promise<ExportPrefs> {
  const sent = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  prefs = parseExportPrefs({ ...prefs, ...sent })
  for (const win of BrowserWindow.getAllWindows()) reportExportPrefs(win)
  try {
    await store.save(prefs)
  } catch {
    // Not remembered for next time, but the choice still holds for this session.
  }
  return prefs
}

export async function registerExportPrefsIpc(): Promise<void> {
  prefs = await store.load()
  ipcMain.handle(EXPORT_PREFS_CHANNELS.set, (_e, raw: unknown) => setPrefs(raw))
}
