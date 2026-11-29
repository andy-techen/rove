import { CSSProperties } from 'react'
import { t } from '@shared/copy'
import { FONTS, FontId, FontScript } from '@shared/videoFonts'
import { fontFamilyOf } from '../../audio/export/videoFonts'
import { Tooltip } from '../ui/Tooltip'
import './FontGrid.css'

const SCRIPTS: FontScript[] = ['latin', 'chinese']

interface Props {
  font: FontId
  /** The fonts this machine has, to choose from. */
  fonts: FontId[]
  onFont(font: FontId): void
}

/**
 * A sample of each font in itself, so the singer sees them all at once: Latin fonts, then
 * Chinese ones. It stays open while they try a few.
 */
export function FontGrid({ font, fonts, onFont }: Props): React.JSX.Element {
  return (
    <div className="font-grid" role="group" aria-label={t('export.video.fontTip')}>
      {SCRIPTS.map((script) => {
        const ofScript = fonts.filter((id) => FONTS[id].script === script)
        if (!ofScript.length) return null
        return (
          <div key={script} className="font-grid-script">
            {ofScript.map((id) => (
              <Tooltip key={id} text={t(`export.video.fonts.${id}`)}>
                <button
                  type="button"
                  className="font-grid-sample"
                  style={{ '--words-font': fontFamilyOf(id) } as CSSProperties}
                  aria-label={t(`export.video.fonts.${id}`)}
                  aria-pressed={font === id}
                  onClick={() => onFont(id)}
                >
                  {t(`export.video.fontSamples.${script}`)}
                </button>
              </Tooltip>
            ))}
          </div>
        )
      })}
    </div>
  )
}
