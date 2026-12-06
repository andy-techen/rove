import { clamp, dbToGain, gainToDb } from '../dsp/units'
import { bufferOf, channelsOf } from '../dsp/renderCache'
import { mean, median, percentile } from '../dsp/stats'
import {
  RIDE_HOP_SEC,
  RIDE_WINDOW_SEC,
  RIDE_SMOOTH_SEC,
  RIDE_SINGING_RANGE_DB,
  RIDE_SILENCE_DB,
  RIDE_LOUD_PERCENTILE
} from './constants'

/**
 * A copy of a take with each line brought toward the voice's usual level, by at most
 * `maxDb` either way, as an engineer rides a vocal fader. It follows lines rather than
 * syllables, so the singing keeps its shape; pauses between lines are left alone, so
 * room noise isn't lifted with a soft line.
 */
export function rideLines(
  samples: Float32Array,
  sampleRate: number,
  maxDb: number
): Float32Array<ArrayBuffer> {
  const gains = lineGains(samples, sampleRate, maxDb)
  return Float32Array.from(samples, (v, n) => (gains ? v * gains[n] : v))
}

/** A take with its lines levelled; every channel follows the first, so nothing shifts sides. */
export function rideBuffer(buffer: AudioBuffer, maxDb: number): AudioBuffer {
  const channels = channelsOf(buffer)
  const gains = lineGains(channels[0], buffer.sampleRate, maxDb)
  return bufferOf(
    channels.map((channel) => Float32Array.from(channel, (v, n) => (gains ? v * gains[n] : v))),
    buffer.sampleRate
  )
}

export const rideKey = (maxDb: number): string => `ride:${maxDb.toFixed(2)}`

/** The gain for each sample that levels the lines, or null when there's nothing to do. */
function lineGains(samples: Float32Array, sampleRate: number, maxDb: number): Float32Array | null {
  if (maxDb <= 0 || samples.length === 0) return null
  const hop = Math.max(1, Math.round(RIDE_HOP_SEC * sampleRate))
  const half = Math.round((RIDE_WINDOW_SEC * sampleRate) / 2)
  const steps = Math.ceil(samples.length / hop) + 1
  const levels = Array.from({ length: steps }, (_, k) => {
    const from = Math.max(0, k * hop - half)
    const to = Math.min(samples.length, k * hop + half)
    let sum = 0
    for (let n = from; n < to; n++) sum += samples[n] * samples[n]
    return to > from ? gainToDb(Math.sqrt(sum / (to - from))) : -Infinity
  })
  const audible = levels.filter((db) => db > RIDE_SILENCE_DB)
  if (audible.length === 0) return null
  const floor = percentile(audible, RIDE_LOUD_PERCENTILE) - RIDE_SINGING_RANGE_DB
  const singing = (db: number): boolean => db > RIDE_SILENCE_DB && db > floor
  const target = median(levels.filter(singing))
  const wanted = levels.map((db) => (singing(db) ? clamp(target - db, -maxDb, maxDb) : 0))

  const reach = Math.max(1, Math.round(RIDE_SMOOTH_SEC / RIDE_HOP_SEC / 2))
  const smooth = wanted.map((_, k) =>
    mean(wanted.slice(Math.max(0, k - reach), Math.min(steps, k + reach + 1)))
  )
  return Float32Array.from(samples, (_, n) => {
    const at = n / hop
    const k = Math.floor(at)
    return dbToGain(smooth[k] + (smooth[Math.min(steps - 1, k + 1)] - smooth[k]) * (at - k))
  })
}
