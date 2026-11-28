import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/copy'
import type { ExportItem } from '@shared/exportFormats'
import { formatSize } from '../../state/ui/format'
import { SongbookDialog } from '.'

const item = (name: string, format: ExportItem['format'], missing = false): ExportItem => ({
  id: `id-${name}`,
  name,
  format,
  sizeBytes: missing ? null : 2_000_000,
  exportedAt: Date.now(),
  missing
})

const moon = item('Moon River', 'mp4')
const fly = item('Fly Away', 'mp3')

function renderExports() {
  const props = {
    openFolders: [],
    onOpen: vi.fn(),
    onNew: vi.fn(),
    onImport: vi.fn(),
    onStart: vi.fn(),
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

  it('lists every export with its size, and the total', async () => {
    renderExports()
    const row = await card('Fly Away')
    expect(row.getByText(new RegExp(formatSize(2_000_000)))).toBeInTheDocument()
    const size = formatSize(4_000_000)
    expect(screen.getByText(t('exports.summary', { count: 2, size }))).toBeInTheDocument()
    expect(row.getByRole('button', { name: t('exports.play', { name: 'Fly Away' }) })).toBeEnabled()
  })

  it('marks which tiles are audio, and plays a video bigger', async () => {
    renderExports()
    const audio = await card('Fly Away')
    expect(audio.getByText(t('exports.kindAudio', { format: 'MP3' }))).toBeInTheDocument()
    expect(audio.queryByRole('button', { name: t('exports.enlarge') })).not.toBeInTheDocument()
    const video = await card('Moon River')
    await userEvent.click(video.getByRole('button', { name: t('exports.enlarge') }))
    expect(screen.getByRole('dialog', { name: 'Moon River' })).toBeInTheDocument()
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

  it('finds exports by name', async () => {
    renderExports()
    await screen.findByText('Moon River')
    await userEvent.type(screen.getByRole('searchbox'), 'fly')
    expect(screen.queryByText('Moon River')).not.toBeInTheDocument()
  })

  it.each([
    ['exports.share', 'share'],
    ['exports.reveal', 'reveal'],
    ['exports.saveCopy', 'saveCopy']
  ] as const)('%s acts on that export', async (label, call) => {
    renderExports()
    await userEvent.click((await card('Moon River')).getByRole('button', { name: t(label) }))
    expect(window.api.exports[call]).toHaveBeenCalledWith(moon.id)
  })

  it('says so when an export has been moved away', async () => {
    vi.mocked(window.api.exports.reveal).mockRejectedValueOnce(new Error('gone'))
    renderExports()
    await userEvent.click(
      (await card('Moon River')).getByRole('button', { name: t('exports.reveal') })
    )
    expect(await screen.findByText(t('exports.actionFailed'))).toBeInTheDocument()
  })

  it('asks before deleting, then moves the export to the Trash', async () => {
    renderExports()
    const row = await card('Moon River')
    await userEvent.click(row.getByRole('button', { name: t('exports.delete') }))
    expect(window.api.exports.trash).not.toHaveBeenCalled()
    const confirm = screen.getByRole('dialog', { name: t('exports.deleteTitle') })
    await userEvent.click(within(confirm).getByRole('button', { name: t('exports.delete') }))
    expect(window.api.exports.trash).toHaveBeenCalledWith(moon.id)
    expect(screen.queryByText('Moon River')).not.toBeInTheDocument()
  })

  it.each([
    ['exports.find', 'find'],
    ['exports.forget', 'forget']
  ] as const)('offers %s for an export it can’t find', async (label, call) => {
    vi.mocked(window.api.exports.list).mockResolvedValue([item('Gone', 'mp3', true)])
    renderExports()
    expect(await screen.findByText(t('exports.missing'))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: t(label) }))
    expect(window.api.exports[call]).toHaveBeenCalledWith('id-Gone')
  })

  it('says where exports will show up before there are any', async () => {
    vi.mocked(window.api.exports.list).mockResolvedValueOnce([])
    renderExports()
    expect(await screen.findByText(t('exports.empty'))).toBeInTheDocument()
  })
})
