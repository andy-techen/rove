import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { folderSize } from './folderSize'

describe('folderSize', () => {
  it('adds up the files in every subfolder without following links', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'rove-size-'))
    await mkdir(path.join(root, 'Song', 'audio'), { recursive: true })
    await writeFile(path.join(root, 'Song', 'project.json'), 'x'.repeat(10))
    await writeFile(path.join(root, 'Song', 'audio', 'take-1.wav'), 'x'.repeat(90))
    await symlink(path.join(root, 'Song'), path.join(root, 'Shortcut'))
    expect(await folderSize(root)).toBe(100)
  })

  it('counts a missing folder as empty', async () => {
    expect(await folderSize(path.join(tmpdir(), 'rove-size-missing', 'nowhere'))).toBe(0)
  })
})
