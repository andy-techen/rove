import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { USER_DATA_FILES, clearUserDataFiles } from './userData'

let userData = ''
vi.mock('electron', () => ({ app: { getPath: () => userData } }))

const SONG = 'My Song'

/** userData as a singer's Mac might have it, with a song folder someone put inside it. */
async function fillUserData() {
  userData = await mkdtemp(path.join(tmpdir(), 'rove-userdata-'))
  for (const { name } of Object.values(USER_DATA_FILES)) {
    await writeFile(path.join(userData, name), '{}')
  }
  await mkdir(path.join(userData, SONG, 'audio'), { recursive: true })
  await writeFile(path.join(userData, SONG, 'audio', 'take-1.wav'), '')
}

const left = async () => (await readdir(userData)).sort()

describe('clearUserDataFiles', () => {
  beforeEach(fillUserData)

  it('clears only what Rove can rebuild for the cache', async () => {
    await clearUserDataFiles('cache')
    expect(await left()).not.toContain(USER_DATA_FILES.voice.name)
    expect(await left()).toContain(USER_DATA_FILES.keymap.name)
  })

  it('keeps the license, the folder settings, the exports and any songs when clearing all', async () => {
    await clearUserDataFiles('all')
    expect(await left()).toEqual(
      [
        USER_DATA_FILES.license.name,
        USER_DATA_FILES.settings.name,
        USER_DATA_FILES.exports.name,
        SONG
      ].sort()
    )
    expect(await readdir(path.join(userData, SONG, 'audio'))).toEqual(['take-1.wav'])
  })

  it('carries on when a file was never written', async () => {
    userData = await mkdtemp(path.join(tmpdir(), 'rove-userdata-'))
    await expect(clearUserDataFiles('all')).resolves.toBeUndefined()
  })
})
