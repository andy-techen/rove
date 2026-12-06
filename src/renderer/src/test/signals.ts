// Synthetic audio for tests: tones, sung-like notes, silence, and joining them up.

const RATE = 48000

const samples = (seconds: number, rate: number, at: (i: number) => number) =>
  Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => at(i))

export const silence = (seconds: number, rate = RATE) =>
  new Float32Array(Math.round(seconds * rate))

/** A pure sine. */
export const tone = (hz: number, seconds: number, amp = 0.3, rate = RATE) =>
  samples(seconds, rate, (i) => amp * Math.sin((2 * Math.PI * hz * i) / rate))

/** A sung-like tone: a fundamental with a few weaker harmonics. */
export const voice = (hz: number, seconds: number, rate = RATE) =>
  samples(seconds, rate, (i) => {
    const t = (2 * Math.PI * hz * i) / rate
    return 0.25 * Math.sin(t) + 0.12 * Math.sin(2 * t) + 0.06 * Math.sin(3 * t)
  })

/**
 * A sung vowel: pulses at `hz`, as the vocal folds make them, shaped by resonances of the
 * throat and mouth (formants) at `formants` Hz, which stay put whatever note is sung.
 */
export const vowel = (hz: number, seconds: number, formants = [800, 2400], rate = RATE) => {
  const pulses = samples(seconds, rate, (i) =>
    Math.floor(((i + 1) * hz) / rate) > Math.floor((i * hz) / rate) ? 1 : 0
  )
  const out = new Float32Array(pulses.length)
  formants.forEach((f, k) => {
    // A two-pole resonance, about a tenth of its frequency wide.
    const r = Math.exp((-Math.PI * f * 0.1) / rate)
    const c = 2 * r * Math.cos((2 * Math.PI * f) / rate)
    let [y1, y2] = [0, 0]
    for (let i = 0; i < pulses.length; i++) {
      const y = pulses[i] + c * y1 - r * r * y2
      out[i] += (0.05 * y) / (k + 1)
      ;[y2, y1] = [y1, y]
    }
  })
  return out
}

export const join = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0)
  return out
}

/** A mono AudioBuffer holding these samples, for code that reads buffers without playing them. */
export const bufferOf = (data: Float32Array, rate = RATE) =>
  ({
    sampleRate: rate,
    numberOfChannels: 1,
    length: data.length,
    duration: data.length / rate,
    getChannelData: () => data
  }) as unknown as AudioBuffer
