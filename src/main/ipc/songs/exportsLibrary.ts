import { promises as fs } from 'node:fs'
import path from 'node:path'
import { ExportItem, isExportFormat } from '@shared/exportFormats'

/** One file Rove exported, as the Playlist remembers it. */
export interface ExportRecord {
  id: string
  path: string
  exportedAt: number
}

// Rove names exports with UUIDs; the id goes into a Spotlight query, so nothing else passes.
const ID = /^[0-9a-f-]{36}$/

const isRecord = (raw: unknown): raw is ExportRecord => {
  const r = raw as Partial<ExportRecord> | null
  return (
    typeof r?.id === 'string' &&
    ID.test(r.id) &&
    typeof r.path === 'string' &&
    path.isAbsolute(r.path) &&
    isExportFormat(formatOf(r.path)) &&
    typeof r.exportedAt === 'number'
  )
}

/** The saved list, keeping only entries that make sense. */
export function parseExportRecords(raw: unknown): ExportRecord[] {
  return Array.isArray(raw) ? raw.filter(isRecord) : []
}

const formatOf = (file: string): string => path.extname(file).slice(1).toLowerCase()

async function sizeOf(file: string): Promise<number | null> {
  try {
    const stat = await fs.stat(file)
    return stat.isFile() ? stat.size : null
  } catch {
    return null
  }
}

/**
 * The Playlist, newest first. A file that's gone from where it was is looked for with
 * `locate`, and `records` comes back with its new place; one that can't be found is
 * listed as missing.
 */
export async function exportItems(
  records: ExportRecord[],
  locate: (id: string) => Promise<string | null>
): Promise<{ items: ExportItem[]; records: ExportRecord[] }> {
  const next: ExportRecord[] = []
  const items: ExportItem[] = []
  for (const record of records) {
    let { path: file } = record
    let size = await sizeOf(file)
    if (size === null) {
      const found = await locate(record.id)
      const foundSize = found && isExportFormat(formatOf(found)) ? await sizeOf(found) : null
      if (found && foundSize !== null) [file, size] = [found, foundSize]
    }
    next.push({ ...record, path: file })
    items.push({
      id: record.id,
      name: path.parse(file).name,
      format: formatOf(file) as ExportItem['format'],
      sizeBytes: size,
      exportedAt: record.exportedAt,
      missing: size === null
    })
  }
  items.sort((a, b) => b.exportedAt - a.exportedAt)
  return { items, records: next }
}
