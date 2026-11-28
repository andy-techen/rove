import { SAMPLE_RATE } from '../engine/constants'
import { loadWorklets } from '../engine/engine'
import { integratedLoudness, samplePeakDb } from '../export/loudness'
import { STEREO } from '../export/constants'
import { PolishSettings } from '../polish/polish'
import { PolishedLevel } from './balance'
import { ANALYSIS_SEC } from './constants'
import { TrackChain } from './mixer'
import { scheduleClips } from './playback'

/** A stretch of a take as it plays. */
export interface PlayedTake {
  buffer: AudioBuffer
  offset: number
  duration: number
}

/**
 * How a voice comes out of `polish` compared with its part's `usual` Polish: the takes,
 * back to back, are played through the same chain as playback, once each way.
 * Null when either comes out silent.
 */
export async function polishedLevel(
  takes: PlayedTake[],
  polish: PolishSettings,
  usual: PolishSettings
): Promise<PolishedLevel | null> {
  const [polished, before] = await Promise.all([render(takes, polish), render(takes, usual)])
  const levelDb =
    integratedLoudness(polished, SAMPLE_RATE) - integratedLoudness(before, SAMPLE_RATE)
  const peakDb = samplePeakDb(polished)
  return Number.isFinite(levelDb) && Number.isFinite(peakDb) ? { levelDb, peakDb } : null
}

async function render(takes: PlayedTake[], polish: PolishSettings): Promise<Float32Array[]> {
  const lengthSec = Math.min(
    ANALYSIS_SEC,
    takes.reduce((sum, t) => sum + t.duration, 0)
  )
  const ctx = new OfflineAudioContext(STEREO, Math.ceil(lengthSec * SAMPLE_RATE), SAMPLE_RATE)
  await loadWorklets(ctx)
  const chain = new TrackChain(ctx, ctx.destination, 'vocal')
  chain.setNow({ role: 'vocal', volume: 1, pan: 0, muted: false, polish })
  let at = 0
  const clips = takes.map((t) => {
    const clip = { ...t, start: at, output: chain.input }
    at += t.duration
    return clip
  })
  scheduleClips(ctx, clips, 0, 0)
  const rendered = await ctx.startRendering()
  return [rendered.getChannelData(0), rendered.getChannelData(1)]
}
