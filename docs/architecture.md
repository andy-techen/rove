# Architecture

Rove is an Electron app: one **main process** (Node.js, with access to the file system
and macOS) and one **renderer** (a Chromium page running React and Web Audio). They
can't call each other directly; the **preload** script is the only bridge, exposing a
small, typed `window.api` to the page.

## Processes

```mermaid
flowchart LR
  subgraph Main["Main process (Node.js) · src/main"]
    index["index.ts<br/>window, mic permission"]
    menu["menu/<br/>menu bar · Dock · right-click"]
    ipc["ipc/<br/>project · export · lyrics<br/>keymap · appearance · voice<br/>license · inputVolume"]
  end

  subgraph Preload["Preload · src/preload"]
    api["window.api<br/>(contextBridge)"]
  end

  subgraph Renderer["Renderer (Chromium page) · src/renderer"]
    react["React UI<br/>components/"]
    state["state/<br/>hooks, project ops, selectors"]
    audio["audio/<br/>Web Audio graph, DSP, worklets"]
  end

  shared["src/shared<br/>copy · keymap · constants"]

  react --> state --> audio
  state -- "window.api calls" --> api
  api -- "ipcRenderer.invoke" --> ipc
  menu -- "menu commands" --> api
  ipc --> disk[("Song folders<br/>~/Music/Rove/…<br/>audio")]
  ipc --> userData[("userData<br/>state · keymap · appearance<br/>voice.json")]
  ipc -- "net.fetch" --> lrclib(("LRCLIB<br/>lyrics search"))
  shared -.-> Main
  shared -.-> Renderer
```

- **Main** owns everything outside the page: opening and writing song folders, file
  dialogs, the menu bar, the theme, and the only network call (lyrics search). Every
  path that arrives over IPC is checked against the folders it opened for the renderer.
- **Preload** forwards a fixed list of calls and events; the page never gets Node.js.
  `contextIsolation` is on, so page scripts can't reach Electron internals.
- **Renderer** is the app the singer sees. All audio work happens here, in Web Audio.
- **Shared** code (copy strings, the keymap, constants) is used by both sides.

## Inside the renderer

```mermaid
flowchart TB
  App["App.tsx<br/>onboarding, app dialog, new-song dialog"] --> tabs["useTabs<br/>open songs, tab order"]
  tabs --> screen["RecordScreen<br/>(one per tab, kept mounted)"]
  tabs --> welcome["Welcome<br/>(no song open)"]

  screen --> song["useSong<br/>project.json, undo, saving"]
  screen --> transport["useTransport<br/>play, record, metronome"]
  screen --> processed["useProcessedAudio<br/>tuned, levelled and re-pitched copies"]
  screen --> mic["useMicrophone<br/>device, live input"]

  song --> ops["song/project/<br/>pure edits: add, trim, split…"]
  screen --> selectors["song/selectors.ts<br/>what each lane shows"]

  transport --> mixer["mix/mixer.ts<br/>per-track gain, pan, polish chain"]
  transport --> recorder["recorder worklet<br/>raw PCM capture"]
  processed --> dsp["tuning · stretch · key · chords<br/>(offline, cached)"]

  screen --> ui["TopBar · TransportBar · Timeline<br/>Polish · Music · Lyrics · Chords"]
```

- **Components** render and wire events; they don't decide what's allowed.
- **Hooks** own side effects: `useSong` loads and saves the project, `useTransport`
  starts and stops audio, `useMicrophone` holds the input stream.
- **Project operations** are pure functions returning a new project, which is what
  makes undo a simple history of snapshots.
- **Audio** builds the playback graph per session; heavy work (pitch correction, speed
  and key changes) renders offline into cached buffers so playback stays smooth.

## Recording a take

