import { ExportFormat, isExportFormat } from '@shared/exportFormats'
import type { ExportLoudness } from '../../audio/export/exportMix'
import type { ExportOptions } from './useExport'
import { LYRICS_SIZES, WORDS_SIZES } from '../../audio/export/constants'
import { FONT_IDS } from '../../audio/export/videoFonts'
import { ALIGNS, Position } from '../../audio/export/videoLayout'
import {
  BACKGROUND_IDS,
  DEFAULT_LYRICS_STYLE,
  DEFAULT_VIDEO_BACKGROUND,
  LyricsStyle,
  PlainBackground,
  TextBox
} from '../../audio/export/videoFrame'

const SETTINGS_VERSION = 1 as const
const LOUDNESSES: readonly ExportLoudness[] = ['streaming', 'asMixed']
const COLOUR = /^#[0-9a-f]{6}$/i
// What main accepts as a picture's name inside the song's exports folder.
const PICTURE_FILE = /^pictures\/[0-9a-f]+\.[a-z]+$/

/** A video's picture settings as saved: the picture is kept in the song, by name. */
export interface SavedVideo {
  background: PlainBackground | { kind: 'picture'; file: string }
  texts: TextBox[]
  lyrics: boolean
  lyricsStyle: LyricsStyle
}

/** What an export was made with, saved beside it so it can be made again. */
export interface ExportSettings {
  version: typeof SETTINGS_VERSION
  format: ExportFormat
  loudness: ExportLoudness
  durationSec: number
  video?: SavedVideo
}

type Raw = Record<string, unknown>
const record = (raw: unknown): Raw | null =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Raw) : null
const oneOf = <T>(list: readonly T[], value: unknown): value is T =>
  (list as readonly unknown[]).includes(value)
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const colourOk = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && COLOUR.test(value))
const widthOk = (value: unknown): value is number | null =>
  value === null || (finite(value) && value > 0)

function position(raw: unknown): Position | null {
  const r = record(raw)
  return r && finite(r.x) && finite(r.y) ? { x: r.x, y: r.y } : null
}

function background(raw: unknown): SavedVideo['background'] {
  const r = record(raw)
  if (r?.kind === 'blank' && oneOf(BACKGROUND_IDS, r.id)) return { kind: 'blank', id: r.id }
  if (r?.kind === 'colour' && typeof r.colour === 'string' && COLOUR.test(r.colour)) {
    return { kind: 'colour', colour: r.colour }
  }
  if (r?.kind === 'picture' && typeof r.file === 'string' && PICTURE_FILE.test(r.file)) {
    return { kind: 'picture', file: r.file }
  }
  return DEFAULT_VIDEO_BACKGROUND
}

function textBox(raw: unknown): TextBox | null {
  const r = record(raw)
  const at = position(r?.position)
  if (!r || !at || typeof r.id !== 'string' || typeof r.text !== 'string') return null
  if (!oneOf(WORDS_SIZES, r.size) || !oneOf(FONT_IDS, r.font) || !oneOf(ALIGNS, r.align)) {
    return null
  }
  if (!colourOk(r.colour) || !widthOk(r.width)) return null
  const { id, text, colour, size, font, align, width } = r
  return { id, text, colour, size, font, align, position: at, width }
}

function lyricsStyle(raw: unknown): LyricsStyle {
  const r = record(raw)
  const at = position(r?.position)
  if (!r || !at || !oneOf(LYRICS_SIZES, r.size) || !oneOf(FONT_IDS, r.font)) {
    return DEFAULT_LYRICS_STYLE
  }
  if (!oneOf(ALIGNS, r.align) || !colourOk(r.colour) || !widthOk(r.width)) {
    return DEFAULT_LYRICS_STYLE
  }
  const { size, font, align, colour, width } = r
  return { size, font, align, colour, width, position: at }
}

function video(raw: unknown): SavedVideo | null {
  const r = record(raw)
  if (!r) return null
  const texts = Array.isArray(r.texts) ? r.texts.map(textBox) : []
  return {
    background: background(r.background),
    texts: texts.filter((box): box is TextBox => box !== null),
    lyrics: r.lyrics === true,
    lyricsStyle: lyricsStyle(r.lyricsStyle)
  }
}

/**
 * An export's saved settings, or null when they can't be used to export again. A file
 * from an older or newer Rove, or edited by hand, keeps what still makes sense.
 */
export function parseExportSettings(raw: unknown): ExportSettings | null {
  const r = record(raw)
  if (!r || !isExportFormat(r.format) || !oneOf(LOUDNESSES, r.loudness)) return null
  const durationSec = finite(r.durationSec) && r.durationSec >= 0 ? r.durationSec : 0
  const base = { version: SETTINGS_VERSION, format: r.format, loudness: r.loudness, durationSec }
  if (r.format !== 'mp4') return base
  const saved = video(r.video)
  return saved ? { ...base, video: saved } : null
}

const PICTURE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

/** The extension a picture is kept under, or null for a kind Rove doesn't keep. */
export function pictureExtension(file: File): string | null {
  return PICTURE_TYPES[file.type] ?? null
}

/**
 * The settings saved beside an export. `picture` is where the video's picture was kept;
 * without it, a picture background is saved as the default one.
 */
export function settingsOf(
  options: ExportOptions,
  durationSec: number,
  picture: string | null
): ExportSettings {
  const { format, loudness, video } = options
  const base = { version: SETTINGS_VERSION, format, loudness, durationSec }
  if (!video) return base
  const { background: bg, ...rest } = video
  const saved =
    bg.kind !== 'picture' ? bg : picture ? { kind: 'picture' as const, file: picture } : null
  return { ...base, video: { ...rest, background: saved ?? DEFAULT_VIDEO_BACKGROUND } }
}

/** Export options from saved settings, with the video's picture loaded again. */
export function optionsFrom(settings: ExportSettings, picture: File | null): ExportOptions {
  const { format, loudness, video } = settings
  if (!video) return { format, loudness }
  const { background: bg, ...rest } = video
  const background =
    bg.kind !== 'picture'
      ? bg
      : picture
        ? { kind: 'picture' as const, file: picture }
        : DEFAULT_VIDEO_BACKGROUND
  return { format, loudness, video: { ...rest, background } }
}

const PICTURE_MIME = Object.fromEntries(
  Object.entries(PICTURE_TYPES).map(([mime, ext]) => [ext, mime])
)

/** Export options from an export's settings, with its picture read back from the song. */
export async function optionsToExportAgain(
  dir: string,
  settings: ExportSettings
): Promise<ExportOptions> {
  const bg = settings.video?.background
  if (bg?.kind !== 'picture') return optionsFrom(settings, null)
  try {
    const bytes = await window.api.exports.readPicture(dir, bg.file)
    const ext = bg.file.split('.').pop() ?? ''
    const name = bg.file.split('/').pop() ?? bg.file
    return optionsFrom(settings, new File([bytes as BlobPart], name, { type: PICTURE_MIME[ext] }))
  } catch {
    // The picture went missing: the video starts on the default background instead.
    return optionsFrom(settings, null)
  }
}
