import { app, ipcMain, shell, ShareMenu } from 'electron'
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { t } from '@shared/copy'
import { EXPORT_CHANNELS, ExportItem, isExportFormat } from '@shared/exportFormats'
import { showOpen, showSave, windowFor } from '../files/dialogs'
import { songFolderName } from '../files/fileNames'
import { jsonStore } from '../files/jsonStore'
import { USER_DATA_FILES } from '../files/userData'
import { writeAtomically } from '../files/writeAtomically'
import { exportsFolder } from '../preferences/settings'
import { serveMedia } from '../../mediaProtocol'
import { ExportRecord, exportItems, parseExportRecords } from './exportsLibrary'
import { findTagged, tagExport } from './exportTag'

const store = jsonStore(USER_DATA_FILES.exports.name, parseExportRecords, [])
let records: ExportRecord[] | null = null
const loaded = async (): Promise<ExportRecord[]> => (records ??= await store.load())
async function keep(next: ExportRecord[]): Promise<void> {
  records = next
  await store.save(next)
}

// The window may write only to a path the singer just picked in the save dialog, once,
// and act only on exports by their id in the Playlist's list.
const chosen = new Set<string>()
// Save a copy… opens where the last copy went.
let lastCopyDir: string | null = null

const failed = (): Error => new Error(t('export.failed'))
const notFound = (): Error => new Error(t('exports.actionFailed'))

async function recordOf(id: unknown): Promise<ExportRecord> {
  const record = (await loaded()).find((r) => r.id === id)
  if (!record) throw notFound()
  return record
}

/** The export's file as it is now, or a refusal. */
async function fileOf(id: unknown): Promise<string> {
  const { path: file } = await recordOf(id)
  await fs.access(file).catch(() => {
    throw notFound()
  })
  return file
}

async function listAll(): Promise<ExportItem[]> {
  const { items, records: next } = await exportItems(await loaded(), findTagged)
  if (next.some((r, i) => r.path !== records?.[i]?.path)) await keep(next)
  return items
}

/** Exports play in the window from rove-media://export/?id=…, and nothing else. */
export function serveExports(): void {
  serveMedia(async (url) => {
    if (url.host !== 'export') throw failed()
    return fileOf(url.searchParams.get('id'))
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
    const id = randomUUID()
    await tagExport(filePath, id)
    // Saving over an earlier export replaces it on the Playlist.
    const others = (await loaded()).filter((r) => r.path !== filePath)
    await keep([...others, { id, path: filePath, exportedAt: Date.now() }])
    return id
  })

  ipcMain.handle(EXPORT_CHANNELS.list, () => listAll())

  ipcMain.handle(EXPORT_CHANNELS.reveal, async (_e, id: unknown) => {
    shell.showItemInFolder(await fileOf(id))
  })

  // The Mac's share menu: AirDrop to the singer's phone, Messages, Mail, Photos and the
  // rest, at the pointer.
  ipcMain.handle(EXPORT_CHANNELS.share, async (e, id: unknown) => {
    const file = await fileOf(id)
    if (process.platform !== 'darwin') return shell.showItemInFolder(file)
    new ShareMenu({ filePaths: [file] }).popup({ window: windowFor(e) })
  })

  // A copy saved anywhere is the singer's; the Playlist keeps showing the original.
  ipcMain.handle(EXPORT_CHANNELS.saveCopy, async (e, id: unknown) => {
    const file = await fileOf(id)
    const ext = path.extname(file).slice(1).toLowerCase()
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
  ipcMain.handle(EXPORT_CHANNELS.trash, async (_e, id: unknown) => {
    await shell.trashItem(await fileOf(id))
    await keep((await loaded()).filter((r) => r.id !== id))
  })

  // The singer points at where a missing export went; it's tagged so it's followed from now on.
  ipcMain.handle(EXPORT_CHANNELS.find, async (e, id: unknown) => {
    const record = await recordOf(id)
    const ext = path.extname(record.path).slice(1).toLowerCase()
    const found = await showOpen(e, {
      title: t('exports.findTitle'),
      defaultPath: path.dirname(record.path),
      filters: isExportFormat(ext) ? [{ name: t(`export.formats.${ext}`), extensions: [ext] }] : [],
      properties: ['openFile']
    })
    if (!found) return false
    await tagExport(found, record.id)
    await keep((await loaded()).map((r) => (r.id === record.id ? { ...r, path: found } : r)))
    return true
  })

  ipcMain.handle(EXPORT_CHANNELS.forget, async (_e, id: unknown) => {
    await keep((await loaded()).filter((r) => r.id !== id))
  })
}
