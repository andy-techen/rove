import { HASH_FREQUENCY, HASH_SCALE } from './constants'

const MULTIPLIER = 16807
const MODULUS = 2147483647

/**
 * Repeatable noise between −1 and 1, so a render sounds the same every time:
 * Park–Miller "minimal standard" random numbers. Each call gives the next sample.
 */
export function seededNoise(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * MULTIPLIER) % MODULUS
    return (state / MODULUS) * 2 - 1
  }
}

/**
 * Repeatable noise between −1 and 1 for a place rather than a sequence: the same `n`
 * always gives the same value, so one hit or stroke can vary without replaying all
 * those before it.
 */
export function hashNoise(n: number): number {
  const x = Math.sin(n * HASH_FREQUENCY) * HASH_SCALE
  return (x - Math.floor(x)) * 2 - 1
}
