import { app, ipcMain, shell, ShareMenu } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { t } from '@shared/copy'
import { EXPORT_CHANNELS, isExportFormat } from '@shared/exportFormats'
import { showSave, windowFor } from '../files/dialogs'
import { songFolderName } from '../files/fileNames'
import { writeAtomically } from '../files/writeAtomically'
import { exportsFolder } from '../preferences/settings'
import { serveMedia } from '../../mediaProtocol'
import { listExports, resolveExport } from './exportsLibrary'

// The window may write only to a path the singer just picked in the save dialog, once,
// and act only on files it exported or that are in the Exports folder.
const chosen = new Set<string>()
const written = new Set<string>()
// Save a copy… opens where the last copy went.
let lastCopyDir: string | null = null

const failed = (): Error => new Error(t('export.failed'))
const resolve = (raw: unknown): string => resolveExport(raw, exportsFolder(), written)

/** Exports play in the window from rove-media://export/?path=…, and nothing else. */
export function serveExports(): void {
  serveMedia(async (url) => {
    if (url.host !== 'export') throw failed()
    return resolve(url.searchParams.get('path'))
  })
}

export function registerExportIpc(): void {
  ipcMain.handle(EXPORT_CHANNELS.choose, async (e, songName: unknown, format: unknown) => {
    if (typeof songName !== 'string' || !isExportFormat(format)) throw failed()
    const folder = exportsFolder()
    await fs.mkdir(folder, { recursive: true }).catch(() => {})
    const fileName = `${songFolderName(songName) || t('dialogs.untitledSong')}.${format}`
    const filePath = await showSave(e, {
      title: t('export.dialogTitle'),
      defaultPath: path.join(folder, fileName),
      filters: [{ name: t(`export.formats.${format}`), extensions: [format] }]
    })
    if (!filePath) return null
    chosen.add(filePath)
    return filePath
  })

  ipcMain.handle(EXPORT_CHANNELS.write, async (_e, filePath: unknown, bytes: unknown) => {
    if (typeof filePath !== 'string' || !chosen.has(filePath) || !(bytes instanceof Uint8Array)) {
      throw failed()
    }
    chosen.delete(filePath)
    // A failed export never leaves half a file.
    await writeAtomically(filePath, bytes)
    written.add(path.normalize(filePath))
  })

  ipcMain.handle(EXPORT_CHANNELS.list, () => listExports(exportsFolder()))

  ipcMain.handle(EXPORT_CHANNELS.reveal, (_e, filePath: unknown) => {
    shell.showItemInFolder(resolve(filePath))
  })

  // The Mac's share menu: AirDrop to the singer's phone, Messages, Mail, Photos and the
  // rest, at the pointer.
  ipcMain.handle(EXPORT_CHANNELS.share, (e, filePath: unknown) => {
    const file = resolve(filePath)
    if (process.platform !== 'darwin') return shell.showItemInFolder(file)
    new ShareMenu({ filePaths: [file] }).popup({ window: windowFor(e) })
  })

  // A copy saved anywhere is the singer's; the Playlist keeps showing the original.
  ipcMain.handle(EXPORT_CHANNELS.saveCopy, async (e, filePath: unknown) => {
    const file = resolve(filePath)
    const ext = path.extname(file).slice(1)
    const target = await showSave(e, {
      title: t('exports.saveCopyTitle'),
      defaultPath: path.join(lastCopyDir ?? app.getPath('downloads'), path.basename(file)),
      filters: isExportFormat(ext) ? [{ name: t(`export.formats.${ext}`), extensions: [ext] }] : []
    })
    if (!target) return false
    await fs.copyFile(file, target)
    lastCopyDir = path.dirname(target)
    return true
  })

  // The singer asked to delete it, so it goes to the Trash, where they can still get it back.
  ipcMain.handle(EXPORT_CHANNELS.trash, async (_e, filePath: unknown) => {
    await shell.trashItem(resolve(filePath))
  })
}
