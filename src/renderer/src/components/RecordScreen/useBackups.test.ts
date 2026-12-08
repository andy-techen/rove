import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { createProject, withRecordedClip, type Project } from '../../state/song/project'
import type { Song } from '../../state/song/useSong'
import type { SongSelection } from './useSongSelection'
import { useBackups } from './useBackups'

function sung(): Project {
  const base = createProject('Song', 24000)
  const take = { file: 'a.wav', start: 0, offset: 0, duration: 6 }
  return withRecordedClip(base, base.tracks[0].id, take)
}

/** Picks `choice` for the song's lead while Rove takes until `finish` to sing it. */
function picking(choice: 'above' | 'same') {
  let finish = (): void => {}
  const prepare = vi.fn(() => new Promise<void>((done) => (finish = done)))
  const data = sung()
  const song = { song: { data }, audio: {}, edit: vi.fn() } as unknown as Song
  const selection = {
    selectedTrackId: data.tracks[0].id,
    selectOnlyTrack: vi.fn()
  } as unknown as SongSelection
  const hook = renderHook(() =>
    useBackups({ song, canEdit: true, selection, songKey: null, prepare })
  )
  act(() => hook.result.current.add())
  act(() => hook.result.current.pick(choice))
  return { ...hook, song, selection, finish: () => act(async () => finish()) }
}

describe('adding a backup Rove sings', () => {
  it('adds the lane only once Rove has sung it', async () => {
    const { result, song, finish } = picking('same')
    expect(result.current.making).toBe('same')
    expect(song.edit).not.toHaveBeenCalled()
    await finish()
    const added = vi.mocked(song.edit).mock.calls[0][0].tracks.at(-1)
    expect(added?.made?.voice).toBe('same')
    expect(result.current.picking).toBeNull()
  })

  it('adds a lane to sing on under a harmony guide, ready to record', async () => {
    const { song, finish, selection } = picking('above')
    await finish()
    const [guide, lane] = vi.mocked(song.edit).mock.calls[0][0].tracks.slice(-2)
    expect(guide.made?.voice).toBe('above')
    expect([lane.made, lane.part, lane.clips]).toEqual([undefined, 'harmony', []])
    expect(selection.selectOnlyTrack).toHaveBeenCalledWith(lane.id)
  })

  it('adds nothing when the picker is closed while Rove sings', async () => {
    const { result, song, finish } = picking('same')
    act(() => result.current.close())
    await finish()
    expect(song.edit).not.toHaveBeenCalled()
  })
})
