import { SongKey } from '../pitch/key'
import { pitchOf } from '../pitch/tuning'
import { shiftVoice } from '../pitch/psola'
import { bufferOf, cachedRender, channelsOf } from '../dsp/renderCache'
import { harmonyRatios } from './harmony'
import type { ChordSegment } from '../music/chords'
import { latenessFor, playLate } from './lateness'
import { HARMONY_TIMING_SHARE, THIRD_STEPS } from './constants'

export const BACKUP_VOICES = ['same', 'above', 'below'] as const
export type BackupVoice = (typeof BACKUP_VOICES)[number]

const HARMONY_STEPS: Record<Exclude<BackupVoice, 'same'>, number> = {
  above: THIRD_STEPS,
  below: -THIRD_STEPS
}

/** Whether this voice can be made for a song in `key` (harmonies need a key). */
export function canSing(voice: BackupVoice, key: SongKey | null): boolean {
  return voice === 'same' || key !== null
}

/** A cache key for `backupBuffer` with these settings. */
export function backupKey(
  voice: BackupVoice,
  key: SongKey | null,
  variant: number,
  chords: ChordSegment[] = []
): string {
  if (voice === 'same' || !key) return `backup:${voice}|${variant}`
  const heard = chords.map(
    (c) => `${c.start}-${c.end}:${c.chord ? `${c.chord.root}${c.chord.quality}` : ''}`
  )
  return `backup:${voice}|${key.tonic}${key.mode}|${variant}|${heard.join(',')}`
}

/**
 * The lead take sung again as a backup. `variant` (0, 1, …) makes each backup of the
 * same voice differ, so two never line up. A double is the same singing a little late,
 * the lateness wandering as a second take's does; a harmony sings the `chords` (in the
 * take's own seconds) above or below the melody, or the key where there are none, in
 * the singer's own voice and a little late too. Every channel follows the pitch of the
 * first.
 */
export async function backupBuffer(
  buffer: AudioBuffer,
  voice: BackupVoice,
  key: SongKey | null,
  variant: number,
  chords: ChordSegment[] = []
): Promise<AudioBuffer> {
  if (!canSing(voice, key)) throw new Error(`A ${voice} backup needs the song's key`)
  return cachedRender(buffer, backupKey(voice, key, variant, chords), async () => {
    let channels = channelsOf(buffer)
    let share = 1
    if (voice !== 'same' && key) {
      const track = await pitchOf(buffer)
      const ratios = harmonyRatios(track, key, HARMONY_STEPS[voice], chords)
      channels = channels.map((channel) =>
        shiftVoice(channel, buffer.sampleRate, track.hopSec, ratios, track.f0)
      )
      share = HARMONY_TIMING_SHARE
    }
    const lateness = latenessFor(variant, share)
    const late: Float32Array<ArrayBuffer>[] = []
    for (const channel of channels) late.push(await playLate(channel, buffer.sampleRate, lateness))
    return bufferOf(late, buffer.sampleRate)
  })
}
