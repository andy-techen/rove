// The app's colour theme (View ▸ Appearance or the top bar), text size and waveform style
// (Settings).

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

export const TEXT_SIZES = ['small', 'medium', 'large'] as const
export type TextSize = (typeof TEXT_SIZES)[number]

export const WAVEFORM_STYLES = ['filled', 'bars'] as const
export type WaveformStyle = (typeof WAVEFORM_STYLES)[number]

export const APPEARANCE_CHANNELS = {
  set: 'appearance:set',
  changed: 'appearance:changed',
  setTextSize: 'appearance:setTextSize',
  textSizeChanged: 'appearance:textSizeChanged',
  setWaveform: 'appearance:setWaveform',
  waveformChanged: 'appearance:waveformChanged'
} as const

/** The theme one click on the top bar's button moves to. */
export const nextTheme = (theme: Theme): Theme =>
  THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]

/** A stored or sent theme, falling back to following the system. */
export const parseTheme = (raw: unknown): Theme =>
  (THEMES as readonly unknown[]).includes(raw) ? (raw as Theme) : 'system'

/** A stored or sent text size, falling back to medium. */
export const parseTextSize = (raw: unknown): TextSize =>
  (TEXT_SIZES as readonly unknown[]).includes(raw) ? (raw as TextSize) : 'medium'

/** A stored or sent waveform style, falling back to filled. */
export const parseWaveformStyle = (raw: unknown): WaveformStyle =>
  (WAVEFORM_STYLES as readonly unknown[]).includes(raw) ? (raw as WaveformStyle) : 'filled'
