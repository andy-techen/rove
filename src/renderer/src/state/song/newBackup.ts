import { t } from '@shared/copy'
import type { BackupVoice } from '../../audio/backup/backupVoice'
import { withBackup, type Project, type Track } from './project'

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
 * Adds a backup Rove sings from `leadId` in `voice`, everywhere the lead sings: the
 * singer deletes or trims what they don't want. It's named Double or Harmony (above or
 * below alike), numbered from the second.
 */
export function withNewBackup(
  project: Project,
  leadId: string,
  voice: BackupVoice
): { project: Project; track: Track } {
  const kind = (v: BackupVoice): 'same' | 'harmony' => (v === 'same' ? 'same' : 'harmony')
  const before = project.tracks.filter(
    (t) => t.made?.of === leadId && kind(t.made.voice) === kind(voice)
  )
  const label = t(`backup.names.${kind(voice)}`)
  const name = before.length
    ? t('backup.trackName', { kind: label, number: before.length + 1 })
    : label
  return withBackup(project, leadId, voice, name)
}
