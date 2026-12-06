import { KeyboardEvent, MouseEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CopyKey, t } from '@shared/copy'
import { ChordFeel, GuitarFeel, guitarFeel, pianoFeel } from '../../state/song/project'
import { Icon, IconName } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { raised } from '../ui/Raised'
import { EDGE_PX, GAP_PX } from '../ui/Tooltip/constants'
import { useOutsideClose } from '../ui/useOutsideClose'

/**
 * A way of playing shown as one icon. The guitar's two (strummed, picked) each hold a
 * few styles in a menu, so the toolbar stays at two icons however many styles there are.
 */
interface Family {
  main: Extract<ChordFeel, IconName>
  menu?: { label: CopyKey; styles: readonly GuitarFeel[] }
}

const FAMILIES: Record<'guitar' | 'piano', readonly Family[]> = {
  guitar: [
    {
      main: 'strum',
      menu: { label: 'instrumental.more.strum', styles: ['gentle', 'strum', 'driving'] }
    },
    { main: 'pick', menu: { label: 'instrumental.more.pick', styles: ['pick', 'rolling'] } }
  ],
  piano: [{ main: 'chords' }, { main: 'flowing' }]
}

// Each instrument reads a bar set on the other as its nearest.
const READ = { guitar: guitarFeel, piano: pianoFeel } as const

const stylesOf = (family: Family): readonly ChordFeel[] => family.menu?.styles ?? [family.main]

interface Props {
  instrument: 'guitar' | 'piano'
  /** How each selected bar is played. */
  selected: ChordFeel[]
  disabled: boolean
  onFeel(feel: ChordFeel): void
}

interface Open {
  family: Family
  anchor: HTMLElement
  /** Where focus goes back to when the menu closes: the bars, or the caret for keys. */
  returnTo: Element | null
}

// A click on a tool leaves focus in the bars, so the next key still edits them.
const keepFocus = (e: MouseEvent): void => e.preventDefault()

/** How the selected bars are played: one icon per way, with its styles behind a caret. */
export function FeelChoice({ instrument, selected, disabled, onFeel }: Props): React.JSX.Element {
  const [open, setOpen] = useState<Open | null>(null)
  const styles = selected.map(READ[instrument])
  const shared = styles.every((s) => s === styles[0]) ? styles[0] : undefined
  const close = (refocus: boolean): void => {
    if (refocus) (open?.returnTo as HTMLElement | null)?.focus()
    setOpen(null)
  }
  return (
    <span className="feel-choice" role="group" aria-label={t('instrumental.feel')}>
      {FAMILIES[instrument].map((family) => {
        const inFamily = styles.every((s) => stylesOf(family).includes(s))
        const style = inFamily && shared !== family.main ? shared : undefined
        const name = t(`instrumental.${family.main}`)
        return (
          <span key={family.main} className="feel-family">
            <IconButton
              onMouseDown={keepFocus}
              icon={family.main}
              label={name}
              title={
                style
                  ? t('instrumental.playing', { feel: name, style: t(`instrumental.${style}`) })
                  : undefined
              }
              aria-pressed={inFamily}
              disabled={disabled}
              onClick={() => onFeel(family.main)}
            />
            {family.menu && (
              <IconButton
                onMouseDown={keepFocus}
                className="feel-more"
                icon="chevronDown"
                iconSize="secondary"
                label={t(family.menu.label)}
                aria-haspopup="menu"
                aria-expanded={open?.family === family}
                disabled={disabled}
                onClick={(e) =>
                  setOpen(
                    open?.family === family
                      ? null
                      : { family, anchor: e.currentTarget, returnTo: document.activeElement }
                  )
                }
              />
            )}
          </span>
        )
      })}
      {open?.family.menu && (
        <StyleMenu
          label={t(open.family.menu.label)}
          styles={open.family.menu.styles}
          playing={shared}
          anchor={open.anchor}
          onChoose={(feel) => {
            onFeel(feel)
            close(true)
          }}
          onClose={close}
        />
      )}
    </span>
  )
}

interface MenuProps {
  label: string
  styles: readonly GuitarFeel[]
  /** The style every selected bar plays, if they share one. */
  playing: ChordFeel | undefined
  anchor: HTMLElement
  onChoose(feel: GuitarFeel): void
  /** `refocus` when closed from the keyboard, so focus returns where it was. */
  onClose(refocus: boolean): void
}

function StyleMenu({
  label,
  styles,
  playing,
  anchor,
  onChoose,
  onClose
}: MenuProps): React.JSX.Element {
  const wrapper = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  // Under the caret, or above it near the bottom of the window, as the take picker sits.
  // On the page itself, so the panel's scrolling can't cut it off.
  useLayoutEffect(() => {
    const box = wrapper.current
    if (!box) return
    const r = anchor.getBoundingClientRect()
    const below = r.bottom + GAP_PX
    const fits = below + box.offsetHeight + EDGE_PX <= window.innerHeight
    const left = Math.min(r.left, window.innerWidth - box.offsetWidth - EDGE_PX)
    setPlace({
      left: Math.max(EDGE_PX, left),
      top: fits ? below : r.top - GAP_PX - box.offsetHeight
    })
  }, [anchor])
  // The caret keeps its own click: pressing it again closes the menu by itself.
  useOutsideClose(wrapper, true, (target) => {
    if (!anchor.contains(target)) onClose(target === document)
  })
  const items = (): HTMLElement[] =>
    Array.from(wrapper.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])
  useEffect(() => {
    const all = items()
    ;(all.find((el) => el.getAttribute('aria-checked') === 'true') ?? all[0])?.focus()
  }, [])

  // Arrows, Home and End move between the styles; Escape and Tab leave the menu.
  const onKey = (e: KeyboardEvent): void => {
    // The menu sits inside the chart's bars in React's tree; their keys aren't its keys.
    // That also keeps Escape from the document, so it's handled here.
    e.stopPropagation()
    if (e.key === 'Escape') return onClose(true)
    if (e.key === 'Tab') return onClose(false)
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const next = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    all[next].focus()
  }

  return createPortal(
    <div
      ref={wrapper}
      className={`feel-menu ${raised}`}
      role="menu"
      aria-label={label}
      // Runtime geometry: measured against the caret on screen.
      style={place ?? { visibility: 'hidden' }}
      onKeyDown={onKey}
    >
      {styles.map((style) => (
        <button
          key={style}
          type="button"
          role="menuitemradio"
          aria-checked={style === playing}
          tabIndex={-1}
          className="feel-style"
          onClick={() => onChoose(style)}
        >
          <span className="feel-style-check">
            {style === playing && <Icon name="check" size="secondary" />}
          </span>
          <span className="feel-style-name">{t(`instrumental.${style}`)}</span>
          <span className="feel-style-hint">{t(`instrumental.hint.${style}`)}</span>
        </button>
      ))}
    </div>,
    document.body
  )
}
