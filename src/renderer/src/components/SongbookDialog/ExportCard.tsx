import { t } from '@shared/copy'
import type { ExportItem } from '@shared/exportFormats'
import { formatSize, relativeTime } from '../../state/ui/format'
import { ExportPlayer } from '../ExportPlayer'
import { IconButton } from '../ui/IconButton'
import { ExportMenu } from './ExportMenu'

interface Props {
  item: ExportItem
  onShare(): void
  onReveal(): void
  onSaveCopy(): void
  onDelete(): void
}

/** One export in the library: it plays in place, with what you can do with it. */
export function ExportCard({
  item,
  onShare,
  onReveal,
  onSaveCopy,
  onDelete
}: Props): React.JSX.Element {
  const details = [relativeTime(item.modifiedAt), formatSize(item.sizeBytes)]
  return (
    <li className={item.format === 'mp4' ? 'exports-card video' : 'exports-card'}>
      <ExportPlayer path={item.path} format={item.format} name={item.name} />
      <div className="exports-card-info">
        <span className="exports-card-name">{item.name}</span>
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
        <ExportMenu
          items={[
            { label: t('exports.saveCopy'), onSelect: onSaveCopy },
            { label: t('exports.delete'), onSelect: onDelete, danger: true }
          ]}
        />
      </div>
    </li>
  )
}
