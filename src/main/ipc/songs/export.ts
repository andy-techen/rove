import { app, ipcMain, shell, ShareMenu } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { t } from '@shared/copy'
import { EXPORT_CHANNELS, ExportFormat, isExportFormat } from '@shared/exportFormats'
import { showSave, windowFor } from '../files/dialogs'
import { songsFolder } from '../preferences/settings'
import { serveMedia } from '../../mediaProtocol'
import {
  SongAccess,
  listExports,
  resolveExport,
  resolvePicture,
  savePicture,
  trashExport,
  writeExport
} from './exportsLibrary'
import { isOpenProject, openProjectDirs } from './project'
import { MANIFEST, songbookDirs } from './songbook'

const access = (): SongAccess => ({ songsRoot: songsFolder(), isOpen: isOpenProject })

// Save a copy… opens where the last copy went.
let lastCopyDir: string | null = null

const failed = (): Error => new Error(t('export.failed'))

/** The open song an export or picture is written into, or a refusal. */
function openSong(dir: unknown): string {
  if (typeof dir !== 'string' || !isOpenProject(dir)) throw failed()
  return dir
}

/** Every Rove song whose exports the library shows: the Songbook's, and open ones elsewhere. */
async function songDirs(): Promise<string[]> {
  const songbook: string[] = []
  for (const { dir } of await songbookDirs()) {
    try {
      await fs.access(path.join(dir, MANIFEST))
      songbook.push(dir)
    } catch {
      // Not a Rove song.
    }
  }
  const elsewhere = openProjectDirs().filter((dir) => path.dirname(dir) !== songsFolder())
  return [...songbook, ...elsewhere]
}

/** Exports play in the window from rove-media://export/?dir=…&file=…, and nothing else. */
export function serveExports(): void {
  serveMedia((url) => {
    if (url.host !== 'export') throw failed()
    const ref = { dir: url.searchParams.get('dir'), file: url.searchParams.get('file') }
    return resolveExport(ref, access())
  })
}

export function registerExportIpc(): void {
  ipcMain.handle(
    EXPORT_CHANNELS.write,
    (_e, dir: unknown, format: unknown, bytes: unknown, settings: unknown) => {
      if (!isExportFormat(format) || !(bytes instanceof Uint8Array)) throw failed()
      return writeExport(openSong(dir), format, bytes, settings, new Date())
    }
  )

  ipcMain.handle(EXPORT_CHANNELS.savePicture, (_e, dir: unknown, bytes: unknown, ext: unknown) => {
    if (!(bytes instanceof Uint8Array) || typeof ext !== 'string') throw failed()
    return savePicture(openSong(dir), bytes, ext)
  })

  ipcMain.handle(EXPORT_CHANNELS.readPicture, async (_e, dir: unknown, name: unknown) => {
    return new Uint8Array(await fs.readFile(await resolvePicture(dir, name, access())))
  })

  ipcMain.handle(EXPORT_CHANNELS.list, async () => listExports(await songDirs()))

  ipcMain.handle(EXPORT_CHANNELS.reveal, async (_e, ref: unknown) => {
    shell.showItemInFolder(await resolveExport(ref, access()))
  })

  // The Mac's share menu: AirDrop to the singer's phone, Messages, Mail, Photos and the
  // rest, at the pointer.
  ipcMain.handle(EXPORT_CHANNELS.share, async (e, ref: unknown) => {
    const file = await resolveExport(ref, access())
    if (process.platform !== 'darwin') return shell.showItemInFolder(file)
    new ShareMenu({ filePaths: [file] }).popup({ window: windowFor(e) })
  })

  // A copy saved anywhere is the singer's; the library keeps showing the original.
  ipcMain.handle(EXPORT_CHANNELS.saveCopy, async (e, ref: unknown) => {
    const file = await resolveExport(ref, access())
    // resolveExport allows only export formats.
    const ext = path.extname(file).slice(1) as ExportFormat
    const target = await showSave(e, {
      title: t('exports.saveCopyTitle'),
      defaultPath: path.join(lastCopyDir ?? app.getPath('downloads'), path.basename(file)),
      filters: [{ name: t(`export.formats.${ext}`), extensions: [ext] }]
    })
    if (!target) return false
    await fs.copyFile(file, target)
    lastCopyDir = path.dirname(target)
    return true
  })

  // The singer asked to delete it, so it goes to the Trash, where they can still get it back.
  ipcMain.handle(EXPORT_CHANNELS.trash, async (_e, ref: unknown) => {
    const file = await resolveExport(ref, access())
    await trashExport({ dir: path.dirname(path.dirname(file)), file: path.basename(file) }, (f) =>
      shell.trashItem(f)
    )
  })
}
