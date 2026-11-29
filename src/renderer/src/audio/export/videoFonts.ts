import { DEFAULT_FONT, FONTS, FONT_IDS, FontId } from '@shared/videoFonts'
import { PROBE_PX } from './constants'

const APP_FONT_FALLBACK = 'system-ui, sans-serif'

/** The app's own typeface, so the video looks like Rove made it. */
export function appFontFamily(): string {
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-family')
  return family.trim() || APP_FONT_FALLBACK
}

/** The CSS font family for a font: what the canvas draws with and the editor types in. */
export function fontFamilyOf(font: FontId): string {
  const { families, generic } = FONTS[font]
  if (!families.length) return appFontFamily()
  return [...families.map((family) => `'${family}'`), generic].join(', ')
}

// Measured in two generic fonts: a missing family falls back to the generic and measures
// the same, while an installed one can't match both. The text has wide and narrow letters
// and a Chinese character, so Latin and Chinese fonts both show their own widths.
const PROBE_TEXT = 'mmmmwwwiiilll字'
const PROBE_GENERICS = ['monospace', 'serif'] as const

/**
 * The fonts this machine has: one with no installed family would only show its fallback,
 * so it isn't offered. `measure` gives the width of the probe text in a CSS font family.
 */
export function installedFonts(measure: (text: string, family: string) => number): FontId[] {
  const has = (family: string): boolean =>
    PROBE_GENERICS.some(
      (generic) => measure(PROBE_TEXT, `'${family}', ${generic}`) !== measure(PROBE_TEXT, generic)
    )
  return FONT_IDS.filter((id) => {
    const { families } = FONTS[id]
    return !families.length || families.some(has)
  })
}

let installed: FontId[] | null = null

/** The fonts this machine has, found once: fonts don't come and go while Rove runs. */
export function fontsOnThisMachine(): FontId[] {
  if (installed) return installed
  const ctx = document.createElement('canvas').getContext('2d')
  // jsdom can't measure text, so it offers every font.
  if (!ctx) return FONT_IDS
  installed = installedFonts((text, family) => {
    ctx.font = `${PROBE_PX}px ${family}`
    return ctx.measureText(text).width
  })
  return installed
}

/** The font new words and lyrics start in: the singer's default, if this machine has it. */
export const startingFont = (font: FontId): FontId =>
  fontsOnThisMachine().includes(font) ? font : DEFAULT_FONT
