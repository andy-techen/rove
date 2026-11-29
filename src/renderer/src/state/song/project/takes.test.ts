import { describe, expect, it } from 'vitest'
import { TAKE_JOIN_FADE_SEC } from './constants'
import { withRecordedClip } from './clips'
import { createProject } from './tracks'
import {
  placedTakes,
  retakeStretch,
  takeChoices,
  withBestTake,
  withLineFrom,
  withTake,
  withTakeThroughout
} from './takes'
import type { Project } from './types'

/** A lead with takes recorded at [start, duration] in order, each punched in over the last. */
function sung(...takes: [number, number][]): { p: Project; id: string } {
  let p = createProject('Song', 48000)
  const id = p.tracks[0].id
  takes.forEach(([start, duration], i) => {
    const take = { file: `take-${i + 1}.wav`, start, offset: 0, duration }
    p = withTake(withRecordedClip(p, id, take), id, take)
  })
  return { p, id }
}
const lane = (p: Project) => p.tracks[0].clips
const spans = (p: Project) => lane(p).map((c) => [c.file, c.start, c.offset, c.duration])

describe('placedTakes', () => {
  it('follows a take whose clips were moved', () => {
    const { p } = sung([0, 10])
    const track = { ...p.tracks[0], clips: [{ ...lane(p)[0], start: 2 }] }
    expect(placedTakes(track)).toMatchObject([{ number: 1, from: 2, to: 12 }])
  })
})

describe('retakeStretch', () => {
  it.each([
    [
      'the newest take, sung over an earlier one',
      [
        [0, 10],
        [2, 6]
      ],
      undefined,
      [2, 8]
    ],
    [
      'nothing after a punch-in that only touched an earlier take',
      [
        [0, 10],
        [9, 6]
      ],
      undefined,
      null
    ],
    [
      'the newest take sung where a clip is',
      [
        [0, 10],
        [0, 10],
        [20, 5]
      ],
      [1, 2],
      [0, 10]
    ]
  ] as const)('is %s', (_, takes, near, stretch) => {
    const { p } = sung(...(takes as unknown as [number, number][]))
    const at = near && { from: near[0], to: near[1] }
    const found = retakeStretch(p.tracks[0], at)
    expect(found && [found.from, found.to]).toEqual(stretch)
  })
})

describe('withBestTake', () => {
  const lines = [
    { from: 0, to: 4, file: 'take-1.wav', pick: 'take-1.wav' },
    { from: 4, to: 10, file: 'take-2.wav', pick: 'take-2.wav' }
  ]

  it('lays each line from its take, in time with where it was sung', () => {
    const { p, id } = sung([0, 10], [0, 10])
    expect(spans(withBestTake(p, id, lines))).toEqual([
      ['take-1.wav', 0, 0, 4],
      ['take-2.wav', 4, 4, 6]
    ])
  })

  it('fades only the joins, and keeps the lines together as one group', () => {
    const { p, id } = sung([0, 10], [0, 10])
    const [a, b] = lane(withBestTake(p, id, lines))
    expect([a.fadeIn ?? 0, a.fadeOut, b.fadeIn, b.fadeOut ?? 0]).toEqual([
      0,
      TAKE_JOIN_FADE_SEC,
      TAKE_JOIN_FADE_SEC,
      0
    ])
    expect(a.group).toBeDefined()
    expect(b.group).toBe(a.group)
  })

  it('leaves what lies outside the lines as it was', () => {
    const { p, id } = sung([0, 20], [0, 10])
    expect(spans(withBestTake(p, id, lines)).at(-1)).toEqual(['take-1.wav', 10, 10, 10])
  })
})

describe('choosing a take for a line', () => {
  const picked = () => {
    const { p, id } = sung([0, 10], [0, 10], [4, 6])
    const lines = [
      { from: 0, to: 4, file: 'take-2.wav', pick: 'take-2.wav' },
      { from: 4, to: 10, file: 'take-3.wav', pick: 'take-3.wav' }
    ]
    return { p: withBestTake(p, id, lines), id }
  }

  it('lists the takes that sing the whole line, with the one playing and Rove’s pick', () => {
    const { p, id } = picked()
    expect(takeChoices(p, id, lane(p)[0].id)).toEqual([
      { number: 1, file: 'take-1.wav', playing: false, pick: false },
      { number: 2, file: 'take-2.wav', playing: true, pick: true }
    ])
  })

  it('plays each line at its take’s matched level, and carries it to a swapped take', () => {
    const { p, id } = sung([0, 10], [0, 10], [4, 6])
    const lines = [{ from: 4, to: 10, file: 'take-3.wav', pick: 'take-3.wav' }]
    const leveled = withBestTake(p, id, lines, { 'take-1.wav': 1.5, 'take-3.wav': 1 })
    const line = lane(leveled).find((c) => c.pick)!
    expect(line.gain).toBeUndefined()
    expect(lane(withLineFrom(leveled, id, line.id, 'take-1.wav')).find((c) => c.pick)?.gain).toBe(
      1.5
    )
  })

  it('swaps a line to another take, keeping Rove’s pick', () => {
    const { p, id } = picked()
    const swapped = withLineFrom(p, id, lane(p)[1].id, 'take-1.wav')
    expect(lane(swapped)[1]).toMatchObject({ file: 'take-1.wav', offset: 4, pick: 'take-3.wav' })
  })

  it('uses one take for every line it sings', () => {
    const { p, id } = picked()
    const whole = withTakeThroughout(p, id, lane(p)[1].id, 'take-1.wav')
    expect(lane(whole).map((c) => c.file)).toEqual(['take-1.wav', 'take-1.wav'])
  })

  it('leaves a line alone when the take never sang it', () => {
    const { p, id } = picked()
    expect(withLineFrom(p, id, lane(p)[0].id, 'take-3.wav')).toBe(p)
  })
})
