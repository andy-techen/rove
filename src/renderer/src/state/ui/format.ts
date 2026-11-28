import { t } from '@shared/copy'
import { BYTES_PER_KB, MS_PER_SEC, SEC_PER_MIN } from '@shared/units'
import { DAY, HOUR, WEEK } from './constants'

/** A length of time as minutes and seconds: "1:05". */
export function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / SEC_PER_MIN)}:${String(whole % SEC_PER_MIN).padStart(2, '0')}`
}

/** The transport timer: minutes always two digits, so the readout doesn't shift as it plays. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const minutes = String(Math.floor(whole / SEC_PER_MIN)).padStart(2, '0')
  return `${minutes}:${String(whole % SEC_PER_MIN).padStart(2, '0')}`
}

/** The milliseconds after the timer's seconds: ".345". */
export function formatMillis(seconds: number): string {
  // Rounded to a microsecond first, so 0.07 doesn't come out as .069.
  const ms = Math.floor(Math.round(Math.max(0, seconds) * MS_PER_SEC * MS_PER_SEC) / MS_PER_SEC)
  return `.${String(ms % MS_PER_SEC).padStart(3, '0')}`
}

/** When a song was last changed, in words for the last week: "Today", "3 days ago". */
export function relativeTime(modifiedAt: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - modifiedAt)
  if (diff < HOUR) return t('songbook.justNow')
  if (diff < DAY) return t('songbook.today')
  if (diff < 2 * DAY) return t('songbook.yesterday')
  if (diff < WEEK) return t('songbook.daysAgo', { days: Math.floor(diff / DAY) })
  return new Date(modifiedAt).toLocaleDateString()
}

const SIZE_UNITS = ['kb', 'mb', 'gb'] as const

/** A file size as Finder shows it: "820 KB", "12.4 MB", "1.2 GB". */
export function formatSize(bytes: number): string {
  let value = Math.max(0, bytes) / BYTES_PER_KB
  let unit = 0
  while (value >= BYTES_PER_KB && unit < SIZE_UNITS.length - 1) {
    value /= BYTES_PER_KB
    unit++
  }
  // Whole numbers for KB and from 10 up; one decimal below that.
  const count = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
  return t(`exports.sizes.${SIZE_UNITS[unit]}`, { count })
}
