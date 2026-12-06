import { describe, expect, it } from 'vitest'
import { deleteClip, trimClipEnd, trimClipStart, withRecordedClip } from './clips'
import { withBackup, withBackupSpan, withBackupsInStep } from './backups'
import { createProject, withNewTrack, withoutTracks } from './tracks'
import type { Clip, Project } from './types'

const take = (file: string, start: number, duration: number): Omit<Clip, 'id'> => ({
  file,
  start,
  offset: 0,
  duration
})
const sound = (project: Project, trackId: string): [string, number, number, number][] =>
  project.tracks
    .find((t) => t.id === trackId)!
    .clips.map((c) => [c.file, c.start, c.offset, c.duration])

/** A lead with one 10 s take from 0 s, and a backup made from it. */
function withOne() {
  const base = createProject('Song', 48000)
  const lead = base.tracks[0].id
  const sung = withRecordedClip(base, lead, take('a.wav', 0, 10))
  const { project, track } = withBackup(sung, lead, 'same', 'Backup')
  return { project, lead, backup: track.id }
}
// Every edit runs through the step that keeps backups following their lead.
const edit = (before: Project, change: (p: Project) => Project): Project =>
  withBackupsInStep(before, change(before))

describe('made backups', () => {
  it('plays what its lane plays, from the lane just under it', () => {
    const { project, lead, backup } = withOne()
    expect(sound(project, backup)).toEqual(sound(project, lead))
    expect(project.tracks.map((t) => t.id)).toEqual([lead, backup])
  })

  it('follows a new take on its lane', () => {
    const { project, backup, lead } = withOne()
    const after = edit(project, (p) => withRecordedClip(p, lead, take('b.wav', 12, 3)))
    expect(sound(after, backup)).toEqual(sound(after, lead))
  })

  it('keeps a stretch out once its clip there is deleted, even after a retake', () => {
    const { project, lead, backup } = withOne()
    const cut = edit(project, (p) => withRecordedClip(p, lead, take('b.wav', 4, 2)))
    const middle = cut.tracks[1].clips.find((c) => c.file === 'b.wav')!
    const without = edit(cut, (p) => deleteClip(p, backup, middle.id))
    const retaken = edit(without, (p) => withRecordedClip(p, lead, take('c.wav', 4, 2)))
    expect(sound(retaken, backup).map(([file]) => file)).toEqual(['a.wav', 'a.wav'])
  })

  it('takes out what a trim hides, and brings it back when trimmed out again', () => {
    const { project, backup } = withOne()
    const id = () => project.tracks[1].clips[0].id
    const shorter = edit(project, (p) => trimClipEnd(p, backup, id(), 6, 10))
    expect(sound(shorter, backup)).toEqual([['a.wav', 0, 0, 6]])
    const later = edit(shorter, (p) => trimClipStart(p, backup, p.tracks[1].clips[0].id, 2))
    const back = edit(later, (p) => trimClipEnd(p, backup, p.tracks[1].clips[0].id, 10, 10))
    expect(sound(back, backup)).toEqual([['a.wav', 2, 2, 8]])
  })

  it('turns a stretch off and on again', () => {
    const { project, backup } = withOne()
    const off = withBackupSpan(project, backup, { start: 2, end: 4 }, false)
    expect(sound(off, backup)).toEqual([
      ['a.wav', 0, 0, 2],
      ['a.wav', 4, 4, 6]
    ])
    expect(sound(withBackupSpan(off, backup, { start: 1, end: 5 }, true), backup)).toEqual([
      ['a.wav', 0, 0, 10]
    ])
  })

  it('goes with its lane when the lane is removed', () => {
    const { project, lead } = withOne()
    const { project: more, track: other } = withNewTrack(project, 'vocal')
    expect(withoutTracks(more, [lead]).tracks.map((t) => t.id)).toEqual([other.id])
  })

  it('sits on the other side from the last one', () => {
    const { project, lead } = withOne()
    const second = withBackup(project, lead, 'same', 'Backup').project
    const [, a, b] = second.tracks
    expect(Math.sign(a.pan)).toBe(-Math.sign(b.pan))
  })
})
