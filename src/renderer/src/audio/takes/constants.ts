// Best take: where it cuts between lines, and how it weighs one take's line against another.

// Lines
// Sung parts of different takes closer than this belong to the same line: a breath between
// words, or one take coming in a little early. Joins only go in pauses longer than this.
export const MIN_LINE_GAP_SEC = 0.25
// A line shorter than this, cut to cut, is a stray sound (a breath, a word sung early) or
// too short to hear a take in, so it joins the line beside it.
export const MIN_LINE_SEC = 1
// How far a take may fall short of a line and still count as singing all of it.
export const TAKE_EDGE_TOLERANCE_SEC = 0.001

// When to offer
// A new take offers Best take when an earlier one sang at least this much of the same
// stretch: about a line. Less is a punch-in that only touched its edge.
export const MIN_RETAKE_OVERLAP_SEC = 2
// A line swapped to another take plays from this long before it, so it's heard in context.
export const PREVIEW_LEAD_SEC = 1

// Scoring, in points (higher is better)
// Points lost per semitone the held notes sit off the nearest note of the key: a line a
// quarter of a semitone flat loses one point.
export const TUNE_WEIGHT = 4
// A take that measured no pitch at all over a line counts as this far out of tune.
export const NO_PITCH_SEMITONES = 0.5
// A sample this close to full scale clipped on the way in.
export const CLIP_LEVEL = 0.99
// Clipping is heard long before it's common: this share of clipped samples costs the most.
export const CLIPPED_SHARE_FULL = 0.001
export const CLIP_WEIGHT = 2
// A take this much quieter than the loudest over a line barely sang it (a hum, the mic
// picking up the headphones), so it isn't offered for that line.
export const QUIET_BELOW_DB = 12
// Singers usually improve as they go, so a later take wins a close call.
export const NEWER_BONUS = 0.1
// What a join costs: one line has to be clearly better (about eight cents closer to the
// note) to be worth cutting to another take. Fewer joins sound more natural.
export const SWITCH_COST = 0.3

// Matching levels
// Takes are matched to the newest by at most this many dB either way: further apart is a
// different performance (sung softly on purpose), not the singer moving off the mic.
export const MAX_LEVEL_MATCH_DB = 6
// A take is never turned up past where its loudest moment reaches this level.
export const MATCHED_PEAK_MAX = 0.9
