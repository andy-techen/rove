// The fonts a video's words and lyrics can be set in: the renderer draws with them, and
// the main process keeps the singer's default one (Settings ▸ Exports).

/** Which writing a font is made for: it decides the sample the picker shows. */
export type FontScript = 'latin' | 'chinese'

interface Font {
  /** Installed families to try, in order; a Windows stand-in may follow the Mac one. */
  families: readonly string[]
  generic: 'serif' | 'sans-serif' | 'cursive' | 'monospace'
  script: FontScript
}

/**
 * The fonts words and lyrics can be set in. The video is drawn on this machine and nothing
 * is downloaded, so these are fonts macOS ships, some of them only once the Mac has
 * fetched them (most Chinese ones); `installedFonts` hides any that aren't there. Each
 * falls back to a font of the same kind, so text never goes missing. `clean` has no
 * families: it's the app's own typeface.
 */
export const FONTS = {
  clean: { families: [], generic: 'sans-serif', script: 'latin' },
  classic: { families: ['Iowan Old Style', 'Georgia'], generic: 'serif', script: 'latin' },
  elegant: { families: ['Didot', 'Bodoni 72'], generic: 'serif', script: 'latin' },
  modern: { families: ['Futura', 'Century Gothic'], generic: 'sans-serif', script: 'latin' },
  rounded: { families: ['Arial Rounded MT Bold'], generic: 'sans-serif', script: 'latin' },
  headline: { families: ['DIN Condensed', 'Bahnschrift'], generic: 'sans-serif', script: 'latin' },
  poster: { families: ['Impact', 'Arial Black'], generic: 'sans-serif', script: 'latin' },
  handwritten: { families: ['Bradley Hand', 'Segoe Print'], generic: 'cursive', script: 'latin' },
  notebook: { families: ['Noteworthy', 'Ink Free'], generic: 'cursive', script: 'latin' },
  marker: { families: ['Marker Felt', 'Comic Sans MS'], generic: 'cursive', script: 'latin' },
  playful: { families: ['Chalkboard SE', 'Comic Sans MS'], generic: 'cursive', script: 'latin' },
  chalk: { families: ['Chalkduster'], generic: 'cursive', script: 'latin' },
  script: { families: ['Snell Roundhand', 'Brush Script MT'], generic: 'cursive', script: 'latin' },
  fairytale: { families: ['Luminari', 'Papyrus'], generic: 'serif', script: 'latin' },
  typewriter: {
    families: ['American Typewriter', 'Courier New'],
    generic: 'monospace',
    script: 'latin'
  },
  heiti: {
    families: ['PingFang SC', 'PingFang TC', 'Hiragino Sans GB', 'Microsoft YaHei'],
    generic: 'sans-serif',
    script: 'chinese'
  },
  songti: {
    families: ['Songti SC', 'Songti TC', 'STSong', 'SimSun'],
    generic: 'serif',
    script: 'chinese'
  },
  kaiti: {
    families: ['Kaiti SC', 'Kaiti TC', 'STKaiti', 'KaiTi'],
    generic: 'serif',
    script: 'chinese'
  },
  yuanti: { families: ['Yuanti SC', 'Yuanti TC'], generic: 'sans-serif', script: 'chinese' },
  xingkai: { families: ['Xingkai SC', 'Xingkai TC'], generic: 'cursive', script: 'chinese' },
  hannotate: { families: ['Hannotate SC', 'Hannotate TC'], generic: 'cursive', script: 'chinese' },
  hanzipen: { families: ['HanziPen SC', 'HanziPen TC'], generic: 'cursive', script: 'chinese' },
  wawati: { families: ['Wawati SC', 'Wawati TC'], generic: 'cursive', script: 'chinese' },
  libian: { families: ['Libian SC', 'Libian TC'], generic: 'serif', script: 'chinese' },
  weibei: { families: ['Weibei SC', 'Weibei TC'], generic: 'serif', script: 'chinese' }
} as const satisfies Record<string, Font>
export type FontId = keyof typeof FONTS
export const FONT_IDS = Object.keys(FONTS) as FontId[]
export const DEFAULT_FONT: FontId = 'clean'

export const isFontId = (raw: unknown): raw is FontId =>
  typeof raw === 'string' && Object.hasOwn(FONTS, raw)
