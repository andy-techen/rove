import { useEffect, useState } from 'react'
import { SongKey, detectKey, transposeKey } from '../../audio/pitch/key'
import { detectReference } from '../../audio/pitch/reference'
import { Project, musicOf, tracksOf } from '../song/project'

/** What Tuning pulls toward: the notes of the song's key, tuned where the music is. */
export interface SongPitch {
  key: SongKey | null
  /** How far the music sits from concert pitch, in semitones. */
  reference: number
}

const NO_MUSIC: SongPitch = { key: null, reference: 0 }

const heard = new WeakMap<AudioBuffer, Promise<SongPitch>>()

/** The music's key and tuning as recorded, heard once per recording and remembered. */
function pitchOfRecording(buffer: AudioBuffer): Promise<SongPitch> {
  let pitch = heard.get(buffer)
  if (!pitch) {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, ch) =>
      buffer.getChannelData(ch)
    )
    const sources = [{ channels, sampleRate: buffer.sampleRate }]
    pitch = Promise.all([detectKey(sources), detectReference(sources)])
      .then(([key, reference]) => ({ key, reference }))
      .catch(() => NO_MUSIC)
    heard.set(buffer, pitch)
  }
  return pitch
}

/** The song's pitch from the music as recorded: a chosen key wins, Key moves the heard one. */
function asPlayed(project: Project, recorded: SongPitch): SongPitch {
  const key =
    project.key ?? (recorded.key && transposeKey(recorded.key, musicOf(project).semitones))
  return { key, reference: recorded.reference }
}

/** The first loaded recording of the backing music, if any. */
function musicRecording(
  project: Project,
  audio: Record<string, AudioBuffer>
): AudioBuffer | undefined {
  return tracksOf(project, 'backing')
    .filter((t) => !t.muted)
    .flatMap((t) => t.clips.map((c) => audio[c.file]))
    .find((b): b is AudioBuffer => !!b)
}

/**
 * What Tuning pulls toward: the key heard from the music, moved with the Key knob, and
 * the music's tuning. Songs saved with a chosen key keep it. Without music, Tuning uses
 * any note at concert pitch.
 */
export async function songPitchOf(
  project: Project,
  audio: Record<string, AudioBuffer>
): Promise<SongPitch> {
  const recording = musicRecording(project, audio)
  return asPlayed(project, recording ? await pitchOfRecording(recording) : NO_MUSIC)
}

/** `songPitchOf`, kept up to date as the music or its key changes. */
export function useSongPitch(
  project: Project | undefined,
  audio: Record<string, AudioBuffer>
): SongPitch {
  const recording = project ? musicRecording(project, audio) : undefined
  const [result, setResult] = useState<{ recording: AudioBuffer; pitch: SongPitch } | null>(null)
  useEffect(() => {
    if (!recording) return
    let cancelled = false
    void pitchOfRecording(recording).then((pitch) => {
      if (!cancelled) setResult({ recording, pitch })
    })
    return () => {
      cancelled = true
    }
  }, [recording])
  if (!project) return NO_MUSIC
  return asPlayed(project, result && result.recording === recording ? result.pitch : NO_MUSIC)
}
