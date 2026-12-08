// Timing: a backup sung as a second performance
// A second take lands a little behind the first: late enough to be heard as another
// voice, early enough to stay in time. Each backup sits somewhere in this range.
export const DOUBLE_LATE_MIN_SEC = 0.015
export const DOUBLE_LATE_MAX_SEC = 0.035
// How far the lateness wanders either way. Moving the delay changes the pitch by its
// rate of change, so a millisecond over these slow cycles drifts the pitch a few cents
// and lets the timing breathe without anyone hearing a wobble.
export const DOUBLE_WANDER_SEC = 0.001
// Slow cycles at rates that never line up, so the wander never repeats in a song.
export const WANDER_HZ = [0.23, 0.37, 0.61] as const
// Spreads successive backups across the lateness range (the golden ratio's fractional
// part never lands near where it landed before), so two backups never sit together.
export const LATENESS_STEP = 0.6180339887
export const WANDER_SEED = 7919
// Each backup's wander starts from its own place: far apart seeds, as neighbouring
// seeds start the noise near the same value.
export const WANDER_SEED_STEP = 104729

// Harmony guides
// A third is two steps along the key's scale.
export const THIRD_STEPS = 2
// A backing singer keeps to thirds through a line, and moves to the fourth only where
// the third would rub a semitone against a note the music plays this much more clearly.
export const HARMONY_RUB = 0.5
// The lead holds a note where its pitch stays within this band for this long either
// side: vibrato does, a slide, a scoop or a blip doesn't.
export const STEADY_REACH_SEC = 0.06
export const STEADY_RANGE_SEMITONES = 1
// Shorter than this, a steady stretch is part of a move, not a note.
export const MIN_NOTE_SEC = 0.06
// A held stretch that wanders this far from where it started is a new note.
export const NOTE_SPLIT_SEMITONES = 0.75

// The guide's piano is struck gently, so it leads the singer without crowding the lead.
export const GUIDE_VELOCITY = 0.7

// Long renders yield to the window this often.
export const SAMPLES_PER_CHUNK = 1 << 16
