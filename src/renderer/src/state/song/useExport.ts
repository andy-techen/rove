import { useState } from 'react'
import { t } from '@shared/copy'
import { showSnack } from '../ui/snackbar'
import { ExportFormat, ExportLoudness, ExportStage, exportMix } from '../../audio/export/exportMix'
import { mixdownOf } from './selectors'
import { processProject } from '../processing/processedAudio'
import type { ChordSegment } from '../../audio/music/chords'
import { songKeyOf } from '../processing/songKey'
import { usePlan } from '../license/useFeature'
import { useExportPrefs } from './useExportPrefs'
import { Song } from './useSong'
import { ChordPart } from '../chords/chart/chart'
import { SongLyrics } from '../lyrics/lyrics'
import { VideoOptions, VideoScene } from '../../audio/export/videoFrame'
import { MS_PER_SEC } from '@shared/units'
import { TimeLeft, timeLeft } from './timeLeft'

export interface ExportOptions {
  format: ExportFormat
  loudness: ExportLoudness
  /** The picture, words and lyrics for a video (mp4) export. */
  video?: VideoOptions
}

/** Decodes the singer's picture and picks the lyrics to show, ready to draw. */
async function sceneOf(
  video: VideoOptions,
  lyrics: SongLyrics | null | undefined
): Promise<VideoScene> {
  const { background } = video
  return {
    ...video,
    background:
      background.kind === 'picture'
        ? { kind: 'picture', image: await createImageBitmap(background.file) }
        : background,
    lyrics: video.lyrics ? (lyrics ?? null) : null
  }
}

export type ExportState =
  | { status: 'idle' }
  | {
      status: 'working'
      stage: ExportStage | { stage: 'tuning' } | { stage: 'saving' }
      /** How long encoding has left, once there's enough progress to tell. */
      timeLeft?: TimeLeft | null
    }
  | { status: 'done'; filePath: string; id: string }
  | { status: 'failed'; songName: string }

export interface Exporter {
  state: ExportState
  /** Asks where to save, then mixes, levels, encodes and writes the song there. */
  start(options: ExportOptions): Promise<void>
  reset(): void
}

/**
 * Exporting one song's mix to a file the singer picks (the Exports folder unless they
 * choose elsewhere), with the chords as they sound now. It carries on if the dialog closes.
 */
const fileName = (filePath: string): string => filePath.split(/[\\/]/).pop() ?? filePath

/** `watching` says whether the export dialog is open; if not, a snackbar tells how it went. */
export function useExport(
  song: Song,
  parts: ChordPart[],
  /** The chords harmonies sing to. */
  chords: ChordSegment[],
  watching: () => boolean
): Exporter {
  const [state, setState] = useState<ExportState>({ status: 'idle' })
  const plan = usePlan()
  const { prefs } = useExportPrefs()
  return {
    state,
    start: async (options) => {
      const open = song.song
      if (!open) return
      // Ask where first, so nobody waits through a mixdown only to cancel.
      const filePath = await window.api.exports.choose(open.data.name, options.format)
      if (!filePath) return
      try {
        // Usually already tuned for playback, so this is quick.
        setState({ status: 'working', stage: { stage: 'tuning' } })
        const key = await songKeyOf(open.data, song.audio)
        const processed = await processProject(open.data, song.audio, { key, plan, chords })
        const { tracks, lengthSec } = mixdownOf(open.data, song.audio, processed, parts)
        const video = options.video && (await sceneOf(options.video, open.data.lyrics))
        let encodingSince = 0
        const bytes = await exportMix(
          tracks,
          lengthSec,
          { ...options, quality: prefs.quality, video },
          (stage) => {
            if (stage.stage !== 'encoding') return setState({ status: 'working', stage })
            if (stage.progress === 0) encodingSince = performance.now()
            const elapsedSec = (performance.now() - encodingSince) / MS_PER_SEC
            setState({ status: 'working', stage, timeLeft: timeLeft(stage.progress, elapsedSec) })
          }
        )
        setState({ status: 'working', stage: { stage: 'saving' } })
        const id = await window.api.exports.write(filePath, bytes)
        setState({ status: 'done', filePath, id })
        if (!watching()) showSnack(t('export.doneSnack', { name: fileName(filePath) }))
      } catch {
        setState({ status: 'failed', songName: open.data.name })
        if (!watching()) showSnack(t('export.failedSnack', { name: open.data.name }), 'problem')
      }
    },
    reset: () => setState({ status: 'idle' })
  }
}
