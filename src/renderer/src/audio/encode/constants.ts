import { QUALITY_HIGH, QUALITY_MEDIUM, type Quality } from 'mediabunny'
import type { ExportQuality } from '@shared/preferences/exporting'
import type { BitDepth } from './wav'

// WAV
// The format code for plain integer PCM, the only kind Rove writes or reads.
export const PCM_FORMAT = 1
export const BITS_PER_BYTE = 8
// The canonical 44-byte RIFF/WAVE header; encodeWav's offsets follow its layout.
// http://soundfile.sapp.org/doc/WaveFormat/
export const HEADER_BYTES = 44
export const FMT_CHUNK_BYTES = 16
// Largest positive and negative integer sample at each depth.
export const FULL_SCALE: Record<BitDepth, { positive: number; negative: number }> = {
  16: { positive: 0x7fff, negative: 0x8000 },
  24: { positive: 0x7fffff, negative: 0x800000 }
}

// MP3
// LAME works in 1152-sample frames; whole frames per chunk keep its buffers tidy.
export const MP3_FRAME = 1152
export const FRAMES_PER_CHUNK = 64
export const INT16_MAX = 0x7fff

// MP4
/**
 * Frames per second. The picture only changes when a lyric line does, but social apps
 * expect a normal frame rate; a constant 24 plays everywhere, and a still frame costs
 * almost nothing to encode.
 */
export const FRAME_RATE = 24
/**
 * Seconds between full pictures. The frame is a still picture with lyric changes, so a
 * full picture every 2 seconds (the encoder's default) made up most of the file; this
 * cuts a picture-background video to about a third, and scrubbing still feels quick.
 */
export const KEY_FRAME_INTERVAL_SEC = 10

// Export quality
/**
 * How each format is encoded at each quality. Best is the top of each format: 24-bit WAV
 * for headroom, 320 kbps (the top MP3 rate). Smaller is still clean to most ears: 16-bit
 * is CD quality, 192 kbps is about 40% smaller, and a medium video holds a still picture well.
 */
export const ENCODING: Record<
  ExportQuality,
  { wavBits: BitDepth; mp3Kbps: number; mp4Quality: Quality }
> = {
  best: { wavBits: 24, mp3Kbps: 320, mp4Quality: QUALITY_HIGH },
  smaller: { wavBits: 16, mp3Kbps: 192, mp4Quality: QUALITY_MEDIUM }
}