```mermaid
sequenceDiagram
  actor Singer
  participant UI as Renderer UI
  participant T as useTransport
  participant W as Recorder worklet
  participant API as window.api
  participant M as Main (ipc/project)
  participant D as Song folder

  Singer->>UI: Record on a track
  UI->>T: record(trackId)
  T->>W: start at a scheduled time, with the music
  W-->>T: PCM chunks (live waveform)
  Singer->>UI: Stop
  T->>W: stop → samples
  T->>API: saveTake(dir, wav)
  API->>M: invoke
  M->>D: write audio/take-NNN.wav (never overwrites)
  T->>UI: add clip, shifted by the output delay, and remember the take
  UI->>API: writeManifest(project.json)
  M->>D: write temp file, then rename
```

## Best take: one take from the best lines of several

A vocal track remembers every take recorded on it (`takes` in `project.json`, oldest
first), even the parts later takes covered, and a take cut short by Retake, which never
reaches the timeline. When a new take sings over at least a line of an earlier one, its
lane offers Best take (premium; `state/processing/useBestTake.ts`). The offer goes once
it's used or closed; right-clicking a clip sung over more than once offers it again.

- `audio/takes/bestTake.ts` cuts the stretch into lines, halfway through each pause every
  take left, and joins a line too short to choose a take for to the neighbour across the
  shorter pause. Then it scores each take's line: how far its held notes sit from the
  key, and whether it clipped. A take that barely sang a line isn't considered for it.
- One take per line is chosen so the total score is highest, with a cost for each join,
  so it only cuts between takes when a line is clearly better.
- Each take is matched to the newest take's level, measured over the lines both sang
  (`gain` on the take, never more than a few dB or past its headroom). The singer's
  own rises and falls within a take stay as sung.
- `withBestTake` lays the lines as one group of clips, each in time with where it was
  sung, at its take's level (`gain` on the clip), and faded a touch at the joins. Files
  are never touched.

The choice is the singer's: each line first plays the newest take, marked with Rove's
pick (`pick` on the clip), and the lane starts choosing: its lines and their take
numbers show, and the first line's take picker opens. Done (or Esc) stops choosing, and
the part reads as one clip again. Best Take on a line's right-click menu picks that line
alone, out of the group, and starts choosing again with its picker open, keeping what
was picked; on a part not split yet, the same item runs Best take. A line's take
number opens its picker too. Choosing another take there swaps it in, at that take's
level, and plays it from just before. A line only one take sang all of still shows its
number, and its picker says why there's nothing to choose. With "Use Rove's best take"
on (Settings ▸ Recording, off at first), Rove lays its picks right after the take,
without the offer.

## Lyrics: searched online, by the main process

```mermaid
sequenceDiagram
  actor Singer
  participant P as LyricsPanel
  participant API as window.api
  participant M as Main (ipc/lyrics)
  participant L as LRCLIB

  Singer->>P: search "song and artist"
  P->>API: searchLyrics(query)
  API->>M: invoke
  M->>L: GET lrclib.net/api/search (net.fetch)
  L-->>M: results JSON
  M-->>P: parseSearchResults: validated, at most 12
  Singer->>P: pick a result
  P->>P: parseLyricsText: timed lines (LRC) into project.lyrics
  Note over P: while playing, activeLineIndex(position + offset)<br/>highlights the line, and clicking a line seeks there
```

Only the main process goes online, and only with words the singer typed. Results are
checked before they reach the page, and the chosen lyrics are saved in `project.json`,
so they work offline afterwards.

## Song catalog: a database that ships with the app

Explore in the Songbook searches a curated catalog,
`resources/catalog/catalog.sqlite`. The main process opens it read-only with Node's
built-in `node:sqlite` (`ipc/online/catalog.ts`, queries in `main/catalog/query.ts`), so
searching never goes online. Songs still waiting for review are hidden.

The database file is the source of truth: there's no seed file to build it from.
Developers curate it with the scripts in `scripts/catalog/`:

