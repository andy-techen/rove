import { useState } from 'react'
import { ExportFormat, ExportLoudness, ExportStage, exportMix } from '../../audio/export/exportMix'
import { mixdownOf } from './selectors'
import { processProject } from '../processing/processedAudio'
import { songKeyOf } from '../processing/songKey'
import { usePlan } from '../license/useFeature'
import { Song } from './useSong'
import { ChordPart } from '../chords/chart/chart'
import { SongLyrics } from '../lyrics/lyrics'
import { VideoOptions, VideoScene } from '../../audio/export/videoFrame'
import { MS_PER_SEC } from '@shared/units'
import { TimeLeft, timeLeft } from './timeLeft'
import { ExportRef } from '@shared/exportFormats'
import { pictureExtension, settingsOf } from './exportSettings'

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

/** Keeps the video's picture in the song so it can be exported again; null if there's none. */
async function keepPicture(dir: string, video: VideoOptions | undefined): Promise<string | null> {
  if (video?.background.kind !== 'picture') return null
  const { file } = video.background
  const ext = pictureExtension(file)
  if (!ext) return null
  return window.api.exports.savePicture(dir, new Uint8Array(await file.arrayBuffer()), ext)
}

export type ExportState =
  | { status: 'idle' }
  | {
      status: 'working'
      stage: ExportStage | { stage: 'tuning' } | { stage: 'saving' }
      /** How long encoding has left, once there's enough progress to tell. */
      timeLeft?: TimeLeft | null
    }
  | { status: 'done'; ref: ExportRef; format: ExportFormat }
  | { status: 'failed' }

export interface Exporter {
  state: ExportState
  /** Mixes, levels and encodes the song, then saves it into the song's exports folder. */
  start(options: ExportOptions): Promise<void>
  reset(): void
}

/**
 * Exporting one song's mix into its exports folder, with the chords as they sound now and
 * the settings beside it, so it can be exported again.
 */
export function useExport(song: Song, parts: ChordPart[]): Exporter {
  const [state, setState] = useState<ExportState>({ status: 'idle' })
  const plan = usePlan()
  return {
    state,
    start: async (options) => {
      const open = song.song
      if (!open) return
      try {
        // Usually already tuned for playback, so this is quick.
        setState({ status: 'working', stage: { stage: 'tuning' } })
        const key = await songKeyOf(open.data, song.audio)
        const processed = await processProject(open.data, song.audio, key, plan)
        const { tracks, lengthSec } = mixdownOf(open.data, song.audio, processed, parts)
        const video = options.video && (await sceneOf(options.video, open.data.lyrics))
        let encodingSince = 0
        const bytes = await exportMix(tracks, lengthSec, { ...options, video }, (stage) => {
          if (stage.stage !== 'encoding') return setState({ status: 'working', stage })
          if (stage.progress === 0) encodingSince = performance.now()
          const elapsedSec = (performance.now() - encodingSince) / MS_PER_SEC
          setState({ status: 'working', stage, timeLeft: timeLeft(stage.progress, elapsedSec) })
        })
        setState({ status: 'working', stage: { stage: 'saving' } })
        const picture = await keepPicture(open.dir, options.video)
        const settings = settingsOf(options, lengthSec, picture)
        const ref = await window.api.exports.write(open.dir, options.format, bytes, settings)
        setState({ status: 'done', ref, format: options.format })
      } catch {
        setState({ status: 'failed' })
      }
    },
    reset: () => setState({ status: 'idle' })
  }
}
