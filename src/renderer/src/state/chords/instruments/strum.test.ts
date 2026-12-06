import { describe, expect, it } from 'vitest'
import { ChordSegment } from '../../../audio/music/chords'
import { ChordFeel } from '../../song/project'
import { eventsFor, guitarNotes } from './strum'
import { LOOSEN_STROKE_SEC, PHRASE_BARS } from './constants'

const C = { root: 0, quality: 'major' } as const
const G = { root: 7, quality: 'major' } as const

// Two bars of 4/4 at 60 bpm: C, then G.
const twoBars = (
  chords: ChordSegment[] = [
    { start: 0, end: 4, chord: C },
    { start: 4, end: 8, chord: G }
  ]
) => ({ chords, secPerBeat: 1, beatsPerBar: 4, startSec: 0, endSec: 8 })

// A real song's timing: a bar's start, worked out from the tempo, lands a hair before
// the chord's start, which the chart rounds.
const rounded = {
  chords: [
    { start: 0.405333, end: 2.059137, chord: C },
    { start: 2.059137, end: 3.71294, chord: G }
  ],
  secPerBeat: 0.41345093715545755,
  beatsPerBar: 4,
  startSec: 0.405333,
  endSec: 3.71294
}

// `count` bars of 4/4 at 60 bpm: C throughout, or C and G taking turns a bar each.
const manyBars = (count: number, changing = false) => ({
  chords: changing
    ? Array.from({ length: count }, (_, i) => ({
        start: i * 4,
        end: (i + 1) * 4,
        chord: i % 2 ? G : C
      }))
    : [{ start: 0, end: count * 4, chord: C }],
  secPerBeat: 1,
  beatsPerBar: 4,
  startSec: 0,
  endSec: count * 4
})
const played = (count: number, feel: ChordFeel, changing = false) =>
  eventsFor(manyBars(count, changing), Array(count).fill(feel))
const inBar = (events: ReturnType<typeof eventsFor>, bar: number) =>
  events.filter(
    (e) => e.time >= bar * 4 - LOOSEN_STROKE_SEC && e.time < (bar + 1) * 4 - LOOSEN_STROKE_SEC
  )

describe('strumEvents', () => {
  it('strums down, down-up, up-down-up in the first bar', () => {
    const events = eventsFor(twoBars())
    expect(events.slice(0, 6).map((e) => [e.time, e.direction])).toEqual(
      [
        [0, 'down'],
        [1, 'down'],
        [1.5, 'up'],
        [2.5, 'up'],
        [3, 'down'],
        [3.5, 'up']
      ].map(([time, direction]) => [expect.closeTo(time as number, 2), direction])
    )
  })

  it('plays each chord in its own bar, and strikes a new chord harder', () => {
    const events = eventsFor(twoBars())
    const atFour = events.find((e) => e.time === 4)!
    expect(atFour.notes).toEqual(guitarNotes(G))
    expect(atFour.velocity).toBeGreaterThan(
      Math.max(
        ...inBar(events, 1)
          .slice(1)
          .map((e) => e.velocity)
      )
    )
  })

  it('strums the new chord from its bar’s first beat', () => {
    const first = eventsFor(rounded).find((e) => e.time > 2)!
    expect(first.notes).toEqual(guitarNotes(G))
  })

  it('stays silent where there is no chord yet', () => {
    const events = eventsFor(
      twoBars([
        { start: 0, end: 4, chord: null },
        { start: 4, end: 8, chord: G }
      ])
    )
    expect(Math.min(...events.map((e) => e.time))).toBe(4)
  })

  it('strums only the top strings on the way up, high to low', () => {
    const up = eventsFor(twoBars()).find((e) => e.direction === 'up')!
    expect(up.notes.every((n) => n.string >= 2)).toBe(true)
    expect(up.notes[0].midi).toBeGreaterThan(up.notes.at(-1)!.midi)
  })

  it('counts three to a bar in waltz time', () => {
    const waltz = { ...twoBars(), beatsPerBar: 3, endSec: 6 }
    expect(
      eventsFor(waltz)
        .filter((e) => e.time < 3)
        .map((e) => e.time)
    ).toEqual([0, 1, 1.5, 2, 2.5].map((t) => expect.closeTo(t, 2)))
  })
})