| Command                                           | What it does                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------- |
| `npm run catalog:add -- "<title>" "<artist>" …`   | Looks the song up on MusicBrainz and adds it; `--file` adds a list         |
| `npm run catalog:import -- --artists <list>`      | Adds each listed artist's most played songs (Deezer), pinned by ISRC       |
| `npm run catalog:edit -- <id> --tags … --genre …` | Hand fixes: language, type, genre, tags (from the fixed `CATALOG_TAGS`)    |
| `npm run catalog:enrich [-- --id <id>]`           | Checks LRCLIB for synced lyrics of the exact recording, sets the flag      |
| `npm run catalog:review`                          | Songs that couldn't be placed for sure, with why and what to try           |
| `npm run catalog:reject -- <id> "<reason>"`       | Removes a song; later adds and imports skip it (kept locally, uncommitted) |
| `npm run catalog:remove -- <id>`                  | Removes a song                                                             |
| `npm run catalog:setup` (runs on `npm install`)   | Makes `git diff` show catalog changes as SQL rows instead of "binary file" |

The schema is versioned with SQLite's `user_version` (`main/catalog/schema.ts`); the
app ignores a file newer than it understands. Every song needs an ISRC, so later
sources (Deezer, LRCLIB) join on it rather than on names. API answers are cached in
`scripts/catalog/.cache/` (not committed).

## Chords and tempo: worked out on the device

Nothing is looked up. The backing track's own audio is analysed in the renderer:

```mermaid
flowchart LR
  music["Backing track<br/>(decoded AudioBuffer)"] --> beat["music/stretch.ts · beatOf<br/>onset strength → tempo → beats"]
  music --> chroma["music/chords.ts · detectChords<br/>chromagram per beat"]
  beat --> chroma
  chroma --> match["match 24 major/minor chords<br/>+ Viterbi smoothing"]
  match --> timeline["state/chords/heard/chords.ts · chordTimeline<br/>mapped onto the song's clips"]
  timeline --> panel["ChordsPanel<br/>now / next + guitar grip"]
  beat --> click["transport/metronome.ts · clickGrid<br/>clicks on the tracked beats"]
```

Results are cached per audio buffer (`audio/dsp/renderCache.ts`), so switching tabs or replaying
doesn't analyse the song again.

## Voice profile: every take, read through the main process

The voice profile (range, tone, pitch accuracy) listens to the vocal clips on every
Songbook song, open or not. The main process (`ipc/songs/voice.ts`) does the file work; the
contract is `src/shared/songs/voice.ts`.

- `voice:listTakes` reads each song's `project.json` and lists its vocal clips, lead and
  harmony (`vocalClipsOf`), with the take's mtime as when it was sung. Clips whose file
  is gone are left out.
- `voice:readTake(folder, file)` returns a take's bytes only when the folder is a song
  directly inside the songs folder and one of its vocal clips plays that file, inside
  its audio folder (`resolveTake`). Backing tracks and other files are refused.
- The renderer summarises each played window in a worker and keeps the summaries in
  `userData/voice.json` (`voice:loadCache` / `voice:saveCache`, checked both ways by
  `parseVoiceCache`), so a take window is analysed once.
- `state/voice/useVoiceProfile.ts` runs that loop when Your voice opens (App dialog), then
  `voiceView.ts` adds the summaries up overall, by month and by song. Nothing shows until
  `VOICE_UNLOCK_SEC` (3 minutes) of sung notes are heard. The charts live in
  `components/VoiceProfile/` and draw at their measured width, so labels keep their size.

## Exports: saved anywhere, followed by the Playlist

Exporting asks where to save, opening in the Exports folder (Settings ▸ Exports, by
default `~/Music/Rove Exports`); the singer can save anywhere. The Playlist (a Songbook
view) is Rove's own list of what it exported, `userData/exports.json`, so it shows only
Rove's exports, wherever they were saved. The contract is `src/shared/exportFormats.ts`;
the main process side is `ipc/songs/export.ts`, `exportsLibrary.ts` and `exportTag.ts`.

- `export:choose` shows the save dialog; `export:write` writes only to the path just
  chosen, once, adds it to the list and resolves to its id. The export carries on if the
  dialog closes, and a snackbar says when it's done (`state/song/useExport.ts`).
