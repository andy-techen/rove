# Brand

**Mission:** Help everyone have fun, feel safe, and celebrate their love of singing, and
stop putting up walls for ourselves.

Who Rove is for, how it should feel, and how to tell whether a feature belongs. This is
the why; `docs/design.md` turns it into interface rules.

At its heart: **belonging over performance.** Rove lowers the walls that stop people
from singing and sharing.

## Who it's for

People who love to sing: in the car, at karaoke, in a choir, alone in their room. They
aren't trying to go pro and don't know what a compressor is. They want a recording
they're proud of and feel confident sharing, not one that has to be perfect first, and
to share their voice with people who'll cheer them on. Many of them sing in the time
after work: their own hours, spent on music they love.

Many of them love to sing but hold back: unconfident in their voice, unsure they're good
enough to be heard. Rove helps them get past that.

## What Rove is, and isn't

- **Today:** record over a backing track, layer harmonies, polish the sound, export.
- **Next:** share it. Video and phone-ready exports first, then, in time, a place to
  sing with people who love it too.
- **Not a studio.** No feature should need audio engineering to understand.
- **Not a platform for producers.** Rove is about a person's voice, not tracks,
  beats or the music industry.
- **Not a contest.** Singing for fun should never feel graded.
- **Not a social platform, for now.** Sharing goes out through exports, to your phone,
  as video, or wherever you already share. No feed or posting in the app.

## Personality

A warm, encouraging friend at an open mic.

- **Warm, not slick.** Soft shapes, warm colours, plain words.
- **Encouraging, never judging.** Say what's working, then what to try.
- **Simple, not simplistic.** Good results come from good defaults; depth waits
  behind Advanced for whoever wants it.
- **Playful in small doses.** A little delight when something goes well, never noise.

## Principles

1. **Controls describe what you hear, not how audio engineering works.** "Space," not
   "reverb decay."
2. **Smart defaults by track role.** Lead, Harmony and Backing Track each start from
   sensible settings.
3. **Nothing can sound broken.** Every slider maps to safe ranges under the hood.
4. **Configurable, not just presets.** Plain-language sliders up front, an "Advanced"
   toggle for real parameters.
5. **Non-destructive.** Original recordings are never modified. Edits are instructions
   stored in the project file.
6. **Your voice is the star.** The singer's voice gets the colour and the attention;
   everything else stays quiet around it.

## Voice and tone

- Speak to the singer ("you"), about what they hear and do.
- Short and plain. One idea per sentence; no jargon.
- Lead with what's good, then the next step: "Sounds good. Keep it about here."
- A warning says what to do, kindly: "Getting loud. Ease back from the mic a little."
- Save exclamation marks for real moments, like clipping or a finished song.

## Look and feel: Golden hour

Golden hour is when our singers make music: the end of the day, after work, when the
time is theirs and they spend it on something they love. The look carries that light:
warm, relaxed, flattering, a little magical.

- **Marigold means you.** Your voice on the timeline, your main action (Play, the
  primary button), the knobs you turn. Used sparingly, so it stays meaningful.
- **Warm grounds.** Cream by day, warm graphite by night: greys with just a hint of
  warmth. Never cold blue-grey, never brown, never pure black or white.
- **Colours keep their jobs.** Red means recording or something gone wrong. Green
  means healthy, or a good place to set a control. Neither is ever decoration.
- **Light and dark are equals.** Dark is evening, not a studio.
- **Soft on gold.** Text and icons on marigold are warm brown, and dots that sit on it
  are cream, so nothing reads as harsh black on yellow.

Values live in `src/renderer/src/styles/tokens.css`; how to apply them is in
`docs/design.md`.

## Logo

- Not literal: no microphones, mixing desks or editor waveforms. The voice as
  something warm and alive.
- **Icon (on trial):** Orb sunrise, a voice-orb sun rising over the sea. It always
  appears on its own sky tile, never cut out onto a transparent or dark ground. In the
  app the icon and wordmark appear together (`Logo`): in the top bar and heading the
  mic check.
- **Wordmark (on trial):** lowercase "rove" in round strokes, drawn by `Logo`.
- The icon's source is `build/icon.svg`; the app icons in `build/` are exported from it.

## Where it's going

Rove is more than an app. The app is where it starts, not the limit of what Rove can
be: it grows into a brand for people who love to sing, not a platform. Whatever comes
after the app has to be fun, feel safe, and celebrate singing over skill. Belonging over
performance: no rankings, no public scoreboards, no one put on the spot. Rove grows
through people who love it, not through chasing scale.

## Designing a feature

Before building, check it against these:

1. Would someone who has never used audio software get it without reading help?
2. Does it help the singer sound better or feel more confident, or does it just add a
   control?
3. Can the default be right, so most people never touch it?
4. Does it keep the singer's voice the star?
5. Does this make it easier or harder for an unconfident singer to sing and share?
