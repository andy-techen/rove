import { mkdir, mkdtemp, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { listExports, resolveExport } from './exportsLibrary'

let folder = ''

async function file(name: string, text = 'x', atSec = 0) {
  const full = path.join(folder, name)
  await writeFile(full, text)
  if (atSec) await utimes(full, atSec, atSec)
  return full
}

describe('exportsLibrary', () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'rove-exports-'))
  })

  it('lists the exports in the folder, newest first, skipping anything else', async () => {
    await file('Moon River.mp3', 'audio', 1000)
    await file('Moon River.mp4', 'video', 2000)
    await file('notes.txt')
    await file('.hidden.wav')
    await mkdir(path.join(folder, 'Old.wav'))
    const items = await listExports(folder)
    expect(items.map((i) => [i.name, i.format, i.sizeBytes])).toEqual([
      ['Moon River', 'mp4', 5],
      ['Moon River', 'mp3', 5]
    ])
  })

  it('is empty before the folder exists', async () => {
    expect(await listExports(path.join(folder, 'missing'))).toEqual([])
  })

  it('reaches exports in the folder and ones just written elsewhere, nothing else', async () => {
    const inside = await file('Song.wav')
    const elsewhere = '/Users/sam/Desktop/Song.mp4'
    expect(resolveExport(inside, folder, new Set())).toBe(inside)
    expect(resolveExport(elsewhere, folder, new Set([elsewhere]))).toBe(elsewhere)
    for (const raw of [
      elsewhere,
      path.join(folder, 'notes.txt'),
      path.join(folder, 'sub', 'Song.wav'),
      path.join(folder, '..', 'Song.wav'),
      'Song.wav',
      42
    ]) {
      expect(() => resolveExport(raw, folder, new Set())).toThrow()
    }
  })
})
