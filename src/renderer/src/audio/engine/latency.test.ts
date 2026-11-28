import { describe, expect, it } from 'vitest'
import { alignTake, estimatedLatency, learnLatency } from './latency'

describe('alignTake', () => {
  it.each([
    ['shifts a take earlier by the latency', 10, 0.02, [9.98, 0, 5]],
    ['trims the late start instead of going before the song begins', 0, 0.02, [0, 0.02, 4.98]],
    ['leaves the take alone with no latency', 3, 0, [3, 0, 5]]
  ])('%s', (_, start, latency, [alignedStart, offset, duration]) => {
    const aligned = alignTake(start, 5, latency)
    expect(aligned.start).toBeCloseTo(alignedStart)
    expect(aligned.offset).toBeCloseTo(offset)
    expect(aligned.duration).toBeCloseTo(duration)
  })
})

describe('estimatedLatency', () => {
  // The round trip each setup really took (loopback, or a lined-up take for AirPods
  // with their own mic), against Chromium's output delay and mic figure for it.
  it.each([
    ['MacBook speakers', 0.028, 'builtIn', 0.111],
    ['AirPods with the MacBook’s mic', 0.171, 'bluetooth', 0.317],
    ['AirPods with their own mic', 0.021, 'bluetoothMic', 0.204]
  ] as const)('comes within 10 ms of the real round trip on %s', (_, out, kind, measured) => {
    const ctx = { outputLatency: out, baseLatency: 0.0053 } as AudioContext
    expect(Math.abs(estimatedLatency(ctx, 0.0027, kind) - measured)).toBeLessThan(0.01)
  })
})

describe('learnLatency', () => {
  it('adds a lined-up take’s lag to what was learned', () => {
    expect(learnLatency(0.05, 0.03)).toBeCloseTo(0.08)
  })

  it('stays near the starting delay, so a beat off can’t be learned', () => {
    expect(learnLatency(0.1, 0.1)).toBe(0.12)
    expect(learnLatency(0, -0.3)).toBe(-0.12)
  })
})
