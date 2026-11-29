import { useEffect } from 'react'
import { t } from '@shared/copy'
import { dismissSnack, SnackTone, useSnack } from '../../../state/ui/snackbar'
import { Icon, IconName } from '../Icon'
import { IconButton } from '../IconButton'
import { SHOW_MS } from './constants'
import './Snackbar.css'

const ICONS: Record<SnackTone, IconName> = { done: 'check', note: 'info', problem: 'alert' }

/**
 * Where one-off messages appear (`showSnack`): bottom left, for a few seconds. A problem
 * stays until it's closed, and is announced straight away.
 */
export function Snackbar(): React.JSX.Element {
  const snack = useSnack()

  useEffect(() => {
    if (!snack || snack.tone === 'problem') return
    const timer = setTimeout(() => dismissSnack(snack.id), SHOW_MS)
    return () => clearTimeout(timer)
  }, [snack])

  return (
    <div className="snackbar-host" role="status" aria-live="polite">
      {snack && (
        <p
          key={snack.id}
          className={`snackbar snackbar-${snack.tone}`}
          role={snack.tone === 'problem' ? 'alert' : undefined}
        >
          <Icon name={ICONS[snack.tone]} size="secondary" />
          {snack.text}
          {snack.tone === 'problem' && (
            <IconButton
              icon="close"
              iconSize="secondary"
              label={t('snackbar.dismiss')}
              className="snackbar-close"
              onClick={() => dismissSnack(snack.id)}
            />
          )}
        </p>
      )}
    </div>
  )
}
