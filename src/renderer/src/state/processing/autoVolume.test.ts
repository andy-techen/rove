import { describe, expect, it } from 'vitest'
import { dbToGain } from '../../audio/dsp/units'
import { HARMONY_UNDER_LEAD_DB, VOICE_OVER_MUSIC_DB } from '../../audio/mix/constants'
import { bufferOf, tone } from '../../test/signals'
import {
  Project,
  createProject,
  withNewTrack,
  withRecordedClip,
  withTrackChanges
} from '../song/project'
import { autoVolume } from './autoVolume'

const RATE = 12000
const audio = {
  'sung.wav': bufferOf(tone(500, 1, 0.1, RATE), RATE),
  'music.wav': bufferOf(tone(500, 1, 0.1, RATE), RATE)
}
const plain = { levelDb: 0, peakDb: -30 }
const take = (file: string) => ({ file, start: 2, offset: 0, duration: 1 })

// The same pitch for voice and music, so loudness weighting treats them alike.
/** A lead sung over music, both as loud as each other, the lead's fader well down. */
function overMusic(): Project {
  const { project, track } = withNewTrack(createProject('Song', RATE), 'backing')
  const lead = project.tracks[0].id
  const p = withRecordedClip(project, lead, take('sung.wav'))
  const withMusic = withRecordedClip(p, track.id, take('music.wav'))
  return withTrackChanges(withTrackChanges(withMusic, track.id, { volume: 1 }), lead, {
    volume: 0.5
  })
}

/** A harmony sung as loud as the lead, whose polish made it 6 dB louder. */
function overLead(): Project {
  const { project, track } = withNewTrack(createProject('Song', RATE), 'vocal', { part: 'harmony' })
  const lead = project.tracks[0].id
  const amounts = {
    cleanup: 0.2,
    clarity: 0.7,
    warmth: 0.3,
    smoothness: 0.6,
    space: 0.3,
    deEss: 0.5
  }
  const polishSuggestion = { amounts, reasons: [], heard: '', version: 1, levelDb: 6 }
  const p = withRecordedClip(
    withRecordedClip(project, lead, take('music.wav')),
    track.id,
    take('sung.wav')
  )
  return { ...p, tracks: p.tracks.map((t) => (t.id === lead ? { ...t, polishSuggestion } : t)) }
}

describe('autoVolume', () => {
  it('sets a lead to sit on top of the music under it', () => {
    const p = overMusic()
    expect(autoVolume(p, p.tracks[0].id, audio, plain)).toBeCloseTo(
      dbToGain(VOICE_OVER_MUSIC_DB),
      1
    )
  })

  it('sets a harmony just under the lead, as the lead sounds after its polish', () => {
    const p = overLead()
    const volume = autoVolume(p, p.tracks[1].id, audio, plain)
    expect(volume).toBeCloseTo(dbToGain(6 - HARMONY_UNDER_LEAD_DB), 1)
  })

  it('sets a voice whose volume the singer moved, since they asked', () => {
    const p = overMusic()
    const moved = withTrackChanges(p, p.tracks[0].id, { volume: 0.02 })
    expect(autoVolume(moved, p.tracks[0].id, audio, plain)).toBeCloseTo(
      dbToGain(VOICE_OVER_MUSIC_DB),
      1
    )
  })

  it('leaves the volume when nothing plays under the voice', () => {
    const p = createProject('Song', RATE)
    const solo = withRecordedClip(p, p.tracks[0].id, take('sung.wav'))
    expect(autoVolume(solo, p.tracks[0].id, audio, plain)).toBeNull()
  })
})
