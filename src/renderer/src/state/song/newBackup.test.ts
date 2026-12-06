import { describe, expect, it } from 'vitest'
import { bufferOf, join, silence, voice } from '../../test/signals'
import { createProject, withBackup, withRecordedClip } from './project'
import { t } from '@shared/copy'
import { backupLeadFor, suggestedOff, withSuggestedBackup } from './newBackup'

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

describe('withSuggestedBackup', () => {
  it('lets the lead sing its first line alone, cut in the pause', () => {
    const base = createProject('Song', RATE)
    const lead = base.tracks[0].id
    const take = { file: 'a.wav', start: 0, offset: 0, duration: 6 }
    const sung1 = withRecordedClip(base, lead, take)
    const { track } = withSuggestedBackup(sung1, lead, 'same', { 'a.wav': sung }, null)
    expect(track.clips.map((c) => [c.start, c.start + c.duration])).toEqual([
      [expect.closeTo(3, 1), 6]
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

describe('naming backups', () => {
  it('calls a harmony above or below just Harmony, numbered from the second', () => {
    const base = createProject('Song', RATE)
    const lead = base.tracks[0].id
    const first = withSuggestedBackup(base, lead, 'above', {}, null)
    const second = withSuggestedBackup(first.project, lead, 'below', {}, null)
    const double = withSuggestedBackup(second.project, lead, 'same', {}, null)
    const harmony = t('backup.names.harmony')
    expect([first.track.made?.voice, first.track.name]).toEqual(['above', harmony])
    expect([second.track.made?.voice, second.track.name]).toEqual([
      'below',
      t('backup.trackName', { kind: harmony, number: 2 })
    ])
    expect(double.track.name).toBe(t('backup.names.same'))
  })
})
