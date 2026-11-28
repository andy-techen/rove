// What both processes need to agree on for exporting a mix (mp4: the mix as a video, with
// a picture) and for the Playlist, Rove's list of what the singer exported.

export const EXPORT_FORMATS = ['wav', 'mp3', 'mp4'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const isExportFormat = (value: unknown): value is ExportFormat =>
  (EXPORT_FORMATS as readonly unknown[]).includes(value)

export const EXPORT_CHANNELS = {
  choose: 'export:choose',
  write: 'export:write',
  list: 'export:list',
  reveal: 'export:reveal',
  share: 'export:share',
  saveCopy: 'export:saveCopy',
  trash: 'export:trash',
  find: 'export:find',
  forget: 'export:forget'
} as const

/** An export as the Playlist lists it. The window names exports only by `id`. */
export interface ExportItem {
  id: string
  /** Its file name without the extension, as it's called now. */
  name: string
  format: ExportFormat
  /** Null when the file can't be found. */
  sizeBytes: number | null
  exportedAt: number
  /** Moved somewhere Rove can't find, or deleted outside Rove. */
  missing: boolean
}

/** Plays export files in the window, from the Playlist's own list only. */
export const MEDIA_SCHEME = 'rove-media'

/** Where the window plays an export from. */
export const exportMediaUrl = (id: string): string =>
  `${MEDIA_SCHEME}://export/?${new URLSearchParams({ id })}`

/** The window's side of exports (window.api.exports). */
export interface ExportsApi {
  /** Asks where to save an export, starting in the Exports folder; null if cancelled. */
  choose(songName: string, format: ExportFormat): Promise<string | null>
  /** Writes an export to the path just chosen (and only that path); resolves to its id. */
  write(filePath: string, bytes: Uint8Array): Promise<string>
  /** Everything exported, newest first, each found again if it was moved. */
  list(): Promise<ExportItem[]>
  reveal(id: string): Promise<void>
  /** Opens the Mac's share menu (AirDrop, Messages, Mail…) for an export. */
  share(id: string): Promise<void>
  /** Asks where to save a copy and writes it; false if cancelled. */
  saveCopy(id: string): Promise<boolean>
  /** Moves an export to the Trash and off the Playlist. */
  trash(id: string): Promise<void>
  /** Asks where a missing export is now; false if cancelled. */
  find(id: string): Promise<boolean>
  /** Takes an export off the Playlist, leaving any file alone. */
  forget(id: string): Promise<void>
}
