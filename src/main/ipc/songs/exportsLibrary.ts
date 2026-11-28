import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { t } from '@shared/copy'
import {
  EXPORTS_DIR,
  ExportFormat,
  ExportItem,
  ExportRef,
  PICTURES_DIR,
  PICTURE_EXTENSIONS,
  SIDECAR_MAX_BYTES,
  isExportFormat
} from '@shared/exportFormats'
import { songFolderName, uniqueFolderName } from '../files/fileNames'
import { writeAtomically } from '../files/writeAtomically'
import { MANIFEST, readManifest } from './songbook'

const SIDECAR_EXT = '.json'
// Pictures are named by their content, so the same picture is kept once.
const PICTURE_HASH_LENGTH = 16
const PICTURE_NAME = new RegExp(`^${PICTURES_DIR}/[0-9a-f]+\\.(${PICTURE_EXTENSIONS.join('|')})$`)

/** Which song folders the window may reach: Songbook songs, and songs it has open. */
export interface SongAccess {
  songsRoot: string
  isOpen(dir: string): boolean
}

const refused = (): Error => new Error(t('dialogs.songNotOpen'))

const exportsDir = (songDir: string): string => path.join(songDir, EXPORTS_DIR)

const isoDay = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')

/**
 * "<Song> <yyyy-mm-dd>.<ext>": the date sorts in Finder and tells takes of a song apart.
 * Unique by name without the extension, so each export's sidecar is its own.
 */
export function exportFileName(
  existing: string[],
  songName: string,
  date: Date,
  format: ExportFormat
): string {
  const bases = existing.map((name) => path.parse(name).name)
  const song = songFolderName(songName) || t('dialogs.untitledSong')
  return `${uniqueFolderName(bases, `${song} ${isoDay(date)}`)}.${format}`
}

async function songName(songDir: string): Promise<string> {
  try {
    const m = (await readManifest(songDir)) as { name?: unknown } | null
    if (m && typeof m.name === 'string' && m.name.trim()) return m.name
  } catch {
    // Fall back to the folder's name.
  }
  return path.basename(songDir)
}

const sidecarOf = (file: string): string => `${path.parse(file).name}${SIDECAR_EXT}`

/** The settings as they'll be saved, or null when they aren't a small plain object. */
function sidecarText(settings: unknown): string | null {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null
  const text = JSON.stringify(settings, null, 2)
  return Buffer.byteLength(text) <= SIDECAR_MAX_BYTES ? text : null
}

/** Saves an export into the song's exports folder, with its settings beside it. */
export async function writeExport(
  songDir: string,
  format: ExportFormat,
  bytes: Uint8Array,
  settings: unknown,
  now: Date
): Promise<ExportRef> {
  const dir = exportsDir(songDir)
  await fs.mkdir(dir, { recursive: true })
  const file = exportFileName(await fs.readdir(dir), await songName(songDir), now, format)
  // A failed export never leaves half a file.
  await writeAtomically(path.join(dir, file), bytes)
  const sidecar = sidecarText(settings)
  if (sidecar) await writeAtomically(path.join(dir, sidecarOf(file)), sidecar)
  return { dir: songDir, file }
}

/** Keeps a video's picture in the song, once; resolves to its name inside exports/. */
export async function savePicture(
  songDir: string,
  bytes: Uint8Array,
  extension: string
): Promise<string> {
  const ext = extension.toLowerCase()
  if (!(PICTURE_EXTENSIONS as readonly string[]).includes(ext)) throw refused()
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, PICTURE_HASH_LENGTH)
  const name = `${PICTURES_DIR}/${hash}.${ext}`
  const full = path.join(exportsDir(songDir), name)
  await fs.mkdir(path.dirname(full), { recursive: true })
  try {
    await fs.access(full)
  } catch {
    await writeAtomically(full, bytes)
  }
  return name
}

async function readSidecar(file: string): Promise<unknown> {
  try {
    const stat = await fs.stat(file)
    if (stat.size > SIDECAR_MAX_BYTES) return null
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    return null
  }
}

/** Every export in these song folders, newest first. */
export async function listExports(songDirs: string[]): Promise<ExportItem[]> {
  const items: ExportItem[] = []
  for (const songDir of songDirs) {
    let names: string[]
    try {
      names = await fs.readdir(exportsDir(songDir))
    } catch {
      continue // No exports yet.
    }
    const media = names.filter((name) => isExportFormat(path.extname(name).slice(1)))
    if (!media.length) continue
    const name = await songName(songDir)
    for (const file of media) {
      try {
        const full = path.join(exportsDir(songDir), file)
        const stat = await fs.stat(full)
        if (!stat.isFile()) continue
        items.push({
          dir: songDir,
          file,
          songName: name,
          format: path.extname(file).slice(1) as ExportFormat,
          sizeBytes: stat.size,
          modifiedAt: stat.mtimeMs,
          settings: names.includes(sidecarOf(file))
            ? await readSidecar(path.join(exportsDir(songDir), sidecarOf(file)))
            : null
        })
      } catch {
        // Gone since the folder was read.
      }
    }
  }
  return items.sort((a, b) => b.modifiedAt - a.modifiedAt)
}

/** Every picture name mentioned anywhere in these sidecars. */
export function picturesInUse(sidecars: unknown[]): Set<string> {
  const found = new Set<string>()
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      if (PICTURE_NAME.test(value)) found.add(value)
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(visit)
    }
  }
  sidecars.forEach(visit)
  return found
}

/**
 * Moves an export and its sidecar to the Trash, then any picture no export in that song
 * uses any more. `trash` is the system's, so nothing is deleted outright.
 */
export async function trashExport(
  { dir: songDir, file }: ExportRef,
  trash: (file: string) => Promise<void>
): Promise<void> {
  const dir = exportsDir(songDir)
  await trash(path.join(dir, file))
  const sidecar = path.join(dir, sidecarOf(file))
  const before = await readSidecar(sidecar)
  if (before !== null) await trash(sidecar)
  const used = picturesInUse(before === null ? [] : [before])
  if (!used.size) return
  const remaining = (await fs.readdir(dir)).filter((name) => name.endsWith(SIDECAR_EXT))
  const still = picturesInUse(
    await Promise.all(remaining.map((n) => readSidecar(path.join(dir, n))))
  )
  for (const picture of used) {
    if (!still.has(picture)) await trash(path.join(dir, picture)).catch(() => {})
  }
}

/** A song folder the window may reach, or a refusal. */
async function allowedSong(dir: unknown, access: SongAccess): Promise<string> {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw refused()
  const songDir = path.normalize(dir)
  if (access.isOpen(songDir)) return songDir
  if (path.dirname(songDir) !== access.songsRoot) throw refused()
  await fs.access(path.join(songDir, MANIFEST)).catch(() => {
    throw refused()
  })
  return songDir
}

/** The export file a ref names: directly inside a reachable song's exports folder. */
export async function resolveExport(ref: unknown, access: SongAccess): Promise<string> {
  const r = ref as Partial<ExportRef> | null
  const file = r?.file
  if (typeof file !== 'string' || file.startsWith('.') || path.basename(file) !== file) {
    throw refused()
  }
  if (!isExportFormat(path.extname(file).slice(1))) throw refused()
  return path.join(exportsDir(await allowedSong(r?.dir, access)), file)
}

/** A picture a video used, inside a reachable song's exports/pictures folder. */
export async function resolvePicture(
  dir: unknown,
  name: unknown,
  access: SongAccess
): Promise<string> {
  if (typeof name !== 'string' || !PICTURE_NAME.test(name)) throw refused()
  return path.join(exportsDir(await allowedSong(dir, access)), name)
}
