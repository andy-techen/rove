import { useState } from 'react'
import { t } from '@shared/copy'
import { songFolderName } from '@shared/songs/project'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { SearchField } from '../ui/SearchField'
import { Segmented } from '../ui/Segmented'
import { cx } from '../ui/cx'
import { NewSongDialog } from '../NewSongDialog'
import type { ExportSettings } from '../../state/song/exportSettings'
import { Explore } from './Explore'
import { Exports } from './Exports'
import { SongList } from './SongList'
import { Wishlist } from './Wishlist'
import './SongbookDialog.css'

interface Props {
  /** Folder names already open in tabs, so the Songbook can mark them and block removal. */
  openFolders: string[]
  /** Opens the song in a tab; the dialog closes itself. */
  onOpen(folder: string): void
  /** Starts a new song (opens the New Song dialog). */
  onNew(): void
  /** Opens a .rove project file as a new song. */
  onImport(): void
  /** Makes a real song from a wishlist item, keeping its artist and note. */
  onStart(name: string, artist?: string, note?: string): void
  /** Opens the song with the export dialog set up as one of its exports was made. */
  onExportAgain(dir: string, settings: ExportSettings): void
  /** The view it opens on: the song list unless asked for another. */
  initialView?: SongbookView
  onClose(): void
}

const VIEWS = ['songs', 'wishlist', 'explore', 'exports'] as const
export type SongbookView = (typeof VIEWS)[number]

/** Your songs (folders that exist), your wishlist (songs to try later) and your exports. */
export function SongbookDialog({
  openFolders,
  onOpen,
  onNew,
  onImport,
  onStart,
  onExportAgain,
  initialView = 'songs',
  onClose
}: Props): React.JSX.Element {
  const [view, setView] = useState<SongbookView>(initialView)
  const [query, setQuery] = useState('')
  const [addingWish, setAddingWish] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  // Bumped after an add so the wishlist reloads with the new item.
  const [wishlistVersion, setWishlistVersion] = useState(0)

  const addWish = async (name: string, artist?: string, note?: string): Promise<void> => {
    setAddingWish(false)
    try {
      await window.api.addToWishlist(name, artist, note)
      setAddError(null)
      setWishlistVersion((v) => v + 1)
    } catch {
      setAddError(t('songbook.wishlistError'))
    }
  }
  return (
    <Dialog
      title={t('songbook.title')}
      closeLabel={t('songbook.close')}
      onClose={onClose}
      className="songbook"
      fill
      sizeKey="songbook"
    >
      <Segmented
        className="songbook-views"
        label={t('songbook.viewsLabel')}
        options={VIEWS.map((v) => ({ value: v, label: t(`songbook.views.${v}`) }))}
        value={view}
        onChange={setView}
      />
      {/* One height for every tab, so switching tabs doesn't resize the dialog. */}
      <div className="songbook-panel">
        {view !== 'explore' && (
          <SearchField
            className="songbook-search"
            label={t('songbook.searchLabel')}
            placeholder={t('songbook.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        <div className={cx('songbook-body', view === 'explore' && 'songbook-body-explore')}>
          {view === 'songs' && <SongList openFolders={openFolders} query={query} onOpen={onOpen} />}
          {view === 'explore' && <Explore />}
          {view === 'wishlist' && (
            <Wishlist key={wishlistVersion} query={query} onStart={onStart} />
          )}
          {view === 'exports' && (
            <Exports
              query={query}
              onExportAgain={onExportAgain}
              onOpenSong={(dir) => onOpen(songFolderName(dir))}
            />
          )}
        </div>
        {view === 'songs' && (
          <div className="songbook-footer">
            <Button variant="quiet" onClick={onImport}>
              {t('songFile.import')}
            </Button>
            <Button icon="plus" onClick={onNew}>
              {t('songbook.newSong')}
            </Button>
          </div>
        )}
        {view === 'wishlist' && (
          <div className="songbook-footer">
            {addError && <p className="songbook-note songbook-error">{addError}</p>}
            <Button icon="plus" onClick={() => setAddingWish(true)}>
              {t('songbook.addToWishlistButton')}
            </Button>
          </div>
        )}
      </div>
      {addingWish && (
        <NewSongDialog
          title={t('songbook.addToWishlistButton')}
          submitLabel={t('songbook.addToWishlist')}
          onCreate={(name, artist, note) => void addWish(name, artist, note)}
          onClose={() => setAddingWish(false)}
        />
      )}
    </Dialog>
  )
}
