import { dbToGain } from '../../audio/dsp/units'
import { musicUnder } from '../../audio/engine/lineUp'
import { concatSamples } from '../../audio/encode/wav'
import { PolishedLevel, balancedVoiceVolume } from '../../audio/mix/balance'
import { ANALYSIS_SEC, HARMONY_UNDER_LEAD_DB, VOICE_OVER_MUSIC_DB } from '../../audio/mix/constants'
import { polishedLevel } from '../../audio/mix/polishedLevel'
import { SuggestedAmounts } from '../../audio/polish/autoPolish'
import { defaultPolish } from '../../audio/polish/polish'
import { Project, Track, polishOf } from '../song/project'

/**
 * The volume that sets a vocal track where it belongs after auto polish: a lead on top
 * of the music, a harmony just under the lead. The singer asked, so it sets the fader
 * wherever they left it, as it does the knobs. Null when nothing plays under it or it
 * already sits about right.
 */
export function autoVolume(
  project: Project,
  trackId: string,
  audio: Record<string, AudioBuffer>,
  polished: PolishedLevel
): number | null {
  const track = project.tracks.find((t) => t.id === trackId)
  if (!track) return null
  const harmony = track.part === 'harmony'
  const under = project.tracks.filter(
    (t) => !t.muted && (harmony ? t.role === 'vocal' && t.part !== 'harmony' : t.role === 'backing')
  )
  if (under.length === 0) return null
  const heard = heardAgainst(track, under, audio, harmony)
  if (!heard) return null
  return balancedVoiceVolume(heard.voice, heard.against, heard.sampleRate, {
    polished,
    overDb: harmony ? -HARMONY_UNDER_LEAD_DB : VOICE_OVER_MUSIC_DB,
    volume: track.volume
  })
}

/**
 * The track's takes, joined, and what sounds under each one as the singer hears it:
 * through its fader, and a lead through the change its own auto polish made.
 */
function heardAgainst(
  track: Track,
  under: Track[],
  audio: Record<string, AudioBuffer>,
  harmony: boolean
): { voice: Float32Array; against: Float32Array; sampleRate: number } | null {
  const takes = track.clips.flatMap((c) =>
    audio[c.file] ? [{ clip: c, buffer: audio[c.file] }] : []
  )
  if (takes.length === 0) return null
  const { sampleRate } = takes[0].buffer
  const gainOf = (t: Track): number =>
    t.volume * (harmony ? dbToGain(t.polishSuggestion?.levelDb ?? 0) : 1)
  const clipsOf = (t: Track): Parameters<typeof musicUnder>[0] =>
    t.clips.flatMap((c) => {
      const buffer = audio[c.file]
      return buffer
        ? [{ buffer, start: c.start, offset: c.offset, duration: c.duration || buffer.duration }]
        : []
    })
  const voice: Float32Array[] = []
  const against: Float32Array[] = []
  let left = ANALYSIS_SEC * sampleRate
  for (const { clip, buffer } of takes) {
    if (left <= 0) break
    const from = Math.round(clip.offset * sampleRate)
    const played = clip.duration ? Math.round(clip.duration * sampleRate) : buffer.length
    const length = Math.max(0, Math.min(buffer.length - from, played, left))
    voice.push(buffer.getChannelData(0).subarray(from, from + length))
    const sum = new Float32Array(length)
    for (const t of under) {
      const gain = gainOf(t)
      const sounding = musicUnder(clipsOf(t), clip.start, length, sampleRate)
      for (let i = 0; i < length; i++) sum[i] += sounding[i] * gain
    }
    against.push(sum)
    left -= length
  }
  return { voice: concatSamples(voice), against: concatSamples(against), sampleRate }
}

/**
 * How auto polish's settings change this track's voice, against its part's usual
 * Polish for the same controls; everything else (compare, Advanced) as the singer has it.
 */
export function levelOfSuggestion(
  track: Track,
  audio: Record<string, AudioBuffer>,
  amounts: SuggestedAmounts
): Promise<PolishedLevel | null> {
  const polish = { ...polishOf(track), ...amounts }
  const usual = defaultPolish(track.part ?? 'lead')
  const keys = Object.keys(amounts) as (keyof SuggestedAmounts)[]
  const before = { ...polish, ...Object.fromEntries(keys.map((key) => [key, usual[key]])) }
  const takes = track.clips.flatMap((c) => {
    const buffer = audio[c.file]
    return buffer
      ? [{ buffer, offset: c.offset, duration: c.duration || buffer.duration - c.offset }]
      : []
  })
  return takes.length ? polishedLevel(takes, polish, before) : Promise.resolve(null)
}
