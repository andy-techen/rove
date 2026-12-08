import { useEffect, useMemo, useState } from 'react'
import { Plan } from '@shared/license/features'
import { SongKey } from '../../audio/pitch/key'
import type { NotesPlaying } from '../../audio/music/chords'
import { backupBuffer, backupKey, canSing } from '../../audio/backup/backupVoice'
import { cachedRender, hasRender } from '../../audio/dsp/renderCache'
import { changeMusicBuffer, musicKey } from '../../audio/music/stretch'
import { Tuning, tuneBuffer, tuningKey } from '../../audio/pitch/tuning'
import { rideBuffer, rideKey } from '../../audio/polish/ride'
import { polishParams } from '../../audio/polish/polish'
import { Project, Track, musicOf, polishOf } from '../song/project'
import { tuningOf } from './tuning'
import { RENDER_DEBOUNCE_MS } from './constants'

/** What changed copies depend on beyond the project: the song's key and music, and the plan. */
export interface Hearing {
  key: SongKey | null
  plan: Plan
  /** The notes a harmony sings to, on the timeline. */
  music: NotesPlaying[]
}

/** Changed copies of recordings, by track id and then clip file. */
export type ProcessedAudio = Record<string, Record<string, AudioBuffer>>

interface Job {
  trackId: string
  file: string
  buffer: AudioBuffer
  /** Names this version, so a finished render is matched to the settings it's for. */
  key: string
  /**
   * Music clips are measured in time as played at the new speed, and a backup played as
   * recorded is the lead's own take, so neither plays the original while the new version
   * renders. A tuned vocal can (it lines up either way).
   */
  mustMatch: boolean
  render(): Promise<AudioBuffer>
}

/** How far Evenness levels a vocal track's lines, or null when it doesn't. */
function rideOf(track: Track): number | null {
  if (track.role !== 'vocal') return null
  const polish = polishOf(track)
  const { rideDb } = polishParams(polish)
  return polish.enabled && rideDb > 0 ? rideDb : null
}

/** A vocal take tuned and with its lines levelled, as its track asks. */
function voiceVersion(
  buffer: AudioBuffer,
  tuning: Tuning | null,
  ride: number | null
): Pick<Job, 'key' | 'render'> {
  const key = [tuning && tuningKey(tuning), ride && rideKey(ride)].filter(Boolean).join('|')
  return {
    key,
    render: () =>
      cachedRender(buffer, key, async () => {
        const tuned = tuning ? await tuneBuffer(buffer, tuning) : buffer
        return ride ? rideBuffer(tuned, ride) : tuned
      })
  }
}

/**
 * A backup Rove makes from its lead's take: the take as the lead plays it (tuned), sung
 * again as a double and levelled as the backup asks, or a harmony guide played from it.
 */
function backupVersion(
  buffer: AudioBuffer,
  backup: Track,
  lead: Track,
  { key, plan }: Hearing,
  music: NotesPlaying[]
): Pick<Job, 'key' | 'render'> | null {
  if (!backup.made || !canSing(backup.made.voice, key)) return null
  const { voice, variant } = backup.made
  const sung = voiceVersion(buffer, tuningOf(lead, key, plan), null)
  // A guide's piano has no lines to level.
  const ride = voice === 'same' ? rideOf(backup) : null
  const version = [sung.key, backupKey(voice, key, variant, music), ride && rideKey(ride)]
    .filter(Boolean)
    .join('|')
  return {
    key: version,
    render: () =>
      cachedRender(buffer, version, async () => {
        const made = await backupBuffer(await sung.render(), voice, key, variant, music)
        return ride ? rideBuffer(made, ride) : made
      })
  }
}

/**
 * Every recording that plays changed: vocals tuned or levelled, backups Rove sings, and
 * music at a new speed or key.
 */
