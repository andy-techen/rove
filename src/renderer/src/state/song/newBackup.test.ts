import { describe, expect, it } from 'vitest'
import { bufferOf, join, silence, voice } from '../../test/signals'
import { createProject, withBackup, withRecordedClip } from './project'
import { t } from '@shared/copy'
import { backupLeadFor, withNewBackup } from './newBackup'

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

describe('withNewBackup', () => {
  it('sings every line the lead does, each a clip of its own to keep or delete', () => {
    const base = createProject('Song', RATE)
    const lead = base.tracks[0].id
    const take = { file: 'a.wav', start: 0, offset: 0, duration: 6 }
    const sung1 = withRecordedClip(base, lead, take)
    const { track } = withNewBackup(sung1, lead, 'same', { 'a.wav': sung })
    const [first, second] = track.clips.map((c) => [c.start, c.start + c.duration])
    expect(track.clips).toHaveLength(2)
    expect(first[0]).toBe(0)
    expect(first[1]).toBeGreaterThan(2.5)
    expect(second[0]).toBeGreaterThan(first[1])
    expect(second[0]).toBeLessThan(3.5)
    expect(second[1]).toBe(6)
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
    const first = withNewBackup(base, lead, 'above', {})
    const second = withNewBackup(first.project, lead, 'below', {})
    const double = withNewBackup(second.project, lead, 'same', {})
    const harmony = t('backup.names.harmony')
    expect([first.track.made?.voice, first.track.name]).toEqual(['above', harmony])
    expect([second.track.made?.voice, second.track.name]).toEqual([
      'below',
      t('backup.trackName', { kind: harmony, number: 2 })
    ])
    expect(double.track.name).toBe(t('backup.names.same'))
  })
})
