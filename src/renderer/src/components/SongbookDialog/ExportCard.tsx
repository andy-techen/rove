import { t } from '@shared/copy'
import type { ExportItem } from '@shared/exportFormats'
import { formatSize, relativeTime } from '../../state/ui/format'
import { ExportPlayer } from '../ExportPlayer'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'

interface Props {
  item: ExportItem
  onShare(): void
  onReveal(): void
  onSaveCopy(): void
  onDelete(): void
  /** For a missing export: point at where it is now, or take it off the list. */
  onFind(): void
  onForget(): void
}

/** One export in the library: it plays in place, with what you can do with it. */
export function ExportCard({
  item,
  onShare,
  onReveal,
  onSaveCopy,
  onDelete,
  onFind,
  onForget
}: Props): React.JSX.Element {
  const details = [
    relativeTime(item.exportedAt),
    item.sizeBytes === null ? null : formatSize(item.sizeBytes)
  ].filter(Boolean)
  if (item.missing) {
    return (
      <li className="exports-card">
        <div className="exports-missing">
          <p>{t('exports.missing')}</p>
          <Button variant="quiet" size="sm" onClick={onFind}>
            {t('exports.find')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onForget}>
            {t('exports.forget')}
          </Button>
        </div>
        <div className="exports-card-info">
          <span className="exports-card-name">{item.name}</span>
          <span className="exports-card-detail">{details.join(' · ')}</span>
        </div>
      </li>
    )
  }
  return (
    <li className={item.format === 'mp4' ? 'exports-card video' : 'exports-card'}>
      <ExportPlayer id={item.id} format={item.format} name={item.name} />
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
        <IconButton
          icon="save"
          iconSize="secondary"
          label={t('exports.saveCopy')}
          onClick={onSaveCopy}
        />
        {/* Apart from the rest, so it isn't hit by accident; it asks first anyway. */}
        <IconButton
          icon="delete"
          iconSize="secondary"
          className="exports-card-delete"
          label={t('exports.delete')}
          onClick={onDelete}
        />
      </div>
    </li>
  )
}
