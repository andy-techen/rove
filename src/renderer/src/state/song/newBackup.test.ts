import { describe, expect, it } from 'vitest'
import { createProject, withBackup, withRecordedClip } from './project'
import { t } from '@shared/copy'
import { backupLeadFor, withNewBackup } from './newBackup'

const RATE = 24000

function song() {
  const base = createProject('Song', RATE)
  const lead = base.tracks[0].id
  const take = { file: 'a.wav', start: 0, offset: 0, duration: 6 }
  return withBackup(withRecordedClip(base, lead, take), lead, 'same', 'Backup')
}

describe('withNewBackup', () => {
  it('sings everywhere the lead does, for the singer to trim', () => {
    const base = createProject('Song', RATE)
    const lead = base.tracks[0].id
    const take = { file: 'a.wav', start: 0, offset: 0, duration: 6 }
    const { track } = withNewBackup(withRecordedClip(base, lead, take), lead, 'same')
    expect(track.clips.map((c) => [c.start, c.start + c.duration])).toEqual([[0, 6]])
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
    const first = withNewBackup(base, lead, 'above')
    const second = withNewBackup(first.project, lead, 'below')
    const double = withNewBackup(second.project, lead, 'same')
    const harmony = t('backup.names.harmony')
    expect([first.track.made?.voice, first.track.name]).toEqual(['above', harmony])
    expect([second.track.made?.voice, second.track.name]).toEqual([
      'below',
      t('backup.trackName', { kind: harmony, number: 2 })
    ])
    expect(double.track.name).toBe(t('backup.names.same'))
  })
})