function jobsFor(project: Project, audio: Record<string, AudioBuffer>, hearing: Hearing): Job[] {
  const { key, plan } = hearing
  const music = musicOf(project)
  const musicChanged = music.speed !== 1 || music.semitones !== 0
  return project.tracks.flatMap((track) => {
    const lead = track.made && project.tracks.find((t) => t.id === track.made?.of)
    if (lead) {
      // Where each take starts on the timeline, so it's sung over the music it plays with.
      const origins = new Map<string, number>()
      for (const c of track.clips) if (!origins.has(c.file)) origins.set(c.file, c.start - c.offset)
      return track.clips.flatMap((clip): Job[] => {
        const buffer = audio[clip.file]
        const music = buffer ? musicOfTake(hearing.music, origins.get(clip.file) ?? 0, buffer) : []
        const version = buffer && backupVersion(buffer, track, lead, hearing, music)
        // Until it's sung, a backup is the lead's own take: it waits rather than play that.
        return version
          ? [{ trackId: track.id, file: clip.file, buffer, mustMatch: true, ...version }]
          : []
      })
    }
    const tuning = tuningOf(track, key, plan)
    const ride = rideOf(track)
    const changesMusic = track.role === 'backing' && musicChanged
    if (!tuning && !ride && !changesMusic) return []
    return track.clips.flatMap((clip): Job[] => {
      const buffer = audio[clip.file]
      if (!buffer) return []
      const at = { trackId: track.id, file: clip.file, buffer }
      return [
        track.role === 'vocal'
          ? { ...at, mustMatch: false, ...voiceVersion(buffer, tuning, ride) }
          : {
              ...at,
              key: musicKey(music),
              mustMatch: true,
              render: () => changeMusicBuffer(buffer, music)
            }
      ]
    })
  })
}

/** The music under a take that starts at `origin` on the timeline, in its own seconds. */
const musicOfTake = (music: NotesPlaying[], origin: number, take: AudioBuffer): NotesPlaying[] =>
  music
    .filter((m) => m.end > origin && m.start < origin + take.duration)
    .map((m) => ({ ...m, start: m.start - origin, end: m.end - origin }))

/** Makes every changed copy the project needs (remembered, so it's quick the second time). */
export async function processProject(
  project: Project,
  audio: Record<string, AudioBuffer>,
  hearing: Hearing
): Promise<ProcessedAudio> {
  const result: ProcessedAudio = {}
  for (const job of jobsFor(project, audio, hearing)) {
    const buffer = await job.render()
    result[job.trackId] = { ...result[job.trackId], [job.file]: buffer }
  }
  return result
}

/** The buffer to play for a clip: its changed copy when there is one. */
export const bufferFor = (
  audio: Record<string, AudioBuffer>,
  processed: ProcessedAudio,
  trackId: string,
  file: string
): AudioBuffer | undefined => processed[trackId]?.[file] ?? audio[file]

export interface Processing {
  processed: ProcessedAudio
  /** Something is rendering. */
  busy: boolean
  /** Music or a backup doesn't have its new version yet; playing now would be wrong. */
  waiting: boolean
}

/**
 * Keeps changed copies in step with the project. While a new tuning renders, the
 * previous one keeps playing; anything switched back to as-recorded plays as recorded
 * straight away.
 */
export function useProcessedAudio(
  project: Project | undefined,
  audio: Record<string, AudioBuffer>,
  hearing: Hearing
): Processing {
  const [rendered, setRendered] = useState<{ processed: ProcessedAudio; keys: string[] }>({
    processed: {},
    keys: []
  })
  const [busy, setBusy] = useState(false)
  const jobs = project ? jobsFor(project, audio, hearing) : []
  // Only what rendering depends on, so unrelated edits (a fade, a volume) don't re-render.
  const signature = jobs.map((j) => `${j.trackId}:${j.file}:${j.key}`).join(';')

  useEffect(() => {
    if (!project) return
    let cancelled = false
    const current = jobsFor(project, audio, hearing)
    const pending = current.some((j) => !hasRender(j.buffer, j.key))
    const timer = setTimeout(
      () => {
        if (pending) setBusy(true)
        processProject(project, audio, hearing)
          .then((processed) => {
            if (!cancelled) setRendered({ processed, keys: current.map(jobId) })
          })
          .catch(() => {
            // Plays as recorded; the next change tries again.
          })
          .finally(() => !cancelled && setBusy(false))
      },
      pending ? RENDER_DEBOUNCE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // `signature` captures everything about the project and audio this depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  const ids = jobs.map(jobId).join(';')
  const strictMissing = jobs.filter((j) => j.mustMatch && !rendered.keys.includes(jobId(j)))
  const waiting = strictMissing.length > 0
  const processed = useMemo(() => {
    const wanted = new Map(jobs.map((j) => [`${j.trackId}:${j.file}`, j]))
    const out: ProcessedAudio = {}
    for (const [trackId, files] of Object.entries(rendered.processed)) {
      for (const [file, buffer] of Object.entries(files)) {
        const job = wanted.get(`${trackId}:${file}`)
        // Keep a copy only while its track is still changed, and for music only the
        // version for the current speed and key.
        if (!job || (job.mustMatch && !rendered.keys.includes(jobId(job)))) continue
        out[trackId] = { ...out[trackId], [file]: buffer }
      }
    }
    return out
    // `ids` captures the jobs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered, ids])
  return { processed, busy, waiting }
}

const jobId = (job: Job): string => `${job.trackId}:${job.file}:${job.key}`
