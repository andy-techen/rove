// Finding the sung pitch

/** How often the sung pitch is measured. */
export const PITCH_HOP_SEC = 0.01
// The range of singing voices, from a low bass to a high soprano.
export const MIN_F0_HZ = 70
export const MAX_F0_HZ = 1100
// Harmonics above this don't help find the fundamental.
export const ANALYSIS_CUTOFF_HZ = 2000
// Long enough to hold a couple of periods of the lowest note.
export const WINDOW_SEC = 0.025
// YIN's aperiodicity threshold: below it, a lag counts as the period. 0.1–0.2 is
// usual; higher accepts breathier voices at the risk of octave mistakes.
// http://audition.ens.fr/adc/pdf/2002_JASA_YIN.pdf
export const YIN_THRESHOLD = 0.15
// Quieter than this is room noise, not singing.
export const SILENCE_DB = -50
export const PITCH_FRAMES_PER_CHUNK = 500
// When the vocal folds fall into a two-cycle pattern (a rough or creaky note), YIN can
// take two cycles for one and read the note an octave low. A real fundamental always
// carries some energy, so if the sound at the found pitch is this far under the sound
// an octave up, the found pitch isn't there and the note is the octave above. Set on
// recorded takes: it caught three quarters of the octave-low readings and touched no
// pitch that sounded where it was read.
export const MISSING_FUNDAMENTAL_RATIO = 0.1
// Long enough to tell the lowest note from its octave in the spectrum.
export const SPECTRUM_SEC = 0.128

// Concert pitch
export const A4_HZ = 440
export const A4_MIDI = 69

// Finding the key
// Notes below and above this range are mostly drums, rumble and hiss.
export const CHROMA_MIN_HZ = 80
export const CHROMA_MAX_HZ = 2000
// ~0.34 s at the analysis rate: fine enough to tell neighbouring low notes apart.
export const FFT_SIZE = 4096
export const CHROMA_FRAMES_PER_CHUNK = 20
// Less total energy than this across a song means there's nothing to hear a key in.
export const MIN_CHROMA = 1e-3

// Tuning
// Tuning fixes notes; it never moves one far enough to change the melody.
export const MAX_CORRECTION_SEMITONES = 1
// A note has to drift this much closer to a neighbour before the target switches,
// so vibrato across the midpoint doesn't flicker between two notes.
export const HYSTERESIS_SEMITONES = 0.1
// Grains of 20 ms overlapping by half: short enough to follow a changing note, long
// enough to hold a couple of periods of a low voice.
export const GRAIN_HOP_SEC = 0.01
// Harmonies: shifting a voice by whole notes, keeping its own sound
// Where there's no note (breaths, consonants), the take is laid back down unchanged in
// grains this long either side of their centre.
export const UNPITCHED_GRAIN_SEC = 0.005
// Each cut through the voice is placed within this share of a period of where the last
// period says it should be.
export const MARK_SEARCH_PERIODS = 0.25
// Cuts are placed by the voice with its upper harmonics filtered out above this, where
// each cycle is one smooth swing that's easy to match with the next.
export const MARK_GUIDE_HZ = 700
// Where grains thin out (a voice moved down), the level is evened up to this little
// overlap and no further, so a gap isn't blown up into noise.
export const MIN_GRAIN_OVERLAP = 0.25
// Laying cycles closer or further apart changes how loud the voice is; it's brought back
// to the take's own level over stretches this long, short enough to follow each word.
export const LEVEL_MATCH_SEC = 0.02
// How far that levelling may turn a stretch up or down, so a near-silent one stays so.
export const MAX_LEVEL_MATCH = 2
// Tuning listens to this much of a note to hear which note is meant: long enough to
// span a cycle of vibrato (about 5–7 per second), short enough to follow quick notes.
export const NOTE_WINDOW_SEC = 0.2
// A note moving this fast is a slide to the next one, and is left as sung.
export const GLIDE_SEMITONES_PER_SEC = 10
// Above this strength tuning also irons out the unsteady waver inside a note, reaching
// a voice held right on the note at full strength. Vibrato always stays.
export const FLATTEN_FROM_STRENGTH = 0.8
// Telling vibrato (about 5–7 swings a second) from waver: smoothing over the first
// takes out jitter faster than any vibrato, and averaging over the second, a little
// longer than the slowest vibrato's cycle, finds the centre it swings around.
export const VIBRATO_SMOOTH_SEC = 0.05
export const VIBRATO_CYCLE_SEC = 0.25
export const VIBRATO_MIN_HZ = 4
export const VIBRATO_MAX_HZ = 8
// Vibrato is heard over a few cycles; this much of the voice is listened to for it.
export const VIBRATO_LISTEN_SEC = 0.5
// How closely the swing must echo itself a cycle later to count as vibrato: none
// below the first, all of it from the second.
export const VIBRATO_ECHO_FROM = 0.3
export const VIBRATO_ECHO_FULL = 0.6
