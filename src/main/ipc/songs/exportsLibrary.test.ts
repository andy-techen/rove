import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  exportFileName,
  listExports,
  picturesInUse,
  resolveExport,
  resolvePicture,
  savePicture,
  trashExport,
  writeExport
} from './exportsLibrary'

let root = ''
const open = new Set<string>()
const access = () => ({ songsRoot: root, isOpen: (dir: string) => open.has(dir) })

async function song(folder: string, name = folder) {
  const dir = path.join(root, folder)
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, 'project.json'), JSON.stringify({ name }))
  return dir
}

const bytes = (text: string) => new TextEncoder().encode(text)
const day = new Date(2026, 10, 28, 20, 30)

describe('exportsLibrary', () => {
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'rove-exports-'))
    open.clear()
  })

  it('names an export after its song and day, never reusing a name', () => {
    expect(exportFileName([], 'Moon River', day, 'mp4')).toBe('Moon River 2026-11-28.mp4')
    expect(exportFileName(['Moon River 2026-11-28.json'], 'Moon River', day, 'mp3')).toBe(
      'Moon River 2026-11-28 2.mp3'
    )
    expect(exportFileName([], 'a/b: c', day, 'wav')).toBe('a-b- c 2026-11-28.wav')
  })

  it('writes the export and its settings into the song folder, and lists them', async () => {
    const dir = await song('Moon River')
    const ref = await writeExport(dir, 'mp4', bytes('video'), { format: 'mp4' }, day)
    expect(ref).toEqual({ dir, file: 'Moon River 2026-11-28.mp4' })
    expect(await readFile(path.join(dir, 'exports', ref.file), 'utf8')).toBe('video')

    const [item] = await listExports([dir])
    expect(item).toMatchObject({
      ...ref,
      songName: 'Moon River',
      format: 'mp4',
      sizeBytes: 5,
      settings: { format: 'mp4' }
    })
  })

  it('lists newest first, skipping other files and songs that have no exports', async () => {
    const a = await song('A')
    const b = await song('B')
    await song('Empty')
    await writeExport(a, 'wav', bytes('1'), null, day)
    await writeFile(path.join(a, 'exports', 'notes.txt'), 'hi')
    await writeExport(b, 'mp3', bytes('2'), null, new Date(2026, 10, 29))
    const items = await listExports([a, b, path.join(root, 'Empty')])
    expect(items.map((i) => i.songName)).toEqual(['B', 'A'])
    expect(items[1].settings).toBeNull()
  })

  it('keeps a picture once, however many videos use it', async () => {
    const dir = await song('A')
    const first = await savePicture(dir, bytes('jpeg'), 'JPG')
    expect(await savePicture(dir, bytes('jpeg'), 'jpg')).toBe(first)
    expect(first).toMatch(/^pictures\/[0-9a-f]+\.jpg$/)
    expect(await readdir(path.join(dir, 'exports', 'pictures'))).toHaveLength(1)
    await expect(savePicture(dir, bytes('x'), 'exe')).rejects.toThrow()
  })

  it('finds the pictures sidecars still use', () => {
    const sidecar = { video: { background: { kind: 'picture', file: 'pictures/ab.png' } } }
    expect(picturesInUse([sidecar, null, { text: 'pictures/ab.png and more' }])).toEqual(
      new Set(['pictures/ab.png'])
    )
  })

  it('trashes an export with its sidecar, and its picture once no export uses it', async () => {
    const dir = await song('A')
    const picture = await savePicture(dir, bytes('png'), 'png')
    const settings = { video: { background: { kind: 'picture', file: picture } } }
    const first = await writeExport(dir, 'mp4', bytes('1'), settings, day)
    const second = await writeExport(dir, 'mp4', bytes('2'), settings, day)
    const trashed: string[] = []
    const trash = async (file: string) => {
      trashed.push(path.relative(path.join(dir, 'exports'), file))
      await rm(file)
    }
    await trashExport(first, trash)
    expect(trashed).toEqual(['A 2026-11-28.mp4', 'A 2026-11-28.json'])
    await trashExport(second, trash)
    expect(trashed.slice(2)).toEqual(['A 2026-11-28 2.mp4', 'A 2026-11-28 2.json', picture])
  })

  describe('resolving what the window asks for', () => {
    it('serves exports of Songbook songs and of open songs elsewhere', async () => {
      const dir = await song('A')
      expect(await resolveExport({ dir, file: 'A.mp4' }, access())).toBe(
        path.join(dir, 'exports', 'A.mp4')
      )
      const elsewhere = path.join(root, 'nested', 'B')
      await expect(resolveExport({ dir: elsewhere, file: 'B.mp4' }, access())).rejects.toThrow()
      open.add(elsewhere)
      expect(await resolveExport({ dir: elsewhere, file: 'B.mp4' }, access())).toBe(
        path.join(elsewhere, 'exports', 'B.mp4')
      )
    })

    it.each([
      ['a path outside', { file: '../project.json' }],
      ['a subfolder', { file: 'pictures/x.mp4' }],
      ['another kind of file', { file: 'A.json' }],
      ['a hidden file', { file: '.mp4' }],
      ['not a song', { dir: '/etc', file: 'A.mp4' }],
      ['nonsense', null]
    ])('refuses %s', async (_name, ask) => {
      const dir = await song('A')
      const ref = ask && { dir, ...ask }
      await expect(resolveExport(ref, access())).rejects.toThrow()
    })

    it('serves only pictures inside exports/pictures', async () => {
      const dir = await song('A')
      expect(await resolvePicture(dir, 'pictures/ab12.png', access())).toBe(
        path.join(dir, 'exports', 'pictures', 'ab12.png')
      )
      await expect(resolvePicture(dir, 'pictures/../../project.json', access())).rejects.toThrow()
      await expect(resolvePicture(dir, 'ab12.png', access())).rejects.toThrow()
    })
  })
})
