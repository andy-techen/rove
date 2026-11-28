// What both processes need to agree on for exporting a mix (mp4: the mix as a video, with
// a picture) and for the library of exports kept in each song's folder.

export const EXPORT_FORMATS = ['wav', 'mp3', 'mp4'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const isExportFormat = (value: unknown): value is ExportFormat =>
  (EXPORT_FORMATS as readonly unknown[]).includes(value)

export const EXPORT_CHANNELS = {
  write: 'export:write',
  savePicture: 'export:savePicture',
  readPicture: 'export:readPicture',
  list: 'export:list',
  reveal: 'export:reveal',
  share: 'export:share',
  saveCopy: 'export:saveCopy',
  trash: 'export:trash'
} as const

/** Exports live in the song's own folder, so they move, rename and go with it. */
export const EXPORTS_DIR = 'exports'
/** Pictures that videos used, kept once each so a video can be exported again. */
export const PICTURES_DIR = 'pictures'
export const PICTURE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'] as const
// A sidecar holds an export's settings: a few text boxes and styles, never this big.
export const SIDECAR_MAX_BYTES = 64 * 1024

/** One export, named by its song's folder and its file name inside exports/. */
export interface ExportRef {
  dir: string
  file: string
}

/** An export as the library lists it. */
export interface ExportItem extends ExportRef {
  songName: string
  format: ExportFormat
  sizeBytes: number
  modifiedAt: number
  /** The sidecar as saved, for the renderer to parse; null when there's none. */
  settings: unknown
}

/** Plays export files in the window, from song folders only. */
export const MEDIA_SCHEME = 'rove-media'

/** Where the window plays an export from. */
export const exportMediaUrl = ({ dir, file }: ExportRef): string =>
  `${MEDIA_SCHEME}://export/?${new URLSearchParams({ dir, file })}`

/** The window's side of exports (window.api.exports). */
export interface ExportsApi {
  /** Saves an export into an open song's exports folder, with its settings beside it. */
  write(dir: string, format: ExportFormat, bytes: Uint8Array, settings: unknown): Promise<ExportRef>
  /** Keeps a video's picture in the song; resolves to its name, "pictures/…". */
  savePicture(dir: string, bytes: Uint8Array, extension: string): Promise<string>
  readPicture(dir: string, name: string): Promise<Uint8Array>
  /** Every export in every song, newest first. */
  list(): Promise<ExportItem[]>
  reveal(ref: ExportRef): Promise<void>
  /** Opens the Mac's share menu (AirDrop, Messages, Mail…) for an export. */
  share(ref: ExportRef): Promise<void>
  /** Asks where to save a copy and writes it; false if cancelled. */
  saveCopy(ref: ExportRef): Promise<boolean>
  /** Moves an export (and its settings) to the Trash. */
  trash(ref: ExportRef): Promise<void>
}
