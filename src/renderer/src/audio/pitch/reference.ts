import { fft, hann as hannWindow } from '../dsp/fft'
import { downsampleForAnalysis, nextTick } from '../dsp/resample'
import { parabolicOffset } from '../dsp/peakFit'
import { AudioSource } from '../dsp/audioSource'
import { hzToMidi } from './pitch'
import {
  CHROMA_FRAMES_PER_CHUNK,
  CHROMA_MAX_HZ,
  FFT_SIZE,
  REFERENCE_MIN_HZ,
  REFERENCE_PEAK_SHARE
} from './constants'
import { CENTS_PER_SEMITONE } from '@shared/units'

/**
 * How far the music sits from concert pitch, in semitones (-0.5 to 0.5): older records,
 * and some bands, tune a little away from A = 440, and tuning should land the voice
 * where the music is. Every clear partial in the music votes with how far it sits
 * from its nearest note; the votes go round a circle, so a note just under one
 * semitone and one just over the next agree rather than cancel.
 */
export async function detectReference(sources: AudioSource[]): Promise<number> {
  let x = 0
  let y = 0
  const re = new Float64Array(FFT_SIZE)
  const im = new Float64Array(FFT_SIZE)
  const level = new Float64Array(FFT_SIZE / 2)
  const hann = hannWindow(FFT_SIZE, true)
  for (const source of sources) {
    const { data, rate } = downsampleForAnalysis(source.channels, source.sampleRate, CHROMA_MAX_HZ)
    const lowBin = Math.ceil((REFERENCE_MIN_HZ * FFT_SIZE) / rate)
    const highBin = Math.floor((CHROMA_MAX_HZ * FFT_SIZE) / rate)
    let frame = 0
    for (let start = 0; start + FFT_SIZE <= data.length; start += FFT_SIZE) {
      for (let i = 0; i < FFT_SIZE; i++) re[i] = data[start + i] * hann[i]
      im.fill(0)
      fft(re, im)
      let loudest = 0
      for (let bin = lowBin - 1; bin <= highBin + 1; bin++) {
        level[bin] = Math.hypot(re[bin], im[bin])
        loudest = Math.max(loudest, level[bin])
      }
      for (let bin = lowBin; bin <= highBin; bin++) {
        const m = level[bin]
        if (m < REFERENCE_PEAK_SHARE * loudest || m <= level[bin - 1] || m < level[bin + 1])
          continue
        // A Hann window's peak is close to a parabola in log level.
        const offset = parabolicOffset(
          Math.log(level[bin - 1]),
          Math.log(m),
          Math.log(level[bin + 1]),
          'peak'
        )
        const midi = hzToMidi(((bin + offset) * rate) / FFT_SIZE)
        const turn = 2 * Math.PI * (midi - Math.round(midi))
        x += m * Math.cos(turn)
        y += m * Math.sin(turn)
      }
      if (++frame % CHROMA_FRAMES_PER_CHUNK === 0) await nextTick()
    }
  }
  if (x === 0 && y === 0) return 0
  const semitones = Math.atan2(y, x) / (2 * Math.PI)
  // Rounded to the cent: finer than anyone hears, and steady between listens.
  return Math.round(semitones * CENTS_PER_SEMITONE) / CENTS_PER_SEMITONE
}
