import { t } from '@shared/copy'
import { useEffect, useRef, useState } from 'react'
import { PolishedLevel } from '../../audio/mix/balance'
import { AutoPolish, suggestPolish } from '../../audio/polish/autoPolish'
import { AUTO_POLISH_VERSION } from '../../audio/polish/constants'
import { PolishReading, analyseVoice } from '../../audio/polish/polishReading'
import { learnTaste } from '../../audio/polish/taste'
import { Project, canSetVoiceVolume } from '../song/project'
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
  listen(): void
}

interface Outcome {
  trackId: string
  /** The takes it's about: once they change, the message no longer applies. */
  heard: string
  message: AutoPolishMessage
  clipped: boolean
}

/**
 * Auto polish for one vocal track: only when the singer clicks, Rove listens to the
 * track's takes and sets its Polish, and its volume while that's still Rove's to set
 * (one undo step). Nothing here runs on its own.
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

  const track = project?.tracks.find((t) => t.id === trackId)
  const windows = track ? heardWindows(track, audio) : []

  const listen = async (): Promise<void> => {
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
      withPolishSuggestion(song, now.id, {
        ...suggestion,
        heard,
        version: AUTO_POLISH_VERSION,
        reading: profile,
        ...(level && { levelDb: level.levelDb }),
        // A fader it may set stays its own even when it sits right already.
        ...(canSetVoiceVolume(now) && { volume: volume ?? now.volume })
      })
    )
    report('done', profile.clipped)
    // That it worked is a passing note; the knobs' sparkles say what changed. A clipped
    // take instead keeps its warning in the panel, where the singer can act on it.
    if (!profile.clipped) {
      const done = suggestion.taste
        ? t('polish.auto.doneTaste')
        : suggestion.reasons.includes('balanced')
          ? t('polish.auto.reasons.balanced')
          : t('polish.auto.done')
      const moved =
        volume === null || volume === undefined
          ? null
          : part === 'harmony'
            ? t('polish.auto.volumeHarmony')
            : t('polish.auto.volumeLead')
      showSnack(moved ? `${done} ${moved}` : done)
    }
  }

  const shown =
    outcome &&
    track &&
    outcome.trackId === track.id &&
    outcome.heard === heardOf(track) &&
    // "Auto-polished" stops showing once the suggestion is undone.
    (outcome.message !== 'done' || !!track.polishSuggestion)
      ? outcome
      : null
  return {
    status:
      listeningTo && listeningTo === trackId
        ? 'listening'
        : windows.length === 0
          ? 'noTakes'
          : track && suggestionIsStale(track)
            ? 'stale'
            : 'ready',
    message: shown?.message ?? null,
    clipped: shown?.clipped ?? false,
    listen: () => void listen()
  }
}
