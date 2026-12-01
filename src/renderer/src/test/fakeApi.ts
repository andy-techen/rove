import { act } from '@testing-library/react'
import { onTestFinished, vi } from 'vitest'
import { KeymapOverrides, parseOverrides } from '@shared/preferences/keymap'
import type { MenuAction } from '@shared/preferences/menu'
import type { LyricsResult } from '@shared/online/lyrics'
import type { TextSize, Theme, WaveformStyle } from '@shared/preferences/appearance'
import {
  RECORDING_DEFAULTS,
  type AfterTake,
  type RecordingPrefs
} from '@shared/preferences/recording'
import { EXPORT_DEFAULTS, type ExportPrefs } from '@shared/preferences/exporting'
import type { TasteExample } from '@shared/preferences/polishTaste'
import { FREE_STATUS, LicenseStatus } from '@shared/license/license'
import type { ChosenProject } from '@shared/songs/project'
import type { ExportItem } from '@shared/exportFormats'
import type { RoveApi } from '../../../preload/index.d'

type FakeApi = RoveApi & { fireMenu(action: MenuAction): void }

/** A stand-in for the preload bridge: every call is a spy, menu events can be fired. */
export function createFakeApi(): FakeApi {
  const menuListeners = new Set<(action: MenuAction) => void>()
  return {
    platform: 'darwin',
    onFullScreen: () => () => {},
    nativeEdit: vi.fn(async () => {}),
    readClipboardText: vi.fn(async () => ''),
    showContextMenu: vi.fn(async () => {}),
    onMenu: (listener) => {
      menuListeners.add(listener)
      return () => menuListeners.delete(listener)
    },
    fireMenu: (action) => menuListeners.forEach((listener) => listener(action)),
    onOpenSong: () => () => {},
    takeDockChoice: vi.fn(async () => null),
    getKeymap: vi.fn(async () => ({})),
    setKeymap: vi.fn(async (overrides: KeymapOverrides) => parseOverrides(overrides)),
    onKeymapChanged: () => () => {},
    captureShortcutKeys: vi.fn(async () => {}),
    requestMicAccess: vi.fn(async () => true),
    openMicSettings: vi.fn(async () => {}),
    getInputVolume: vi.fn(async () => null),
    setInputVolume: vi.fn(async () => null),
    chooseProjectFolder: vi.fn(async () => null),
    listSongs: vi.fn(async () => []),
    openSongbookSong: vi.fn(async (folder: string) => ({
      dir: `/songs/${folder}`,
      name: folder,
      manifest: null
    })),
    updateSongbookSong: vi.fn(async (_folder: string, name: string, artist?: string) => ({
      folder: name,
      name,
      ...(artist && { artist }),
      modifiedAt: 0
    })),
    removeSongbookSong: vi.fn(async () => {}),
    listWishlist: vi.fn(async () => []),
    addToWishlist: vi.fn(async () => []),
    removeFromWishlist: vi.fn(async () => []),
    updateWishlistItem: vi.fn(async () => []),
    searchCatalog: vi.fn(async () => ({ items: [], total: 0 })),
    catalogFacets: vi.fn(async () => ({
      languages: [],
      voices: [],
      genres: [],
      tags: [],
      syncedLyrics: false
    })),
    restoreTabs: vi.fn(async () => ({ songs: [], activeSong: null })),
    rememberTabs: vi.fn(async () => {}),
    createSong: vi.fn(async () => ({
      dir: '/songs/Untitled Song',
      name: 'Untitled Song',
      manifest: null
    })),
    renameSong: vi.fn(async (_dir: string, name: string) => `/songs/${name}`),
    importBackingTrack: vi.fn(async () => null),
    saveTake: vi.fn(async () => 'audio/take-001.wav'),
    readAudio: vi.fn(async () => new Uint8Array()),
    writeManifest: vi.fn(async () => {}),
    exportSongFile: vi.fn(async (): Promise<string | null> => null),
    importSongFile: vi.fn(async (): Promise<ChosenProject | null> => null),
    exports: {
      choose: vi.fn(
        async (name: string, format: string): Promise<string | null> =>
          `/Users/singer/Music/Rove Exports/${name}.${format}`
      ),
      write: vi.fn(async () => 'export-1'),
      list: vi.fn(async (): Promise<ExportItem[]> => []),
      reveal: vi.fn(async () => {}),
      share: vi.fn(async () => {}),
      saveCopy: vi.fn(async () => true),
      trash: vi.fn(async () => {}),
      find: vi.fn(async () => true),
      forget: vi.fn(async () => {})
    },
    searchLyrics: vi.fn(async (): Promise<LyricsResult[]> => []),
    setTheme: vi.fn(async (theme: Theme) => theme),
    readSeparationModel: vi.fn(async () => new Uint8Array()),
    saveInstrumental: vi.fn(async () => 'audio/song (no vocals).wav'),
    voice: {
      listTakes: vi.fn(async () => []),
      readTake: vi.fn(async () => new Uint8Array()),
      loadCache: vi.fn(async () => []),
      saveCache: vi.fn(async () => {})
    },
    taste: {
      listExamples: vi.fn(async (): Promise<TasteExample[]> => [])
    },
    getSongsFolder: vi.fn(async () => '/Users/singer/Music/Rove'),
    chooseSongsFolder: vi.fn(async (): Promise<string | null> => null),
    getExportsFolder: vi.fn(async () => '/Users/singer/Music/Rove Exports'),
    chooseExportsFolder: vi.fn(async (): Promise<string | null> => null),
    clearCache: vi.fn(async () => {}),
    clearAllData: vi.fn(async () => {}),
    cacheSize: vi.fn(async () => 0),
    onTheme: vi.fn((listener: (theme: Theme) => void) => {
      listener('system')
      return () => {}
    }),
    setTextSize: vi.fn(async (size: TextSize) => size),
    onTextSize: vi.fn((listener: (size: TextSize) => void) => {
      listener('medium')
      return () => {}
    }),
    setWaveform: vi.fn(async (style: WaveformStyle) => style),
    onWaveform: vi.fn((listener: (style: WaveformStyle) => void) => {
      listener('filled')
      return () => {}
    }),
    setRecordingPref: vi.fn(async (key: AfterTake, on: boolean) => ({
      ...RECORDING_DEFAULTS,
      [key]: on
    })),
    onRecordingPrefs: vi.fn((listener: (prefs: RecordingPrefs) => void) => {
      listener(RECORDING_DEFAULTS)
      return () => {}
    }),
    setExportPrefs: vi.fn(async (prefs: Partial<ExportPrefs>) => ({
      ...EXPORT_DEFAULTS,
      ...prefs
    })),
    onExportPrefs: vi.fn((listener: (prefs: ExportPrefs) => void) => {
      listener(EXPORT_DEFAULTS)
      return () => {}
    }),
    onLicense: vi.fn((listener: (status: LicenseStatus) => void) => {
      listener(FREE_STATUS)
      return () => {}
    }),
    activateLicense: vi.fn(async (key: string) => ({
      ok: true as const,
      status: { plan: 'premium' as const, keyHint: `•••• ${key.slice(-4)}` }
    })),
    deactivateLicense: vi.fn(async () => FREE_STATUS),
    openCheckout: vi.fn(async () => false),
    openLicenseOrders: vi.fn(async () => {})
  }
}

/** Sends a menu command (or its shortcut) to whatever is listening on `window.api`. */
export const fireMenu = (action: MenuAction): void =>
  act(() => (window.api as FakeApi).fireMenu(action))

/** Export choices as Settings holds them, for this test only. */
export function withExportPrefs(prefs: Partial<ExportPrefs>): void {
  const original = window.api.onExportPrefs
  window.api.onExportPrefs = vi.fn((listener: (prefs: ExportPrefs) => void) => {
    listener({ ...EXPORT_DEFAULTS, ...prefs })
    return () => {}
  })
  onTestFinished(() => {
    window.api.onExportPrefs = original
  })
}
