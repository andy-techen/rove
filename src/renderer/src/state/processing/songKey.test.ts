import { describe, expect, it } from 'vitest'
import { createProject } from '../song/project'
import { songPitchOf } from './songKey'

describe('songPitchOf', () => {
  it('uses the key the song was saved with', async () => {
    const song = { ...createProject('Song', 48000), key: { tonic: 9, mode: 'minor' } as const }
    expect((await songPitchOf(song, {})).key).toEqual({ tonic: 9, mode: 'minor' })
  })

  it('has no key without music, so tuning uses any note at concert pitch', async () => {
    expect(await songPitchOf(createProject('Song', 48000), {})).toEqual({ key: null, reference: 0 })
  })
})
