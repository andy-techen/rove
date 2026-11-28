import { useEffect, useState } from 'react'
import { t } from '@shared/copy'
import type { ExportItem } from '@shared/exportFormats'
import { formatSize } from '../../state/ui/format'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Segmented } from '../ui/Segmented'
import { ExportCard } from './ExportCard'
import { matchesSearch } from './search'

const KINDS = ['all', 'video', 'audio'] as const
type Kind = (typeof KINDS)[number]

const ofKind = (item: ExportItem, kind: Kind): boolean =>
  kind === 'all' || (kind === 'video') === (item.format === 'mp4')

interface Props {
  /** What's typed in the Songbook's search box: matches the export's name. */
  query: string
}

type State = { kind: 'loading' } | { kind: 'ready'; items: ExportItem[] } | { kind: 'error' }

/** Everything in the Exports folder, newest first. */
export function Exports({ query }: Props): React.JSX.Element {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [kind, setKind] = useState<Kind>('all')
  const [deleting, setDeleting] = useState<ExportItem | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    window.api.exports.list().then(
      (items) => !cancelled && setState({ kind: 'ready', items }),
      () => !cancelled && setState({ kind: 'error' })
    )
    return () => {
      cancelled = true
    }
  }, [])

  // A file moved or deleted in Finder since the list was read can't be acted on.
  const act = (run: () => Promise<unknown>): void => {
    setError(null)
    run().catch(() => setError(t('exports.actionFailed')))
  }

  const remove = async (item: ExportItem): Promise<void> => {
    setDeleting(null)
    try {
      await window.api.exports.trash(item.path)
      setState((prev) =>
        prev.kind === 'ready'
          ? { kind: 'ready', items: prev.items.filter((other) => other.path !== item.path) }
          : prev
      )
      setError(null)
    } catch {
      setError(t('exports.deleteFailed'))
    }
  }

  if (state.kind === 'loading') return <p className="songbook-note">{t('exports.loading')}</p>
  if (state.kind === 'error') {
    return <p className="songbook-note songbook-error">{t('exports.error')}</p>
  }
  if (state.items.length === 0) return <p className="songbook-note">{t('exports.empty')}</p>

  const shown = state.items.filter(
    (item) => ofKind(item, kind) && matchesSearch({ name: item.name }, query)
  )
  const size = formatSize(state.items.reduce((sum, item) => sum + item.sizeBytes, 0))
  const count = state.items.length

  return (
    <div className="exports">
      <div className="exports-bar">
        <Segmented
          label={t('exports.kindsLabel')}
          options={KINDS.map((k) => ({ value: k, label: t(`exports.kinds.${k}`) }))}
          value={kind}
          onChange={setKind}
        />
        <span className="exports-summary">
          {count === 1 ? t('exports.summaryOne', { size }) : t('exports.summary', { count, size })}
        </span>
      </div>
      {error && <p className="songbook-note songbook-error">{error}</p>}
      {shown.length === 0 ? (
        <p className="songbook-note">{t('songbook.noMatches')}</p>
      ) : (
        <ul className="exports-grid">
          {shown.map((item) => (
            <ExportCard
              key={item.path}
              item={item}
              onShare={() => act(() => window.api.exports.share(item.path))}
              onReveal={() => act(() => window.api.exports.reveal(item.path))}
              onSaveCopy={() => act(() => window.api.exports.saveCopy(item.path))}
              onDelete={() => setDeleting(item)}
            />
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmDialog
          title={t('exports.deleteTitle')}
          message={t('exports.deleteMessage', { name: `${deleting.name}.${deleting.format}` })}
          confirmLabel={t('exports.delete')}
          danger
          sizeKey="deleteExport"
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
