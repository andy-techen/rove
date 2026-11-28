import { describe, expect, it } from 'vitest'
import { DEFAULT_LYRICS_STYLE, TextBox } from '../../audio/export/videoFrame'
import { optionsFrom, parseExportSettings, settingsOf } from './exportSettings'

const words: TextBox = {
  id: 'w1',
  text: 'Hello',
  colour: '#336699',
  size: 72,
  font: 'clean',
  align: 'center',
  position: { x: 0.5, y: 0.2 },
  width: null
}

const video = {
  background: { kind: 'picture', file: 'pictures/ab12.png' },
  texts: [words],
  lyrics: true,
  lyricsStyle: DEFAULT_LYRICS_STYLE
}

const saved = { version: 1, format: 'mp4', loudness: 'asMixed', durationSec: 180, video }

describe('parseExportSettings', () => {
  it('reads back what an export saved', () => {
    expect(parseExportSettings(saved)).toEqual(saved)
    const audio = { version: 1, format: 'mp3', loudness: 'streaming', durationSec: 3 }
    expect(parseExportSettings(audio)).toEqual(audio)
  })

  it.each([
    ['nonsense', 'hello'],
    ['an unknown format', { ...saved, format: 'flac' }],
    ['an unknown loudness', { ...saved, loudness: 'loud' }],
    ['a video without its picture settings', { ...saved, video: undefined }]
  ])('gives up on %s', (_name, raw) => {
    expect(parseExportSettings(raw)).toBeNull()
  })

  it('drops words it cannot draw and falls back for a broken style or background', () => {
    const broken = {
      ...saved,
      video: {
        ...video,
        background: { kind: 'picture', file: '../project.json' },
        texts: [words, { ...words, font: 'comic' }, { ...words, size: 1000 }],
        lyricsStyle: { ...DEFAULT_LYRICS_STYLE, colour: 'red' }
      }
    }
    expect(parseExportSettings(broken)?.video).toEqual({
      background: { kind: 'blank', id: 'goldenHour' },
      texts: [words],
      lyrics: true,
      lyricsStyle: DEFAULT_LYRICS_STYLE
    })
  })

  it('saves a video with its kept picture and brings it back the same', () => {
    const file = new File(['png'], 'me.png', { type: 'image/png' })
    const options = {
      format: 'mp4' as const,
      loudness: 'streaming' as const,
      video: { ...video, background: { kind: 'picture' as const, file } }
    }
    const saved = parseExportSettings(settingsOf(options, 3, 'pictures/ab12.png'))
    expect(saved?.video?.background).toEqual({ kind: 'picture', file: 'pictures/ab12.png' })
    expect(optionsFrom(saved!, file)).toEqual(options)
  })
})
