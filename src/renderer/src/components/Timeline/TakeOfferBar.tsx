import { t } from '@shared/copy'
import type { TakeOffer } from '../../state/transport/useTransport'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import { Tooltip } from '../ui/Tooltip'

interface Props {
  offer: TakeOffer
  onApply(): void
  onDismiss(): void
}

function titleOf(offer: TakeOffer): string {
  if (!offer.phrases) return t('transport.harmonySync.volume')
  return t(offer.volume === null ? 'transport.harmonySync.timing' : 'transport.harmonySync.both')
}

/**
 * Offers to sync a just-recorded harmony with the lead at the top left of its lane, where
 * it stays whole and in view however short the clip is.
 */
export function TakeOfferBar({ offer, onApply, onDismiss }: Props): React.JSX.Element {
  return (
    <span
      className="take-offer"
      // Pressing the offer isn't a click on the lane (a seek) or the start of a box.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <Tooltip text={titleOf(offer)}>
        <Button variant="quiet" size="sm" icon="syncHarmony" onClick={onApply}>
          {t('transport.harmonySync.apply')}
        </Button>
      </Tooltip>
      <IconButton
        icon="close"
        iconSize="secondary"
        label={t('transport.keepTake')}
        onClick={onDismiss}
      />
    </span>
  )
}
