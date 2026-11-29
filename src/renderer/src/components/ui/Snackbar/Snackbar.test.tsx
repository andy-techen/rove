import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/copy'
import { showSnack } from '../../../state/ui/snackbar'
import { Snackbar } from '.'

afterEach(() => vi.useRealTimers())

describe('Snackbar', () => {
  it('shows a message for a few seconds, then lets it go', async () => {
    vi.useFakeTimers()
    render(<Snackbar />)
    act(() => showSnack('Auto-polished.'))
    expect(screen.getByText('Auto-polished.')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(screen.queryByText('Auto-polished.')).toBeNull()
  })

  it('replaces an older message with a newer one', () => {
    render(<Snackbar />)
    act(() => showSnack('Lined up.'))
    act(() => showSnack('Auto-polished.'))
    expect(screen.queryByText('Lined up.')).toBeNull()
    expect(screen.getByText('Auto-polished.')).toBeInTheDocument()
  })

  it('keeps a problem up as an alert until the singer closes it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<Snackbar />)
    act(() => showSnack("Couldn't export.", 'problem'))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't export.")
    await userEvent.click(screen.getByRole('button', { name: t('snackbar.dismiss') }))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
