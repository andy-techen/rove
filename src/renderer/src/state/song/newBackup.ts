import { t } from '@shared/copy'
import { linesIn } from '../../audio/takes/bestTake'
import type { BackupVoice } from '../../audio/backup/backupVoice'
import { withBackup, type Project, type Span, type Track } from './project'
import { BACKUP_LINE_MARGIN_SEC } from './project/constants'

/**
 * The pauses between the lead's lines, a little in from each line's singing: a new
 * backup is left off there, so each line is a clip the singer can keep or delete.
 */
function pausesOf(lead: Track, audio: Record<string, AudioBuffer>): Span[] {
  const clips = lead.clips.filter((c) => audio[c.file])
  if (!clips.length) return []
  const takes = clips.map((c) => {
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
  const lines = linesIn({ from, to }, takes)
  return lines.slice(1).flatMap((line, i) => {
    const start = lines[i].sungTo + BACKUP_LINE_MARGIN_SEC
    const end = line.sungFrom - BACKUP_LINE_MARGIN_SEC
    return end > start ? [{ start, end }] : []
  })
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
 * Adds a backup Rove sings from `leadId` in `voice`, on every line the lead sings, each
 * line its own clip: the singer deletes or trims what they don't want. It's named Double or Harmony (above or
 * below alike), numbered from the second.
 */
export function withNewBackup(
  project: Project,
  leadId: string,
  voice: BackupVoice,
  audio: Record<string, AudioBuffer>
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
  return withBackup(project, leadId, voice, name, lead ? pausesOf(lead, audio) : [])
}
