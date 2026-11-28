import { describe, expect, it } from 'vitest'
import { parseSettings } from './settings'

describe('parseSettings', () => {
  it('keeps absolute folders and drops anything else', () => {
    expect(parseSettings({ songsFolder: '/Users/sam/Songs', exportsFolder: '/x' })).toEqual({
      songsFolder: '/Users/sam/Songs'
    })
    expect(parseSettings({ songsFolder: 'Songs' })).toEqual({ songsFolder: null })
    expect(parseSettings('nonsense')).toEqual({ songsFolder: null })
  })
})