- Each export gets a hidden "where from" tag (`kMDItemWhereFroms`, as macOS gives a
  download) naming its id. When `export:list` finds a file gone from where it was, it
  asks Spotlight (`mdfind`) for the tag, and follows a file moved or renamed in Finder.
  One Spotlight can't find shows as missing, with **Find it…** (`export:find`, which
  tags the file it's pointed at) and **Remove from playlist** (`export:forget`).
- The window names exports only by id. They play from `rove-media://export/?id=…`
  (`mediaProtocol.ts`), which streams the file with byte ranges so videos seek without
  loading into memory, and serves only files on the list. Share, Show in Finder, Save a
  copy… and Delete go through the same lookup; Delete moves the file to the Trash.
- Clear all data keeps the list, as it keeps the songs.

## Backups Rove makes follow their lead

A backup the singer adds from the picker (`BackupPicker`) is a vocal track with `made`:
which lead it sings from, in which voice, and where it's off.

- Its clips are the lead's clips minus the `off` spans (`state/song/project/backups.ts`).
  Every edit passes through `withBackupsInStep` in `useSong`, so a new take or a trim
  on the lead reaches its backups. Deleting or trimming a backup's own clip turns
  that stretch off instead.
- It starts on every line the lead sings, left off in the pauses between them so each
  line is a clip of its own; the singer deletes or trims the ones they don't want. Its
  clips can only be trimmed or deleted, never moved.
- It plays a copy rendered in memory (`processedAudio`), made from the lead's take as
  tuned by `audio/backup/backupVoice.ts`. A double is the take sung again a little
  late, then levelled as the backup asks. A harmony is a guide rather than a voice,
  so every harmony heard in the song is the singer's own: Rove plays it on piano for
  them to sing along to. Each note the lead holds gets the third above or below in the
  key, or the fourth where the third would rub a semitone against the music
  (`audio/backup/harmony.ts`): the notes the music plays, beat by beat (`notesOf`), or
  the chords of an instrumental's chart where it plays one (`notesToSingTo`), and the
  key where there's no music. Until the copy is ready the lane waits, rather than play
  the lead's own take twice.
- A guide is never exported (`mixdownOf`): it's there to sing along to.
- The singer picks Double, Harmony above or Harmony below; the lane is named Double or
  Harmony guide, numbered from the second on the same lead. `useBackups` renders the
  new backup first (`processProject`, which fills the render cache) and adds the lane
  once it's ready, so it sounds right as soon as it appears. A guide comes with an
  empty harmony lane, selected, so the singer can record along straight away.

## Auto polish learns the singer's taste from finished songs

Auto polish (premium) saves what it heard (`reading`) with each suggestion on the track.
When the singer moves the knobs afterwards, the gap between where they left them and what
the rules say for that reading is what Rove learns from. Nothing else is stored: the
songs are the data, so undoing, re-recording or deleting a song changes what it learns.

- `taste:listExamples` (`ipc/preferences/taste.ts`, gated on `autoPolish`) reads every Songbook
  `project.json` and keeps the polished vocal tracks that still play what was heard and
  have Polish on (`tasteExamplesOf` in `src/shared/preferences/polishTaste.ts`), newest song first.
- `audio/polish/taste.ts` (`learnTaste`) turns them into a small lean per control: a
  recency-weighted average of the singer's moves, pulled toward none while there are few
  songs, capped at `MAX_LEAN`, and never toward more noise reduction. Moves are measured
  from today's rules, never from an earlier lean, so a kept lean settles instead of
  growing, and changing the rules doesn't spoil old songs.
- `suggestPolish` adds the lean inside `AUTO_LIMITS`. Reasons still come from what Rove
  heard; a knob the taste moved far enough says "You usually like this a little higher".

## Auto polish sets the voice's volume too

