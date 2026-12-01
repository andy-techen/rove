import { useEffect, useRef, useState } from 'react'
import { t } from '@shared/copy'
import { bestTakeLines, type TakeAudio } from '../../audio/takes/bestTake'
import { PREVIEW_LEAD_SEC } from '../../audio/takes/constants'
import { scaleOf, transposeKey } from '../../audio/pitch/key'
import { pitchOf } from '../../audio/pitch/tuning'
import {
  findClip,
  placedTakes,
  retakeStretch,
  takeChoices,
  withBestTake,
  withLineFrom,
  withTakeThroughout,
  type PlacedTake,
  type Project,
  type TakeChoice,
  type Track
} from '../song/project'
import type { ClipRef } from '../editing/clipSets'
import { showSnack } from '../ui/snackbar'

/** A stretch of a track sung more than once, where Best take can pick lines. */
interface Offer {
  trackId: string
  from: number
  to: number
}

export interface BestTake {
  /** The track whose lane offers Best take, or null. */
  offerTrackId: string | null
  /** Rove is listening to the takes. */
  busy: boolean
  /** Splits where the offer is into lines, to pick a take for each. */
  apply(): void
  /** Splits the stretch sung more than once where this clip is (the right-click menu). */
  applyAt(clip: ClipRef): void
  dismiss(): void
  /**
   * The lane where the singer is choosing a take for each line: its lines and their take
   * numbers show there. Splitting a part starts it; Done (or Esc) ends it.
   */
  choosingTrackId: string | null
  /** Starts choosing on this line's lane, and opens the line's takes. */
  startChoosing(line: ClipRef): void
  stopChoosing(): void
  /** The line whose take picker should open by itself, once. */
  showTakesOf: ClipRef | null
  /** Its picker opened. */
  shownTakes(): void
  /** The takes a line Best take laid could come from; empty for any other clip. */
  choicesFor(clip: ClipRef): TakeChoice[]
  /** Plays a line from another take, and plays it from just before so it's heard. */
  choose(clip: ClipRef, file: string): void
  /** Plays every line Best take laid there from one take. */
  chooseThroughout(clip: ClipRef, file: string): void
}

interface Options {
  project: Project | undefined
  audio: Record<string, AudioBuffer>
  edit(project: Project): void
  /** Best take is on this Mac's plan. */
  enabled: boolean
  /** Play Rove's pick for each line, after each take sung over another, without asking. */
  usePicks: boolean
  /** The take just saved and checked; a new value each time. */
  checkedTake: { trackId: string } | null
  playFrom(sec: number): void
}

const overlap = (a: { from: number; to: number }, b: { from: number; to: number }): number =>
  Math.min(a.to, b.to) - Math.max(a.from, b.from)

// Where the takes sit and what they hold; a level Best take set doesn't count as a change.
const sameTakes = (a: Track, b: Track): boolean => {
  const placed = (t: Track): string =>
    JSON.stringify(
      placedTakes(t).map((take) => {
        const where = { ...take }
        delete where.gain
        return where
      })
    )
  return placed(a) === placed(b)
}

function retakeOf(track: Track, near?: { from: number; to: number }): Offer | null {
  const stretch = retakeStretch(track, near)
  return stretch && { trackId: track.id, ...stretch }
}

function takeAudio(take: PlacedTake, buffer: AudioBuffer, project: Project): Promise<TakeAudio> {
  const key = project.key ? transposeKey(project.key, take.semitones ?? 0) : null
  return pitchOf(buffer).then((pitch) => ({
    file: take.file,
    origin: take.origin,
    from: take.from,
    to: take.to,
    samples: buffer.getChannelData(0),
    sampleRate: buffer.sampleRate,
    pitch,
    scale: scaleOf(key)
  }))
}

/**
 * Best take: offered after a retake, it splits the part into lines and marks the take
 * that sang each best. The singer picks from there, or has Rove play its picks.
 */
