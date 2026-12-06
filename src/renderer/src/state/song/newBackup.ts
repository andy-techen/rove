import { linesIn, type Line } from '../../audio/takes/bestTake'
import { t } from '@shared/copy'
import { lineStart, type SongLyrics } from '../lyrics/lyrics'
import type { BackupVoice } from '../../audio/backup/backupVoice'
import { withBackup, type Project, type Span, type Track } from './project'

// Finding lines reads every sample of the lead, so it's kept until the song's audio
// changes; a lane redraws far more often than the lead's clips change.
const found = new WeakMap<Record<string, AudioBuffer>, Map<string, Line[]>>()

function leadLines(lead: Track, audio: Record<string, AudioBuffer>): Line[] {
  const clips = lead.clips.filter((c) => audio[c.file])
  const key = JSON.stringify(clips.map((c) => [c.file, c.start, c.offset, c.duration]))
  const known = found.get(audio) ?? new Map<string, Line[]>()
  found.set(audio, known)
  const cached = known.get(key)
  if (cached) return cached
  const sources = clips.map((c) => {
    const buffer = audio[c.file]
    const at = (sec: number): number => Math.round(sec * buffer.sampleRate)
    return {
      origin: c.start,
      samples: buffer.getChannelData(0).subarray(at(c.offset), at(c.offset + c.duration)),
      sampleRate: buffer.sampleRate
    }
  })
  const from = Math.min(...clips.map((c) => c.start))
  const to = Math.max(...clips.map((c) => c.start + c.duration))
  const lines = clips.length ? linesIn({ from, to }, sources) : []
  known.set(key, lines)
  return lines
}

const words = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()

/**
 * Where Rove leaves a new backup off, so the song builds: the lead sings alone at first,
 * and the backup joins the lines the song comes back to (a chorus, a hook), from their
 * second time on. Without synced lyrics to tell which lines return, it joins halfway.
 */
export function suggestedOff(lines: Span[], lyrics: SongLyrics | null): Span[] {
  const heard = new Set<string>()
  const returns = lines.map((line) => {
    const sung = (lyrics?.lines ?? []).filter((l) => {
      const at = lineStart(l, lyrics?.offsetSec ?? 0)
      return at !== null && at >= line.start && at < line.end && words(l.text)
    })
    const again = sung.some((l) => heard.has(words(l.text)))
    for (const l of sung) heard.add(words(l.text))
    return again
  })
  const on = returns.some(Boolean) ? returns : lines.map((_, i) => i >= Math.ceil(lines.length / 2))
  const off: Span[] = []
  lines.forEach((line, i) => {
    const last = off.at(-1)
    if (on[i]) return
    if (last && last.end === line.start) last.end = line.end
    else off.push({ start: line.start, end: line.end })
  })
  return off
}

/**
 * The vocal a new backup would come from: the selected one (or the lead of a selected
 * backup) if it has singing, else the first lead that does.
 */
export function backupLeadFor(project: Project, selectedTrackId: string | null): Track | null {
  const sings = (t: Track | undefined): t is Track =>
    !!t && t.role === 'vocal' && !t.made && t.clips.length > 0
  const selected = project.tracks.find((t) => t.id === selectedTrackId)
  const lead = project.tracks.find((t) => t.id === (selected?.made?.of ?? selectedTrackId))
  if (sings(lead)) return lead
  return project.tracks.find((t) => sings(t) && t.part !== 'harmony') ?? null
}

/**
 * Adds a backup Rove sings from `leadId` in `voice`, on where Rove suggests
 * (`suggestedOff`), each line of the lead cut halfway through the pauses around it.
 * It's named Double or Harmony (above or below alike), numbered from the second.
 */
export function withSuggestedBackup(
  project: Project,
  leadId: string,
  voice: BackupVoice,
  audio: Record<string, AudioBuffer>,
  lyrics: SongLyrics | null
): { project: Project; track: Track } {
  const kind = (v: BackupVoice): 'same' | 'harmony' => (v === 'same' ? 'same' : 'harmony')
  const before = project.tracks.filter(
    (t) => t.made?.of === leadId && kind(t.made.voice) === kind(voice)
  )
  const label = t(`backup.names.${kind(voice)}`)
  const name = before.length
    ? t('backup.trackName', { kind: label, number: before.length + 1 })
    : label
  const lead = project.tracks.find((t) => t.id === leadId)
  const lines = lead ? leadLines(lead, audio).map((l) => ({ start: l.from, end: l.to })) : []
  return withBackup(project, leadId, voice, name, suggestedOff(lines, lyrics))
}