Polish changes how loud a voice is (Smoothness's makeup gain most of all), so auto polish
also sets the track's volume: a lead about `VOICE_OVER_MUSIC_DB` over the music, a
harmony `HARMONY_UNDER_LEAD_DB` under the lead.

- `polishedLevel` (`audio/mix/polishedLevel.ts`) plays up to a minute of the takes through
  the playback chain on an `OfflineAudioContext`, once with the suggestion and once with
  the part's usual settings. The difference (`levelDb`) is saved on the suggestion; the
  targets were set by ear through the usual Polish, so only that difference counts.
- `autoVolume` (`state/processing/autoVolume.ts`) measures the takes against what sounds
  under them, through its faders (a lead also through its own `levelDb`), and
  `balancedVoiceVolume` picks the fader. It turns a voice up only while its loudest
  moment stays `VOICE_PEAK_CEILING_DB` under full scale, so the music never has to move.
- The singer asked, so it sets the fader wherever they left it, as it does the knobs.
  Knobs and volume are one undo step, and the snackbar says the volume moved.

## Where the audio work lives (`src/renderer/src/audio`)

| Folder        | What it does                                                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine/`     | The AudioContext, mic devices and input, recorder setup, lining takes up                                                                        |
| `mix/`        | The live graph: per-track gain, pan, mute and tone; playback; metronome clicks; meters and waveform peaks                                       |
| `polish/`     | Polish settings mapped to the noise gate, EQ, compressor, de-esser, reverb and width; line levelling rendered offline                           |
| `pitch/`      | Sung-note detection, key finding, tuned copies rendered offline                                                                                 |
| `voice/`      | The voice profile: reading takes, summing what each played window adds (time per note, held notes, tone), adding summaries up; runs in a worker |
| `separation/` | Vocal removal: SCNet in a worker with onnxruntime-web, on the CPU's threads                                                                     |
| `takes/`      | Best take: lines across several takes, and the best take for each                                                                               |
| `backup/`     | Backups Rove makes from a lead: a double (the same notes a little late), or a piano guide to a harmony above or below, rendered offline         |
| `music/`      | Beat tracking, time-stretch and pitch-shift for the backing track, chord detection; instrumentals' guitar, sampled piano and drums              |
| `export/`     | Offline mixdown and loudness levelling                                                                                                          |
| `encode/`     | WAV and MP3 encoding (takes and exports)                                                                                                        |
| `dsp/`        | Shared maths: FFT and windows, resampling, units and `clamp`, stats, peak fitting, seeded noise, and the render cache                           |
| `worklets/`   | Code that runs on the audio thread: the recorder and the noise gate                                                                             |

Heavy work (tuning, speed and key, analysis, export) runs offline into buffers; live
playback only mixes what's ready. Recordings on disk are never changed: tuned and
re-pitched versions exist only in memory.

## Vocal removal: a model on the device

```mermaid
sequenceDiagram
  actor Singer
  participant P as MusicPanel
  participant H as useVocalRemoval
  participant W as separation worker
  participant API as window.api
  participant M as Main

  Singer->>P: Remove vocals
  P->>H: remove()
  H->>API: readSeparationModel()
  API->>M: invoke
  M-->>H: SCNet model bytes (13 MB, bundled, read once)
  H->>W: song's channels + model
  Note over W: @audio/neural-separate: 11 s segments, STFT,<br/>SCNet in onnxruntime-web (CPU threads), iSTFT
  W-->>H: progress … then the song minus its vocals
  H->>API: saveInstrumental(dir, song, wav)
  M->>M: write audio/#lt;song#gt; (no vocals).wav (never overwrites)
  H->>P: clips play the instrumental, and withVocals remembers the song
```

The model runs inside the app with nothing online. onnxruntime-web only uses more than
one CPU thread when the page is cross-origin isolated, so the packaged app loads from an
`app://` protocol that sends those headers (`src/main/appProtocol.ts`) instead of
`file://`, and the dev server sends them too. "Put vocals back" switches the clips to
their original songs, which were never touched.

## Free and premium: one list, checked in both processes

`src/shared/license/premiumFeatures.ts` lists the premium features (vocal removal, auto polish,
tuning and Best take); everything else is free. The main process keeps the license key
(`main/ipc/license/license.ts`, in `userData/license.json`): with a key the plan is premium,
without one it's free. It sends the plan and a hint of the key to the window as the
theme is sent, once on load and again on each change. Keys are checked through a
`LicenseService`, a fake for now that Lemon Squeezy's license API will replace. The
renderer shows or locks features with `useFeature`, and the main process refuses
premium work itself (`requirePlanFor`), so a hidden button is never the only lock.
Tuning is the exception: it runs only in the renderer, so `tuningOf` checks the plan
before anything is tuned for playback or export.

## What lives where on disk

| Where                              | What                                                              |
| ---------------------------------- | ----------------------------------------------------------------- |
| `~/Music/Rove/<Song>/project.json` | The song: tracks, clips, polish, music, lyrics                    |
| `~/Music/Rove/<Song>/audio/`       | Takes and imported music; never modified or deleted               |
| `~/Music/Rove Exports/`            | Exports, unless the singer saves them elsewhere                   |
| `userData/state.json`              | Which songs were open, in tab order, and the active one           |
| `userData/keymap.json`             | Shortcuts the singer rebound                                      |
| `userData/appearance.json`         | Theme, text size and waveform style                               |
| `userData/recording.json`          | What Rove does after each take (line up, sync, polish, best take) |
| `userData/exportPrefs.json`        | Export quality, and the font a video's words start in             |
| `userData/license.json`            | The license key that unlocks premium on this Mac                  |
| `userData/window.json`             | The window's size and place, and whether it's maximized           |
| `userData/settings.json`           | Where songs and exports are saved                                 |
| `userData/wishlist.json`           | Songs the singer wants to try later                               |
| `userData/voice.json`              | A summary of each take, so none is analysed twice                 |

Settings ▸ Storage clears these by the kind `USER_DATA_FILES`
(`main/ipc/files/userData.ts`) gives each: Clear cache removes what Rove rebuilds
(`voice.json`, Chromium's caches); Clear all data also removes the singer's choices and
the window's storage (onboarding, the sound check, layout) and restarts Rove. The
license and folder settings stay, and song folders are never touched.

## Building and shipping

`electron-vite` bundles the three parts into `out/`; `electron-builder` wraps them with
Electron into `Rove.app` and a `.dmg` per chip. Pushing a `v*` tag runs
`.github/workflows/release.yml`, which checks, builds and publishes the release.

### Cutting a release

The workflow builds a `.dmg` for each kind of Mac (`-arm64` for Apple silicon, `-x64` for
Intel) and publishes them as a GitHub release. Start one either way:

- **On GitHub:** Actions → Release → Run workflow. Pick the branch, type the new version
  (`1.1.0`) and run it. It tags that commit `v1.1.0` once the build works.
- **From a terminal:** `git tag v1.1.0 && git push origin v1.1.0`.

The tag sets the app's version. Until the app is signed with a Developer ID and
notarized, macOS blocks the first launch (Open Anyway in Privacy & Security).

### The website

`site/` is an Astro site that shares the app's design tokens, icons and logo.
`.github/workflows/site.yml` publishes it to GitHub Pages when it changes on main and
after every release, so the download buttons always point at the newest `.dmg`
(Settings → Pages → Source must be **GitHub Actions**). The footer's Join form sends
emails to the community waitlist on Kit, set by `JOIN_FORM_URL` in `site/src/site.ts`.
The hero demo plays a synthesised placeholder until a real recording is added: put a
backing, lead and harmony file (same length, made to loop) in `site/public/demo/` and
list them in `DEMO_AUDIO` in `site/src/site.ts`.

The README logo (`docs/assets/logo-*.svg`) is the app's `Logo` at size `lg`, one file
per GitHub theme; regenerate it if the icon or wordmark changes.
