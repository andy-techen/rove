import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '@shared/copy'
import type { TakeChoice } from '../../state/song/project'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { Icon } from '../ui/Icon'
import { raised } from '../ui/Raised'
import { useOutsideClose } from '../ui/useOutsideClose'
import { placeNear } from '../ui/placeNear'

interface Props {
  choices: TakeChoice[]
  /** The take number it opens from. */
  anchor: HTMLElement
  onChoose(file: string): void
  onThroughout(file: string): void
  onClose(): void
}

/**
 * The takes a Best take line could come from. Choosing one swaps it in and plays it; the
 * notch marks Rove's pick, so the singer can always go back to it.
 */
export function TakePicker({
  choices,
  anchor,
  onChoose,
  onThroughout,
  onClose
}: Props): React.JSX.Element {
  const wrapper = useRef<HTMLDivElement>(null)
  // The take number keeps its own click: pressing it again closes the picker by itself.
  useOutsideClose(wrapper, true, (target) => !anchor.contains(target) && onClose())
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  // Under the take number, or above it near the bottom of the window. On the page itself,
  // so the timeline's scrolling can't cut it off.
  useLayoutEffect(() => {
    const box = wrapper.current
    if (!box) return
    const size = { width: box.offsetWidth, height: box.offsetHeight }
    const view = { width: window.innerWidth, height: window.innerHeight }
    setPlace(placeNear(anchor.getBoundingClientRect(), size, 'start', view))
  }, [anchor, choices.length])
  const playing = choices.find((c) => c.playing)
  return createPortal(
    <div
      ref={wrapper}
      className={cx('take-picker', raised)}
      role="group"
      aria-label={t('bestTake.lineTakes')}
      // Runtime geometry: measured against the take number on screen.
      style={place ?? { visibility: 'hidden' }}
      // Pressing in it isn't a click on the lane (a seek) or the start of a box.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {choices.map((choice) => (
        <button
          key={choice.file}
          type="button"
          className="take-choice"
          aria-pressed={choice.playing}
          aria-label={t(choice.pick ? 'bestTake.takePicked' : 'bestTake.take', {
            number: choice.number
          })}
          onClick={() => onChoose(choice.file)}
        >
          <span className="take-choice-check">
            {choice.playing && <Icon name="check" size="secondary" />}
          </span>
          {t('bestTake.take', { number: choice.number })}
          {choice.pick && (
            <span className="take-choice-pick">
              <span className="take-choice-notch" aria-hidden="true" />
              {t('bestTake.rovePick')}
            </span>
          )}
        </button>
      ))}
      {choices.length === 1 && (
        <p className="take-picker-note">
          {t('bestTake.onlyTakeNote', { number: choices[0].number })}
        </p>
      )}
      {playing && (
        <Button variant="quiet" size="sm" onClick={() => onThroughout(playing.file)}>
          {t('bestTake.throughout', { number: playing.number })}
        </Button>
      )}
    </div>,
    document.body
  )
}
