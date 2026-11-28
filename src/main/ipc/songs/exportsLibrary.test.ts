import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { ExportRecord, exportItems, parseExportRecords } from './exportsLibrary'

let folder = ''
const ids = ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222']

async function file(name: string, text = 'audio') {
  const full = path.join(folder, name)
  await writeFile(full, text)
  return full
}

const record = (id: string, file: string, exportedAt = 0): ExportRecord => ({
  id,
  path: file,
  exportedAt
})
const nowhere = async () => null

describe('exportsLibrary', () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'rove-exports-'))
  })

  it('lists what Rove exported, newest first, named as the files are now', async () => {
    const older = record(ids[0], await file('Moon River.mp3'), 1)
    const newer = record(ids[1], await file('Moon River.mp4', 'video'), 2)
    const { items } = await exportItems([older, newer], nowhere)
    expect(items.map((i) => [i.name, i.format, i.sizeBytes, i.missing])).toEqual([
      ['Moon River', 'mp4', 5, false],
      ['Moon River', 'mp3', 5, false]
    ])
  })

  it('follows a moved export to its new place and remembers it', async () => {
    const moved = await file('Renamed.wav')
    const { items, records } = await exportItems(
      [record(ids[0], path.join(folder, 'Song.wav'))],
      async (id) => (id === ids[0] ? moved : null)
    )
    expect(items[0]).toMatchObject({ name: 'Renamed', missing: false })
    expect(records[0].path).toBe(moved)
  })

  it('marks an export it can’t find as missing, keeping it listed', async () => {
    const gone = record(ids[0], path.join(folder, 'Gone.mp3'))
    const { items, records } = await exportItems([gone], nowhere)
    expect(items[0]).toMatchObject({ name: 'Gone', sizeBytes: null, missing: true })
    expect(records).toEqual([gone])
  })

  it('keeps only sensible saved entries', () => {
    const good = record(ids[0], '/Users/sam/Moon.mp3', 5)
    const bad = [
      { ...good, id: 'not-a-uuid" || true' },
      { ...good, path: 'Moon.mp3' },
      { ...good, path: '/Users/sam/notes.txt' },
      { ...good, exportedAt: 'today' }
    ]
    expect(parseExportRecords([good, ...bad])).toEqual([good])
    expect(parseExportRecords('nonsense')).toEqual([])
  })
})
