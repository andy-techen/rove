import { useState } from 'react'
import { t } from '@shared/copy'
import type { SongKey } from '../../audio/pitch/key'
import type { BackupLine } from '../../state/song/backupLines'
import { backupLeadFor, withSuggestedBackup } from '../../state/song/backupLines'
import { Track, withBackupSpan, withNewTrack } from '../../state/song/project'
import type { Song } from '../../state/song/useSong'
import { showSnack } from '../../state/ui/snackbar'
import type { BackupChoice } from '../BackupPicker'
import type { SongSelection } from './useSongSelection'

interface Options {
  song: Song
  canEdit: boolean
  selection: SongSelection
  songKey: SongKey | null
}

export interface Backups {
  /** The lead the picker is open for, if it is. */
  picking: Track | null
  hasKey: boolean
  /** Opens the picker for the selected lead; with no singing to back up, adds a lane to sing on. */
  add(): void
  pick(choice: BackupChoice): void
  close(): void
  toggleLine(trackId: string, line: BackupLine): void
}

/** Adding backups to a lead, and turning a backup on or off line by line. */
export function useBackups({ song, canEdit, selection, songKey }: Options): Backups {
  const [leadId, setLeadId] = useState<string | null>(null)
  const open = song.song
  const picking = open?.data.tracks.find((t) => t.id === leadId) ?? null

  const singOne = (): void => {
    if (!open) return
    const { project, track } = withNewTrack(open.data, 'vocal', { part: 'harmony' })
    song.edit(project)
    selection.selectOnlyTrack(track.id)
  }

  return {
    picking,
    hasKey: songKey !== null,
    add: () => {
      if (!canEdit || !open) return
      const lead = backupLeadFor(open.data, selection.selectedTrackId)
      if (lead) setLeadId(lead.id)
      else singOne()
    },
    pick: (choice) => {
      setLeadId(null)
      if (!canEdit || !open || !picking) return
      if (choice === 'sing') return singOne()
      const { project, track } = withSuggestedBackup(
        open.data,
        picking.id,
        choice,
        t('backup.trackName', { lead: picking.name }),
        song.audio,
        open.data.lyrics ?? null
      )
      song.edit(project)
      selection.selectOnlyTrack(track.id)
      showSnack(t('backup.added'), 'done')
    },
    close: () => setLeadId(null),
    toggleLine: (trackId, line) => {
      if (canEdit && open)
        song.edit(
          withBackupSpan(open.data, trackId, { start: line.start, end: line.end }, !line.on)
        )
    }
  }
}
