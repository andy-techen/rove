// The window
// Size on first launch (after that it reopens as it was left), and the smallest that
// still fits the timeline and mixer.
export const WINDOW = { width: 1200, height: 800, minWidth: 640, minHeight: 480 }
// How much of a saved window must land on a display for it to reopen there.
export const MIN_VISIBLE_WINDOW = 100

// Menus
// macOS 26 is where Apple's menus started showing an icon beside items; on earlier
// versions an icon looks out of place, so menus stay plain there.
export const FIRST_MACOS_WITH_MENU_ICONS = 26
