import { useEffect, useRef, useState } from 'react'
import { t } from '@shared/copy'
import { IconButton } from '../ui/IconButton'
import { useOutsideClose } from '../ui/useOutsideClose'

export interface MenuItem {
  label: string
  onSelect(): void
  danger?: boolean
}

/** The less common things to do with an export, behind a "more" button. */
export function ExportMenu({ items }: { items: MenuItem[] }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useOutsideClose(wrapper, open, () => setOpen(false))
  useEffect(() => {
    if (open) menu.current?.querySelector('button')?.focus()
  }, [open])
  return (
    <div className="exports-menu-wrapper" ref={wrapper}>
      <IconButton
        icon="more"
        iconSize="secondary"
        label={t('exports.more')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      />
      {open && (
        <div className="exports-menu raised" role="menu" ref={menu}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? 'exports-menu-item danger' : 'exports-menu-item'}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
