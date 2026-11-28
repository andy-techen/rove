import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/copy'
import type { ExportItem } from '@shared/exportFormats'
import { formatSize } from '../../state/ui/format'
import { SongbookDialog } from '.'

const item = (songName: string, format: ExportItem['format'], extra = {}): ExportItem => ({
  dir: `/songs/${songName}`,
  file: `${songName} 2026-11-28.${format}`,
  songName,
  format,
  sizeBytes: 2_000_000,
  modifiedAt: Date.now(),
  settings: null,
  ...extra
})

const settings = { version: 1, format: 'mp3', loudness: 'asMixed', durationSec: 65 }
const moon = item('Moon River', 'mp4')
const fly = item('Fly Away', 'mp3', { settings })

function renderExports() {
  const props = {
    openFolders: [],
    onOpen: vi.fn(),
    onNew: vi.fn(),
    onImport: vi.fn(),
    onStart: vi.fn(),
    onExportAgain: vi.fn(),
    onClose: vi.fn()
  }
  render(<SongbookDialog {...props} initialView="exports" />)
  return props
}

const card = async (name: string) =>
  within((await screen.findByText(name)).closest('li') as HTMLElement)
const showKind = (kind: 'all' | 'video' | 'audio') =>
  userEvent.click(screen.getByRole('button', { name: t(`exports.kinds.${kind}`) }))

describe('Songbook exports', () => {
  beforeEach(() => vi.mocked(window.api.exports.list).mockResolvedValue([moon, fly]))
  afterEach(() => vi.clearAllMocks())

  it('lists every export with its length and size, and the total', async () => {
    renderExports()
    const row = await card('Fly Away')
    expect(row.getByText(new RegExp(`1:05 · ${formatSize(2_000_000)}`))).toBeInTheDocument()
    const size = formatSize(4_000_000)
    expect(screen.getByText(t('exports.summary', { count: 2, size }))).toBeInTheDocument()
    expect(row.getByRole('button', { name: t('exports.play', { name: 'Fly Away' }) })).toBeEnabled()
  })

  it('marks which tiles are audio, and plays a video full screen', async () => {
    const requestFullscreen = vi.fn(async () => {})
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    renderExports()
    const audio = await card('Fly Away')
    expect(audio.getByText(t('exports.kindAudio', { format: 'MP3' }))).toBeInTheDocument()
    expect(audio.queryByRole('button', { name: t('exports.fullScreen') })).not.toBeInTheDocument()
    const video = await card('Moon River')
    await userEvent.click(video.getByRole('button', { name: t('exports.fullScreen') }))
    expect(requestFullscreen).toHaveBeenCalled()
  })

  it('shows only videos or only audio when asked', async () => {
    renderExports()
    await screen.findByText('Moon River')
    await showKind('audio')
    expect(screen.queryByText('Moon River')).not.toBeInTheDocument()
    await showKind('video')
    expect(screen.getByText('Moon River')).toBeInTheDocument()
    expect(screen.queryByText('Fly Away')).not.toBeInTheDocument()
  })

  it('finds exports by song name', async () => {
    renderExports()
    await screen.findByText('Moon River')
    await userEvent.type(screen.getByRole('searchbox'), 'fly')
    expect(screen.queryByText('Moon River')).not.toBeInTheDocument()
  })

  it.each([
    ['exports.share', 'share'],
    ['exports.reveal', 'reveal']
  ] as const)('%s acts on that export', async (label, call) => {
    renderExports()
    await userEvent.click((await card('Moon River')).getByRole('button', { name: t(label) }))
    expect(window.api.exports[call]).toHaveBeenCalledWith(moon)
  })

  it('says so when an export has been moved away', async () => {
    vi.mocked(window.api.exports.reveal).mockRejectedValueOnce(new Error('gone'))
    renderExports()
    await userEvent.click(
      (await card('Moon River')).getByRole('button', { name: t('exports.reveal') })
    )
    expect(await screen.findByText(t('exports.actionFailed'))).toBeInTheDocument()
  })

  it('exports again with the settings it was made with', async () => {
    const props = renderExports()
    const again = (await card('Fly Away')).getByRole('button', { name: t('exports.exportAgain') })
    await userEvent.click(again)
    expect(props.onExportAgain).toHaveBeenCalledWith(fly.dir, settings)
    const without = (await card('Moon River')).getByRole('button', {
      name: t('exports.exportAgain')
    })
    expect(without).toBeDisabled()
  })

  it('asks before deleting, then moves the export to the Trash', async () => {
    renderExports()
    const row = await card('Moon River')
    await userEvent.click(row.getByRole('button', { name: t('exports.more') }))
    await userEvent.click(screen.getByRole('menuitem', { name: t('exports.delete') }))
    expect(window.api.exports.trash).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: t('exports.delete') }))
    expect(window.api.exports.trash).toHaveBeenCalledWith(moon)
    expect(screen.queryByText('Moon River')).not.toBeInTheDocument()
  })

  it('opens the song an export came from', async () => {
    const props = renderExports()
    await userEvent.click(
      (await card('Moon River')).getByRole('button', { name: t('exports.more') })
    )
    await userEvent.click(screen.getByRole('menuitem', { name: t('exports.openSong') }))
    expect(props.onOpen).toHaveBeenCalledWith('Moon River')
  })

  it('says where exports will show up before there are any', async () => {
    vi.mocked(window.api.exports.list).mockResolvedValueOnce([])
    renderExports()
    expect(await screen.findByText(t('exports.empty'))).toBeInTheDocument()
  })
})
