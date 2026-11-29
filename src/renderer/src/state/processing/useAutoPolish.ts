import { t } from '@shared/copy'
import { useEffect, useRef, useState } from 'react'
import { PolishedLevel } from '../../audio/mix/balance'
import { AutoPolish, suggestPolish } from '../../audio/polish/autoPolish'
import { AUTO_POLISH_VERSION } from '../../audio/polish/constants'
import { PolishReading, analyseVoice } from '../../audio/polish/polishReading'
import { learnTaste } from '../../audio/polish/taste'
import { Project } from '../song/project'
import {
  heardOf,
  heardWindows,
  suggestionIsStale,
  withPolishSuggestion
} from '../song/polishSuggestion'
import { showSnack } from '../ui/snackbar'
import { autoVolume, levelOfSuggestion } from './autoVolume'

/** What the auto-polish button can do right now. */
export type AutoPolishStatus = 'ready' | 'stale' | 'noTakes' | 'listening'
/** How the last listen went, for the panel's status line. */
export type AutoPolishMessage = 'done' | 'tooShort' | 'tryAgain'

export interface AutoPolishState {
  status: AutoPolishStatus
  message: AutoPolishMessage | null
  /** The last listen found a take too loud to fix. */
  clipped: boolean
  /** Listens to the shown track. */
  listen(): void
  /** Listens to another vocal track (after a take on it). */
  listenTo(trackId: string): void
}

interface Outcome {
  trackId: string
  /** The takes it's about: once they change, the message no longer applies. */
  heard: string
  message: AutoPolishMessage
  clipped: boolean
}

/**
 * Auto polish for one vocal track: when the singer clicks, or after a take if they chose
 * that in Settings, Rove listens to the track's takes and sets its Polish and its volume
 * (one undo step).
 */
export function useAutoPolish(
  project: Project | undefined,
  audio: Record<string, AudioBuffer>,
  trackId: string | undefined,
  edit: (next: Project) => void
): AutoPolishState {
  const [listeningTo, setListeningTo] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // The listen ends after later renders; it applies to the song as it is by then.
  const latest = useRef(project)
  useEffect(() => {
    latest.current = project
  }, [project])
  // Profiles by what was heard, so a second click on unchanged takes is instant.
  const profiles = useRef(new Map<string, PolishReading | null>())

  const shownTrack = project?.tracks.find((t) => t.id === trackId)

  const listen = async (trackId?: string): Promise<void> => {
    const track = trackId ? project?.tracks.find((t) => t.id === trackId) : shownTrack
    const windows = track ? heardWindows(track, audio) : []
    if (!track || listeningTo || windows.length === 0) return
    const heard = heardOf(track)
    const part = track.part ?? 'lead'
    setListeningTo(track.id)
    setOutcome(null)
    let profile: PolishReading | null
    let suggestion: AutoPolish | null = null
    let level: PolishedLevel | null = null
    // What the singer did after earlier auto polishes, read while Rove listens. Without
    // it, auto polish still works from what it hears.
    const examples = window.api.taste.listExamples().catch(() => [])
    try {
      if (!profiles.current.has(heard)) profiles.current.set(heard, await analyseVoice(windows))
      profile = profiles.current.get(heard) ?? null
      if (profile) {
        suggestion = suggestPolish(profile, part, learnTaste(await examples, track.id))
        // Without it, the knobs are still set; the volume stays where it is.
        level = await levelOfSuggestion(track, audio, suggestion.amounts).catch(() => null)
      }
    } finally {
      setListeningTo(null)
    }
    // Read after listening, so the edit below applies to the song as it is now.
    const song = latest.current
    const now = song?.tracks.find((t) => t.id === track.id)
    const report = (message: AutoPolishMessage, clipped = false): void =>
      setOutcome({ trackId: track.id, heard: now ? heardOf(now) : heard, message, clipped })
    if (!song || !now || heardOf(now) !== heard || (now.part ?? 'lead') !== part) {
      return report('tryAgain')
    }
    if (!profile || !suggestion) return report('tooShort')
    const volume = level && autoVolume(song, now.id, audio, level)
    edit(
      withPolishSuggestion(
        song,
        now.id,
        {
          ...suggestion,
          heard,
          version: AUTO_POLISH_VERSION,
          reading: profile,
          ...(level && { levelDb: level.levelDb })
        },
        volume ?? undefined
      )
    )
    report('done', profile.clipped)
    // That it worked is a passing note; the knobs' sparkles say what changed. A clipped
    // take instead keeps its warning in the panel, where the singer can act on it.
    if (!profile.clipped) {
      // One idea per sentence: a moved volume says what changed, so the take isn't also
      // described as balanced.
      const done = suggestion.taste
        ? t('polish.auto.doneTaste')
        : !volume && suggestion.reasons.includes('balanced')
          ? t('polish.auto.reasons.balanced')
          : t('polish.auto.done')
      const moved = !volume
        ? null
        : part === 'harmony'
          ? t('polish.auto.volumeHarmony')
          : t('polish.auto.volumeLead')
      showSnack(moved ? `${done} ${moved}` : done)
    }
  }

  const shown =
    outcome &&
    shownTrack &&
    outcome.trackId === shownTrack.id &&
    outcome.heard === heardOf(shownTrack) &&
    // "Auto-polished" stops showing once the suggestion is undone.
    (outcome.message !== 'done' || !!shownTrack.polishSuggestion)
      ? outcome
      : null
  return {
    status:
      listeningTo && listeningTo === trackId
        ? 'listening'
        : !shownTrack || heardWindows(shownTrack, audio).length === 0
          ? 'noTakes'
          : suggestionIsStale(shownTrack)
            ? 'stale'
            : 'ready',
    message: shown?.message ?? null,
    clipped: shown?.clipped ?? false,
    listen: () => void listen(),
    listenTo: (id) => void listen(id)
  }
}
