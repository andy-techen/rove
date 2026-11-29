import { t } from '@shared/copy'
import type { TakeOffer } from '../../state/transport/useTransport'

/** What syncing a harmony would change, as its offer's tooltip. */
export function harmonyOfferTitle(offer: TakeOffer): string {
  if (!offer.phrases) return t('transport.harmonySync.volume')
  return t(offer.volume === null ? 'transport.harmonySync.timing' : 'transport.harmonySync.both')
}
