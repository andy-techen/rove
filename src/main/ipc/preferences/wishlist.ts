import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { t } from '@shared/copy'
import {
  WISHLIST_CHANNELS,
  WishlistItem,
  cleanNote,
  cleanText,
  parseWishlist
} from '@shared/preferences/wishlist'
import { jsonStore } from '../files/jsonStore'
import { USER_DATA_FILES } from '../files/userData'

// With no file, or one we can't read, the wishlist starts empty.
const { load, save } = jsonStore<WishlistItem[]>(USER_DATA_FILES.wishlist.name, parseWishlist, [])

/** Newest first, as the Songbook shows them. */
const newestFirst = (items: WishlistItem[]): WishlistItem[] =>
  [...items].sort((a, b) => b.addedAt - a.addedAt)

/** An item with this name, and the artist and note only when they aren't blank. */
function withDetails(
  base: Pick<WishlistItem, 'id' | 'addedAt'>,
  name: string,
  artist: unknown,
  note: unknown
): WishlistItem {
  const cleanArtist = cleanText(artist)
  const cleanedNote = cleanNote(note)
  return {
    id: base.id,
    name,
    ...(cleanArtist && { artist: cleanArtist }),
    ...(cleanedNote && { note: cleanedNote }),
    addedAt: base.addedAt
  }
}

export function registerWishlistIpc(): void {
  ipcMain.handle(WISHLIST_CHANNELS.list, async () => newestFirst(await load()))

  ipcMain.handle(
    WISHLIST_CHANNELS.add,
    async (_e, name: unknown, artist: unknown, note: unknown) => {
      const cleanName = cleanText(name)
      if (!cleanName) throw new Error(t('dialogs.songNameNeeded'))
      const item = withDetails({ id: randomUUID(), addedAt: Date.now() }, cleanName, artist, note)
      const items = [...(await load()), item]
      await save(items)
      return newestFirst(items)
    }
  )

  ipcMain.handle(WISHLIST_CHANNELS.remove, async (_e, id: unknown) => {
    const items = (await load()).filter((item) => item.id !== id)
    await save(items)
    return newestFirst(items)
  })

  ipcMain.handle(
    WISHLIST_CHANNELS.update,
    async (_e, id: unknown, name: unknown, artist: unknown, note: unknown) => {
      const cleanName = cleanText(name)
      if (!cleanName) throw new Error(t('dialogs.songNameNeeded'))
      const items = (await load()).map((item) =>
        item.id === id ? withDetails(item, cleanName, artist, note) : item
      )
      await save(items)
      return newestFirst(items)
    }
  )
}
