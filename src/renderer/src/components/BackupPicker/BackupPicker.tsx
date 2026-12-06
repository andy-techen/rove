import { t } from '@shared/copy'
import { BACKUP_VOICES, type BackupVoice } from '../../audio/backup/backupVoice'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { HelpTip } from '../ui/HelpTip'
import { cx } from '../ui/cx'
import './BackupPicker.css'

/** A backup the singer sings themselves, or one Rove sings from the lead. */
export type BackupChoice = 'sing' | BackupVoice

// Most songs gain most from the lead sung again: the backup a record starts with.
const SUGGESTED: BackupChoice = 'same'

interface Props {
  leadName: string
  /** Harmonies follow the song's key; without one, only the others can be made. */
  hasKey: boolean
  onPick(choice: BackupChoice): void
  onClose(): void
}

/** Picks what kind of backup to add under a lead. */
export function BackupPicker({ leadName, hasKey, onPick, onClose }: Props): React.JSX.Element {
  const choices: BackupChoice[] = ['sing', ...BACKUP_VOICES]
  return (
    <Dialog
      title={t('backup.title', { lead: leadName })}
      closeLabel={t('backup.close')}
      onClose={onClose}
      sizeKey="backupPicker"
      className="backup-picker"
    >
      <ul className="backup-choices">
        {choices.map((choice) => {
          const blocked = !hasKey && choice !== 'sing' && choice !== 'same'
          return (
            <li key={choice} className={cx('backup-choice', choice === SUGGESTED && 'suggested')}>
              <Button
                variant={choice === SUGGESTED ? 'primary' : 'secondary'}
                icon={choice === SUGGESTED ? 'sparkle' : undefined}
                disabled={blocked}
                title={blocked ? t('backup.needsKey') : undefined}
                onClick={() => onPick(choice)}
              >
                {t(`backup.choices.${choice}.label`)}
              </Button>
              <HelpTip text={t(`backup.choices.${choice}.hint`)} />
              {choice === SUGGESTED && (
                <span className="backup-suggested">{t('backup.suggested')}</span>
              )}
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
