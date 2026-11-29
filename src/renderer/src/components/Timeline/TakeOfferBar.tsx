import { t } from '@shared/copy'
import { Button } from '../ui/Button'
import type { IconName } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { Tooltip } from '../ui/Tooltip'

interface Props {
  icon: IconName
  label: string
  /** What applying it does, as its tooltip. */
  title: string
  /** Rove is working on it: the button waits. */
  busy?: boolean
  onApply(): void
  onDismiss(): void
}

/**
 * Offers to do something for a just-recorded take (sync it with the lead, pick its best
 * lines) at the top left of its lane, where it stays whole and in view however short the
 * clip is.
 */
export function TakeOfferBar({
  icon,
  label,
  title,
  busy = false,
  onApply,
  onDismiss
}: Props): React.JSX.Element {
  return (
    <span
      className="take-offer"
      // Pressing the offer isn't a click on the lane (a seek) or the start of a box.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <Tooltip text={title}>
        <Button variant="quiet" size="sm" icon={icon} onClick={onApply} disabled={busy}>
          {label}
        </Button>
      </Tooltip>
      <IconButton
        icon="close"
        iconSize="secondary"
        label={t('transport.keepTake')}
        onClick={onDismiss}
        disabled={busy}
      />
    </span>
  )
}
