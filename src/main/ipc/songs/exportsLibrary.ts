import { promises as fs } from 'node:fs'
import path from 'node:path'
import { t } from '@shared/copy'
import { ExportItem, isExportFormat } from '@shared/exportFormats'

const formatOf = (file: string): string => path.extname(file).slice(1).toLowerCase()

/** Every export directly inside `folder`, newest first; empty if it doesn't exist yet. */
export async function listExports(folder: string): Promise<ExportItem[]> {
  let names: string[]
  try {
    names = await fs.readdir(folder)
  } catch {
    return []
  }
  const items: ExportItem[] = []
  for (const file of names) {
    const format = formatOf(file)
    if (file.startsWith('.') || !isExportFormat(format)) continue
    try {
      const full = path.join(folder, file)
      const stat = await fs.stat(full)
      if (!stat.isFile()) continue
      items.push({
        path: full,
        name: path.parse(file).name,
        format,
        sizeBytes: stat.size,
        modifiedAt: stat.mtimeMs
      })
    } catch {
      // Gone since the folder was read.
    }
  }
  return items.sort((a, b) => b.modifiedAt - a.modifiedAt)
}

/**
 * The export file the window may act on: one this run wrote, or one directly inside the
 * Exports folder. Anything else is refused.
 */
export function resolveExport(raw: unknown, folder: string, written: Set<string>): string {
  if (typeof raw !== 'string' || !path.isAbsolute(raw)) throw new Error(t('exports.actionFailed'))
  const file = path.normalize(raw)
  if (written.has(file)) return file
  const name = path.basename(file)
  if (path.dirname(file) !== path.normalize(folder) || name.startsWith('.')) {
    throw new Error(t('exports.actionFailed'))
  }
  if (!isExportFormat(formatOf(name))) throw new Error(t('exports.actionFailed'))
  return file
}
