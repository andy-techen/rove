import { describe, expect, it } from 'vitest'
import { bufferOf, join, silence, voice } from '../../test/signals'
import { createProject, withBackup, withBackupSpan, withRecordedClip } from './project'
import { backupLeadFor, backupLines, suggestedOff } from './backupLines'

const RATE = 24000
// Two sung lines with a pause between: 0.5–2.5 s and 3.5–5.5 s.
const sung = bufferOf(
  join(
    silence(0.5, RATE),
    voice(440, 2, RATE),
    silence(1, RATE),
    voice(440, 2, RATE),
    silence(0.5, RATE)
  ),
  RATE
)

function song() {
  const base = createProject('Song', RATE)
  const lead = base.tracks[0].id
  const take = { file: 'a.wav', start: 0, offset: 0, duration: 6 }
  return withBackup(withRecordedClip(base, lead, take), lead, 'same', 'Backup')
}

describe('backupLines', () => {
  it('shows each line the lead sings, cut in the pauses, on where the backup plays', () => {
    const { project, track } = song()
    const off = withBackupSpan(project, track.id, { start: 3, end: 6 }, false)
    const lines = backupLines(off, off.tracks[1], { 'a.wav': sung })
    expect(lines.map((l) => [l.start, l.end, l.on])).toEqual([
      [0, expect.closeTo(3, 1), true],
      [expect.closeTo(3, 1), 6, false]
    ])
  })
})

describe('suggestedOff', () => {
  const lines = [0, 4, 8, 12].map((start) => ({ start, end: start + 4 }))
  const lyric = (time: number, text: string) => ({ time, text })

  it('builds: the backup joins lines the song comes back to, not their first time', () => {
    const lyrics = {
      title: 'Song',
      offsetSec: 0,
      lines: [lyric(1, 'Verse'), lyric(5, 'Hook!'), lyric(9, 'Other'), lyric(13, 'hook')]
    }
    expect(suggestedOff(lines, lyrics)).toEqual([{ start: 0, end: 12 }])
  })

  it('leaves the first half to the lead alone without synced lyrics', () => {
    expect(suggestedOff(lines, null)).toEqual([{ start: 0, end: 8 }])
  })
})

describe('backupLeadFor', () => {
  it('backs up the lead of a selected backup, else the first lead with singing', () => {
    const { project, track } = song()
    const lead = project.tracks[0]
    expect(backupLeadFor(project, track.id)?.id).toBe(lead.id)
    expect(backupLeadFor(project, null)?.id).toBe(lead.id)
    expect(backupLeadFor(createProject('Empty', RATE), null)).toBeNull()
  })
})