describe('the other feels', () => {
  const beatsOf = (feel: ChordFeel) =>
    inBar(played(1, feel), 0).map((e) => [Math.round(e.time * 2) / 2, e.direction])

  it('strums gently on beats one and three, with a soft lift into the next bar', () => {
    expect(beatsOf('gentle')).toEqual([
      [0, 'down'],
      [2, 'down'],
      [3.5, 'up']
    ])
  })

  it('drives on every half beat, down on the beat and up between', () => {
    expect(beatsOf('driving')).toEqual(
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t) => [t, t % 1 ? 'up' : 'down'])
    )
  })

  it('rolls one string at a time up the chord from its bass and back down', () => {
    const strings = guitarNotes(C).map((n) => n.string)
    const rolled = inBar(played(1, 'rolling'), 0).map((e) => e.notes[0].string)
    expect(rolled).toEqual([...strings, ...strings.slice(1, -1).reverse()].slice(0, 8))
  })

  it('reads a piano bar as its nearest guitar feel', () => {
    expect(eventsFor(twoBars(), ['flowing', 'chords'])).toEqual(
      eventsFor(twoBars(), ['pick', 'strum'])
    )
  })
})

describe('playing like a person', () => {
  const feels: ChordFeel[] = ['strum', 'gentle', 'driving', 'pick', 'rolling']

  it.each(feels)('plays each bar of %s a little differently', (feel) => {
    const events = played(PHRASE_BARS, feel)
    const bars = [1, 2, 3].map((b) =>
      inBar(events, b).map((e) => [e.time - b * 4, e.velocity, e.notes.length])
    )
    expect(bars[0]).not.toEqual(bars[1])
    expect(bars[1]).not.toEqual(bars[2])
  })

  it.each(feels)('keeps %s on the beat and every chord change on its bar line', (feel) => {
    const events = played(PHRASE_BARS * 2, feel, true)
    for (let bar = 0; bar < PHRASE_BARS * 2; bar++) {
      const first = inBar(events, bar)[0]
      expect(first).toMatchObject({ time: bar * 4, newChord: true })
      expect(first.notes[0]).toEqual(guitarNotes(bar % 2 ? G : C)[0])
    }
    for (const e of events)
      expect(Math.abs(e.time - Math.round(e.time * 2) / 2)).toBeLessThanOrEqual(LOOSEN_STROKE_SEC)
  })

  it('leaves out a light stroke now and then, but plays the phrase’s first bar in full', () => {
    const events = played(PHRASE_BARS * 4, 'strum')
    expect(events.length).toBeLessThan(PHRASE_BARS * 4 * 6)
    for (let phrase = 0; phrase < 4; phrase++)
      expect(inBar(events, phrase * PHRASE_BARS)).toHaveLength(6)
  })

  it('strikes the first beat of a phrase hardest, even on the same chord', () => {
    const events = played(PHRASE_BARS + 1, 'strum')
    const phraseStart = inBar(events, PHRASE_BARS)[0]
    const loudest = Math.max(...inBar(events, 1).map((e) => e.velocity))
    expect(phraseStart.velocity).toBeGreaterThan(loudest)
  })
})

describe('guitarNotes', () => {
  it('puts a slash chord’s bass note under the chord', () => {
    // C/E: E on the low string, then the C chord above it.
    const notes = guitarNotes({ root: 0, quality: 'major', bass: 4 })
    expect(notes[0]).toEqual({ string: 0, midi: 40 })
    expect(notes.slice(1).every((n) => [0, 4, 7].includes(n.midi % 12))).toBe(true)
  })
})

describe('fingerpicking', () => {
  const picked = () => eventsFor(twoBars(), ['pick', 'pick'])

  it('picks one string at a time on every half beat, the bass on the beat', () => {
    const events = picked()
    expect(events).toHaveLength(16)
    expect(events.every((e) => e.notes.length === 1)).toBe(true)
    expect(events.slice(0, 4).map((e) => e.time)).toEqual(
      [0, 0.5, 1, 1.5].map((t) => expect.closeTo(t, 2))
    )
    expect(events[0].notes[0]).toEqual(guitarNotes(C)[0])
  })

  it('plays T 1 2 1 3 1 2 1 over the top three strings', () => {
    const [one, two, three] = guitarNotes(C)
      .slice(-3)
      .map((n) => n.string)
    const strings = picked()
      .slice(1, 8)
      .map((e) => e.notes[0].string)
    expect(strings).toEqual([one, two, one, three, one, two, one])
  })

  it('starts a new chord on its bass', () => {
    expect(picked()[8].notes[0]).toEqual(guitarNotes(G)[0])
  })

  it('plays each bar its own way', () => {
    const mixed = eventsFor(twoBars(), ['strum', 'pick'])
    expect(mixed.filter((e) => e.time < 4)).toEqual(eventsFor(twoBars()).slice(0, 6))
    expect(mixed.filter((e) => e.time >= 4).every((e) => e.notes.length === 1)).toBe(true)
  })
})
