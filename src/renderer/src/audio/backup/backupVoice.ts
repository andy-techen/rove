import { SongKey } from '../pitch/key'
import { pitchOf } from '../pitch/tuning'
import { bufferOf, cachedRender, channelsOf } from '../dsp/renderCache'
import { loadPianoSamples, renderPiano } from '../music/piano'
import { harmonyNotes } from './harmony'
import type { NotesPlaying } from '../music/chords'
import { latenessFor, playLate } from './lateness'
import { GUIDE_VELOCITY, THIRD_STEPS } from './constants'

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
  music: NotesPlaying[] = []
): string {
  if (voice === 'same' || !key) return `backup:${voice}|${variant}`
  const heard = music.map(
    (m) => `${m.start}-${m.end}:${m.strength.map((x) => x.toFixed(2)).join(' ')}`
  )
  return `backup:${voice}|${key.tonic}${key.mode}|${heard.join(',')}`
}

/** The harmony to a lead take, played on piano for the singer to sing along to. */
async function harmonyGuide(
  buffer: AudioBuffer,
  steps: number,
  key: SongKey,
  music: NotesPlaying[]
): Promise<AudioBuffer> {
  const notes = harmonyNotes(await pitchOf(buffer), key, steps, music)
  const piano = await loadPianoSamples(buffer.sampleRate)
  const events = notes.map((n) => ({
    time: n.start,
    midi: n.midi,
    velocity: GUIDE_VELOCITY,
    holdSec: n.end - n.start
  }))
  const lengthSec = buffer.length / buffer.sampleRate
  return bufferOf(
    [await renderPiano(events, piano, 0, lengthSec, buffer.sampleRate)],
    buffer.sampleRate
  )
}

/**
 * A backup made from a lead take. A double is the same singing a little late, the
 * lateness wandering as a second take's does; `variant` (0, 1, …) makes each double
 * differ, so two never line up. A harmony is a guide: the harmony above or below the
 * melody, on the `music` (in the take's own seconds) or the key where there is none,
 * played on piano.
 */
export async function backupBuffer(
  buffer: AudioBuffer,
  voice: BackupVoice,
  key: SongKey | null,
  variant: number,
  music: NotesPlaying[] = []
): Promise<AudioBuffer> {
  if (!canSing(voice, key)) throw new Error(`A ${voice} backup needs the song's key`)
  return cachedRender(buffer, backupKey(voice, key, variant, music), async () => {
    if (voice !== 'same' && key) return harmonyGuide(buffer, HARMONY_STEPS[voice], key, music)
    const lateness = latenessFor(variant)
    const late: Float32Array<ArrayBuffer>[] = []
    for (const channel of channelsOf(buffer))
      late.push(await playLate(channel, buffer.sampleRate, lateness))
    return bufferOf(late, buffer.sampleRate)
  })
}
