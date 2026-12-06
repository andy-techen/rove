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

// Harmonies
// A third is two steps along the key's scale.
export const THIRD_STEPS = 2
// A harmony sings a third or a fourth from the melody, as a backing singer would: the
// one of those the music plays most. Nearer than a third it would rub against the melody.
export const HARMONY_SEMITONES = { min: 3, max: 5 } as const
// Between notes the music plays about as much, a harmony keeps to the key, then to a third.
// Small next to what the music plays, so a note it plays clearly always wins.
export const IN_KEY_PULL = 0.15
export const THIRD_PULL = 0.05
// A harmony already differs from the lead in pitch, so it needs less of the double's
// lateness and wander to sound like its own voice rather than one pasted onto the lead.
export const HARMONY_TIMING_SHARE = 0.5
// A harmony singer holds a note through the lead's wavers and slides: anything shorter
// than this isn't a note of its own, and keeps the harmony on the note it's on.
export const MIN_HARMONY_NOTE_SEC = 0.15
// When the melody moves to a note whose third is a different size (major or minor),
// the interval eases over this long instead of stepping.
export const INTERVAL_EASE_SEC = 0.06
// A harmony singer follows the lead's vibrato and slides only partly, so the harmony
// sits steady under the melody instead of copying every waver a step away.
export const HARMONY_WAVER_SHARE = 0.5

// Long renders yield to the window this often.
export const SAMPLES_PER_CHUNK = 1 << 16