export function useBestTake({
  project,
  audio,
  edit,
  enabled,
  usePicks,
  checkedTake,
  playFrom
}: Options): BestTake {
  const [offer, setOffer] = useState<Offer | null>(null)
  const [busy, setBusy] = useState(false)
  const [showTakesOf, setShowTakesOf] = useState<ClipRef | null>(null)
  const [choosingTrackId, setChoosingTrackId] = useState<string | null>(null)
  const startChoosing = (line: ClipRef): void => {
    setChoosingTrackId(line.trackId)
    setShowTakesOf(line)
  }
  // The song as it is now, for work that lands after listening.
  const latest = useRef(project)
  useEffect(() => {
    latest.current = project
  })

  // Read after a take lands, without listening again when only the setting changes.
  const pickRef = useRef<(offer: Offer, usePicks: boolean) => Promise<void>>(null)
  useEffect(() => {
    const track = checkedTake && latest.current?.tracks.find((t) => t.id === checkedTake.trackId)
    const retake = enabled && track ? retakeOf(track) : null
    if (retake && usePicks) void pickRef.current?.(retake, true)
    else setOffer(retake)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per take, not per setting
  }, [checkedTake, enabled])

  // A line swapped in plays once the timeline has it, so what's heard is the new take.
  const playAfterEdit = useRef<number | null>(null)
  useEffect(() => {
    if (playAfterEdit.current === null) return
    playFrom(playAfterEdit.current)
    playAfterEdit.current = null
  }, [project, playFrom])

  const pick = async (offer: Offer | null, rovesPicks = usePicks): Promise<void> => {
    const now = latest.current
    const track = offer && now?.tracks.find((t) => t.id === offer.trackId)
    if (!offer || !now || !track || busy) return
    setBusy(true)
    try {
      const takes = placedTakes(track).filter((t) => overlap(t, offer) > 0 && audio[t.file])
      const { lines, gains } = bestTakeLines(
        await Promise.all(takes.map((t) => takeAudio(t, audio[t.file], now))),
        offer
      )
      // Other edits while Rove listened are fine (Polish after a take, say), unless they
      // moved or recorded over the takes it listened to.
      const current = latest.current
      const after = current?.tracks.find((tr) => tr.id === offer.trackId)
      if (!current || !after || !sameTakes(track, after))
        return showSnack(t('bestTake.tryAgain'), 'problem')
      const used = new Set(lines.map((l) => l.file))
      const newest = takes.at(-1)?.file
      if (!newest || lines.length === 0) return showSnack(t('bestTake.already'), 'note')
      if (rovesPicks) {
        if (used.size === 1 && used.has(newest)) return showSnack(t('bestTake.already'), 'note')
        edit(
          withBestTake(
            current,
            offer.trackId,
            lines.map((l) => ({ ...l, pick: l.file })),
            gains
          )
        )
        return showSnack(t('bestTake.done', { count: used.size }))
      }
      // Nothing changes until the singer picks: every line keeps the take just sung.
      const next = withBestTake(
        current,
        offer.trackId,
        lines.map((l) => ({ ...l, file: newest, pick: l.file })),
        gains
      )
      edit(next)
      const first = next.tracks
        .find((tr) => tr.id === offer.trackId)
        ?.clips.find((c) => c.pick && c.start === lines[0].from)
      if (first) startChoosing({ trackId: offer.trackId, clipId: first.id })
      showSnack(t('bestTake.pickEach'))
    } finally {
      setBusy(false)
      setOffer(null)
    }
  }

  useEffect(() => {
    pickRef.current = pick
  })

  const lineStart = (ref: ClipRef): number | undefined =>
    latest.current?.tracks
      .find((tr) => tr.id === ref.trackId)
      ?.clips.find((c) => c.id === ref.clipId)?.start

  return {
    offerTrackId: offer?.trackId ?? null,
    busy,
    apply: () => void pick(offer),
    applyAt: (ref) => {
      const now = latest.current
      const track = now?.tracks.find((t) => t.id === ref.trackId)
      const clip = now && findClip(now, ref.trackId, ref.clipId)
      if (!track || !clip) return
      setOffer(null)
      void pick(retakeOf(track, { from: clip.start, to: clip.start + clip.duration }))
    },
    dismiss: () => setOffer(null),
    choosingTrackId,
    startChoosing,
    stopChoosing: () => {
      setChoosingTrackId(null)
      setShowTakesOf(null)
    },
    showTakesOf,
    shownTakes: () => setShowTakesOf(null),
    choicesFor: (ref) => (project ? takeChoices(project, ref.trackId, ref.clipId) : []),
    choose: (ref, file) => {
      const now = latest.current
      const start = lineStart(ref)
      if (!now || start === undefined) return
      const next = withLineFrom(now, ref.trackId, ref.clipId, file)
      if (next === now) return
      playAfterEdit.current = start - PREVIEW_LEAD_SEC
      edit(next)
    },
    chooseThroughout: (ref, file) => {
      const now = latest.current
      if (!now) return
      const next = withTakeThroughout(now, ref.trackId, ref.clipId, file)
      if (next !== now) edit(next)
    }
  }
}
