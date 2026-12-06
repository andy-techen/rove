import { describe, expect, it } from 'vitest'
import { withTrackAudio } from './clips'
import { parseProject } from './parse'
import { createProject } from './tracks'

describe('parseProject', () => {
  it('round-trips a saved project', () => {
    const p = withTrackAudio(createProject('Song', 48000), 'x', 'a.wav', 1)
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })

  it('keeps the takes it can read and drops the rest', () => {
    const p = createProject('Song', 48000)
    const take = { file: 'take-001.wav', start: 1, offset: 0, duration: 4 }
    const saved = { ...p, tracks: [{ ...p.tracks[0], takes: [take, { file: 3 }] }] }
    expect(parseProject(JSON.parse(JSON.stringify(saved))).tracks[0].takes).toEqual([take])
  })

  it('plays a level no louder than Best take could have set', () => {
    const p = createProject('Song', 48000)
    const clip = { id: 'c', file: 'a.wav', start: 0, offset: 0, duration: 1, gain: 40 }
    const loud = { ...p, tracks: [{ ...p.tracks[0], clips: [clip] }] }
    expect(parseProject(JSON.parse(JSON.stringify(loud))).tracks[0].clips[0].gain).toBeUndefined()
  })

  it.each([
    ['a lead that is not there', { of: 'gone', voice: 'same', variant: 0 }],
    ['a voice Rove does not know', { of: 'lead', voice: 'choir', variant: 0 }],
    ['an unreadable stretch', { of: 'lead', voice: 'same', variant: 0, off: [{ start: 'x' }] }]
  ])('keeps a backup with %s as an ordinary lane', (_, made) => {
    const p = createProject('Song', 48000)
    const lead = { ...p.tracks[0], id: 'lead' }
    const saved = { ...p, tracks: [lead, { ...lead, id: 'b', made }] }
    expect(parseProject(JSON.parse(JSON.stringify(saved))).tracks[1].made).toBeUndefined()
  })

  it.each([null, {}, { version: 3, name: 'x', tracks: [] }, { version: 2, name: 'x' }])(
    'rejects %j',
    (data) => {
      expect(() => parseProject(data)).toThrow(/isn't a Rove project/)
    }
  )
})
