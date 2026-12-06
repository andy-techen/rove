import type { CSSProperties } from 'react'
import { t } from '@shared/copy'
import type { BackupLine } from '../../state/song/backupLines'
import { cx } from '../ui/cx'

interface Props {
  lines: BackupLine[]
  pxPerSec: number
  scrollX: number
  disabled: boolean
  onToggle(line: BackupLine): void
}

/** A backup lane's lines, each a switch: on where the backup sings with the lead. */
export function BackupLines({
  lines,
  pxPerSec,
  scrollX,
  disabled,
  onToggle
}: Props): React.JSX.Element {
  return (
    <div className="backup-lines" role="group" aria-label={t('backup.lines')}>
      {lines.map((line) => {
        const label = t(line.on ? 'backup.lineOn' : 'backup.lineOff')
        return (
          <button
            key={line.start}
            type="button"
            className={cx('backup-line', line.on && 'on')}
            // Runtime geometry: where the line sits in the visible part of the timeline.
            style={
              {
                left: line.start * pxPerSec - scrollX,
                width: (line.end - line.start) * pxPerSec
              } as CSSProperties
            }
            aria-pressed={line.on}
            aria-label={label}
            title={label}
            disabled={disabled}
            // Pressing it isn't a click on the lane (a seek) or the start of a box.
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onToggle(line)
            }}
          />
        )
      })}
    </div>
  )
}
