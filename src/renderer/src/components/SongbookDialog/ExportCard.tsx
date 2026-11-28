import { t } from '@shared/copy'
import type { ExportItem } from '@shared/exportFormats'
import type { ExportSettings } from '../../state/song/exportSettings'
import { formatDuration, formatSize, relativeTime } from '../../state/ui/format'
import { ExportPlayer } from '../ExportPlayer'
import { IconButton } from '../ui/IconButton'
import { ExportMenu } from './ExportMenu'

interface Props {
  item: ExportItem
  /** The settings it was made with, when they can make it again. */
  settings: ExportSettings | null
  onShare(): void
  onReveal(): void
  onExportAgain(): void
  onSaveCopy(): void
  onOpenSong(): void
  onDelete(): void
}

/** One export in the library: it plays in place, with what you can do with it. */
export function ExportCard({
  item,
  settings,
  onShare,
  onReveal,
  onExportAgain,
  onSaveCopy,
  onOpenSong,
  onDelete
}: Props): React.JSX.Element {
  const details = [
    relativeTime(item.modifiedAt),
    settings?.durationSec ? formatDuration(settings.durationSec) : null,
    t(`export.formats.${item.format}`),
    formatSize(item.sizeBytes)
  ].filter(Boolean)
  return (
    <li className={item.format === 'mp4' ? 'exports-card video' : 'exports-card'}>
      <ExportPlayer export={item} format={item.format} name={item.songName} />
      <div className="exports-card-info">
        <span className="exports-card-name">{item.songName}</span>
        <span className="exports-card-detail">{details.join(' · ')}</span>
      </div>
      <div className="exports-card-actions">
        <IconButton
          icon="share"
          iconSize="secondary"
          label={t('exports.share')}
          onClick={onShare}
        />
        <IconButton
          icon="folder"
          iconSize="secondary"
          label={t('exports.reveal')}
          onClick={onReveal}
        />
        <IconButton
          icon="export"
          iconSize="secondary"
          label={t('exports.exportAgain')}
          disabled={!settings}
          onClick={onExportAgain}
        />
        <ExportMenu
          items={[
            { label: t('exports.saveCopy'), onSelect: onSaveCopy },
            { label: t('exports.openSong'), onSelect: onOpenSong },
            { label: t('exports.delete'), onSelect: onDelete, danger: true }
          ]}
        />
      </div>
    </li>
  )
}
