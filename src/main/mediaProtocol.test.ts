import { describe, expect, it } from 'vitest'
import { byteRange } from './mediaProtocol'

describe('byteRange', () => {
  it.each([
    ['no header', null, { start: 0, end: 99, partial: false }],
    ['a start and end', 'bytes=10-19', { start: 10, end: 19, partial: true }],
    ['an open end', 'bytes=90-', { start: 90, end: 99, partial: true }],
    ['the last bytes', 'bytes=-10', { start: 90, end: 99, partial: true }],
    ['an end past the file', 'bytes=50-500', { start: 50, end: 99, partial: true }]
  ])('reads %s', (_name, header, range) => {
    expect(byteRange(header, 100)).toEqual(range)
  })

  it.each(['bytes=100-', 'bytes=20-10', 'bytes=0-1,5-6', 'items=0-1'])('refuses %s', (header) => {
    expect(byteRange(header, 100)).toBeNull()
  })
})
