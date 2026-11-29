import { nativeImage, NativeImage } from 'electron'
import { FIRST_MACOS_WITH_MENU_ICONS } from '../constants'

const showsMenuIcons =
  process.platform === 'darwin' &&
  Number.parseInt(process.getSystemVersion(), 10) >= FIRST_MACOS_WITH_MENU_ICONS

/** An SF Symbol to show beside a menu item, as Apple's own menus do; none before macOS 26. */
export const menuSymbol = (name: string): { icon: NativeImage } | Record<string, never> =>
  showsMenuIcons ? { icon: nativeImage.createMenuSymbol(name) } : {}
