import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { bufferOf, join, silence, voice } from '../../test/signals'
import { createProject, withRecordedClip, withTake, type Project } from '../song/project'
import { useBestTake, type BestTake } from './useBestTake'

const RATE = 24000
const A4 = 440
const SHARP = A4 * 2 ** (0.5 / 12)

/** Two lines of 1.2 s, each after 0.3 s of quiet, at these pitches, sung at `level`. */
const twoLines = (first: number, second: number, level = 1) =>
  bufferOf(
    join(
      silence(0.3, RATE),
      voice(first, 1.2, RATE),
      silence(0.4, RATE),
      voice(second, 1.2, RATE),
      silence(0.3, RATE)
    ).map((s) => s * level),
    RATE
  )

/** A lead sung once per buffer, each take over the last, from the top of the song. */
function sung(...buffers: AudioBuffer[]) {
  let project = createProject('Song', RATE)
  const id = project.tracks[0].id
  const audio: Record<string, AudioBuffer> = {}
  buffers.forEach((buffer, i) => {
    const take = { file: `take-${i + 1}.wav`, start: 0, offset: 0, duration: buffer.duration }
    audio[take.file] = buffer
    project = withTake(withRecordedClip(project, id, take), id, take)
  })
  return { project, id, audio }
}

function renderBestTake(
  project: Project,
  audio: Record<string, AudioBuffer>,
  { enabled = true, usePicks = false } = {}
) {
  const edit = vi.fn()
  const hook = renderHook(
    ({ checked }) =>
      useBestTake({
        project,
        audio,
        edit,
        enabled,
        usePicks,
        checkedTake: checked,
        playFrom: vi.fn()
      }),
    { initialProps: { checked: null as { trackId: string } | null } }
  )
  hook.rerender({ checked: { trackId: project.tracks[0].id } })
  return { ...hook, edit }
}

describe('useBestTake', () => {
  it.each([
    ['after singing a stretch again', 2, true, true],
    ['not after a first take', 1, true, false],
    ['not on the free plan', 2, false, false]
  ])('offers Best take %s', (_, takes, enabled, offered) => {
    const { project, id, audio } = sung(...Array(takes).fill(twoLines(A4, A4)))
    const { result } = renderBestTake(project, audio, { enabled })
    expect(result.current.offerTrackId).toBe(offered ? id : null)
  })

  it.each([
    ['from the offer', (b: BestTake) => b.apply()],
    [
      'from the right-click menu',
      (b: BestTake, p: Project) =>
        b.applyAt({ trackId: p.tracks[0].id, clipId: p.tracks[0].clips[0].id })
    ]
  ])(
    'splits into lines that keep the last take, marks the best, and starts choosing, %s',
    async (_, use) => {
      const { project, audio } = sung(twoLines(SHARP, A4, 0.5), twoLines(A4, SHARP))
      const { result, edit } = renderBestTake(project, audio)
      act(() => use(result.current, project))
      await waitFor(() => expect(edit).toHaveBeenCalled())
      const lines = (edit.mock.calls[0][0] as Project).tracks[0].clips
      expect(lines.map((c) => [c.file, c.pick])).toEqual([
        ['take-2.wav', 'take-2.wav'],
        ['take-2.wav', 'take-1.wav']
      ])
      expect(result.current.showTakesOf?.clipId).toBe(lines[0].id)
      expect(result.current.choosingTrackId).toBe(project.tracks[0].id)
    }
  )

  it("plays Rove's pick for each line, at one level, right after the take when set to", async () => {
    const { project, audio } = sung(twoLines(SHARP, A4, 0.5), twoLines(A4, SHARP))
    const { result, edit } = renderBestTake(project, audio, { usePicks: true })
    await waitFor(() => expect(edit).toHaveBeenCalled())
    const lines = (edit.mock.calls[0][0] as Project).tracks[0].clips
    expect(lines.map((c) => [c.file, c.gain])).toEqual([
      ['take-2.wav', undefined],
      ['take-1.wav', expect.closeTo(2, 1)]
    ])
    expect(result.current.offerTrackId).toBeNull()
  })
})
