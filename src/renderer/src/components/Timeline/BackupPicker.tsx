import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '@shared/copy'
import type { BackupVoice } from '../../audio/backup/backupVoice'
import { cx } from '../ui/cx'
import { HelpTip } from '../ui/HelpTip'
import { Icon } from '../ui/Icon'
import { placeNear } from '../ui/placeNear'
import { raised } from '../ui/Raised'
import { useOutsideClose } from '../ui/useOutsideClose'

/** A backup the singer sings themselves, or one Rove sings from the lead. */
export type BackupChoice = 'sing' | BackupVoice

// Most songs gain most from the lead sung again: the backup a record starts with.
const SUGGESTED: BackupChoice = 'same'

interface Props {
  leadName: string
  /** The lanes, where the picker finds the lead's name to open under. */
  anchorIn: React.RefObject<HTMLElement | null>
  leadId: string
  /** Harmonies follow the song's key; without one, only the others can be made. */
  hasKey: boolean
  /** The backup Rove is singing; the choices wait until it's added. */
  making: BackupChoice | null
  onPick(choice: BackupChoice): void
  onClose(): void
}

/** What kind of backup to add under a lead, opened beside the lead's lane. */
export function BackupPicker({
  leadName,
  anchorIn,
  leadId,
  hasKey,
  making,
  onPick,
  onClose
}: Props): React.JSX.Element {
  const wrapper = useRef<HTMLDivElement>(null)
  useOutsideClose(wrapper, true, onClose)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  // On the page itself, so the timeline's scrolling can't cut it off.
  useLayoutEffect(() => {
    const box = wrapper.current
    const anchor = anchorIn.current?.querySelector(
      `[data-track="${CSS.escape(leadId)}"] .lane-header`
    )
    if (!box || !anchor) return
    const size = { width: box.offsetWidth, height: box.offsetHeight }
    const view = { width: window.innerWidth, height: window.innerHeight }
    setPlace(placeNear(anchor.getBoundingClientRect(), size, 'start', view))
    box.querySelector('button')?.focus()
  }, [anchorIn, leadId])
  const choices: BackupChoice[] = ['same', 'above', 'below', 'sing']
  return createPortal(
    <div
      ref={wrapper}
      className={cx('backup-picker', raised)}
      role="group"
      aria-label={t('backup.title', { lead: leadName })}
      aria-busy={making !== null}
      // Runtime geometry: measured against the lead's name on screen.
      style={place ?? { visibility: 'hidden' }}
      // Pressing in it isn't a click on the lane (a seek) or the start of a box.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {choices.map((choice) => {
        const blocked = !hasKey && (choice === 'above' || choice === 'below')
        return (
          <div key={choice} className={cx('backup-choice', choice === 'sing' && 'sing')}>
            <button
              type="button"
              className="backup-choice-button"
              disabled={blocked || making !== null}
              title={blocked ? t('backup.needsKey') : undefined}
              onClick={() => onPick(choice)}
            >
              <span className="backup-choice-icon">
                {choice === SUGGESTED && <Icon name="sparkle" size="secondary" />}
              </span>
              {t(`backup.choices.${choice}.label`)}
              {choice === making ? (
                <span className="backup-choice-pick">{t('backup.making')}</span>
              ) : (
                choice === SUGGESTED && (
                  <span className="backup-choice-pick">{t('backup.suggested')}</span>
                )
              )}
            </button>
            <HelpTip text={t(`backup.choices.${choice}.hint`)} />
          </div>
        )
      })}
    </div>,
    document.body
  )
}
