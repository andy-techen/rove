import { seededNoise } from '../dsp/noise'
import { nextTick } from '../dsp/resample'
import {
  DOUBLE_LATE_MIN_SEC,
  DOUBLE_LATE_MAX_SEC,
  DOUBLE_WANDER_SEC,
  WANDER_HZ,
  LATENESS_STEP,
  WANDER_SEED,
  WANDER_SEED_STEP,
  SAMPLES_PER_CHUNK
} from './constants'

/** How far behind the lead a backup sings, and how that wanders over the take. */
export interface Lateness {
  baseSec: number
  wanderSec: number
  phases: number[]
}

/**
 * The lateness of backup `variant`. `share` scales it (1 for a double, less for a
 * harmony, which needs less to sound like its own voice).
 */
export function latenessFor(variant: number, share: number): Lateness {
  const spread = (0.5 + variant * LATENESS_STEP) % 1
  const noise = seededNoise(WANDER_SEED + variant * WANDER_SEED_STEP)
  return {
    baseSec: share * (DOUBLE_LATE_MIN_SEC + spread * (DOUBLE_LATE_MAX_SEC - DOUBLE_LATE_MIN_SEC)),
    wanderSec: share * DOUBLE_WANDER_SEC,
    phases: WANDER_HZ.map(() => Math.PI * noise())
  }
}

const latenessAt = ({ baseSec, wanderSec, phases }: Lateness, sec: number): number => {
  let swing = 0
  for (let k = 0; k < WANDER_HZ.length; k++) {
    swing += Math.sin(2 * Math.PI * WANDER_HZ[k] * sec + phases[k])
  }
  return baseSec + (wanderSec * swing) / WANDER_HZ.length
}

/**
 * `input` played late by a smoothly wandering amount, the same length, reading between
 * samples (Catmull–Rom) so the moving delay glides rather than clicks.
 */
export async function playLate(
  input: Float32Array,
  sampleRate: number,
  lateness: Lateness
): Promise<Float32Array<ArrayBuffer>> {
  const out = new Float32Array(input.length)
  const at = (i: number): number => (i >= 0 && i < input.length ? input[i] : 0)
  for (let n = 0; n < out.length; n++) {
    const pos = n - latenessAt(lateness, n / sampleRate) * sampleRate
    const i = Math.floor(pos)
    const t = pos - i
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    out[n] =
      p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
    if ((n + 1) % SAMPLES_PER_CHUNK === 0) await nextTick()
  }
  return out
}
