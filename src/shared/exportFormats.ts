// What both processes need to agree on for exporting a mix (mp4: the mix as a video, with
// a picture) and for the Playlist, which shows what's in the Exports folder.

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
  trash: 'export:trash'
} as const

/** An export as the Playlist lists it. */
export interface ExportItem {
  /** Where the file is; what every action on it is given. */
  path: string
  /** Its file name without the extension, as the singer named it. */
  name: string
  format: ExportFormat
  sizeBytes: number
  modifiedAt: number
}

/** Plays export files in the window, from the Exports folder or ones just exported. */
export const MEDIA_SCHEME = 'rove-media'

/** Where the window plays an export from. */
export const exportMediaUrl = (filePath: string): string =>
  `${MEDIA_SCHEME}://export/?${new URLSearchParams({ path: filePath })}`

/** The window's side of exports (window.api.exports). Files are named by their path. */
export interface ExportsApi {
  /** Asks where to save an export, starting in the Exports folder; null if cancelled. */
  choose(songName: string, format: ExportFormat): Promise<string | null>
  /** Writes an export to the path just chosen (and only that path). */
  write(filePath: string, bytes: Uint8Array): Promise<void>
  /** Every export in the Exports folder, newest first. */
  list(): Promise<ExportItem[]>
  reveal(filePath: string): Promise<void>
  /** Opens the Mac's share menu (AirDrop, Messages, Mail…) for an export. */
  share(filePath: string): Promise<void>
  /** Asks where to save a copy and writes it; false if cancelled. */
  saveCopy(filePath: string): Promise<boolean>
  /** Moves an export to the Trash. */
  trash(filePath: string): Promise<void>
}
