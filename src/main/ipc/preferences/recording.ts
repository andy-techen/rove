import { BrowserWindow, ipcMain } from 'electron'
import {
  RECORDING_CHANNELS,
  RECORDING_DEFAULTS,
  RecordingPrefs,
  isAfterTake,
  parseRecordingPrefs
} from '@shared/preferences/recording'
import { jsonStore } from '../files/jsonStore'
import { USER_DATA_FILES } from '../files/userData'

const store = jsonStore<RecordingPrefs>(
  USER_DATA_FILES.recording.name,
  parseRecordingPrefs,
  RECORDING_DEFAULTS
)

let prefs: RecordingPrefs = RECORDING_DEFAULTS

/** Tells a window what Rove does after each take. */
export function reportRecordingPrefs(win: BrowserWindow): void {
  win.webContents.send(RECORDING_CHANNELS.changed, prefs)
}

async function setPref(key: unknown, on: unknown): Promise<RecordingPrefs> {
  if (!isAfterTake(key) || typeof on !== 'boolean') return prefs
  prefs = { ...prefs, [key]: on }
  for (const win of BrowserWindow.getAllWindows()) reportRecordingPrefs(win)
  try {
    await store.save(prefs)
  } catch {
    // Not remembered for next time, but the choice still holds for this session.
  }
  return prefs
}

export async function registerRecordingIpc(): Promise<void> {
  prefs = await store.load()
  ipcMain.handle(RECORDING_CHANNELS.set, (_e, key: unknown, on: unknown) => setPref(key, on))
}
