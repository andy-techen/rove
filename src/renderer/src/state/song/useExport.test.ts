import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/copy'
import { useSnack } from '../ui/snackbar'
import { useExport } from './useExport'
import type { Song } from './useSong'

vi.mock('../processing/songKey', () => ({ songKeyOf: async () => null }))
vi.mock('../processing/processedAudio', () => ({ processProject: async () => ({}) }))
vi.mock('./selectors', () => ({ mixdownOf: () => ({ tracks: [], lengthSec: 1 }) }))
vi.mock('../license/useFeature', () => ({ usePlan: () => 'free' }))
vi.mock('../../audio/export/exportMix', () => ({ exportMix: async () => new Uint8Array(4) }))

const song = { song: { dir: '/songs/Moon', data: { name: 'Moon' } }, audio: {} } as unknown as Song

function exportWith(watching: boolean) {
  const { result } = renderHook(() => ({
    exporter: useExport(song, [], () => watching),
    snack: useSnack()
  }))
  return result
}

describe('useExport', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves where the singer picks, and says so when the dialog was closed', async () => {
    const result = exportWith(false)
    await act(() => result.current.exporter.start({ format: 'mp3', loudness: 'streaming' }))
    const path = '/Users/singer/Music/Rove Exports/Moon.mp3'
    expect(window.api.exports.write).toHaveBeenCalledWith(path, expect.any(Uint8Array))
    expect(result.current.snack?.text).toBe(t('export.doneSnack', { name: 'Moon.mp3' }))
  })

  it('leaves the news to the dialog while it is open', async () => {
    const result = exportWith(true)
    const before = result.current.snack
    await act(() => result.current.exporter.start({ format: 'wav', loudness: 'streaming' }))
    expect(result.current.exporter.state.status).toBe('done')
    expect(result.current.snack).toBe(before)
  })

  it('does nothing when the save dialog is cancelled', async () => {
    vi.mocked(window.api.exports.choose).mockResolvedValueOnce(null)
    const result = exportWith(false)
    await act(() => result.current.exporter.start({ format: 'wav', loudness: 'streaming' }))
    expect(window.api.exports.write).not.toHaveBeenCalled()
    expect(result.current.exporter.state.status).toBe('idle')
  })
})
